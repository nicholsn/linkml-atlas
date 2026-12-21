# Links to specific graph items

**Copy link** identifies one item in an existing viewer. Anyone opening the link needs access to that viewer. To send a particular arrangement or restrict the data, use [an HTML download](exports.md).

## Graph selection

Atlas stores the selection after `#` in the URL. Separate parameters with `&` and percent-encode their values. Use **Copy link** for identifiers containing spaces, nested paths or punctuation.

| Fragment | Selection |
| --- | --- |
| [`#class=Movie`](https://www.nolan-nichols.com/linkml-atlas/demo.html#class=Movie) | A class in the schema |
| [`#class=Movie&edge=Movie.studio`](https://www.nolan-nichols.com/linkml-atlas/demo.html#class=Movie&edge=Movie.studio) | A relationship incident to the class |
| [`#record=person%3Amara`](https://www.nolan-nichols.com/linkml-atlas/demo.html#record=person%3Amara) | A record with an explicit ID |
| [`#record=person%3Amara&edgeKey=…`](https://www.nolan-nichols.com/linkml-atlas/demo.html#record=person%3Amara&edgeKey=e74f785aa95aeabef93f42c0300f6924) | Mara Chen’s Narrator credit, including its billing order |
| `#viewNode=…` or `#viewEdge=…` | An item within a particular reviewed excerpt |

The multi-dataset viewer also uses `dataset` for the schema ID. The viewer can add `expand=1` for an expanded schema relationship, `versions=1` for a baseline comparison or `type=node` and `type=edge` for a record’s type links. A saved HTML file opens its embedded drawing unless a copied inspector link specifies `inspect=1`.

## Identity and reordering

Explicit record and relationship identifiers use `record` and `edge`. Atlas generates `recordKey` and `edgeKey` for anonymous items. A relationship key depends on its definition, directed endpoints, predicate and properties. Reordering the Film credits preserves the [Narrator link](https://www.nolan-nichols.com/linkml-atlas/demo.html#record=person%3Amara&edgeKey=e74f785aa95aeabef93f42c0300f6924). Changing the role or its billing order can invalidate that key.

If a credit no longer has a unique match, Atlas falls back to its record. Distinguishing otherwise identical records or relationships requires distinct IDs. New exports of a reviewed excerpt can use different IDs.

On a website, **Copy link** copies the full URL. A local file or embedded preview supplies only the fragment. Append it to the address of the same downloaded viewer. This keeps local file paths out of the copied text.

## Field and comparison links

These shortcuts apply to full, single-schema explorers without an embedded view. Use exact class and field IDs.

| Parameters | Working example |
| --- | --- |
| `class` and `field` | [MIxS season on MimsSoil](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs.html#class=MimsSoil&field=season) |
| `left` and `right` | [MigsBa compared with MigsEu](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs.html#left=MigsBa&right=MigsEu) |
| Repeated `matrix`, one per distinct class | [Three MIGS checklists](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs.html#matrix=MigsBa&matrix=MigsEu&matrix=MigsVi) |

For starting views built into a new file, see [command-line options](cli.md).
