"""Check that the generator starts the viewer on the requested trace."""

import io
import json
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import generate


class FocusOptions(unittest.TestCase):
    def generate_graph(self, *args):
        with patch.object(sys, 'argv', ['generate.py', *args, '-o', 'viewer.html']), \
                patch.object(generate, 'render') as render:
            generate.main()
            return render.call_args.args[0][0]

    def test_acme_trace(self):
        graph = self.generate_graph('--acme', '--follow', 'dependsOn', '--follow', 'derivedFrom',
                                    '--follow', 'dependsOn', '--flow', 'outgoing', '--hops', '3')
        self.assertEqual(graph['traversal'], {
            'flow': 'out', 'predicates': ['dependsOn', 'derivedFrom'], 'hops': 3,
        })
        self.assertEqual(len(graph['instances']['edges']), 43)

    def test_schema_roles_and_unlimited_hops(self):
        graph = self.generate_graph(str(ROOT/'examples/film.yaml'), '--focus', 'ActedIn',
                                    '--follow', 'subject', '--flow', 'incoming', '--hops', 'reachable')
        self.assertEqual(graph['traversal'], {
            'flow': 'in', 'predicates': ['subject'], 'hops': 'reachable',
        })

    def test_branch_start(self):
        graph = self.generate_graph('--acme', '--start-alone')
        self.assertTrue(graph['startAlone'])
        self.assertNotIn('traversal', graph)
        self.assertEqual(len(graph['instances']['edges']), 43)

    def test_network_layouts(self):
        graph = self.generate_graph('--acme', '--all-records', '--layout', 'communities')
        self.assertTrue(graph['allRecords'])
        self.assertEqual(graph['initialLayout'], 'COMMUNITIES')
        self.assertEqual(len(graph['instances']['nodes']), 32)
        focused = self.generate_graph('--acme', '--layout', 'radial', '--follow', 'dependsOn')
        self.assertEqual(focused['initialLayout'], 'RADIAL')
        self.assertEqual(focused['traversal']['predicates'], ['dependsOn'])
        schema = self.generate_graph(str(ROOT/'examples/film.yaml'), '--layout', 'types')
        self.assertEqual(schema['initialLayout'], 'TYPES')

    def test_profile_launch_and_overrides(self):
        args = [str(ROOT/'examples/film.yaml'), '--profile', 'film']
        custom = self.generate_graph(*args)
        self.assertEqual((custom['focus'], custom['initialLayout']), ('Movie', 'TYPES'))
        selected = self.generate_graph(*args, '--focus', 'Person', '--layout', 'down')
        self.assertEqual((selected['focus'], selected['initialLayout']), ('Person', 'DOWN'))
        plain = self.generate_graph('--acme', '--profile', 'none')
        self.assertNotIn('profile', plain)
        self.assertNotIn('inferred', plain['instances'])
        self.assertNotIn('bundle', plain['instances'])

    def test_class_comparison_and_baseline_are_independent(self):
        film = str(ROOT / 'examples/film.yaml')
        args = ['--compare-classes', 'CreativeWork', 'Movie']
        graph = self.generate_graph(film, *args, '--data', str(ROOT / 'examples/data.yaml'),
                                    '--compare', str(ROOT / 'examples/previous.yaml'))
        self.assertEqual(graph['initialComparison'], {'left': 'CreativeWork', 'right': 'Movie'})
        self.assertEqual(graph['focus'], 'CreativeWork')
        self.assertNotIn('initialRecord', graph)
        self.assertNotIn('allRecords', graph)
        self.assertTrue(graph['instances']['nodes'])
        self.assertEqual(graph['baseline']['version'], '1.0')
        self.assertTrue(any(c['id'] == 'Movie.released' for c in graph['changes']))
        focused = self.generate_graph(film, *args, '--focus', 'Person')
        self.assertEqual(focused['focus'], 'Person')
        self.assertNotIn('baseline', focused)
        self.assertNotIn('initialComparison', self.generate_graph(film))

    def test_invalid_class_comparisons(self):
        film = str(ROOT / 'examples/film.yaml')
        for args, message in [
            ([film, '--compare-classes', 'Movie', 'Movie'], 'distinct'),
            ([film, '--compare-classes', 'movie', 'Person'], "Did you mean 'Movie'?"),
            ([film, '--compare', str(ROOT / 'examples/previous.yaml'),
              '--compare-classes', 'Movie', 'Award'], "Unknown class 'Award'"),
            ([film, '--compare-classes', 'Movie', 'Person', '--all-records'], '--all-records'),
            ([film, '--compare-classes', 'Movie', 'Person', '--focus-record', 'person:mara'], '--focus-record'),
            (['--acme', '--compare-classes', 'Concept', 'Dataset'], '--acme'),
        ]:
            with self.subTest(args=args), redirect_stderr(io.StringIO()) as err:
                with self.assertRaises(SystemExit) as failure:
                    self.generate_graph(*args)
                self.assertEqual(failure.exception.code, 2)
                self.assertIn(message, err.getvalue())

    def test_matrix_launch_order_and_focus(self):
        film = str(ROOT / 'examples/film.yaml')
        names = ['Person', 'Movie', 'CreativeWork']
        graph = self.generate_graph(film, '--matrix', *names, '--data', str(ROOT / 'examples/data.yaml'),
                                    '--compare', str(ROOT / 'examples/previous.yaml'))
        self.assertEqual(graph['initialMatrix'], names)
        self.assertEqual(graph['focus'], names[0])
        self.assertNotIn('initialComparison', graph)
        self.assertNotIn('initialRecord', graph)
        self.assertTrue(graph['instances']['nodes'])
        self.assertEqual(graph['baseline']['version'], '1.0')
        custom = self.generate_graph(film, '--matrix', *names[:2], '--profile', 'film')
        self.assertEqual(custom['focus'], 'Movie')
        self.assertEqual(custom['initialMatrix'], names[:2])
        explicit = self.generate_graph(film, '--matrix', *names, '--profile', 'film', '--focus', 'Place')
        self.assertEqual(explicit['focus'], 'Place')
        self.assertNotIn('initialMatrix', self.generate_graph(film))

    def test_matrix_clustering(self):
        film = str(ROOT / 'examples/film.yaml')
        matrix = [film, '--matrix', 'Movie', 'Person', 'Organization']
        self.assertNotIn('initialCluster', self.generate_graph(*matrix))
        self.assertEqual(self.generate_graph(*matrix, '--cluster', 'both')['initialCluster'],
                         {'axes': 'both', 'metric': 'presence'})
        self.assertEqual(self.generate_graph(*matrix, '--cluster', 'rows', '--cluster-metric', 'status')['initialCluster'],
                         {'axes': 'rows', 'metric': 'status'})
        with redirect_stderr(io.StringIO()):
            for args in [[film, '--cluster', 'both'], [*matrix, '--cluster-metric', 'status']]:
                with self.assertRaises(SystemExit):
                    self.generate_graph(*args)

    def test_matrix_similarity_cuts(self):
        matrix = [str(ROOT / 'examples/film.yaml'), '--matrix', 'Movie', 'Person', 'Organization']
        for args, expected in [
            (['--cut-rows', '0'], {'axes': 'rows', 'rowCut': 0}),
            (['--cut-columns', '100'], {'axes': 'columns', 'columnCut': 100}),
            (['--cut-columns', '84.5', '--cut-rows', '70'], {'axes': 'both', 'rowCut': 70, 'columnCut': 84.5}),
            (['--cluster', 'both', '--cut-rows', '77'], {'axes': 'both', 'rowCut': 77}),
            (['--cluster', 'columns', '--cut-columns', '0'], {'axes': 'columns', 'columnCut': 0}),
        ]:
            with self.subTest(args=args):
                graph = self.generate_graph(*matrix, *args)
                self.assertEqual(graph['initialCluster'], {'metric': 'presence', **expected})
        graph = self.generate_graph(*matrix, '--cluster-metric', 'status', '--cut-columns', '66.5')
        self.assertEqual(graph['initialCluster'], {'axes': 'columns', 'metric': 'status', 'columnCut': 66.5})

    def test_invalid_matrix_cuts(self):
        film = str(ROOT / 'examples/film.yaml')
        matrix = [film, '--matrix', 'Movie', 'Person']
        for args, message in [
            ([film, '--cut-rows', '0'], '--matrix'),
            ([film, '--cut-columns', '80'], '--matrix'),
            ([*matrix, '--cluster', 'rows', '--cut-columns', '0'], 'conflicts'),
            ([*matrix, '--cluster', 'columns', '--cut-rows', '75', '--cut-columns', '80'], 'conflicts'),
            ([*matrix, '--cut-rows', '-0.1'], '0 to 100'),
            ([*matrix, '--cut-columns', '100.1'], '0 to 100'),
            ([*matrix, '--cut-rows', 'nan'], 'finite'),
            ([*matrix, '--cut-columns', 'inf'], 'finite'),
            ([*matrix, '--cut-columns=-inf'], 'finite'),
        ]:
            with self.subTest(args=args), redirect_stderr(io.StringIO()) as err:
                with self.assertRaises(SystemExit) as failure:
                    self.generate_graph(*args)
                self.assertEqual(failure.exception.code, 2)
                self.assertIn(message, err.getvalue())

    def test_invalid_matrix_launches(self):
        film = str(ROOT / 'examples/film.yaml')
        for args, message in [
            ([film, '--matrix', 'Movie'], 'at least two'),
            ([film, '--matrix', 'Movie', 'Person', 'Movie'], 'distinct'),
            ([film, '--matrix', 'Movie', 'person'], "Did you mean 'Person'?"),
            ([film, '--compare', str(ROOT / 'examples/previous.yaml'),
              '--matrix', 'Movie', 'Award'], "Unknown class 'Award'"),
            ([film, '--matrix', 'Movie', 'Person', '--compare-classes', 'Movie', 'Person'], 'not allowed'),
            ([film, '--matrix', 'Movie', 'Person', '--all-records'], '--all-records'),
            ([film, '--matrix', 'Movie', 'Person', '--focus-record', 'person:mara'], '--focus-record'),
            (['--acme', '--matrix', 'Concept', 'Dataset'], '--acme'),
        ]:
            with self.subTest(args=args), redirect_stderr(io.StringIO()) as err:
                with self.assertRaises(SystemExit) as failure:
                    self.generate_graph(*args)
                self.assertEqual(failure.exception.code, 2)
                self.assertIn(message, err.getvalue())

    def test_schema_mismatch_is_a_cli_error(self):
        with redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit) as failure:
            self.generate_graph(str(ROOT/'examples/film.yaml'), '--profile', 'lokf')
        self.assertEqual(failure.exception.code, 2)
        self.assertIn('expects', err.getvalue())

    def test_cli_suggestions_and_baseline_warning(self):
        film = ROOT / "examples/film.yaml"
        for args, suggestion in [
            (("--focus", "movie"), "Movie"),
            (("--focus", "Person", "--follow", "worksFor"), "works_for"),
        ]:
            with redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
                self.generate_graph(str(film), *args)
            self.assertIn(f"Did you mean '{suggestion}'?", err.getvalue())
        mixed = generate.dataset(film, previous=ROOT / "examples/lokf.yaml")
        self.assertTrue(any("different schema IDs" in w for w in mixed["warnings"]))

    def test_nested_json_output_and_invalid_document(self):
        with TemporaryDirectory() as folder:
            out = Path(folder)
            data = out / "bad.yaml"
            data.write_text("people: [")
            with redirect_stderr(io.StringIO()) as err, self.assertRaises(SystemExit):
                self.generate_graph(str(ROOT/"examples/film.yaml"), "--data", str(data))
            self.assertIn("line", err.getvalue())
            self.assertNotIn("Traceback", err.getvalue())
            graph = generate.dataset(ROOT / "examples/film.yaml")
            ir = out / "new" / "film.json"
            with redirect_stdout(io.StringIO()):
                generate.render([graph], out / "film.html", ir)
            self.assertEqual([graph], json.loads(ir.read_text()))

    def test_invalid_traces(self):
        for args, message in [
            (['--acme', '--layout', 'unlisted'], 'invalid choice'),
            (['--acme', '--all-records', '--start-alone'], 'Choose --all-records'),
            ([str(ROOT/'examples/film.yaml'), '--all-records'], 'needs instance data'),
            (['--acme', '--start-alone', '--hops', '3'], 'Choose --start-alone'),
            ([str(ROOT/'examples/film.yaml'), '--start-alone'], 'Choose --focus'),
            (['--acme', '--follow', 'depends0n'], 'Unknown relationship labels'),
            ([str(ROOT/'examples/film.yaml'), '--flow', 'incoming'], 'Choose --focus'),
            (['--acme', '--hops', '11'], 'invalid choice'),
        ]:
            with self.subTest(args=args), redirect_stderr(io.StringIO()) as err:
                with self.assertRaises(SystemExit) as failure:
                    self.generate_graph(*args)
                self.assertEqual(failure.exception.code, 2)
                self.assertIn(message, err.getvalue())
