"""Reproduce the four real-schema examples from the included release snapshots."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from linkml_atlas.generate import dataset, render, with_class_comparison, with_class_matrix


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, nargs='?', default=ROOT / 'gallery')
    args = parser.parse_args()
    out = args.output.resolve()
    schemas = ROOT / 'examples' / 'schemas'
    releases = json.loads((schemas / 'sources.json').read_text())
    for key, source in releases.items():
        folder = schemas / key
        for name, digest in source['sha256'].items():
            if hashlib.sha256((folder / name).read_bytes()).hexdigest() != digest:
                raise ValueError(f'Pinned input changed: {key}/{name}')
        path = folder / source['root']
        graph = dataset(path, profile=key)
        plain = dataset(path, profile='none')
        # The profiles on these examples supply navigation preferences
        # only. An unprofiled schema must resolve to the identical graph.
        for field in ('classes', 'relationships', 'enums', 'slotVocabulary', 'instances', 'warnings'):
            if graph.get(field) != plain.get(field):
                raise ValueError(f'{key} differs in {field} when the profile is disabled')
        target = out / (key + '.html')
        render([graph], target, schema_license=folder / 'LICENSE')
        page = target.read_text()
        embedded, = json.loads(page.split('id="data">', 1)[1].split('</script>', 1)[0])
        if table := embedded.pop('attributeTable', None):
            for cls in embedded['classes']:
                cls['attributes'] = [table[i] for i in cls['attributes']]
        if embedded != graph:
            raise ValueError(f'{key} lost data during HTML packing')
        if key == 'mixs':
            preset = graph['profile']['comparisons'][0]
            comparison = with_class_comparison(graph, preset['left'], preset['right'])
            render([comparison], out / 'mixs-comparison.html', schema_license=folder / 'LICENSE')
            matrix = with_class_matrix(graph, graph['profile']['matrices'][0]['classes'])
            render([matrix], out / 'mixs-matrix.html', schema_license=folder / 'LICENSE')
            clustered = with_class_matrix(graph, matrix['initialMatrix'], 'both')
            render([clustered], out / 'mixs-clustered.html', schema_license=folder / 'LICENSE')
            overview = with_class_matrix(graph, matrix['initialMatrix'], 'both', row_cut=50, column_cut=70)
            render([overview], out / 'mixs-overview.html', schema_license=folder / 'LICENSE')
    subprocess.run(['node', 'tests/class-rules.cjs', out], cwd=ROOT, check=True)
    subprocess.run(['node', 'tests/class-matrix-data.cjs', out], cwd=ROOT, check=True)
    subprocess.run(['node', 'tests/generalization.cjs', out, out / 'measurements.json'], cwd=ROOT, check=True)
    subprocess.run(['node', 'tests/generalization-viewer.cjs', out, out], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
