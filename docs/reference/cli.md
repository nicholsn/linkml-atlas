# Command-line options

The standalone Atlas generator creates a self-contained viewer and an optional JSON file. It runs separately from the LinkML command suite.

## Usage

Install with `pip install linkml-atlas` in an [active virtual environment](../how-to/generate.md#set-up-atlas). Run `gen-atlas` from any directory. The module command `python -m linkml_atlas` accepts the same arguments.

```text
gen-atlas SCHEMA [options] -o OUTPUT.html
gen-atlas --demo [options] -o OUTPUT.html
gen-atlas --acme [options] -o OUTPUT.html
```

## Inputs and outputs

Choose exactly one source. The output path is required. Paths are relative to the working directory unless absolute.

| Argument | Meaning |
| --- | --- |
| `SCHEMA` | Main LinkML YAML schema. Each import resolves from its importing schema. Use this source for your own inputs. |
| `--demo` | Bundled Film and LOKF datasets with records and previous releases. Launch options apply to Film, initially focused on Movie. |
| `--acme` | Bundled LOKF dataset, including the previous release. Opens Instances at Weekly Active Users, with Metric as the schema focus. |
| `--data FILE` | One YAML or JSON record document. Requires a single `tree_root` class. See [input formats](inputs.md). |
| `--compare FILE` | Previous schema for **Versions**. The positional schema is current. Different schema IDs trigger a warning. The baseline loads without a profile. |
| `--profile NAME_OR_PATH` | A [bundled name or YAML or JSON file](profiles.md). Omit for selection by schema ID. `none` disables automatic selection. |
| `--inferred-links FILE` | [JSON array of additional links](profiles.md#inferred-links). Requires local endpoint records and a profile with `inferred`. |
| `-o FILE`, `--output FILE` | Destination HTML. Includes the viewer, normalized graph, supplied records and any baseline. |
| `--ir FILE` | Also write a JSON array of normalized graphs, one per dataset. Fields remain explicit even when the HTML stores repeated fields once. Use a separate filename. |
| `--schema-license FILE` | Embed a UTF-8 license or credit notice in the HTML. This notice travels with exported HTML, including excerpts. |
| `-h`, `--help` | Print usage and exit. |

Both bundled sources supply their own data, baseline and focus. They exclude `SCHEMA`, `--data`, `--compare`, `--focus`, `--focus-record` and `--inferred-links`. Only `--demo` forbids `--profile`. The Acme snapshot includes optional inferred links when the active profile defines them.

The generator creates missing destination directories and overwrites existing output files. It prints class, relationship and authored record link counts for each dataset. Warnings go to standard error. Initial filters affect what opens on screen. For a smaller deliverable, use [subgraph export](../how-to/redact.md).

## Starting view

| Option | Effect and default |
| --- | --- |
| `--focus CLASS` | Exact current class ID. Overrides profile focus. Schema opens at one hop if focused, otherwise as an overview. |
| `--focus-record ID` | Opens Instances at an exact node ID. With `--focus`, the class is available when switching back to Schema. Adding data alone leaves Schema first. |
| `--all-records` | Opens all instance nodes. Requires record data. Excludes explicit focus options, `--start-alone` and preset traversal. |
| `--start-alone` | Opens just the focus node for branch expansion. Requires a class or record focus. Excludes preset traversal. |
| `--layout NAME` | One of `auto`, `right`, `down`, `fcose`, `cose`, `radial`, `types`, `communities`. Overrides the profile. Default is `right` for Schema and `auto` for Instances. Schema maps `auto` to `right`. |

## Traversal

A preset traversal requires a focus. It applies the same relationship selection and direction at every hop. An explicit focus, a profile focus or a bundled starting point can supply the anchor.

| Option | Values |
| --- | --- |
| `--follow LABEL` | Exact displayed relationship label in the initial layer. Repeat the option for alternatives. Omit for all labels. Quote labels containing spaces, such as `"is a"`. |
| `--flow DIRECTION` | `outgoing` follows arrows, `incoming` reverses them, `both` is the default. |
| `--hops COUNT` | `1` through `10`, or `reachable` for all nodes reachable along matching paths. Default `1`. |

A repeated label is counted once. An unknown label is an error. Instance labels come from authored record links. The viewer can enable inferred links after launch.

## Class comparison and matrix

These options open a panel over Schema. Use the positional schema **before** `--matrix`, which consumes consecutive class IDs. Use distinct IDs from the current schema.

| Option | Effect |
| --- | --- |
| `--compare-classes LEFT RIGHT` | Two classes side by side. |
| `--matrix CLASS CLASS …` | At least two classes in the supplied column order before clustering. |
| `--cluster AXES` | `rows` groups fields, `columns` groups classes, `both` groups both axes. Requires `--matrix`. |
| `--cluster-metric METRIC` | `presence` matches shared fields and is the default. `status` also requires matching field status. Requires clustering or a cut. |
| `--cut-rows PERCENT` | A finite value from 0 to 100, inclusive. Enables row clustering and groups similar fields. |
| `--cut-columns PERCENT` | Same range as the row cut. Enables column clustering and groups similar classes. |

Choose either a pair or a matrix. Neither can open with `--focus-record`, `--all-records` or `--acme`. The graph underneath keeps its configured focus, falling back to the first requested class. Both cuts require `--matrix`. If `--cluster` is explicit, it must include every axis with a cut.

See [working generation commands](../how-to/generate.md#open-a-specific-pair) and [links that open existing viewers](links.md).

## Python API

Import `AtlasGenerator` from `linkml_atlas` and pass the schema path to its constructor. The [Python example](../how-to/generate.md#generate-from-a-python-script) uses the same Film files as the command-line examples.

```python
AtlasGenerator(schema).generate(
    output, data=None, profile=None, focus=None, previous=None,
    ir=None, schema_license=None,
)
```

`output` is the destination HTML path. All other arguments to `generate` are optional and keyword-only. `previous` corresponds to `--compare` and `schema_license` corresponds to `--schema-license`. The remaining names match their command-line options. Paths accept strings or `pathlib.Path` objects.

The method reports model warnings through Python’s `warnings` module and returns the output path as a `pathlib.Path`. For traversal presets or an initial matrix, use `gen-atlas`.

## LOKF importer

Install the optional Markdown importer with `pip install 'linkml-atlas[lokf]'`. Use `gen-atlas-lokf` or `python -m linkml_atlas.import_lokf`. Both `gen-atlas --demo` and `gen-atlas --acme` work with the base installation. See [Load a LOKF directory](../how-to/lokf.md).

```text
gen-atlas-lokf BUNDLE -o RECORDS.json [--links LINKS.json]
```

| Argument | Meaning |
| --- | --- |
| `BUNDLE` | Directory containing `index.md` and typed concept documents. Empty concept sets and duplicate IRIs are errors. |
| `-o FILE`, `--output FILE` | Required JSON bundle with metadata and concepts. Pass this file to `--data`. |
| `--links FILE` | Optional, distinct JSON file with additional local `relatedTo` links. Pass it to `--inferred-links`. |
