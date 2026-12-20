"""Scalar choices in a linkml:Any slot should not invent object links."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from model import build


class ScalarRangeTest(unittest.TestCase):
    def project(self, attributes, data=None):
        with TemporaryDirectory() as tmp:
            schema = Path(tmp) / "test.yaml"
            schema.write_text(yaml.safe_dump({
                "id": "https://example.org/schema", "name": "sample",
                "prefixes": {"ex": "https://example.org/", "linkml": "https://w3id.org/linkml/"},
                "default_prefix": "ex", "imports": ["linkml:types"],
                "classes": {
                    "Root": {"tree_root": True, "attributes": attributes},
                    "Wildcard": {"class_uri": "linkml:Any"},
                    "Anything": {},
                },
                "enums": {"Size": {"permissible_values": {"small": {}, "large": {}}}},
            }))
            doc = None
            if data is not None:
                doc = Path(tmp) / "data.yaml"
                doc.write_text(yaml.safe_dump(data))
            return build(schema, doc)

    def test_scalar_options_preserve_values_and_operator(self):
        attrs = {
            "maximum_number_dimensions": {
                "range": "Wildcard", "any_of": [{"range": "integer"}, {"range": "boolean"}]},
            "sizes": {"range": "Wildcard", "multivalued": True,
                      "exactly_one_of": [{"range": "integer"}, {"range": "Size"}]},
        }
        data = {"maximum_number_dimensions": False, "sizes": [0, "small"]}
        graph = self.project(attrs, data)
        root = next(c for c in graph["classes"] if c["id"] == "Root")
        fields = {s["name"]: s for s in root["attributes"]}
        self.assertEqual(fields["maximum_number_dimensions"]["range"], "integer or boolean")
        self.assertEqual(fields["sizes"]["range"], "exactly one of (integer, Size)")
        self.assertEqual(fields["sizes"]["cardinality"], "0..*")
        for key, field in fields.items():
            self.assertEqual(field["rangeExpression"], {k: v for k, v in attrs[key].items() if k != "multivalued"})
        self.assertEqual(graph["relationships"], [])
        self.assertEqual(graph["instances"]["edges"], [])
        node, = graph["instances"]["nodes"]
        self.assertEqual(node["properties"], data)
        self.assertEqual(graph["warnings"], [])

    def test_skip_ambiguous_or_complex_ranges(self):
        options = [{"range": "string"}, {"range": "integer"}]
        attrs = {
            "simple": {"range": "Wildcard"},
            "ordinary": {"range": "Anything", "any_of": options},
            "mixed": {"range": "Wildcard", "any_of": [*options, {"range": "Anything"}]},
            "unknown": {"range": "Wildcard", "any_of": [*options, {"range": "Unknown"}]},
            "constrained": {"range": "Wildcard", "any_of": [
                {"range": "integer", "minimum_value": 0}, {"range": "boolean"}]},
            "both": {"range": "Wildcard", "any_of": options, "exactly_one_of": options},
        }
        graph = self.project(attrs)
        self.assertEqual({r["subjectSlot"]: r["target"] for r in graph["relationships"]},
                         {key: field["range"] for key, field in attrs.items()})
