"""Exercise the two downloadable inputs and the repair in the local files tutorial."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml

from linkml_atlas.model import build

FILES = Path(__file__).resolve().parents[1] / "docs/tutorials/files"


class LibraryTutorialTest(unittest.TestCase):
    def test_resolved_and_broken_references(self):
        schema, records = FILES / "shelf.yaml", FILES / "books.yaml"
        model = build(schema, records)
        self.assertEqual(model["warnings"], [])
        graph = model["instances"]
        self.assertEqual(len(graph["nodes"]), 3)
        self.assertCountEqual([(e["source"], e["target"]) for e in graph["edges"]],
                              [("b1", "a1"), ("b2", "a1")])

        data = yaml.safe_load(records.read_text(encoding="utf-8"))
        river_walk = next(b for b in data["books"] if b["name"] == "River Walk")
        river_walk["author"] = "a2"
        with TemporaryDirectory() as folder:
            broken = Path(folder) / "broken.yaml"
            broken.write_text(yaml.safe_dump(data), encoding="utf-8")
            model = build(schema, broken)
        self.assertIn("Unresolved Author reference a2", model["warnings"][0])
        unresolved = [n["id"] for n in model["instances"]["nodes"] if n.get("unresolved")]
        self.assertEqual(unresolved, ["a2"])
