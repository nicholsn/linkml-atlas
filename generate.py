#!/usr/bin/env python3
"""Generate a standalone offline Atlas viewer using real LinkML schemas."""
import argparse
from difflib import get_close_matches
import html
import json
from pathlib import Path
import sys
import yaml

from model import build, edge_link_key
from compare import compare

BASE = Path(__file__).resolve().parent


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
    template = (BASE/'viewer.html').read_text()
    for key, file in [('STYLE','style.css'), ('GRAPH','graph.js'), ('BRANCHES','branches.js'),
                      ('FIELDS','fields.js'), ('FIELDS_STYLE','fields.css'),
                      ('CLASS_COMPARE','class-compare.js'), ('CLASS_STYLE','class-compare.css'),
                      ('MATRIX','class-matrix.js'), ('MATRIX_STYLE','class-matrix.css'),
                      ('CLUSTER','class-cluster.js'), ('TREES','dendrogram.js'), ('TREE_STYLE','dendrogram.css'),
                      ('CUTS','class-cuts.js'), ('CUT_STYLE','class-cuts.css'),
                      ('PATHS','paths.js'), ('PATHS_STYLE','paths.css'), ('LINKS','links.js'),
                      ('SUBGRAPH','subgraph.js'), ('PREVIEW','preview.js'),
                      ('VIEWS','views.js'), ('SLOTS','slots.js'), ('VIEW','app.js'),
                      ('HIERARCHY','hierarchy.js'), ('HIERARCHY_STYLE','hierarchy.css'),
                      ('HIERARCHY_DETAILS','hierarchy-details.js'),
                      ('CYTOSCAPE','vendor/cytoscape.bundled.js'), ('FORCE','force.js'),
                      ('NETWORK','network.js'), ('CYTOLICENSE','vendor/CYTOSCAPE-LICENSES.md'),
                      ('ELK', 'vendor/elk.bundled.js'), ('LICENSE', 'vendor/ELK-LICENSE.md')]:
        src = (BASE/file).read_text()
        template = template.replace('@@'+key+'@@', html.escape(src) if key.endswith('LICENSE') else src)
    for key, filename in (("ATLAS_LICENSE", "LICENSE"), ("ATLAS_NOTICE", "NOTICE")):
        template = template.replace(f"@@{key}@@", html.escape((BASE / filename).read_text(encoding="utf-8")))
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
    for g in graphs:
        print(f"{g['schemaName']} {g.get('version','')} · {len(g['classes'])} classes · "
              f"{len(g['relationships'])} relationships · {len(g['instances']['edges'])} record links")
        for warning in g.get('warnings', []):
            print(warning, file=sys.stderr)


def focus_labels(graph):
    """Return relationship names as drawn in the initial focus layer."""
    if graph.get('initialRecord'):
        return {e['label'] for e in graph['instances']['edges']}
    labels = set()
    for rel in graph['relationships']:
        if rel['kind'] == 'relationship_class' and rel['id'] == graph['focus']:
            labels.update((rel['subjectSlot'] or rel['ownerSlot'], rel['objectSlot']))
        else:
            labels.add(rel['label'])
    if any(c['isA'] for c in graph['classes']):
        labels.add('is a')
    if any(c['mixins'] for c in graph['classes']):
        labels.add('mixin')
    return labels


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('schema', nargs='?', type=Path)
    p.add_argument('--data', type=Path)
    p.add_argument('--schema-license', type=Path, help='Include a schema license or credit file in the offline HTML')
    p.add_argument('--profile', metavar='NAME_OR_PATH',
                   help='Visualization profile (YAML/JSON file or built-in name). Use none to disable automatic selection.')
    p.add_argument('--compare', type=Path, help='Earlier version of the same schema')
    opening = p.add_mutually_exclusive_group()
    opening.add_argument('--compare-classes', nargs=2, metavar=('LEFT', 'RIGHT'),
                         help='Open a comparison of two class IDs in the current schema')
    opening.add_argument('--matrix', nargs='+', metavar='CLASS',
                         help='Open a field matrix for two or more distinct class IDs in column order')
    p.add_argument('--cluster', choices=['rows','columns','both'],
                   help='Order the selected matrix axes by similarity and show dendrograms')
    p.add_argument('--cluster-metric', choices=['presence','status'],
                   help='Match any shared field (default) or require the same status')
    p.add_argument('--cut-rows', type=float, metavar='PERCENT',
                   help='Group matrix rows at 0–100 percent similarity. Enables row clustering.')
    p.add_argument('--cut-columns', type=float, metavar='PERCENT',
                   help='Group matrix columns at 0–100 percent similarity. Enables column clustering.')
    p.add_argument('--focus', help='Initial class name')
    p.add_argument('--focus-record', help='Open Instances at this record ID')
    p.add_argument('--all-records', action='store_true', help='Open Instances with every record visible')
    p.add_argument('--layout', choices=['auto','right','down','fcose','cose','radial','types','communities'],
                   help='Initial layout for the first dataset. Auto uses a balanced star for one-hop records.')
    p.add_argument('--start-alone', action='store_true',
                   help='Show only the focus node, ready to explore individual branches')
    p.add_argument('--follow', action='append', metavar='LABEL',
                   help='Relationship label to follow at every hop. Repeat for multiple labels.')
    p.add_argument('--flow', choices=['both','incoming','outgoing'], default='both',
                   help='Follow edges in this direction relative to each visited node')
    p.add_argument('--hops', choices=[str(i) for i in range(1,11)]+['reachable'], default='1',
                   help='Maximum hop count, or reachable for all matching paths')
    p.add_argument('--inferred-links', type=Path, help='Extra links in JSON using the profile’s inferred settings')
    p.add_argument('--demo', action='store_true', help='Build the film and LOKF demonstrations')
    p.add_argument('--acme', action='store_true', help='Open the full Acme bundle at Weekly Active Users')
    p.add_argument('--ir', type=Path, help='Also save the list of normalized graphs')
    p.add_argument('-o', '--output', type=Path, required=True)
    args = p.parse_args()
    clustering = args.cluster or args.cut_rows is not None or args.cut_columns is not None
    if clustering and not args.matrix:
        p.error('--cluster, --cut-rows and --cut-columns require --matrix')
    if args.cluster_metric and not clustering:
        p.error('--cluster-metric needs --cluster, --cut-rows or --cut-columns')
    if (args.compare_classes or args.matrix) and (args.focus_record is not None or args.all_records or args.acme):
        option = '--matrix' if args.matrix else '--compare-classes'
        p.error(f'{option} opens Schema and cannot be combined with --focus-record, --all-records or --acme')
    try:
        graphs = load_inputs(args, p)
        configure_and_render(graphs, args, p)
    except (OSError, ValueError, yaml.YAMLError) as exc:
        p.error(str(exc))


def load_inputs(args, p):
    if args.demo or args.acme:
        if args.demo and args.profile:
            p.error('--demo contains two schemas. Pass an individual schema to use --profile.')
        if (args.demo and args.acme) or any([args.schema, args.data, args.compare, args.focus,
                                            args.focus_record, args.inferred_links]):
            p.error('Choose either --demo or --acme to use the included files and focus settings')
        examples = BASE/'examples'
        record = 'https://acme.example/knowledge/metrics/weekly-active-users' if args.acme else None
        acme = dataset(examples/'lokf.yaml', examples/'acme-full.json', examples/'lokf-0.11.0.yaml',
                       'Metric' if args.acme else 'Dataset', record=record, profile=args.profile)
        acme['dataNote'] = ('Acme Knowledge Bundle by Nolan Nichols (CC BY 4.0). All eight concept '
                            'documents from LOKF v0.12.0.')
        if acme.get('profile', {}).get('inferred'):
            add_inferred(acme, examples/'acme-links.json')
            acme['dataNote'] += ' Inferred links add nine Markdown references and one executor resource from the LOKF projection.'
        if args.acme:
            return [acme]
        film = dataset(examples/'film.yaml', examples/'data.yaml', examples/'previous.yaml', 'Movie')
        # The original landing page and guide published these three positional
        # links. Keep their original meaning even after the demo data is sorted.
        film["linkKeys"]["legacy"] = {
            "$.credits[0]": "2499762993adc62c7275e1763f4283d9",
            "$.credits[1]": "e74f785aa95aeabef93f42c0300f6924",
            "$.credits[2]": "5cef6c62c85f76ca29be3ddb997fe940",
        }
        return [film, acme]
    elif args.schema:
        return [dataset(args.schema,args.data,args.compare,args.focus,args.inferred_links,args.focus_record,args.profile)]
    else:
        p.error('Provide a schema or --demo')


def configure_and_render(graphs, args, p):
    if args.compare_classes:
        graphs[0] = with_class_comparison(graphs[0], *args.compare_classes)
    elif args.matrix:
        graphs[0] = with_class_matrix(graphs[0], args.matrix, args.cluster, args.cluster_metric or 'presence',
                                      row_cut=args.cut_rows, column_cut=args.cut_columns)
    if args.all_records:
        if not graphs[0]['instances']['nodes']:
            p.error('--all-records needs instance data')
        if (args.focus or args.focus_record or args.start_alone or args.follow
                or args.flow != 'both' or args.hops != '1'):
            p.error('Choose --all-records or an initial focus')
        graphs[0]['allRecords'] = True
    if args.layout or graphs[0].get('initialLayout'):
        layout = (args.layout or graphs[0]['initialLayout']).upper()
        if layout == 'AUTO' and not (graphs[0].get('initialRecord') or args.all_records):
            layout = 'RIGHT'
        graphs[0]['initialLayout'] = layout
    if args.start_alone:
        if not (graphs[0].get('initialRecord') or graphs[0].get('focus')):
            p.error('Choose --focus or --focus-record before using --start-alone')
        if args.follow or args.flow != 'both' or args.hops != '1':
            p.error('Choose --start-alone or a preset traversal')
        graphs[0]['startAlone'] = True
    if args.follow or args.flow != 'both' or args.hops != '1':
        graph = graphs[0]
        if not (graph.get('initialRecord') or graph.get('focus')):
            p.error('Choose --focus or --focus-record before setting traversal options')
        unknown = set(args.follow or []) - focus_labels(graph)
        if unknown:
            p.error('Unknown relationship labels in the initial view: '+', '.join(sorted(unknown))+
                    suggestion(sorted(unknown)[0], focus_labels(graph)))
        graph['traversal'] = {
            'flow': {'outgoing':'out','incoming':'in','both':'both'}[args.flow],
            'predicates': list(dict.fromkeys(args.follow)) if args.follow else None,
            'hops': 'reachable' if args.hops == 'reachable' else int(args.hops),
        }
    render(graphs, args.output, args.ir, schema_license=args.schema_license)


if __name__ == '__main__':
    main()
