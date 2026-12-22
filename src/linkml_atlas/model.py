"""Resolve a LinkML schema and an optional document into the Atlas graph model."""
from __future__ import annotations

from collections import defaultdict
from datetime import date
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import yaml
from linkml_runtime import SchemaView
from linkml_runtime.utils.formatutils import remove_empty_items

from .profiles import load_profile


def cardinality(slot):
    if slot.exact_cardinality is not None:
        return str(slot.exact_cardinality)
    lo, hi = slot.minimum_cardinality, slot.maximum_cardinality
    if lo is None:
        lo = int(bool(slot.required or slot.identifier))
    if hi is None:
        hi = "*" if slot.multivalued else 1
    return str(lo) if lo == hi else f"{lo}..{hi}"


def _role(slot):
    # RDF statement vocabulary can supply roles without LinkML annotations.
    if slot.relational_role:
        return str(slot.relational_role)
    uri = str(slot.slot_uri or "").replace(
        "http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdf:")
    return {"rdf:subject": "SUBJECT", "rdf:object": "OBJECT",
            "rdf:predicate": "PREDICATE"}.get(uri, "")


def _field_details(slot):
    """Keep the effective value constraints and authoring hints when provided."""
    details = {}
    if slot.pattern is not None:
        details["pattern"] = slot.pattern
    for name, bound in (("minimumValue", slot.minimum_value), ("maximumValue", slot.maximum_value)):
        if bound is not None:
            # The metamodel permits Any here. Preserve ordinary numeric values
            # (including zero), and keep other literals safe for JSON output.
            numeric = isinstance(bound, int) or isinstance(bound, float) and isfinite(bound)
            details[name] = bound if numeric else str(_value(bound))
    if slot.recommended:
        details["recommended"] = True
    examples = [str(item.value) for item in slot.examples if item.value is not None]
    if examples:
        details["examples"] = examples
    mappings = [str(term) for term in slot.mappings]
    for kind in ("exact", "close", "broad", "narrow", "related"):
        mappings.extend(f"{kind} · {term}" for term in getattr(slot, kind + "_mappings"))
    if mappings:
        details["mappings"] = mappings
    return details


def _enum_definition(enum):
    """Project explicit members once per enum, without evaluating queries or code sets."""
    result = {
        "name": enum.name,
        "description": enum.description or "",
        "values": [
            {"text": str(value.text), "description": value.description or "", "meaning": value.meaning or ""}
            for value in enum.permissible_values.values()
        ],
    }
    if any((enum.code_set, enum.pv_formula, enum.include, enum.minus, enum.inherits,
            enum.reachable_from, enum.matches, enum.concepts, enum.values_from, enum.is_a, enum.mixins)):
        result["dynamic"] = True
    return result


class _Schema:
    def __init__(self, path):
        sv = self.view = SchemaView(Path(path).resolve())
        classes = sv.all_classes()
        self.parents = {n: sv.class_ancestors(n, depth_first=False) for n in classes}
        declared = {n: set(c.slots) | set(c.attributes) | set(c.slot_usage)
                    for n, c in classes.items()}
        self.classes = {}
        self.slots = {}
        self.keys = {}
        self.binary = {}
        self.relations = {}
        self.warnings = []
        for n, c in classes.items():
            identifier = sv.get_identifier_slot(n, use_key=True)
            self.keys[n] = identifier.name if identifier else None
            slots = {}
            for s in sv.class_induced_slots(n):
                origin = next((p for p in self.parents[n] if s.name in declared[p]), n)
                slots[s.name] = {
                    "name": s.name, "label": s.title or s.name,
                    "range": s.range or sv.schema.default_range or "string",
                    "description": s.description or "", "uri": s.slot_uri or "",
                    "declared": origin == n, "declaredOn": origin,
                    "role": _role(s), "cardinality": cardinality(s),
                    "required": bool(s.required or s.identifier or (s.minimum_cardinality or 0) > 0
                                     or (s.exact_cardinality or 0) > 0),
                    "identifier": bool(s.identifier), "key": bool(s.key),
                    "multivalued": bool(s.multivalued), "inlined": sv.is_inlined(s),
                    "designatesType": bool(s.designates_type),
                    **_field_details(s),
                }
                if s.any_of or s.exactly_one_of:
                    self._scalar_choice(s, slots[s.name])
            self.slots[n] = slots
            is_edge = next((bool(classes[a].represents_relationship) for a in self.parents[n]
                            if classes[a].represents_relationship is not None), None)
            if is_edge is None:
                is_edge = sv.is_relationship(n)
            container = bool(c.tree_root and slots and all(
                s["range"] in classes and s["multivalued"] and s["inlined"]
                for s in slots.values()))
            self.classes[n] = {
                "id": n, "label": c.title or n, "uri": sv.get_uri(c),
                "description": c.description or "", "isA": c.is_a,
                "mixins": list(c.mixins), "mixin": bool(c.mixin),
                "abstract": bool(c.abstract), "treeRoot": bool(c.tree_root),
                "container": container, "relationshipClass": is_edge,
                "fromSchema": c.from_schema or sv.schema.id, "attributes": list(slots.values()),
            }
        self._relationships()

    def _scalar_choice(self, slot, field):
        """A linkml:Any wrapper over only scalar ranges is not a reference."""
        if (slot.any_of and slot.exactly_one_of) or slot.all_of or slot.none_of or slot.range_expression:
            return
        base = self.view.get_class(field["range"])
        if not base or not base.class_uri or self.view.expand_curie(base.class_uri) != "https://w3id.org/linkml/Any":
            return
        op = "any_of" if slot.any_of else "exactly_one_of"
        # Use LinkML's field cleanup directly. Importing its dumpers also loads
        # native RDF bindings that are unavailable in the browser.
        choices = [remove_empty_items(branch, hide_protected_keys=True) for branch in getattr(slot, op)]
        scalars = self.view.all_types().keys() | self.view.all_enums().keys()
        classes = self.view.all_classes()
        if any(set(branch) != {"range"} or branch["range"] not in scalars or branch["range"] in classes
               for branch in choices):
            return
        names = [branch["range"] for branch in choices]
        label = " or ".join(names) if slot.any_of else "exactly one of (" + ", ".join(names) + ")"
        # The viewer and instance loader both use class membership to decide
        # which fields represent links. Never collide with a real class name.
        if label not in classes and len(names) == len(set(names)):
            field["rangeExpression"] = {"range": field["range"], op: choices}
            field["range"] = label
            field["inlined"] = False

    def _relationships(self):
        # A relationship with just an object may get its subject from one
        # uniquely defined inlining slot. Ignore inherited copies of that slot.
        owners = defaultdict(list)
        for n, c in self.classes.items():
            if not c["container"]:
                for s in c["attributes"]:
                    if s["declared"] and s["range"] in self.classes:
                        owners[s["range"]].append((n, s))
        for n, c in self.classes.items():
            if not c["relationshipClass"]:
                continue
            refs = [s for s in c["attributes"] if s["range"] in self.classes]
            roles = defaultdict(list)
            for s in c["attributes"]:
                if s["role"]:
                    roles[s["role"]].append(s)
            if (len(roles["OBJECT"]) != 1 or len(roles["PREDICATE"]) > 1 or
                    any(s["multivalued"] for s in roles["PREDICATE"]) or
                    any(s["multivalued"] or s["role"] not in {"SUBJECT", "OBJECT"}
                        for s in refs) or roles["OTHER_ROLE"] or roles["NODE"]):
                continue
            obj = roles["OBJECT"][0]
            if obj not in refs:
                continue
            subject = owner = None
            if len(roles["SUBJECT"]) == 1 and roles["SUBJECT"][0] in refs and not owners[n]:
                # If another class links to this record outside the document
                # container, it has a vertex identity that must stay visible.
                subject = roles["SUBJECT"][0]
                source = subject["range"]
            elif not roles["SUBJECT"] and len(owners[n]) == 1 and owners[n][0][1]["inlined"]:
                source, owner = owners[n][0]
            else:
                continue
            predicate = roles["PREDICATE"][0] if roles["PREDICATE"] else None
            self.binary[n] = self.relations[n] = {
                "id": n, "kind": "relationship_class", "source": source,
                "target": obj["range"], "label": c["label"], "description": c["description"],
                "subjectSlot": subject["name"] if subject else None,
                "objectSlot": obj["name"], "ownerSlot": owner["name"] if owner else None,
                "predicateSlot": predicate["name"] if predicate else None,
                "properties": [s for s in c["attributes"] if not s["role"]],
                "cardinality": owner["cardinality"] if owner else "",
            }
        for n, c in self.classes.items():
            if c["container"] or n in self.binary:
                continue
            for s in c["attributes"]:
                target = s["range"]
                # An n-ary subclass can inherit two endpoints from a compact
                # binary parent. Those roles need links of their own here.
                if not s["declared"] and s["declaredOn"] not in self.binary:
                    continue
                if target not in self.classes or target in self.binary:
                    continue
                key = f"{n}.{s['name']}"
                if key in self.relations:
                    raise ValueError(f"Ambiguous schema relationship ID {key}")
                self.relations[key] = {
                    "id": key, "kind": "slot", "source": n, "target": target,
                    "label": s["label"], "description": s["description"],
                    "role": s["role"], "subjectSlot": s["name"], "objectSlot": "",
                    "properties": [], "cardinality": s["cardinality"],
                }

    def _slot_entry(self, name, slot, *, owner=None, unbound=None):
        """Keep asserted endpoints separate from inherited or defaulted ones."""
        induced = self.view.induced_slot(name, owner)
        entry = {
            "name": name, "label": slot.title or name, "description": slot.description or "",
            "domain": slot.domain, "range": slot.range, "isA": slot.is_a,
            "mixins": list(slot.mixins),
            **({"unbound": unbound} if unbound is not None else {}),
            "uri": slot.slot_uri or "", **_field_details(slot),
            "effectiveDomain": induced.domain or owner,
            "effectiveRange": induced.range or self.view.schema.default_range or "string",
        }
        if slot.mixin:
            entry["mixin"] = True
        if slot.abstract:
            entry["abstract"] = True
        if slot.slot_group:
            entry["slotGroup"] = slot.slot_group
        if slot.is_grouping_slot:
            entry["isGroupingSlot"] = True
        if induced.any_of or induced.exactly_one_of:
            field = {"range": entry["effectiveRange"]}
            self._scalar_choice(induced, field)
            if "rangeExpression" in field:
                entry["rangeExpression"] = field["rangeExpression"]
                entry["effectiveRange"] = field["range"]
        return entry

    def _hierarchy(self):
        classes = self.view.all_classes()
        local = {
            owner: {name: self._slot_entry(name, slot, owner=owner)
                    for name, slot in cls.attributes.items()}
            for owner, cls in classes.items() if cls.attributes
        }
        # Follow the same precedence as SchemaView.induced_slot. A slot_usage
        # refinement changes declaredOn, but does not introduce a new attribute.
        owners = {}
        if local:
            for name in classes:
                fields = {}
                for ancestor in self.view.class_ancestors(name):
                    for field in local.get(ancestor, {}):
                        fields.setdefault(field, ancestor)
                if fields:
                    owners[name] = fields
        return {
            "locals": local, "localOwners": owners, "types": list(self.view.all_types()),
            "anyClasses": [name for name, cls in classes.items() if cls.class_uri
                           and self.view.expand_curie(cls.class_uri) == "https://w3id.org/linkml/Any"],
        }

    def graph(self):
        schema = self.view.schema
        graph = {
            "schemaName": schema.title or schema.name, "schemaId": schema.id,
            "version": str(schema.version or ""), "description": schema.description or "",
            "classes": list(self.classes.values()), "relationships": list(self.relations.values()),
            "enums": [_enum_definition(e) for e in self.view.all_enums().values()],
            "instances": {"nodes": [], "edges": []}, "warnings": self.warnings,
            "hierarchy": self._hierarchy(),
        }
        # Global predicates have an independent hierarchy. Don't invent
        # class endpoints when a slot has no effective use on a class.
        declared = self.view.all_slots(attributes=False)
        if declared:
            local = graph["hierarchy"]["localOwners"]
            used = {name for cls, fields in self.slots.items() for name in fields
                    if name not in local.get(cls, {})}
            graph["slotVocabulary"] = [
                self._slot_entry(name, slot, unbound=name not in used)
                for name, slot in declared.items()
            ]
        return graph


def _value(value):
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, list):
        return [_value(v) for v in value]
    if isinstance(value, dict):
        return {str(k): _value(v) for k, v in value.items()}
    return value


def _link_key(*parts):
    """Stable URL key for an unnamed item, independent of collection order."""
    def canonical(value):
        if isinstance(value, list):
            return sorted((canonical(v) for v in value), key=json.dumps)
        if isinstance(value, dict):
            return {str(k): canonical(v) for k, v in sorted(value.items(), key=lambda item: str(item[0]))}
        return _value(value)

    payload = json.dumps([canonical(v) for v in parts], separators=(",", ":"), allow_nan=False)
    return sha256(payload.encode()).hexdigest()[:32]


def edge_link_key(edge, nodes):
    """Identify parallel edges by their directed endpoints, predicate and values."""
    def endpoint(ident):
        return {"key": nodes[ident]} if ident in nodes else {"id": ident}

    return _link_key("inferred" if edge.get("inferred") else "edge", edge["relationshipId"],
                     endpoint(edge["source"]), endpoint(edge["target"]),
                     edge.get("predicate"), edge["properties"])


class _Instances:
    """Collect records before resolving links so forward references work."""
    def __init__(self, schema, profile):
        self.m = schema
        self.profile = profile
        self.document_ids = set()
        self.nodes = {}
        self.edges = {}
        self.seen_ids = set()
        self.node_keys = {}
        self.named_edges = set()

    def _type(self, expected, record, path):
        for k, slot in self.m.slots[expected].items():
            if not slot["designatesType"] or not record.get(k):
                continue
            value = str(record[k])
            if value in self.m.classes and expected in self.m.parents[value]:
                return value
            matches = [n for n, c in self.m.classes.items() if expected in self.m.parents[n]
                       and value in (c["uri"], self.m.view.expand_curie(c["uri"]))]
            if len(matches) == 1:
                return matches[0]
            self.m.warnings.append(f"{path}.{k} has unknown or ambiguous type {value}. Using {expected}.")
        return expected

    def _targets(self, raw, slot, path, owner):
        """Handle single objects, lists, references and identifier-keyed maps."""
        expected = slot["range"]
        key = self.m.keys[expected]
        if slot["multivalued"] and isinstance(raw, dict):
            if not key:
                raise ValueError(f"{path} needs a list or an identifier on {expected}")
            for ident, obj in raw.items():
                if obj is None:
                    obj = {}
                if not isinstance(obj, dict) or str(obj.get(key, ident)) != str(ident):
                    raise ValueError(f"Invalid keyed record {path}[{ident}]")
                yield self._visit(expected, {key: ident, **obj}, f"{path}[{ident}]", owner, slot["name"])
            return
        for i, value in enumerate(raw if isinstance(raw, list) else [raw]):
            if value is None:
                continue
            if isinstance(value, dict):
                yield self._visit(expected, value, f"{path}[{i}]", owner, slot["name"])
            elif expected in self.m.binary:
                raise ValueError(f"Expected a relationship record at {path}[{i}]")
            else:
                yield str(value)

    def _visit(self, expected, record, path, owner=None, field=None):
        n = self._type(expected, record, path)
        key = self.m.keys[n]
        raw_id = record.get(key) if key else None
        ident = str(raw_id) if raw_id is not None else path
        if ident in self.seen_ids:
            raise ValueError(f"Duplicate record identifier {ident} at {path}")
        self.seen_ids.add(ident)
        # Keep positional IDs for layout, saved drawings and source inspection.
        # An anonymous child belongs to a specific parent and slot, even when
        # two parents have identical metadata. Omit collection wrapper contents.
        if raw_id is None:
            parent = {"key": self.node_keys[owner]} if owner in self.node_keys else {"id": owner}
            content = None if self.m.classes[n]["container"] else record
            self.node_keys[ident] = _link_key("node", n, parent, field, content)
        slots = self.m.slots[n]
        props, links = {}, {}
        for name, value in record.items():
            slot = slots.get(name)
            if not slot:
                self.m.warnings.append(f"Unrecognized field {path}.{name}")
                continue
            if slot["range"] in self.m.classes:
                links[name] = list(self._targets(value, slot, f"{path}.{name}", ident))
            else:
                props[name] = _value(value)
        # Keep direct members distinct from nested metadata, even when the
        # tree root is a wrapper with no node or edges of its own.
        if path == "$" and self.profile.documents:
            self.document_ids.update(links.get(self.profile.documents.slot, []))
        if self.m.classes[n]["container"]:
            return ident
        if n in self.m.binary:
            rel = self.m.binary[n]
            source = [owner] if rel["ownerSlot"] else links.get(rel["subjectSlot"], [])
            target = links.get(rel["objectSlot"], [])
            if len(source) != 1 or len(target) != 1 or source[0] is None:
                raise ValueError(f"Expected a single source and target for {n} at {path}")
            predicate = props.pop(rel["predicateSlot"], None)
            props.pop(key, None)
            if raw_id is not None:
                self.named_edges.add(ident)
            self._edge(ident, rel, source[0], target[0], props, predicate, path)
        else:
            label = next((str(props[k]) for k in ("name", "title", "label") if props.get(k)),
                         ident if raw_id is not None else self.m.classes[n]["label"])
            self.nodes[ident] = {"id": ident, "classId": n, "label": label,
                                 "properties": props, "sourcePath": path}
            for rule in self.profile.labels:
                if rule.apply(self.nodes[ident]):
                    break
            for name, targets in links.items():
                slot = slots[name]
                if slot["range"] in self.m.binary:
                    continue
                origin = n if slot["declaredOn"] in self.m.binary else slot["declaredOn"]
                rel = self.m.relations[f"{origin}.{name}"]
                for i, target in enumerate(targets):
                    self._edge(f"{ident}.{name}[{i}]", rel, ident, target, {}, None, f"{path}.{name}[{i}]")
        return ident

    def _edge(self, ident, rel, source, target, props, predicate, path):
        if ident in self.edges:
            raise ValueError(f"Duplicate edge ID {ident} at {path}")
        self.edges[ident] = {
            "id": ident, "relationshipId": rel["id"], "source": source, "target": target,
            "label": str(predicate or rel["label"]), "predicate": predicate,
            "role": rel.get("role", ""), "properties": props, "sourcePath": path,
        }

    def link_keys(self):
        # A separate index leaves record IDs and the shared excerpt format intact.
        return {
            "nodes": {k: v for k, v in self.node_keys.items() if k in self.nodes},
            "edges": {k: edge_link_key(e, self.node_keys) for k, e in self.edges.items()
                      if k not in self.named_edges},
        }

    def load(self, data_path):
        roots = [n for n, c in self.m.classes.items() if c["treeRoot"]]
        if len(roots) != 1:
            raise ValueError("Instance loading requires exactly one tree_root class")
        data = yaml.safe_load(Path(data_path).read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise ValueError("Expected a document mapping for the tree_root class")
        self._visit(roots[0], data, "$")
        docs = self.profile.documents
        if docs:
            document_class = self.m.slots[docs.root][docs.slot]["range"]
            for ident in self.document_ids:
                if ident in self.nodes:
                    self.nodes[ident]["concept"] = True
        for edge in self.edges.values():
            rel = self.m.relations[edge["relationshipId"]]
            for side in ("source", "target"):
                ident, expected = edge[side], rel[side]
                if ident not in self.nodes:
                    # A URL in a scalar metadata field never identifies a node.
                    if (docs and document_class in self.m.parents[expected]
                            and docs.is_external(ident, data)):
                        url = urlsplit(ident)
                        self.nodes[ident] = {
                            "id": ident, "classId": expected, "external": True,
                            "label": url.path.rstrip("/").rsplit("/", 1)[-1] or url.netloc or ident,
                            "properties": {"iri": ident},
                        }
                        continue
                    self.m.warnings.append(f"Unresolved {expected} reference {ident} at {edge['sourcePath']}")
                    self.nodes[ident] = {"id": ident, "label": ident, "classId": expected,
                                         "unresolved": True, "properties": {"status": "unresolved reference"}}
                elif expected not in self.m.parents[self.nodes[ident]["classId"]]:
                    self.m.warnings.append(f"Expected {expected} for {ident} at {edge['sourcePath']}")
        result = {"nodes": list(self.nodes.values()), "edges": list(self.edges.values())}
        if docs:
            result["bundle"] = str(data.get(docs.title_slot) or docs.fallback_title)
        return result


def build(schema_path: str | Path, data_path: str | Path | None = None,
          profile: str | Path | None = None) -> dict[str, Any]:
    """Return JSON-compatible diagram data. This projection is not a data validator."""
    schema = _Schema(schema_path)
    options = load_profile(profile, schema)
    graph = schema.graph()
    if display := options.display():
        graph["profile"] = display
    if data_path is not None:
        instances = _Instances(schema, options)
        graph["instances"] = instances.load(data_path)
        graph["linkKeys"] = instances.link_keys()
    return graph
