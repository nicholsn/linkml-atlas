# Third-party notices

These materials are distributed under their upstream terms. The [Atlas notice](NOTICE) explains which project files use Apache-2.0 or CC BY 4.0.

## Layout engines in standalone HTML

| Component | Version | License and source |
| --- | --- | --- |
| Cytoscape.js | 3.34.3 | MIT. [Cytoscape.js](https://github.com/cytoscape/cytoscape.js) |
| Cytoscape fCoSE | 2.2.0 | MIT. [iVis-at-Bilkent/cytoscape.js-fcose](https://github.com/iVis-at-Bilkent/cytoscape.js-fcose) |
| cose-base | 2.2.0 | MIT. [iVis-at-Bilkent/cose-base](https://github.com/iVis-at-Bilkent/cose-base) |
| layout-base | 2.0.1 | MIT, with bundled JamaJS code under Apache-2.0. [iVis-at-Bilkent/layout-base](https://github.com/iVis-at-Bilkent/layout-base) |
| elkjs | 0.12.1 | EPL-2.0. [elkjs source](https://github.com/kieler/elkjs/tree/0.12.1), [Eclipse Layout Kernel](https://github.com/eclipse-elk/elk) |

See the complete [Cytoscape and layout dependency notices](src/linkml_atlas/vendor/CYTOSCAPE-LICENSES.md) and the [ELK license](src/linkml_atlas/vendor/ELK-LICENSE.md). Both are embedded in generated viewers. Atlas bundles the Cytoscape dependencies with a seeded random stream for repeatable layouts. The elkjs bundle is unmodified. [WebVOWL](https://github.com/VisualDataWeb/WebVOWL) is a visual reference for Atlas.

## Python, browser, and build packages

The Python package installs [LinkML Runtime](https://github.com/linkml/linkml-runtime) (CC0-1.0), [PyYAML](https://github.com/yaml/pyyaml) (MIT), and [Pydantic](https://github.com/pydantic/pydantic) (MIT) with their dependencies. The optional `lokf` extra uses the [LOKF Python package](https://github.com/nicholsn/lokf/blob/v0.12.0/LICENSE) (Apache-2.0) for Markdown import. See [pyproject.toml](pyproject.toml) for dependency versions. The LOKF schemas and Acme data have separate terms, listed below.

The web workspace redistributes [Pyodide 314.0.8](https://github.com/pyodide/pyodide/tree/314.0.8) (MPL-2.0), including its WebAssembly Python runtime, standard library, and selected wheels. The runtime's [license](https://www.nolan-nichols.com/linkml-atlas/open/runtime/LICENSE) and the generated [browser package notices](https://www.nolan-nichols.com/linkml-atlas/open/runtime/PACKAGE-NOTICES.txt) ship with the site. The wheels and Python archive retain their distribution metadata and bundled notices. The pinned [browser requirements](pages/browser-requirements.txt) and [runtime build script](tools/browser_assets.py) identify how the browser distribution is assembled.

[jsdom](https://github.com/jsdom/jsdom) (MIT), [esbuild](https://github.com/evanw/esbuild) (MIT), and [Python-Markdown](https://github.com/Python-Markdown/markdown) (BSD-3-Clause) are used for testing or building. The viewer does not ship those packages.

## Public schemas and data

| Input | License | Attribution and source |
| --- | --- | --- |
| LOKF 0.12.0 and 0.11.0 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Nolan Nichols. [0.12.0 schema](https://github.com/nicholsn/lokf/blob/v0.12.0/lokf.yaml) and [0.11.0 schema](https://github.com/nicholsn/lokf/blob/v0.11.0/lokf.yaml). |
| Acme Knowledge Bundle | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Nolan Nichols © 2026. [Source bundle at LOKF 0.12.0](https://github.com/nicholsn/lokf/tree/v0.12.0/examples/acme-knowledge). Atlas adapts the source records into JSON and provides an optional file of inferred links. |
| Biolink Model 4.6.0 | [Apache-2.0](examples/schemas/biolink/LICENSE) | Biolink Model contributors. [Upstream release](https://github.com/biolink/biolink-model/releases/tag/v4.6.0). |
| NMDC Schema 11.27.0 | [CC0 1.0](examples/schemas/nmdc/LICENSE) | National Microbiome Data Collaborative. [Upstream release](https://github.com/microbiomedata/nmdc-schema/releases/tag/v11.27.0). |
| MIxS 7.0.1 | [CC0 1.0](examples/schemas/mixs/LICENSE) | Genomic Standards Consortium. [Upstream release](https://github.com/GenomicsStandardsConsortium/mixs/releases/tag/v7.0.1). |
| LinkML metamodel 1.12.0 | [CC0 1.0](examples/schemas/meta/LICENSE) | LinkML contributors. [Upstream release](https://github.com/linkml/linkml-model/releases/tag/v1.12.0). |

The [snapshot manifest](examples/schemas/sources.json) records source paths and checksums. Atlas adds visualization profiles, generates derived diagrams and comparisons, and leaves the copied schema license files in place.
