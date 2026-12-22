# LinkML Atlas

LinkML Atlas generates self-contained, interactive HTML for LinkML schemas and instance data. Explore class hierarchies and relationships, inspect attributes and constraints, and trace instance lineage a branch at a time. The viewer uses VOWL-inspired SVG with ELK and Cytoscape.js layouts and runs offline in a browser.

[Open your own files](https://www.nolan-nichols.com/linkml-atlas/open/) · [Try the demo](https://www.nolan-nichols.com/linkml-atlas/demo.html) · [Browse the gallery](https://www.nolan-nichols.com/linkml-atlas/gallery/) · [Read the user guide](https://www.nolan-nichols.com/linkml-atlas/guide/)

## Quick start

### Install the generator

Install the [0.1.0 release](https://github.com/nicholsn/linkml-atlas/releases/tag/v0.1.0) in a [virtual environment](https://www.nolan-nichols.com/linkml-atlas/guide/how-to/generate/#set-up-atlas) with Python 3.10 or newer.

```bash
pip install https://github.com/nicholsn/linkml-atlas/releases/download/v0.1.0/linkml_atlas-0.1.0-py3-none-any.whl
gen-atlas --demo -o demo.html
```

Open `demo.html` in a browser. Select **Movie** to inspect its fields, [browse class and slot trees alongside the graph](https://www.nolan-nichols.com/linkml-atlas/guide/how-to/trees/#keep-the-tree-and-graph-in-sync) or switch to **Instances** to explore the cast of *After Rain*.

Both `--demo` and `--acme` use bundled snapshots. To import Markdown, [install the optional LOKF parser](https://www.nolan-nichols.com/linkml-atlas/guide/how-to/lokf/).

### Use your own files

Run `gen-atlas` or `python -m linkml_atlas` from the directory containing your schema. Omit `--data` for a schema-only view.

```bash
gen-atlas schema.yaml --data records.yaml -o atlas.html
```

You can generate the same viewer in a Python script or notebook.

```python
from linkml_atlas import AtlasGenerator

AtlasGenerator("schema.yaml").generate("atlas.html", data="records.yaml")
```

The HTML embeds the supplied records. Use **Views → Preview subgraph** to review what an excerpt contains before sharing it.

### Explore the examples

- [Inspect two credits for one actor](https://www.nolan-nichols.com/linkml-atlas/guide/tutorials/film/). Follow a movie from inherited constraints to the properties on individual relationships.
- [Open a small library dataset](https://www.nolan-nichols.com/linkml-atlas/guide/tutorials/local-files/). See how a reference links records and how to fix a broken link.
- [Trace a metric to a source field](https://www.nolan-nichols.com/linkml-atlas/guide/tutorials/lineage/). Expand one branch, find a path and share just those records.
- [Compare 13 MIxS checklists](https://www.nolan-nichols.com/linkml-atlas/guide/tutorials/checklists/). Investigate differences in requirements with a clustered attribute matrix.

![Film schema showing classes and relationships](https://www.nolan-nichols.com/linkml-atlas/figures/movie.svg)

## Build the examples

For development, clone the repository and install Node.js 22 for the test runner. The following commands create a Python 3.12 development environment on macOS or Linux.

```bash
git clone https://github.com/nicholsn/linkml-atlas.git
cd linkml-atlas
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[site]'
npm ci
python tools/review.py --write-examples
```

Open `gallery/index.html` for Biolink, NMDC, MIxS, and the LinkML metamodel. Open `acme.html` to explore the LOKF Acme Knowledge Bundle. The repository includes the source inputs and reference figures. The standalone HTML examples are generated locally. To run the checks alone, omit `--write-examples`.

For CLI options, profiles, and export behavior, see the [Atlas guide](https://www.nolan-nichols.com/linkml-atlas/guide/). For gallery findings and model coverage, see the [schema evaluation](https://github.com/nicholsn/linkml-atlas/blob/main/docs/reviews/generalization.md). Third-party attributions and licenses are listed in [Sources and notices](https://www.nolan-nichols.com/linkml-atlas/guide/reference/notices/).

## Repository layout

| Directory | Contents |
| --- | --- |
| [src/linkml_atlas/](https://github.com/nicholsn/linkml-atlas/tree/main/src/linkml_atlas) | The Python package. [pyproject.toml](https://github.com/nicholsn/linkml-atlas/blob/main/pyproject.toml) defines the commands, dependencies and optional extras. |
| [src/linkml_atlas/viewer/](https://github.com/nicholsn/linkml-atlas/tree/main/src/linkml_atlas/viewer) | The standalone viewer template, scripts and styles for the graph, schema, matrix and sharing tools. |
| [src/linkml_atlas/profiles/](https://github.com/nicholsn/linkml-atlas/tree/main/src/linkml_atlas/profiles) | Built-in visualization profiles and their loader. |
| [src/linkml_atlas/vendor/](https://github.com/nicholsn/linkml-atlas/tree/main/src/linkml_atlas/vendor) | Bundled layout engines and their licenses. |
| [pages/](https://github.com/nicholsn/linkml-atlas/tree/main/pages) | The public website, local-file workspace and guide templates. |
| [docs/](https://github.com/nicholsn/linkml-atlas/tree/main/docs) | Guide articles, tutorial downloads and [evaluation reports](https://github.com/nicholsn/linkml-atlas/tree/main/docs/reviews). |
| [examples/](https://github.com/nicholsn/linkml-atlas/tree/main/examples) | Demo inputs and pinned gallery schemas. |
| [figures/](https://github.com/nicholsn/linkml-atlas/tree/main/figures) and [gallery/](https://github.com/nicholsn/linkml-atlas/tree/main/gallery) | Reference figures, comparison tables, measurements and the gallery index. |
| [tools/](https://github.com/nicholsn/linkml-atlas/tree/main/tools) and [tests/](https://github.com/nicholsn/linkml-atlas/tree/main/tests) | Build scripts, automated tests and expected viewer checksums. |

Keep generated HTML out of version control. The example build writes viewers at the repository root and in `gallery/`. Use `build/` for personal outputs. See [Rebuild and verify the examples](https://www.nolan-nichols.com/linkml-atlas/guide/how-to/reproduce/) to test a change or preview the website.

## License

Atlas software, tests, and build tooling are licensed under [Apache License 2.0](https://github.com/nicholsn/linkml-atlas/blob/main/LICENSE). Original documentation, website copy, examples, and figures are licensed under [Creative Commons Attribution 4.0 International](https://github.com/nicholsn/linkml-atlas/blob/main/LICENSE-CONTENT).

Bundled dependencies and upstream schemas and data keep their original terms. See [NOTICE](https://github.com/nicholsn/linkml-atlas/blob/main/NOTICE) and [Third-party notices](https://github.com/nicholsn/linkml-atlas/blob/main/THIRD_PARTY_NOTICES.md). User-provided schemas and records retain their own terms when exported with Atlas.
