"""Field exploration and release comparison on an independent LinkML schema."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare import compare
from generate import compact
from model import build


def project():
    return {
        "id": "https://example.org/project", "name": "Project",
        "prefixes": {"ex": "https://example.org/", "linkml": "https://w3id.org/linkml/"},
        "default_prefix": "ex", "default_range": "string", "imports": ["linkml:types"],
        "classes": {
            "Project": {"tree_root": True, "attributes": {
                "samples": {"range": "Sample", "multivalued": True, "inlined": True}}},
            "Sample": {"attributes": {
                "accession": {"identifier": True, "pattern": "^A[0-9]+$"},
                "status": {"range": "Status", "required": True},
                "concentration": {"range": "integer", "minimum_value": 0},
                "derived_from": {"range": "Sample"}}},
            "SoilSample": {"is_a": "Sample"},
        },
        "enums": {"Status": {"permissible_values": {"pending": {}, "complete": {}}}},
    }


def normalize(schema, imported=None):
    with TemporaryDirectory() as folder:
        root = Path(folder) / "project.yaml"
        root.write_text(yaml.safe_dump(schema))
        if imported:
            (root.parent / "vocabulary.yaml").write_text(yaml.safe_dump(imported))
        return build(root)


class FieldReview(unittest.TestCase):
    def test_induced_fields_imported_enums_and_dynamic_sources(self):
        schema = project()
        schema["imports"].append("vocabulary")
        enums = schema.pop("enums")
        enums["Status"]["description"] = "Progress"
        enums["Status"]["permissible_values"]["pending"] = {
            "description": "In the queue", "meaning": "ex:queued"}
        enums["External"] = {"code_set": "ex:external"}
        enums["Combined"] = {"inherits": ["Status"], "permissible_values": ["partial"]}
        imported = {"id": "https://example.org/vocab", "name": "Vocab",
                    "prefixes": schema["prefixes"], "default_prefix": "ex", "enums": enums}
        schema["classes"]["Sample"]["attributes"]["concentration"].update(
            maximum_value=100, recommended=True, slot_uri="ex:concentration",
            examples=[{"value": "0"}, {"value": "50"}, {"description": "No value"}],
            mappings=["ex:generic"], exact_mappings=["ex:equivalent"], broad_mappings=["ex:parent"])
        schema["slots"] = {"unused": {"range": "float", "maximum_value": 0, "recommended": False}}
        graph = normalize(schema, imported)
        enums = {e["name"]: e for e in graph["enums"]}
        self.assertEqual(enums["Status"]["description"], "Progress")
        self.assertNotIn("dynamic", enums["Status"])
        self.assertIn({"text": "pending", "description": "In the queue", "meaning": "ex:queued"},
                      enums["Status"]["values"])
        self.assertEqual(enums["External"]["values"], [])
        self.assertTrue(enums["External"]["dynamic"])
        self.assertTrue(enums["Combined"]["dynamic"])
        self.assertEqual(enums["Combined"]["values"][0]["text"], "partial")
        cls = next(c for c in graph["classes"] if c["id"] == "SoilSample")
        field = next(s for s in cls["attributes"] if s["name"] == "concentration")
        self.assertEqual(field["declaredOn"], "Sample")
        self.assertEqual((field["minimumValue"], field["maximumValue"]), (0, 100))
        self.assertTrue(field["recommended"])
        self.assertEqual(field["examples"], ["0", "50"])
        self.assertEqual(field["uri"], "ex:concentration")
        self.assertEqual(field["mappings"], ["ex:generic", "exact · ex:equivalent", "broad · ex:parent"])
        unused, = graph["slotVocabulary"]
        self.assertEqual(unused["maximumValue"], 0)
        self.assertNotIn("recommended", unused)
        # Exercise the HTML interning path, where repeated fields share one table entry.
        packed = compact({**graph, "classes": graph["classes"] * 120})
        self.assertIn(field, packed["attributeTable"])
        json.dumps(packed, allow_nan=False)

    def test_changed_regex_minimum_and_explicit_values_once_per_declaration(self):
        schema = project()
        old = normalize(schema)
        attrs = schema["classes"]["Sample"]["attributes"]
        attrs["accession"]["pattern"] = "^B[0-9]+$"
        attrs["concentration"]["minimum_value"] = 10
        schema["enums"]["Status"]["permissible_values"] = {"complete": {}, "discarded": {}}
        new = normalize(schema)
        rows = {r["id"]: r for r in compare(old, new)}
        self.assertEqual(set(rows), {"Sample.accession", "Sample.concentration", "Sample.status"})
        self.assertTrue(all(r["status"] == "changed" for r in rows.values()))
        self.assertIn("pattern ^A[0-9]+$", rows["Sample.accession"]["before"])
        self.assertIn("pattern ^B[0-9]+$", rows["Sample.accession"]["after"])
        self.assertIn("min 0", rows["Sample.concentration"]["before"])
        self.assertIn("min 10", rows["Sample.concentration"]["after"])
        self.assertIn('removed "pending"', rows["Sample.status"]["before"])
        self.assertIn('added "discarded"', rows["Sample.status"]["after"])
        self.assertNotIn("complete", str(rows))
        self.assertEqual(compare(new, new), [])

    def test_concise_enums_ignore_order_editorial_and_mapping_changes(self):
        old = normalize(project())
        new = deepcopy(old)
        values = new["enums"][0]["values"]
        values.reverse()
        values[0].update(description="Edited", meaning="ex:new")
        self.assertEqual(compare(old, new), [])
        values.extend({"text": f"name{x}"} for x in range(8))
        row, = compare(old, new)
        self.assertIn('added "name0", "name1", "name2", +5 more', row["after"])
        self.assertNotIn("name7", row["after"])
        self.assertNotIn("complete", row["after"])

    def test_binary_relationship_predicate_and_property_constraints(self):
        schema = project()
        del schema["classes"]["Sample"]["attributes"]["status"]
        schema["classes"]["Observation"] = {
            "represents_relationship": True, "attributes": {
                "source": {"range": "Sample", "relational_role": "SUBJECT"},
                "target": {"range": "Sample", "relational_role": "OBJECT"},
                "stage": {"range": "Status", "relational_role": "PREDICATE"},
                "offset": {"range": "integer", "maximum_value": 0},
            }}
        old = normalize(schema)
        schema["enums"]["Status"]["permissible_values"].pop("pending")
        schema["classes"]["Observation"]["attributes"]["offset"]["maximum_value"] = 7
        row, = compare(old, normalize(schema))
        self.assertEqual((row["kind"], row["id"]), ("relationship", "Observation"))
        self.assertIn('removed "pending"', row["before"])
        self.assertIn("max 0", row["before"])
        self.assertIn("max 7", row["after"])
