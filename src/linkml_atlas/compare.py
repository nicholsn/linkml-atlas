"""Compare two normalized LinkML graphs independently of layout and instance data."""

import json


def _enum_changes(before, after):
    """Compare only explicit members of matching enums, independent of order."""
    def values(graph):
        return {e["name"]: {v["text"] for v in e["values"]} for e in graph.get("enums", [])}

    def excerpt(difference):
        shown = sorted(difference)[:3]
        labels = [json.dumps(v if len(v) <= 60 else v[:59] + "…", ensure_ascii=False) for v in shown]
        if len(difference) > len(shown):
            labels.append(f"+{len(difference) - len(shown)} more")
        return ", ".join(labels)

    old, new = values(before), values(after)
    removed, added = {}, {}
    for name in old.keys() & new.keys():
        if lost := old[name] - new[name]:
            removed[name] = "removed " + excerpt(lost)
        if gained := new[name] - old[name]:
            added[name] = "added " + excerpt(gained)
    return removed, added


def _constraints(slot):
    return [f"{label} {slot[key]}" for key, label in (
        ("minimumValue", "min"), ("maximumValue", "max"), ("pattern", "pattern"),
    ) if key in slot]


def _class_summary(cls):
    terms = ["relationship class" if cls.get("relationshipClass") else "class"]
    if cls.get("abstract"):
        terms.insert(0, "abstract")
    if cls.get("mixin"):
        terms.insert(0, "mixin")
    parts = [" ".join(terms)]
    if cls.get("treeRoot"):
        parts.append("document root")
    if cls.get("isA"):
        parts.append("parent " + cls["isA"])
    if cls.get("mixins"):
        parts.append("mixins " + ", ".join(sorted(cls["mixins"])))
    return " · ".join(parts)


def _slot_summary(slot, enum_changes):
    card = slot.get("cardinality")
    if not card:
        minimum = 1 if slot.get("required") else 0
        maximum = "*" if slot.get("multivalued") else "1"
        card = "1" if str(minimum) == maximum else f"{minimum}..{maximum}"
    parts = [f"{slot.get('range') or 'string'} [{card}]"]
    for flag in ("identifier", "key"):
        if slot.get(flag):
            parts.append(flag)
    if slot.get("role"):
        parts.append(slot["role"])
    parts.extend(_constraints(slot))
    if slot.get("range") in enum_changes:
        parts.append(enum_changes[slot["range"]])
    expression = slot.get("rangeExpression", {})
    for branch in expression.get("any_of", []) + expression.get("exactly_one_of", []):
        name = branch["range"]
        if name in enum_changes:
            parts.append(f"{name} {enum_changes[name]}")
    return " ".join(parts)


def _relationship_summary(rel, cls, enum_changes, source_slot):
    parts = [f"{rel['source']} → {rel['target']}"]
    if rel.get("cardinality"):
        parts.append(str(rel["cardinality"]))
    if rel.get("role"):
        parts.append(rel["role"])
    parts.extend(_constraints(source_slot))
    if rel["kind"] == "relationship_class":
        parts.append(_class_summary(cls))
        slots = {s["name"]: s for s in cls.get("attributes", [])}
        for role in ("owner", "subject", "object", "predicate"):
            name = rel.get(role + "Slot")
            if name:
                slot = slots.get(name, {})
                detail = ""
                if role == "predicate" and slot:
                    detail = " " + _slot_summary(slot, enum_changes)
                elif slot.get("cardinality"):
                    detail = f" [{slot['cardinality']}]"
                    if constraints := _constraints(slot):
                        detail += " " + " ".join(constraints)
                parts.append(f"{role} {name}{detail}")
    for prop in sorted(rel.get("properties", []), key=lambda p: p["name"]):
        if prop.get("declared", True):
            parts.append(f"{prop['name']} {_slot_summary(prop, enum_changes)}")
    return " · ".join(parts)


def _index(graph, collapsed, local_fields, local_links, enum_changes):
    classes = {c["id"]: c for c in graph["classes"]}
    references = {}
    rows = {}
    for owner, cls in classes.items():
        # A projected edge carries its own class definition and all its fields.
        if owner in collapsed:
            continue
        rows["class", owner] = owner, owner, _class_summary(cls)
        for slot in cls.get("attributes", []):
            key = f"{owner}.{slot['name']}"
            if slot.get("range") not in classes:
                if key in local_fields:
                    rows["attribute", key] = owner, key, _slot_summary(slot, enum_changes)
                continue
            references[owner, slot["name"]] = slot
            if not slot.get("declared", True) and key in local_links:
                # Give a new subclass slot_usage a baseline from its inherited
                # relationship, even if only the parent arrow was drawn before.
                rel = {"source": owner, "target": slot["range"], "kind": "slot",
                       "cardinality": slot.get("cardinality"), "role": slot.get("role")}
                rows["relationship", key] = owner, key, _relationship_summary(rel, {}, enum_changes, slot)
    for rel in graph["relationships"]:
        key = rel["id"]
        cls = classes.get(key, {})
        label = key if rel["kind"] == "slot" else rel.get("label") or key
        name = rel.get("subjectSlot") if rel["kind"] == "slot" else rel.get("ownerSlot")
        source_slot = references.get((rel["source"], name), {})
        summary = _relationship_summary(rel, cls, enum_changes, source_slot)
        rows["relationship", key] = rel["source"], label, summary
    return rows


def compare(before, after):
    """Return stable, human-readable semantic changes on the displayed schema.

    Use the declaring class and slot name for fields and stable relationship IDs
    for edges. A renamed ID therefore appears as a removal and an addition.
    Embedded records, display order, and editorial text do not affect the diff.
    """
    # A relationship becoming n-ary retains its class identity across versions.
    visible_classes = set()
    projected = set()
    local_fields = set()
    local_links = set()
    for graph in (before, after):
        binary = {r["id"] for r in graph["relationships"] if r["kind"] == "relationship_class"}
        visible_classes.update(c["id"] for c in graph["classes"] if c["id"] not in binary)
        projected.update(binary)
        local_links.update(r["id"] for r in graph["relationships"] if r["kind"] == "slot")
        # Compare effective definitions for slots locally declared on either
        # side. A parent edit should not be repeated on every descendant.
        local_fields.update(f"{c['id']}.{s['name']}" for c in graph["classes"]
                            for s in c.get("attributes", []) if s.get("declared", True))
    collapsed = projected - visible_classes
    removed, added = _enum_changes(before, after)
    old = _index(before, collapsed, local_fields, local_links, removed)
    new = _index(after, collapsed, local_fields, local_links, added)
    changes = []
    for key in sorted(old.keys() | new.keys()):
        prev = old.get(key)
        curr = new.get(key)
        if prev and curr and prev[2] == curr[2]:
            continue
        owner, label, _ = curr or prev
        changes.append({
            "status": "added" if prev is None else "removed" if curr is None else "changed",
            "kind": key[0], "id": key[1], "owner": owner, "label": label,
            "before": prev[2] if prev else "", "after": curr[2] if curr else "",
        })
    return changes
