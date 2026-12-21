# LinkML Atlas

LinkML Atlas generates self-contained, interactive HTML for LinkML schemas and instance data. Explore class hierarchies and relationships, inspect attributes and constraints, and trace instance lineage a branch at a time. The viewer uses VOWL-inspired SVG with ELK and Cytoscape.js layouts and runs offline in a browser.

[Open your own files](https://www.nolan-nichols.com/linkml-atlas/open/) · [Try the demo](https://www.nolan-nichols.com/linkml-atlas/demo.html) · [Browse the gallery](https://www.nolan-nichols.com/linkml-atlas/gallery/) · [Read the user guide](https://www.nolan-nichols.com/linkml-atlas/guide/)

- [Browse class and slot trees](docs/how-to/trees.md) and [synchronize selections with the graph](docs/how-to/trees.md#keep-the-tree-and-graph-in-sync). See where each rule comes from and whether to supply a value, a choice, a linked record or an embedded record.
- Compare classes side by side or in a clustered attribute matrix with adjustable similarity thresholds.
- Filter relationship traversal by label, direction, and hop count. Expand individual branches and groups while preserving the rest of the view.
- Save a view with its positions and filters, or preview a shareable excerpt with selected nodes, links, properties, and expandable groups.

![Film schema showing classes and relationships](figures/movie.svg)

## Quick start

To try Atlas in a browser, [inspect two credits for one actor](docs/tutorials/film.md), [open a small library dataset](docs/tutorials/local-files.md), [trace a metric to a source field](docs/tutorials/lineage.md) or [compare 13 MIxS checklists](docs/tutorials/checklists.md).

### Install the generator

We recommend Python 3.12. Clone the repository, activate a virtual environment and install Atlas to generate your first viewer.

```bash
git clone https://github.com/nicholsn/linkml-atlas.git
cd linkml-atlas
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install .
gen-atlas --demo -o demo.html
```

Open `demo.html` in a browser. Both `--demo` and `--acme` use bundled snapshots and work with the base installation. To [import a LOKF directory](docs/how-to/lokf.md) from Markdown, run `python -m pip install '.[lokf]'` from the checkout.

To install directly from GitHub in an active virtual environment, run `python -m pip install git+https://github.com/nicholsn/linkml-atlas.git`. See the [setup guide](docs/how-to/generate.md#set-up-atlas) for Windows instructions.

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

## Build the examples

For development, use the checkout and active environment above. Install Node.js 22 for the test runner and use an editable installation with the website dependencies.

```bash
python -m pip install -e '.[site]'
npm ci
python tools/review.py --write-examples
```

Open `gallery/index.html` for Biolink, NMDC, MIxS, and the LinkML metamodel. Open `acme.html` to explore the LOKF Acme Knowledge Bundle. The repository includes the source inputs and reference figures. The standalone HTML examples are generated locally. To run the checks alone, omit `--write-examples`.

For CLI options, profiles, and export behavior, see the [Atlas guide](GUIDE.md). For gallery findings and model coverage, see the [schema evaluation](docs/reviews/generalization.md). Third-party attributions and licenses are listed in [Sources and notices](docs/reference/notices.md).

## Repository layout

| Directory | Contents |
| --- | --- |
| [src/linkml_atlas/](src/linkml_atlas/) | The Python package. [pyproject.toml](pyproject.toml) defines the commands, dependencies and optional extras. |
| [src/linkml_atlas/viewer/](src/linkml_atlas/viewer/) | The standalone viewer template, scripts and styles for the graph, schema, matrix and sharing tools. |
| [src/linkml_atlas/profiles/](src/linkml_atlas/profiles/) | Built-in visualization profiles and their loader. |
| [src/linkml_atlas/vendor/](src/linkml_atlas/vendor/) | Bundled layout engines and their licenses. |
| [pages/](pages/) | The public website, local-file workspace and guide templates. |
| [docs/](docs/) | Guide articles, tutorial downloads and [evaluation reports](docs/reviews/). |
| [examples/](examples/) | Demo inputs and pinned gallery schemas. |
| [figures/](figures/) and [gallery/](gallery/) | Reference figures, comparison tables, measurements and the gallery index. |
| [tools/](tools/) and [tests/](tests/) | Build scripts, automated tests and expected viewer checksums. |

Keep generated HTML out of version control. The example build writes viewers at the repository root and in `gallery/`. Use `build/` for personal outputs. See [Rebuild and verify the examples](docs/how-to/reproduce.md) to test a change or preview the website.

## License

Atlas software, tests, and build tooling are licensed under [Apache License 2.0](LICENSE). Original documentation, website copy, examples, and figures are licensed under [Creative Commons Attribution 4.0 International](LICENSE-CONTENT).

Bundled dependencies and upstream schemas and data keep their original terms. See [NOTICE](NOTICE) and [Third-party notices](THIRD_PARTY_NOTICES.md). User-provided schemas and records retain their own terms when exported with Atlas.
