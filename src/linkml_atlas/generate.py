"""Generate a standalone offline Atlas viewer using real LinkML schemas."""
from difflib import get_close_matches
import html
import json
from pathlib import Path

from .assets import NOTICES, ROOT, TEMPLATE, VIEWER_ASSETS, resource
from .compare import compare
from .model import build, edge_link_key


def suggestion(term, options):
    candidates = sorted(set(options))
    matches = get_close_matches(term.casefold(), [s.casefold() for s in candidates], n=1)
    return (" Did you mean " + repr(next(s for s in candidates if s.casefold() == matches[0])) + "?") if matches else ""


def add_inferred(graph, path):
    records = graph["instances"]
    profile = graph.get("profile", {})
    config = profile.get("inferred")
    if not config:
        raise ValueError("--inferred-links needs a profile with an inferred section")
    label = config["label"]
    docs = profile.get("documents")
    entity = docs["label"].lower() if docs else "record"
    ids = {n["id"] for n in records["nodes"] if (not docs or n.get("concept"))
           and not n.get("external") and not n.get("unresolved")}
    known = {(e["source"], e["target"]) for e in records["edges"] if e["label"] == label}
    links = []
    rows = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(rows, list):
        raise ValueError("Expected a list of inferred links")
    for row in rows:
        if not isinstance(row, dict) or not all(isinstance(row.get(k), str) for k in ("source", "target")):
            raise ValueError("Each inferred link requires string source and target IDs")
        source, target = row["source"], row["target"]
        if source not in ids or target not in ids:
            raise ValueError(f"Unknown {entity} for inferred link {source} → {target}")
        if (source, target) in known:
            raise ValueError(f"Duplicate {label} link {source} → {target}")
        known.add((source, target))
        links.append({
            "id": json.dumps(["inferred", source, target]),
            "source": source, "target": target, "relationshipId": config["relationshipId"],
            "label": label, "inferred": True, "properties": {},
            "evidence": {k: v for k, v in row.items() if k not in {"source", "target"}},
        })
    records["inferred"] = links
    keys = graph["linkKeys"]
    keys["edges"].update({e["id"]: edge_link_key(e, keys["nodes"]) for e in links})


def dataset(path, data=None, previous=None, focus=None, links=None, record=None, profile=None):
    graph = build(Path(path), Path(data) if data else None, profile=profile)
    options = graph.get('profile', {})
    focus = focus or options.get("focus")
    if options.get("layout"):
        graph["initialLayout"] = options["layout"].upper()
    if focus and not any(c['id'] == focus for c in graph['classes']):
        raise ValueError(f"Unknown focus class {focus!r} in {path}." +
                         suggestion(focus, (c["id"] for c in graph["classes"])))
    graph['focus'] = focus
    if links:
        add_inferred(graph, links)
    if record:
        if not any(n["id"] == record for n in graph['instances']['nodes']):
            raise ValueError(f"Unknown record ID {record!r}")
        graph["initialRecord"] = record
    if previous:
        # A baseline has no display preferences of its own. A profile can
        # legitimately refer to a class introduced in the newer release.
        old = build(Path(previous), profile="none")
        if old['schemaId'] != graph['schemaId']:
            graph['warnings'].append(f"Comparing different schema IDs {old['schemaId']} and {graph['schemaId']}. Check the baseline.")
        graph['baseline'] = old
        graph['changes'] = compare(old, graph)
    return graph


def compact(graph):
    """Intern identical induced attributes in large HTML files only.

    Include every induced field in the key. Two subclasses may refine the
    same inherited field differently. The public JSON output stays explicit.
    """
    classes = graph["classes"]
    if sum(len(c["attributes"]) for c in classes) < 1000:
        return graph
    pool, index = [], {}

    def key(field):
        signature = json.dumps(field, ensure_ascii=False, allow_nan=False)
        if signature not in index:
            index[signature] = len(pool)
            pool.append(field)
        return index[signature]

    packed = [{**c, "attributes": [key(a) for a in c["attributes"]]} for c in classes]
    return {**graph, "classes": packed, "attributeTable": pool}


def _check_classes(graph, names, option):
    if len(names) < 2:
        raise ValueError(f'{option} requires at least two classes')
    if len(set(names)) != len(names):
        raise ValueError(f'{option} requires distinct classes')
    classes = {c['id'] for c in graph['classes']}
    for name in names:
        if name not in classes:
            raise ValueError(f"Unknown class {name!r} in {option}." + suggestion(name, classes))


def with_class_comparison(graph, left, right):
    """Open two classes from the current schema and keep the underlying graph available."""
    _check_classes(graph, [left, right], '--compare-classes')
    return {**graph, 'focus': graph.get('focus') or left,
            'initialComparison': {'left': left, 'right': right}}


def with_class_matrix(graph, names, cluster=None, metric='presence', *, row_cut=None, column_cut=None):
    """Use the requested column order without changing the profile or the ordinary viewer."""
    _check_classes(graph, names, '--matrix')
    matrix = {**graph, 'focus': graph.get('focus') or names[0], 'initialMatrix': list(names)}
    cuts = {}
    for axis, key, value in [('rows', 'rowCut', row_cut), ('columns', 'columnCut', column_cut)]:
        if value is None:
            continue
        if not 0 <= value <= 100:
            raise ValueError(f'--cut-{axis} requires a finite percentage from 0 to 100')
        if cluster and cluster not in (axis, 'both'):
            raise ValueError(f'--cut-{axis} conflicts with --cluster {cluster}. Use --cluster {axis} or both.')
        cuts[key] = value
    if cuts and not cluster:
        cluster = 'both' if len(cuts) == 2 else 'rows' if row_cut is not None else 'columns'
    if cluster:
        matrix['initialCluster'] = {'axes': cluster, 'metric': metric, **cuts}
    return matrix


def render(graphs, output, ir=None, schema_license=None):
    payload = json.dumps([compact(g) for g in graphs], ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    template = (ROOT / TEMPLATE).read_text(encoding="utf-8")
    for key, filename in VIEWER_ASSETS.items():
        template = template.replace(f"@@{key}@@", (ROOT / filename).read_text(encoding="utf-8"))
    for key, filename in NOTICES.items():
        template = template.replace(f"@@{key}@@", html.escape(resource(filename).read_text(encoding="utf-8")))
    if schema_license:
        notice = html.escape(Path(schema_license).read_text(encoding='utf-8'))
        template = template.replace('<template id="elk-license">', f'<template id="schema-license">{notice}</template>\n<template id="elk-license">', 1)
    template = template.replace('@@DATA@@', payload.replace('<','\\u003c'))
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(template, encoding='utf-8')
    if ir:
        Path(ir).parent.mkdir(parents=True, exist_ok=True)
        Path(ir).write_text(json.dumps(graphs, ensure_ascii=False, indent=2)+'\n')
