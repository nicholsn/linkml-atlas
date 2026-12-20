"""Version-review tasks on the normalized graph."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compare import compare


class VersionReview(unittest.TestCase):
    def test_film_releases(self):
        from model import build

        examples = Path(__file__).resolve().parents[1] / "examples"
        old = build(examples / "previous.yaml")
        new = build(examples / "film.yaml", examples / "data.yaml")
        self.assertEqual(compare(new, new), [])
        rows = {(r["kind"], r["id"]): r for r in compare(old, new)}
        self.assertEqual(rows["class", "Award"]["status"], "removed")
        self.assertEqual(rows["class", "Screening"]["status"], "added")
        self.assertEqual(rows["attribute", "Movie.runtime_minutes"]["status"], "added")
        self.assertEqual(rows["relationship", "Movie.awards"]["status"], "removed")
        self.assertIn("OTHER_ROLE", rows["relationship", "Screening.host"]["after"])
        for row in (rows["attribute", "Movie.released"], rows["relationship", "Person.works_for"]):
            self.assertEqual(row["status"], "changed")
            self.assertIn("0..1", row["before"])
            self.assertNotIn("0..1", row["after"])

    def test_inheritance_changes_once_and_local_override_has_baseline(self):
        old = {
            "classes": [
                {"id": "Thing", "attributes": [
                    {"name": "name", "range": "string", "cardinality": "1"},
                    {"name": "year", "range": "integer", "cardinality": "0..1"}]},
                {"id": "Book", "isA": "Thing", "attributes": [
                    {"name": "name", "range": "string", "cardinality": "1", "declared": False},
                    {"name": "year", "range": "integer", "cardinality": "0..1", "declared": False}]},
            ],
            "relationships": [],
        }
        new = deepcopy(old)
        for cls in new["classes"]:
            cls["attributes"][0]["range"] = "token"
        new["classes"][1]["attributes"][1].update(declared=True, cardinality="1")
        rows = {r["id"]: r for r in compare(old, new)}
        self.assertEqual(set(rows), {"Thing.name", "Book.year"})
        self.assertEqual(rows["Book.year"]["status"], "changed")
        self.assertIn("0..1", rows["Book.year"]["before"])
        self.assertIn("[1]", rows["Book.year"]["after"])

    def test_edge_roles_properties_and_cardinality(self):
        slot = {"name": "role", "range": "string", "cardinality": "0..1"}
        old = {
            "classes": [{"id": "Person"}, {"id": "Film"}, {"id": "Credit",
                        "relationshipClass": True, "attributes": [slot]}],
            "relationships": [
                {"id": "Credit", "kind": "relationship_class", "source": "Person",
                 "target": "Film", "properties": [slot], "subjectSlot": "person",
                 "objectSlot": "film"},
                {"id": "Film.host", "kind": "slot", "source": "Film", "target": "Person",
                 "label": "host", "role": "OTHER_ROLE", "cardinality": "0..1"},
            ],
        }
        new = deepcopy(old)
        new["relationships"][0]["properties"][0]["cardinality"] = "1..*"
        new["relationships"][1].update(cardinality="1", role="OBJECT", target="Film")
        rows = {r["id"]: r for r in compare(old, new)}
        self.assertEqual(set(rows), {"Credit", "Film.host"})
        self.assertEqual(rows["Credit"]["kind"], "relationship")
        self.assertIn("role string [1..*]", rows["Credit"]["after"])
        self.assertIn("OTHER_ROLE", rows["Film.host"]["before"])
        self.assertIn("Film → Film", rows["Film.host"]["after"])
        self.assertIn("OBJECT", rows["Film.host"]["after"])

    def test_parent_mixin_identity_and_display_noise(self):
        old = {"classes": [{"id": "A", "isA": "B", "mixins": ["Y", "Z"]}, {"id": "B"}],
               "relationships": []}
        new = deepcopy(old)
        new["instances"] = {"nodes": [{"id": "record:1"}]}
        new["classes"][0].update(description="Edited", mixins=["Z", "Y"])
        new["classes"].reverse()
        self.assertEqual(compare(old, new), [])
        new["classes"][0]["id"] = "C"
        new["classes"][1].update(isA="C", mixins=["Z"])
        rows = {r["id"]: r for r in compare(old, new)}
        self.assertEqual(rows["B"]["status"], "removed")
        self.assertEqual(rows["C"]["status"], "added")
        self.assertIn("parent C", rows["A"]["after"])
        self.assertNotIn("Y", rows["A"]["after"])
        self.assertIn("Y", rows["A"]["before"])
