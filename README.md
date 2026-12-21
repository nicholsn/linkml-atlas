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

Use Python 3.12 to generate the viewer and open `demo.html` in a browser.

```bash
git clone https://github.com/nicholsn/linkml-atlas.git
cd linkml-atlas
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python generate.py --demo -o demo.html
```

You can also run the generator as a module from the repository root. For example, `.venv/bin/python -m linkml_atlas --demo -o demo.html` produces the same viewer.

To generate a schema-only viewer, run `.venv/bin/python generate.py path/to/schema.yaml -o schema.html`. Add `--data path/to/records.yaml` to include records. The initial HTML embeds those records. Use **Views → Preview subgraph** to review what an excerpt contains before sharing it.

## Build the examples

Install Node.js 22 for the test runner, then build and verify the example files.

```bash
npm ci
.venv/bin/python tools/review.py --write-examples
```

Open `gallery/index.html` for Biolink, NMDC, MIxS, and the LinkML metamodel. Open `acme.html` to explore the LOKF Acme Knowledge Bundle. The repository includes the source inputs and reference figures. The standalone HTML examples are generated locally. To run the checks alone, omit `--write-examples`.

For CLI options, profiles, and export behavior, see the [Atlas guide](GUIDE.md). For gallery findings and model coverage, see the [schema evaluation](docs/reviews/generalization.md). Third-party attributions and licenses are listed in [Sources and notices](docs/reference/notices.md).

## Repository layout

| Directory | Contents |
| --- | --- |
| [linkml_atlas/](linkml_atlas/) | Python code for reading schemas, projecting records, comparing releases and generating HTML. The [generator](generate.py) and [LOKF importer](import_lokf.py) launch from the repository root. |
| [viewer/](viewer/) | The standalone viewer template, scripts and styles. Graph, schema, matrix and sharing features each have a subdirectory. |
| [pages/](pages/) | The public website, local-file workspace and guide templates. |
| [docs/](docs/) | Guide articles, tutorial downloads and [evaluation reports](docs/reviews/). |
| [examples/](examples/) and [profiles/](profiles/) | Sample schemas, data and visualization settings. |
| [figures/](figures/) and [gallery/](gallery/) | Reference figures, comparison tables, measurements and the gallery index. |
| [tools/](tools/) and [tests/](tests/) | Build scripts, automated tests and expected viewer checksums. |
| [vendor/](vendor/) | Bundled layout engines and their licenses. |

Keep generated HTML out of version control. The example build writes viewers at the repository root and in `gallery/`. Use `build/` for personal outputs. See [Rebuild and verify the examples](docs/how-to/reproduce.md) to test a change or preview the website.

## License

Atlas software, tests, and build tooling are licensed under [Apache License 2.0](LICENSE). Original documentation, website copy, examples, and figures are licensed under [Creative Commons Attribution 4.0 International](LICENSE-CONTENT).

Bundled dependencies and upstream schemas and data keep their original terms. See [NOTICE](NOTICE) and [Third-party notices](THIRD_PARTY_NOTICES.md). User-provided schemas and records retain their own terms when exported with Atlas.
