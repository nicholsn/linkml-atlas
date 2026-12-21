"""Package a local LOKF bundle as a LinkML KnowledgeBundle for Atlas.

Reading Markdown bundles requires the optional LOKF extra. The generated
JSON and bundled Acme example work with the core Atlas installation.
"""

import argparse
import json
from pathlib import Path


def read_bundle(source: Path):
    from lokf import load_bundle

    bundle = load_bundle(source)
    if not bundle.concepts:
        raise ValueError(f"No typed concept documents in {source}")
    if bundle.duplicate_iris():
        raise ValueError(f"Duplicate concept IRIs: {bundle.duplicate_iris()}")
    return bundle


def _evidence(bundle, concept):
    """Where an inferred link came from, keyed by the target concept's IRI."""
    from lokf.paths import concept_target
    from lokf.propose import extract_links

    result = {}
    for link in extract_links(concept, bundle):
        if link.target:
            result[bundle.iri(link.target)] = {
                "origin": "prose", "href": link.target_raw, "text": link.text,
            }
    data = concept.data
    fields = [(key, data.get(key)) for key in ("resource", "computation")]
    for role in ("executor", "attester"):
        if isinstance(data.get(role), dict):
            fields.append((role + ".resource", data[role].get("resource")))
    for i, entry in enumerate(concept.reference_values("sources")):
        if isinstance(entry, dict):
            fields.append((f"sources[{i}].resource", entry.get("resource")))
    for field, href in fields:
        target = concept_target(bundle, concept, href)
        if target:
            result.setdefault(bundle.iri(target), {
                "origin": "resource", "href": href, "field": field,
            })
    return result


def inferred_links(bundle):
    """Keep only additional local relatedTo pairs from LOKF's own projection."""
    links = []
    concepts = bundle.by_iri()
    for source, concept in concepts.items():
        authored = list(concept.reference_values("relatedTo"))
        authored += [r.get("target") for r in concept.reference_values("relations")
                     if isinstance(r, dict) and r.get("predicate") == "relatedTo"]
        known = {bundle.iri(c) for ref in authored
                 if isinstance(ref, str) and (c := bundle.get(ref))}
        projected = bundle.projected_doc(concept).get("relatedTo", [])
        targets = set(projected if isinstance(projected, list) else [projected])
        evidence = _evidence(bundle, concept)
        for target in sorted((targets & concepts.keys()) - known):
            links.append({
                "source": source, "target": target, "document": concept.concept_id + ".md",
                **evidence.get(target, {"origin": "inferred"}),
            })
    return links


def save(path, data):
    payload = json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(payload + "\n", encoding="utf-8")


def main(*, prog=None):
    parser = argparse.ArgumentParser(prog=prog, description=__doc__)
    parser.add_argument("bundle", type=Path, help="Directory containing index.md and the concepts")
    parser.add_argument("-o", "--output", required=True, type=Path)
    parser.add_argument("--links", type=Path, help="Separate JSON of additional local relatedTo links")
    args = parser.parse_args()
    if args.links and args.links.resolve() == args.output.resolve():
        parser.error("--links and --output need different files")
    try:
        bundle = read_bundle(args.bundle)
    except ModuleNotFoundError as exc:
        if exc.name != "lokf":
            raise
        parser.error("Install the LOKF extra with python -m pip install 'linkml-atlas[lokf]' "
                     "or, from the Atlas checkout, python -m pip install '.[lokf]'.")
    # Let the official parser handle YAML cardinalities, dates and Markdown.
    # docs() supplies missing IDs and keeps authored relations intact.
    save(args.output, {**bundle.meta, "concepts": bundle.docs()})
    print(f"{len(bundle.concepts)} concepts written to {args.output}")
    if args.links:
        links = inferred_links(bundle)
        save(args.links, links)
        print(f"{len(links)} inferred links written to {args.links}")


if __name__ == "__main__":
    main(prog="python -m linkml_atlas.import_lokf")
