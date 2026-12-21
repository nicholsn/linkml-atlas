"""Generate a standalone offline Atlas viewer using real LinkML schemas."""
import argparse
from pathlib import Path
import sys

import yaml

from .assets import resource
from .generate import (
    add_inferred, dataset, render, suggestion, with_class_comparison, with_class_matrix,
)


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


def main(*, prog=None):
    p = argparse.ArgumentParser(prog=prog, description=__doc__)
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
        examples = resource("examples")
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
    for g in graphs:
        print(f"{g['schemaName']} {g.get('version','')} · {len(g['classes'])} classes · "
              f"{len(g['relationships'])} relationships · {len(g['instances']['edges'])} record links")
        for warning in g.get('warnings', []):
            print(warning, file=sys.stderr)


if __name__ == '__main__':
    main()
