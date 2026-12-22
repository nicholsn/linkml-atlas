# Load a LOKF directory

Turn a Linked Open Knowledge Format (LOKF) bundle of Markdown documents into an interactive viewer. Keep authored links and inferred references separate so a reviewer can inspect the evidence for each.

## Use the included Acme snapshot

The [base Atlas installation](generate.md#set-up-atlas) includes [Acme data](../../examples/acme-full.json) for both `--demo` and `--acme`. You can use these snapshots without installing LOKF. The following command opens Weekly Active Users and follows two outgoing relationships for up to three hops.

```bash
gen-atlas --acme --flow outgoing \
  --follow dependsOn --follow derivedFrom --hops 3 -o build/dependencies.html
```

You can also [open the same dependency view](https://www.nolan-nichols.com/linkml-atlas/dependencies.html). To start with the metric alone, replace the traversal options with `--start-alone`.

## Read a local Markdown bundle

Install Atlas with the optional `lokf` extra in your [active virtual environment](generate.md#set-up-atlas). This adds the LOKF 0.12.0 parser.

```bash
pip install 'linkml-atlas[lokf] @ https://github.com/nicholsn/linkml-atlas/releases/download/v0.1.0/linkml_atlas-0.1.0-py3-none-any.whl'
gen-atlas-lokf --help
```

For an editable installation from an Atlas checkout, use `python -m pip install -e '.[lokf]'` at the repository root.

To try the Acme import, get the original Markdown files from [LOKF v0.12.0](https://github.com/nicholsn/lokf/tree/v0.12.0). If you already have that release, set `LOKF` to its directory and skip the clone.

```bash
LOKF=../lokf-0.12.0
git clone --branch v0.12.0 --depth 1 https://github.com/nicholsn/lokf.git "$LOKF"
```

Point the importer at the bundle directory containing `index.md` and the typed concept documents. The importer uses LOKF's parser and reads the documents without executing computations or attesters.

```bash
gen-atlas-lokf "$LOKF/examples/acme-knowledge" \
  -o build/bundle.json --links build/links.json
```

For Acme, expect eight concepts and ten inferred links. If the importer reports no concepts, check that you selected the bundle root. Resolve duplicate concept IRIs before retrying.

## Generate the viewer

```bash
gen-atlas "$LOKF/lokf.yaml" --data build/bundle.json \
  --inferred-links build/links.json --focus Metric \
  --focus-record https://acme.example/knowledge/metrics/weekly-active-users \
  -o build/bundle.html
```

For your own bundle, replace the directory in the import command and choose an `id` from `concepts` in `build/bundle.json`. Omit both focus arguments to start with a schema overview. If you only need authored relationships, omit both `--links` and `--inferred-links`.

Open the generated file and select **Concepts** to follow document links. Choose **All records** for fields, evidence and other records. Enable **Inferred links** and select a dashed purple arrow to inspect its source. The Acme projection includes 43 authored record links, plus ten optional inferred links.

## Check the import before sharing

The [LOKF profile](../../src/linkml_atlas/profiles/lokf.yaml) activates by schema ID. If you use a different schema ID or extensions, [adapt the profile](profiles.md) and check the [link file format](../reference/profiles.md#inferred-links). Relative identifiers may need normalization. Investigate unresolved references in the generator output.

The full viewer includes document bodies and can contain code and evidence. [Review the shareable excerpt](redact.md) before distributing it.
