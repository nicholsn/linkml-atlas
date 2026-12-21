"""Profile selection, record presentation and behavior on unrelated schemas."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml

from linkml_atlas.model import build
from linkml_atlas.generate import add_inferred
from linkml_atlas.profiles import Profile

ROOT = Path(__file__).resolve().parents[1]

EXAMPLES = ROOT / "examples"


class ProfileTest(unittest.TestCase):
    def test_lokf_defaults_and_disable(self):
        args = EXAMPLES / "lokf.yaml", EXAMPLES / "acme-full.json"
        graph = build(*args)
        self.assertEqual(graph, build(*args, profile="lokf"))
        self.assertEqual(graph["profile"]["trace"]["predicates"], ["dependsOn", "derivedFrom"])
        self.assertEqual(graph["profile"]["inferred"]["relationshipId"], "Concept.relatedTo")
        records = graph["instances"]
        nodes = records["nodes"]
        self.assertEqual(sum(bool(n.get("concept")) for n in nodes), 8)
        self.assertEqual(sum(bool(n.get("external")) for n in nodes), 1)
        self.assertTrue(any(n["label"] == "sql_equality.py" for n in nodes))
        self.assertTrue(any(n.get("detail") == "2026-06-28" for n in nodes))
        generic = build(*args, profile="none")
        self.assertNotIn("profile", generic)
        self.assertNotIn("bundle", generic["instances"])
        self.assertEqual(records["edges"], generic["instances"]["edges"])
        self.assertFalse(any(n.get("concept") or n.get("external") or n.get("detail")
                             for n in generic["instances"]["nodes"]))
        self.assertTrue(any(n.get("unresolved") for n in generic["instances"]["nodes"]))

    def test_opt_in_film_profile(self):
        args = EXAMPLES / "film.yaml", EXAMPLES / "data.yaml"
        plain = build(*args)
        custom = build(*args, profile="film")
        self.assertNotIn("profile", plain)
        self.assertEqual(custom, build(*args, profile=ROOT / "src/linkml_atlas/profiles" / "film.yaml"))
        self.assertEqual(custom["profile"]["focus"], "Movie")
        self.assertEqual(custom["profile"]["layout"], "types")
        self.assertEqual(custom["profile"]["trace"]["flow"], "both")
        self.assertEqual(plain["instances"]["edges"], custom["instances"]["edges"])
        film = next(n for n in custom["instances"]["nodes"] if n["classId"] == "Movie")
        self.assertEqual((film["label"], film["detail"]), ("After Rain", "2025"))

    def test_named_class_comparisons(self):
        self.assertNotIn("comparisons", build(EXAMPLES / "film.yaml", profile="film")["profile"])
        comparisons = [{"label": "Parent and child", "left": "CreativeWork", "right": "Movie"},
                       {"label": "Participants", "left": "Person", "right": "Organization"}]
        with TemporaryDirectory() as folder:
            path = Path(folder) / "pairs.json"
            path.write_text(json.dumps({"comparisons": comparisons}))
            graph = build(EXAMPLES / "film.yaml", profile=path)
        self.assertEqual(graph["profile"], {"comparisons": comparisons})
        self.assertNotIn("initialComparison", graph)
        preset = Profile.model_validate(yaml.safe_load((ROOT / "src/linkml_atlas/profiles/mixs.yaml").read_text()))
        self.assertEqual(preset.display()["comparisons"], [
            {"label": "MIMS vs MIGS bacteria", "left": "Mims", "right": "MigsBa"},
            {"label": "MIGS bacteria vs eukaryote", "left": "MigsBa", "right": "MigsEu"},
            {"label": "MIMS soil vs water", "left": "MimsSoil", "right": "MimsWater"},
        ])

    def test_matrix_presets_and_mixs_checklists(self):
        self.assertNotIn("matrices", build(EXAMPLES / "film.yaml", profile="film")["profile"])
        matrices = [{"label": "People and films", "classes": ["Person", "Movie", "CreativeWork"]},
                    {"label": "Places and events", "classes": ["Place", "Screening"]}]
        with TemporaryDirectory() as folder:
            path = Path(folder) / "matrix.yaml"
            path.write_text(yaml.safe_dump({"matrices": matrices}))
            graph = build(EXAMPLES / "film.yaml", profile=path)
        self.assertEqual(graph["profile"], {"matrices": matrices})
        self.assertNotIn("initialMatrix", graph)

        profile = Profile.model_validate(yaml.safe_load((ROOT / "src/linkml_atlas/profiles/mixs.yaml").read_text()))
        matrix, = profile.display()["matrices"]
        schema = yaml.safe_load((EXAMPLES / "schemas/mixs/mixs.yaml").read_text())
        checklists = [name for name, cls in schema["classes"].items() if cls.get("is_a") == "Checklist"]
        self.assertEqual(matrix["label"], "All 13 MIxS checklists")
        self.assertEqual(len(matrix["classes"]), 13)
        self.assertEqual(matrix["classes"][:3], ["Mims", "MigsBa", "MigsEu"])
        self.assertCountEqual(matrix["classes"], checklists)

    def test_json_profile_with_wrapper(self):
        # A pure collection wrapper has no node or membership edges.
        with TemporaryDirectory() as folder:
            profile = Path(folder) / "settings.json"
            profile.write_text(json.dumps({
                "documents": {"root": "GraphDocument", "slot": "movies"},
                "labels": [{"classes": ["Movie"], "slots": ["name", "released"], "join": " / "}],
            }))
            graph = build(EXAMPLES / "film.yaml", EXAMPLES / "data.yaml", profile)
            self.assertNotIn(folder, json.dumps(graph))
        self.assertEqual(graph["profile"], {"documents": {"label": "Document", "plural": "Documents"}})
        documents = [n["label"] for n in graph["instances"]["nodes"] if n.get("concept")]
        self.assertEqual(documents, ["After Rain / 2025"])

    def test_foreign_schema_with_overlapping_names(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)
            schema, data, profile = [path / f"{name}.yaml" for name in ("schema", "data", "profile")]
            schema.write_text(yaml.safe_dump({
                "name": "papers", "id": "https://example.org/papers",
                "prefixes": {"p": "https://example.org/papers/", "linkml": "https://w3id.org/linkml/"},
                "default_prefix": "p", "default_range": "string", "imports": ["linkml:types"],
                "classes": {
                    "KnowledgeBundle": {"tree_root": True, "attributes": {
                        "collection": {}, "base": {},
                        "concepts": {"range": "Paper", "multivalued": True, "inlined_as_list": True}}},
                    "Paper": {"attributes": {
                        "id": {"identifier": True}, "heading": {},
                        "cites": {"range": "Paper", "multivalued": True},
                        "event": {"range": "Generation", "inlined": True}}},
                    "Generation": {"attributes": {"by": {}, "at": {}}},
                },
            }))
            data.write_text(yaml.safe_dump({
                "collection": "Library", "base": "https://local.example/",
                "concepts": [{"id": "A", "heading": "On diagrams",
                              "cites": ["urn:example:remote", "https://local.example/unknown"],
                              "event": {"by": "Ann", "at": "2026-12-01T15:00:00Z"}}],
            }))
            plain = build(schema, data)
            self.assertNotIn("profile", plain)
            self.assertEqual(len(plain["warnings"]), 2)
            self.assertTrue(any(n["label"] == "Generation" for n in plain["instances"]["nodes"]))
            profile.write_text(yaml.safe_dump({
                "documents": {"root": "KnowledgeBundle", "slot": "concepts",
                              "titleSlot": "collection", "baseSlot": "base",
                              "label": "Paper", "plural": "Papers", "externalSchemes": ["https", "urn"]},
                "labels": [{"classes": ["Paper"], "slots": ["heading"]},
                           {"classes": ["Generation"], "slots": ["at"], "format": "date"}],
            }))
            graph = build(schema, data, profile)
            self.assertEqual(graph["instances"]["bundle"], "Library")
            nodes = {n["id"]: n for n in graph["instances"]["nodes"]}
            self.assertEqual(nodes["A"]["label"], "On diagrams")
            self.assertTrue(nodes["A"]["concept"])
            self.assertTrue(nodes["urn:example:remote"]["external"])
            self.assertTrue(nodes["https://local.example/unknown"]["unresolved"])
            self.assertEqual(len(graph["warnings"]), 1)
            self.assertTrue(any(n["label"] == "2026-12-01" for n in nodes.values()))

    def test_invalid_profile(self):
        with self.assertRaisesRegex(ValueError, "expects"):
            build(EXAMPLES / "film.yaml", profile="lokf")
        with TemporaryDirectory() as folder:
            path = Path(folder) / "settings.yaml"
            for spec, message in [
                ({"layout": "circle"}, "layout"),
                ({"unknown": "field"}, "unknown"),
                ({"focus": "NoSuchClass"}, "focus"),
                ({"comparisons": [{"label": "Pair", "left": "Movie", "right": "Movie"}]}, "distinct"),
                ({"comparisons": [{"label": "Pair", "left": "Movie", "right": "Absent"}]}, "Absent"),
                ({"comparisons": [{"left": "Movie", "right": "Person"}]}, "label"),
                ({"matrices": [{"label": "Set", "classes": ["Movie"]}]}, "classes"),
                ({"matrices": [{"label": "Set", "classes": ["Person", "Movie", "Person"]}]}, "distinct"),
                ({"matrices": [{"label": "Set", "classes": ["Movie", "Absent"]}]}, "Absent"),
                ({"matrices": [{"classes": ["Person", "Movie"]}]}, "label"),
                ({"trace": {"label": "Walk", "predicates": [], "hops": 0}}, "predicates"),
                ({"documents": {"root": "GraphDocument", "slot": "unknown"}}, "documents.slot"),
                ({"communities": {"ignore": "one"}}, "communities.ignore"),
                ({"labels": [{"slots": ["name"], "format": "execute"}]}, "format"),
                ({"labels": [{"classes": ["Movie"], "slots": ["name", "year"], "join": " "}]}, "year"),
            ]:
                with self.subTest(spec=spec), self.assertRaisesRegex(ValueError, message):
                    path.write_text(yaml.safe_dump(spec))
                    build(EXAMPLES / "film.yaml", profile=path)

    def test_extra_links_without_document_layer(self):
        with TemporaryDirectory() as folder:
            spec = Path(folder) / "profile.yaml"
            spec.write_text("inferred: {label: viewed, relationshipId: Person.viewed}")
            graph = build(EXAMPLES / "film.yaml", EXAMPLES / "data.yaml", spec)
            links = Path(folder) / "links.json"
            event = {"source":"person:mara", "target":"movie:after-rain", "origin":"activity"}
            links.write_text(json.dumps([event]))
            add_inferred(graph, links)
            edge, = graph["instances"]["inferred"]
            self.assertEqual(edge["label"], "viewed")
            self.assertEqual(edge["relationshipId"], "Person.viewed")
            self.assertEqual(edge["evidence"], {"origin":"activity"})
            links.write_text(json.dumps([event, event]))
            with self.assertRaisesRegex(ValueError, "Duplicate viewed"):
                add_inferred(graph, links)


if __name__ == "__main__":
    unittest.main()
