# Sources and notices

Atlas code is licensed under [Apache 2.0](../../LICENSE). Original Atlas documentation, website copy, fictional film materials, and original figures are licensed under [CC BY 4.0](../../LICENSE-CONTENT). See [NOTICE](../../NOTICE) for scope and [Third-party notices](../../THIRD_PARTY_NOTICES.md) for upstream dependencies, schemas, and data. Generated viewers include the Atlas and layout-engine notices. Any schema and data that you supply keep their own terms.

## Browser workspace

The browser workspace uses [Pyodide 314.0.8](https://github.com/pyodide/pyodide/tree/314.0.8) under [MPL 2.0](https://github.com/pyodide/pyodide/blob/314.0.8/LICENSE). It uses the bundled versions of PyYAML and Pydantic and projects schemas with LinkML Runtime 1.12.1.
The published site includes the [browser package notices](https://www.nolan-nichols.com/linkml-atlas/open/runtime/PACKAGE-NOTICES.txt).

## Layout engines

The HTML includes [Cytoscape.js](https://github.com/cytoscape/cytoscape.js) 3.34.3 and [cytoscape-fcose](https://github.com/iVis-at-Bilkent/cytoscape.js-fcose) 2.2.0 with [dependency notices](../../src/linkml_atlas/vendor/CYTOSCAPE-LICENSES.md). The offline build uses a private seeded random stream for repeatable placement. To rebuild the bundled dependency, install the pinned packages listed in [tools/build-cytoscape.cjs](../../tools/build-cytoscape.cjs) in a separate directory, then run `node tools/build-cytoscape.cjs /path/to/that/directory`. Generating or viewing HTML needs no npm install.

The unmodified [elkjs 0.12.1 bundle](https://www.npmjs.com/package/elkjs/v/0.12.1) is distributed under [EPL 2.0](../../src/linkml_atlas/vendor/ELK-LICENSE.md). See the [elkjs source](https://github.com/kieler/elkjs) and [Eclipse Layout Kernel](https://github.com/eclipse-elk/elk). Its license is included in the generated HTML. For LinkML background see [SchemaView](https://linkml.io/linkml/developers/schemaview.html) and [property graph modeling](https://linkml.io/linkml/howtos/model-property-graphs.html).

## LOKF and Acme

The schema snapshots are from Nolan Nichols's [LOKF 0.12.0](https://github.com/nicholsn/lokf/blob/v0.12.0/lokf.yaml) and [0.11.0](https://github.com/nicholsn/lokf/blob/v0.11.0/lokf.yaml), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 0.12.0 file matches commit `68d754cc39b206d7b3d06e1a2e197ea14f5386d9`. The [Acme Knowledge Bundle](https://github.com/nicholsn/lokf/tree/v0.12.0/examples/acme-knowledge) by Nolan Nichols © 2026 is adapted under the same license. The full demo uses the parsed records in `examples/acme-full.json` and the optional projection in `examples/acme-links.json`. The earlier `examples/lokf-data.yaml` remains a separate five-node test fixture with a custom `relation_label`. The SVGs are visual adaptations of the included inputs.

## Gallery and documentation

The [schema manifest](../../examples/schemas/sources.json) identifies each gallery release. The [schema evaluation](../reviews/generalization.md) links to the distribution terms. The [Diátaxis framework](https://diataxis.fr/) by Daniele Procida informed the organization of this guide.
