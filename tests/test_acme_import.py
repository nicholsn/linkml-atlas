"""Check the full Acme snapshot separately from the five-node teaching example."""

import json
from pathlib import Path
import sys
import tempfile
import unittest

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
sys.path.insert(0, str(EXAMPLES.parent))
from generate import dataset, add_inferred


class AcmeSnapshot(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bundle = json.loads((EXAMPLES / "acme-full.json").read_text(encoding="utf-8"))
        cls.docs = {doc["type"]: doc for doc in cls.bundle["concepts"]}

    def test_bundle_and_concepts(self):
        self.assertEqual(self.bundle["title"], "Acme Knowledge Bundle")
        self.assertEqual(self.bundle["publisher"]["name"], "Acme Corp")
        self.assertEqual(self.bundle["license"], "https://creativecommons.org/licenses/by/4.0/")
        self.assertEqual(len(self.bundle["concepts"]), 8)
        self.assertEqual(set(self.docs), {
            "AttestedComputation", "Dataset", "GlossaryTerm", "Metric",
            "Playbook", "Reference", "Service", "Table",
        })
        self.assertTrue(all(doc["body"].strip() for doc in self.docs.values()))
        ids = {doc["id"] for doc in self.docs.values()}
        self.assertEqual(len(ids), 8)
        self.assertTrue(all(iri.startswith(self.bundle["base_iri"]) for iri in ids))

    def test_authored_links_and_record_values(self):
        metric, table = self.docs["Metric"], self.docs["Table"]
        computation, term = self.docs["AttestedComputation"], self.docs["GlossaryTerm"]
        self.assertEqual(metric["measures"], [term["id"]])
        self.assertEqual(metric["dependsOn"], [term["id"], computation["id"]])
        self.assertEqual(metric["derivedFrom"], [table["id"]])
        self.assertEqual(self.docs["Dataset"]["hasPart"], [table["id"]])
        self.assertNotIn("relations", self.docs["Dataset"])
        self.assertEqual(table["isPartOf"], [self.docs["Dataset"]["id"]])
        self.assertEqual([f["name"] for f in table["fields"]],
                         ["event_id", "user_id", "event_name", "occurred_at"])
        self.assertEqual([v["by"] for v in metric["verified"]],
                         ["human:kliu@acme", "process:metrics-nightly"])
        self.assertEqual(metric["sources"][0]["resource"], term["definedBy"][0])
        self.assertEqual(metric["sources"][1]["usage_count"], 3200)
        self.assertEqual(computation["executor"]["resource"], "/references/skills/run-on-bq.md")
        self.assertIn("SELECT COUNT(DISTINCT user_id)", computation["body"])

    def test_inferred_links_stay_separate_and_local(self):
        links = json.loads((EXAMPLES / "acme-links.json").read_text(encoding="utf-8"))
        local = {doc["id"]: doc for doc in self.docs.values()}
        pairs = {(link["source"], link["target"]) for link in links}
        self.assertEqual(len(pairs), len(links))
        self.assertEqual(len(links), 10)
        self.assertEqual(sum(link["origin"] == "prose" for link in links), 9)
        for link in links:
            source = local[link["source"]]
            self.assertIn(link["target"], local)
            self.assertNotIn(link["target"], source.get("relatedTo", []))
            self.assertTrue(link["document"].endswith(".md"))
            if link["origin"] == "prose":
                self.assertIn(link["href"], source["body"])
        resource, = [link for link in links if link["origin"] == "resource"]
        self.assertEqual(resource["field"], "executor.resource")
        self.assertEqual(resource["source"], self.docs["AttestedComputation"]["id"])
        self.assertEqual(resource["target"], self.docs["Reference"]["id"])
        self.assertEqual(resource["href"], self.docs["AttestedComputation"]["executor"]["resource"])
        self.assertEqual(self.docs["AttestedComputation"]["relatedTo"], [self.docs["Metric"]["id"]])

    def test_projection_preserves_documents_evidence_and_external_iris(self):
        graph = dataset(EXAMPLES/"lokf.yaml", EXAMPLES/"acme-full.json", links=EXAMPLES/"acme-links.json")
        self.assertEqual(graph["warnings"], [])
        instances = graph["instances"]
        self.assertEqual([len(instances[k]) for k in ("nodes", "edges", "inferred")], [32, 43, 10])
        nodes = instances["nodes"]
        documents = {n["id"]: n["properties"]["body"] for n in nodes if n.get("concept")}
        self.assertEqual(documents, {doc["id"]: doc["body"] for doc in self.docs.values()})
        external, = [n for n in nodes if n.get("external")]
        self.assertEqual(external["id"], self.docs["GlossaryTerm"]["definedBy"][0])
        sources = {n["id"] for n in nodes if n["properties"].get("resource") == external["id"]}
        self.assertEqual(len(sources), 2)
        self.assertNotIn(external["id"], sources)
        self.assertEqual(len(set(n["id"] for n in nodes)), 32)
        self.assertEqual(len({e["id"] for e in instances["edges"] + instances["inferred"]}), 53)

    def test_missing_local_reference_is_still_a_warning(self):
        data = json.loads(json.dumps(self.bundle))
        missing = data["base_iri"] + "missing"
        data["concepts"][0]["relatedTo"] = [missing]
        with tempfile.TemporaryDirectory() as temp:
            file = Path(temp)/'bundle.json'
            file.write_text(json.dumps(data))
            graph = dataset(EXAMPLES/"lokf.yaml", file)
            self.assertEqual(len(graph["warnings"]), 1)
            self.assertIn(missing, graph["warnings"][0])
            self.assertEqual([n["id"] for n in graph["instances"]["nodes"] if n.get("unresolved")], [missing])
            file.write_text(json.dumps([{"source": data["concepts"][0]["id"], "target": missing}]))
            with self.assertRaisesRegex(ValueError, "Unknown concept"):
                add_inferred(graph, file)
