"""The LOKF importer needs its optional dependency only when reading a bundle."""
from contextlib import redirect_stderr, redirect_stdout
from importlib.util import find_spec
from io import StringIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from linkml_atlas import import_lokf


def run_importer(*args):
    with patch.object(sys, "argv", ["gen-atlas-lokf", *map(str, args)]):
        import_lokf.main()


class OptionalLokfTest(unittest.TestCase):
    def test_help_without_lokf(self):
        with patch.dict(sys.modules, lokf=None), redirect_stdout(StringIO()) as out:
            with self.assertRaises(SystemExit) as exit_code:
                run_importer("--help")
        self.assertEqual(exit_code.exception.code, 0)
        self.assertIn("--links", out.getvalue())

    def test_missing_extra_explains_how_to_install(self):
        with patch.dict(sys.modules, lokf=None), redirect_stderr(StringIO()) as err:
            with self.assertRaises(SystemExit) as exit_code:
                run_importer("bundle", "-o", "records.json")
        self.assertEqual(exit_code.exception.code, 2)
        self.assertIn("linkml-atlas[lokf]", err.getvalue())
        self.assertIn(".[lokf]", err.getvalue())

    def test_missing_transitive_dependency_preserves_original_error(self):
        error = ModuleNotFoundError(name="rdflib")
        with patch.object(import_lokf, "read_bundle", side_effect=error):
            with self.assertRaises(ModuleNotFoundError) as raised:
                run_importer("bundle", "-o", "records.json")
        self.assertIs(raised.exception, error)

    @unittest.skipUnless(find_spec("lokf"), "Install the lokf extra to exercise Markdown import")
    def test_import_markdown_bundle_and_inferred_links(self):
        with TemporaryDirectory() as tmp, redirect_stdout(StringIO()):
            root = Path(tmp)
            (root / "index.md").write_text("---\nbase_iri: https://example.org/\ntitle: Sample\n---\n")
            (root / "events.md").write_text("---\ntype: Dataset\ntitle: Events\n---\n")
            (root / "metric.md").write_text("---\ntype: Metric\ntitle: Activity\n---\nSee [events](events.md).\n")
            records, links = root / "records.json", root / "links.json"
            run_importer(root, "-o", records, "--links", links)
            bundle = json.loads(records.read_text())
            self.assertEqual(bundle["title"], "Sample")
            self.assertCountEqual([c["type"] for c in bundle["concepts"]], ["Metric", "Dataset"])
            edge, = json.loads(links.read_text())
            self.assertEqual(edge["source"], "https://example.org/metric")
            self.assertEqual(edge["target"], "https://example.org/events")
