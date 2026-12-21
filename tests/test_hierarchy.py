"""Check hierarchy metadata independently of the network projection."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from model import build


def project(slots, classes):
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "schema.yaml"
        path.write_text(yaml.safe_dump({
            "id": "https://example.org/hierarchy", "name": "hierarchy",
            "prefixes": {"ex": "https://example.org/", "linkml": "https://w3id.org/linkml/"},
            "default_prefix": "ex", "default_range": "string", "imports": ["linkml:types"],
            "slots": slots, "classes": classes,
        }))
        return build(path)


class HierarchyTest(unittest.TestCase):
    def test_all_slots_bound_with_inherited_and_defaulted_ranges(self):
        graph = project({
            "link": {"domain": "Record", "range": "Target", "is_grouping_slot": True},
            "reference": {"is_a": "link", "slot_group": "link"},
            "label": {},
        }, {"Record": {"slots": ["link", "reference", "label"]}, "Target": {}})
        slots = {s["name"]: s for s in graph["slotVocabulary"]}
        self.assertEqual(set(slots), {"link", "reference", "label"})
        self.assertFalse(any(s["unbound"] for s in slots.values()))
        self.assertTrue(slots["link"]["isGroupingSlot"])
        child = slots["reference"]
        self.assertEqual((child["isA"], child["slotGroup"]), ("link", "link"))
        self.assertEqual((child["domain"], child["range"]), (None, None))
        self.assertEqual((child["effectiveDomain"], child["effectiveRange"]), ("Record", "Target"))
        self.assertEqual(slots["label"]["effectiveRange"], "string")
        self.assertEqual(graph["hierarchy"]["localOwners"], {})

    def test_local_names_do_not_bind_or_replace_global_slots(self):
        graph = project({"subject": {"range": "Target"}, "code": {"range": "integer"}}, {
            "Report": {"attributes": {"subject": {"range": "integer"}, "code": {"range": "string"}}},
            "Target": {"slots": ["code"], "attributes": {"subject": {"range": "date"}}},
        })
        slots = {s["name"]: s for s in graph["slotVocabulary"]}
        self.assertTrue(slots["subject"]["unbound"])
        self.assertEqual(slots["subject"]["effectiveRange"], "Target")
        self.assertFalse(slots["code"]["unbound"])
        self.assertEqual(slots["code"]["effectiveRange"], "integer")
        hierarchy = graph["hierarchy"]
        self.assertEqual(hierarchy["localOwners"]["Target"], {"subject": "Target"})
        self.assertEqual(hierarchy["locals"]["Report"]["subject"]["effectiveRange"], "integer")
        self.assertEqual(hierarchy["locals"]["Target"]["subject"]["effectiveRange"], "date")
        self.assertEqual(graph["relationships"], [])

    def test_local_origin_survives_refinement_and_mixin_inheritance(self):
        graph = build(ROOT / "examples" / "film.yaml")
        self.assertNotIn("slotVocabulary", graph)
        hierarchy = graph["hierarchy"]
        self.assertEqual(hierarchy["localOwners"]["Movie"]["name"], "Named")
        self.assertEqual(hierarchy["localOwners"]["Movie"]["released"], "CreativeWork")
        self.assertNotIn("released", hierarchy["locals"]["Movie"])
        movie = next(c for c in graph["classes"] if c["id"] == "Movie")
        released = next(a for a in movie["attributes"] if a["name"] == "released")
        self.assertEqual(released["declaredOn"], "Movie")
        self.assertTrue(released["required"])

    def test_scalar_choices_and_any_are_distinct(self):
        choices = [{"range": "integer"}, {"range": "boolean"}]
        graph = project({
            "count": {"range": "OpenValue", "any_of": choices},
            "anything": {"range": "OpenValue"},
        }, {"OpenValue": {"class_uri": "linkml:Any"}, "Anything": {}})
        slots = {s["name"]: s for s in graph["slotVocabulary"]}
        self.assertEqual(graph["hierarchy"]["anyClasses"], ["OpenValue"])
        self.assertIn("integer", graph["hierarchy"]["types"])
        self.assertEqual(slots["anything"]["effectiveRange"], "OpenValue")
        self.assertEqual(slots["count"]["range"], "OpenValue")
        self.assertEqual(slots["count"]["effectiveRange"], "integer or boolean")
        self.assertEqual(slots["count"]["rangeExpression"]["any_of"], choices)
