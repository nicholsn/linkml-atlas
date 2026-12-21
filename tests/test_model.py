"""End-to-end schema and instance projections using real SchemaView inputs."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from linkml_atlas.model import build

EXAMPLES = ROOT / "examples"


def by_id(items):
    return {item["id"]: item for item in items}


def fields(item):
    return {a["name"]: a for a in item["attributes"]}


class FilmTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.graph = build(EXAMPLES / "film.yaml", EXAMPLES / "data.yaml")
        cls.classes = by_id(cls.graph["classes"])
        cls.rels = by_id(cls.graph["relationships"])
        cls.nodes = by_id(cls.graph["instances"]["nodes"])
        cls.edges = cls.graph["instances"]["edges"]

    def test_import_mixin_identifier_and_refinement(self):
        prior = build(EXAMPLES / "previous.yaml")
        self.assertEqual(prior["instances"], {"nodes": [], "edges": []})
        self.assertEqual(self.classes["Entity"]["mixins"], ["Named"])
        self.assertTrue(self.classes["Named"]["mixin"])
        movie = fields(self.classes["Movie"])
        self.assertEqual(movie["name"]["declaredOn"], "Named")
        self.assertTrue(movie["id"]["identifier"])
        self.assertEqual(movie["id"]["declaredOn"], "Entity")
        self.assertTrue(movie["released"]["declared"])
        self.assertEqual(movie["released"]["cardinality"], "1")
        prev = fields(by_id(prior["classes"])["Movie"])["released"]
        self.assertFalse(prev["declared"])
        self.assertEqual(prev["cardinality"], "0..1")
        self.assertEqual(self.rels["Person.works_for"]["cardinality"], "1")

    def test_parallel_edges_and_inline_predicate(self):
        roles = [e for e in self.edges if e["source"] == "person:mara"
                 and e["target"] == "movie:after-rain"]
        self.assertEqual({e["properties"]["role"] for e in roles}, {"Narrator", "The Cartographer"})
        self.assertEqual(len(by_id(roles)), 2)
        self.assertEqual(self.rels["LocationUse"]["ownerSlot"], "locations")
        loc, = [e for e in self.edges if e["relationshipId"] == "LocationUse"]
        self.assertEqual((loc["source"], loc["label"], loc["target"]),
                         ("movie:after-rain", "filmed_in", "place:portland"))
        self.assertEqual(loc["properties"], {"note": "Riverfront scenes"})
        self.assertEqual(loc["predicate"], "filmed_in")

    def test_credit_keys_follow_roles_after_reordering(self):
        def credits(graph):
            return {e["properties"]["role"]: graph["linkKeys"]["edges"][e["id"]]
                    for e in graph["instances"]["edges"] if e["relationshipId"] == "ActedIn"}

        original = credits(self.graph)
        self.assertEqual(len(set(original.values())), 3)
        data = yaml.safe_load((EXAMPLES / "data.yaml").read_text())
        data["people"].reverse()
        data["credits"].insert(0, data["credits"].pop())
        with TemporaryDirectory() as folder:
            path = Path(folder) / "reordered.yaml"
            path.write_text(yaml.safe_dump(data))
            self.assertEqual(credits(build(EXAMPLES / "film.yaml", path)), original)
            data["credits"][0]["billing_order"] += 1
            path.write_text(yaml.safe_dump(data))
            changed = credits(build(EXAMPLES / "film.yaml", path))
            self.assertNotEqual(changed.pop("The Musician"), original.pop("The Musician"))
            self.assertEqual(changed, original)

    def test_screening_is_a_node_and_all_roles_survive(self):
        self.assertNotIn("Screening", self.rels)
        self.assertEqual(self.nodes["screening:premiere"]["properties"]["screening_date"], "2025-10-02")
        self.assertEqual({(e["role"], e["target"]) for e in self.edges
                          if e["source"] == "screening:premiere"},
                         {("SUBJECT", "movie:after-rain"), ("OBJECT", "place:portland"),
                          ("OTHER_ROLE", "org:atlas")})
        self.assertEqual(self.graph["warnings"], [])
        self.assertEqual(len(by_id(self.edges)), len(self.edges))
        for e in self.edges:
            self.assertIn(e["relationshipId"], self.rels)
            self.assertIn(e["source"], self.nodes)
            self.assertIn(e["target"], self.nodes)
        json.dumps(self.graph, allow_nan=False)


class ModelTest(unittest.TestCase):
    def test_acme_dataset_has_a_typed_edge_and_a_direct_inverse(self):
        graph = build(EXAMPLES / "lokf.yaml", EXAMPLES / "lokf-data.yaml")
        self.assertEqual(graph["warnings"], [])
        nodes = by_id(graph["instances"]["nodes"])
        edges = graph["instances"]["edges"]
        part, = [e for e in edges if e["relationshipId"] == "Relation"]
        self.assertEqual((part["predicate"], part["properties"]["relation_label"]),
                         ("hasPart", "User event table"))
        dataset, table = nodes[part["source"]], nodes[part["target"]]
        self.assertEqual((dataset["classId"], dataset["label"]), ("Dataset", "Events"))
        self.assertEqual((table["classId"], table["label"]), ("Table", "User Events"))
        self.assertTrue(any(e["relationshipId"] == "Concept.isPartOf"
                            and e["source"] == table["id"] and e["target"] == dataset["id"]
                            for e in edges))
        self.assertEqual({nodes[e["target"]]["label"] for e in edges
                          if e["source"] == table["id"] and e["relationshipId"] == "Dataset.fields"},
                         {"event_id", "occurred_at"})

    def test_lokf_type_hierarchy_and_owned_statement(self):
        graph = build(EXAMPLES / "lokf.yaml")
        cls, rels = by_id(graph["classes"]), by_id(graph["relationships"])
        self.assertEqual(cls["Table"]["isA"], "Dataset")
        self.assertEqual(cls["Dataset"]["isA"], "Concept")
        self.assertIn("Concept", cls["Person"]["mixins"])
        self.assertEqual(rels["Dataset.fields"]["target"], "Field")
        self.assertEqual(rels["KnowledgeBundle.concepts"]["target"], "Concept")
        relation = rels["Relation"]
        self.assertEqual((relation["source"], relation["target"]), ("Concept", "Concept"))
        self.assertEqual((relation["ownerSlot"], relation["objectSlot"], relation["predicateSlot"]),
                         ("relations", "target", "predicate"))
        self.assertEqual([s["name"] for s in relation["properties"]], ["relation_label"])
        for rel in rels.values():
            self.assertIn(rel["source"], cls)
            self.assertIn(rel["target"], cls)

    def project(self, classes, data=None):
        with TemporaryDirectory() as folder:
            schema = Path(folder) / "case.yaml"
            schema.write_text(yaml.safe_dump({
                "id": "https://example.org/test", "name": "Test",
                "prefixes": {"t": "https://example.org/test/", "linkml": "https://w3id.org/linkml/"},
                "default_prefix": "t", "default_range": "string",
                "imports": ["linkml:types"], "classes": classes,
            }))
            if data is None:
                return build(schema)
            document = Path(folder) / "example.yaml"
            document.write_text(yaml.safe_dump(data))
            return build(schema, document)

    def test_required_includes_positive_cardinality_bounds(self):
        graph = self.project({"Sample": {"attributes": {
            "id": {"identifier": True},
            "name": {"required": True},
            "tags": {"multivalued": True, "minimum_cardinality": 1},
            "pair": {"multivalued": True, "exact_cardinality": 2},
            "notes": {"minimum_cardinality": 0},
            "unused": {"exact_cardinality": 0},
        }}})
        slots = graph["classes"][0]["attributes"]
        self.assertEqual({s["name"]: (s["cardinality"], s["required"]) for s in slots}, {
            "id": ("1", True), "name": ("1", True), "tags": ("1..*", True),
            "pair": ("2", True), "notes": ("0..1", False), "unused": ("0", False),
        })

    def test_keyed_polymorphic_records_inherited_reference_and_unresolved_id(self):
        graph = self.project({
            "Collection": {"tree_root": True, "attributes": {
                "items": {"range": "Work", "multivalued": True, "inlined": True}}},
            "Work": {"attributes": {"id": {"identifier": True}, "type": {"designates_type": True},
                                     "cites": {"range": "Work", "multivalued": True}}},
            "Paper": {"is_a": "Work"},
        }, {"items": {"a": {"type": "t:Paper", "cites": ["b", "unseen"]}, "b": {}}})
        nodes = by_id(graph["instances"]["nodes"])
        self.assertEqual(nodes["a"]["classId"], "Paper")
        self.assertEqual({(e["relationshipId"], e["target"]) for e in graph["instances"]["edges"]},
                         {("Work.cites", "b"), ("Work.cites", "unseen")})
        self.assertTrue(nodes["unseen"]["unresolved"])
        self.assertIn("unseen", graph["warnings"][0])

    def test_nested_node_and_slot_keys_follow_owner_and_child(self):
        classes = {
            "Collection": {"tree_root": True, "attributes": {
                "items": {"range": "Work", "multivalued": True, "inlined_as_list": True}}},
            "Work": {"attributes": {"id": {"identifier": True}, "notes": {
                "range": "Note", "multivalued": True, "inlined_as_list": True}}},
            "Note": {"attributes": {"text": {}, "tags": {"multivalued": True}}},
        }

        def reordered(order):
            items = [{"id": owner, "notes": [{"text": text, "tags": list(order)} for text in order]}
                     for owner in order]
            graph = self.project(classes, {"items": items})
            nodes, keys = by_id(graph["instances"]["nodes"]), graph["linkKeys"]
            return {(e["source"], nodes[e["target"]]["properties"]["text"]):
                    (keys["nodes"][e["target"]], keys["edges"][e["id"]])
                    for e in graph["instances"]["edges"]}

        original = reordered("ab")
        self.assertEqual(original, reordered("ba"))
        self.assertEqual(len({node for node, _ in original.values()}), 4)
        self.assertEqual(len({edge for _, edge in original.values()}), 4)

    def test_identified_and_indistinguishable_relationships(self):
        classes = {
            "Item": {"tree_root": True, "attributes": {
                "id": {"identifier": True}, "links": {"range": "Link", "multivalued": True,
                                                       "inlined_as_list": True}}},
            "Link": {"represents_relationship": True, "attributes": {
                "id": {"identifier": True}, "target": {"range": "Item", "relational_role": "OBJECT"},
                "weight": {"range": "integer"}}},
        }
        for weight in (1, 2):
            graph = self.project(classes, {"id": "x", "links": [
                {"id": "named", "target": "x", "weight": weight}, {"target": "x"}, {"target": "x"}]})
            keys = graph["linkKeys"]
            self.assertEqual(by_id(graph["instances"]["edges"])["named"]["properties"]["weight"], weight)
            self.assertNotIn("x", keys["nodes"])
            self.assertNotIn("named", keys["edges"])
            # The viewer must be able to detect ambiguity instead of picking by order.
            self.assertEqual(len(keys["edges"]), 2)
            self.assertEqual(len(set(keys["edges"].values())), 1)

    def test_ambiguous_inline_source_and_scalar_object_stay_explicit(self):
        graph = self.project({
            "Person": {"attributes": {"home": {"range": "Visit"}, "work": {"range": "Visit"}}},
            "Visit": {"represents_relationship": True, "attributes": {
                "location": {"range": "Place", "relational_role": "OBJECT"}}},
            "Place": {},
            "Claim": {"represents_relationship": True, "attributes": {
                "agent": {"range": "Person", "relational_role": "SUBJECT"},
                "term": {"range": "string", "relational_role": "OBJECT"}}},
        })
        rels = by_id(graph["relationships"])
        self.assertEqual(set(rels), {"Person.home", "Person.work", "Visit.location", "Claim.agent"})
        self.assertTrue(all(e["kind"] == "slot" for e in rels.values()))

    def test_rdf_statement_inline_pattern_and_self_reference(self):
        graph = self.project({
            "Concept": {"tree_root": True, "attributes": {
                "id": {"identifier": True}, "relations": {"range": "Relation",
                                                            "multivalued": True, "inlined_as_list": True}}},
            "Relation": {"class_uri": "rdf:Statement", "attributes": {
                "target": {"range": "Concept", "slot_uri": "rdf:object"},
                "predicate": {"slot_uri": "rdf:predicate"},
                "weight": {"range": "integer"}}},
        }, {"id": "x", "relations": [{"target": "x", "predicate": "sameAs", "weight": 0}]})
        edge, = graph["instances"]["edges"]
        self.assertEqual((edge["source"], edge["target"], edge["predicate"]), ("x", "x", "sameAs"))
        self.assertEqual(edge["properties"], {"weight": 0})

    def test_inherited_binary_endpoints_survive_third_participant(self):
        graph = self.project({
            "Document": {"tree_root": True, "attributes": {
                "people": {"range": "Person", "multivalued": True, "inlined_as_list": True},
                "cases": {"range": "Case", "multivalued": True, "inlined_as_list": True}}},
            "Person": {"attributes": {"id": {"identifier": True}}},
            "Pair": {"represents_relationship": True, "attributes": {
                "sender": {"range": "Person", "relational_role": "SUBJECT"},
                "receiver": {"range": "Person", "relational_role": "OBJECT"}}},
            "Case": {"is_a": "Pair", "attributes": {
                "witness": {"range": "Person", "relational_role": "OTHER_ROLE"}}},
        }, {"people": [{"id": "a"}, {"id": "b"}, {"id": "c"}],
            "cases": [{"sender": "a", "receiver": "b", "witness": "c"}]})
        self.assertEqual({e["relationshipId"] for e in graph["instances"]["edges"]},
                         {"Case.sender", "Case.receiver", "Case.witness"})


if __name__ == "__main__":
    unittest.main()
