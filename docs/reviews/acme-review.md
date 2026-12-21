# Acme layout and focus review

[Build the interactive examples](../../README.md#build-the-examples) to open the HTML files named below.

December 14, 2026 · Explore the bundle (`acme.html`) · [Open the full SVG](../../figures/lokf-records.svg)

**Trace dependencies from Weekly Active Users (`dependencies.html`)** to see four records and four links. With all relationship types and both directions enabled, the two-hop neighborhood reaches all 32 nodes, including the external RFC. Bundle membership links alone make every document reachable from any other in two steps.

## Exploring one branch at a time

Open the single-node view (`branches.html`) and expand the following outgoing relationships. Single-click each starting node to show its branch controls. [The final figure](../../figures/acme-branches.svg) keeps the initial metric and both of its dependencies in view.

| Starting node | Branch to expand | Visible nodes | Visible links |
| --- | --- | --- | --- |
| Weekly Active Users | `dependsOn` | 3 | 2 |
| Weekly Active Users count | `derivedFrom` | 4 | 3 |
| User Events | `fields` | 8 | 7 |

To check a shared destination, also expand `derivedFrom` on Weekly Active Users. Now collapse its `dependsOn` branch. The computation and glossary term disappear. User Events and the fields stay reachable through the metric's direct link. Undo brings the computation and term back.

## Resume or share the lineage

To see a repeated value, open Acme (`acme.html`) and choose **All → Views → Preview subgraph → Values**. Search for `jsmith` and uncheck one record name. The amber notice locates the other occurrence. **Hide everywhere** replaces both names and keeps all 32 nodes and 43 links. Removing the rule restores only the second name. The first remains individually unchecked. The [sharing tests](../../tests/share-preview.cjs) also verify the shared name, a date inside a longer label, parallel film credits, repeated text under different property names and a second offline export.

Open the visible-only lineage (`acme-visible.html`) to try the recipient experience. **Views → Preview subgraph → Download HTML** exported eight of 32 nodes and eight of 43 authored links. Try collapsing **fields** on User Events and exporting again. The new file holds four nodes and four links. **Restore view** returns to the drawing in the file you have open.

Open the reviewed lineage (`acme-reviewed.html`) to see the result after excluding the `event_name` node, omitting the direct `derivedFrom` link from the metric to the table and hiding the `user_id` label. The indirect path through Weekly Active Users count remains. The [preview tests](../../tests/share-preview.cjs) compare the preview with the downloaded bytes and reopen the seven-node, six-link file. They also check that a hidden date, schema field, comparison value or film role can be removed independently.

The [visible export tests](../../tests/visible-views.cjs) inspect the downloaded file and reopen it offline. They check that the hidden `measures` link stays out even though both endpoints are shown. They also check for omitted records, SQL, source paths, raw identifiers, hidden properties, evidence for inferred links and the clipped portions of long values. The browser review confirmed that searching for Analytics API gave no matches in the eight-node file.

Open the same lineage with the full bundle (`acme-lineage.html`). This example combines the outgoing `dependsOn` and `derivedFrom` filters with **All reachable** and one manually expanded `fields` branch. User Events is selected. **Undo** removes the four fields and leaves the four dependency links. Choose **Views → Included in this file → Open** to restore the eight-node drawing.

The [saved view tests](../../tests/saved-views.cjs) check exact node, route, label and camera coordinates after a local reload and an offline HTML round trip. They also cover the branch history, a schema expansion, a comparison selection, a second export, unavailable storage and a storage limit. The browser review saved a four-node view locally, reloaded the eight-node file and reopened both versions independently.

## Dependency paths

In the full bundle (`acme.html`), choose **Focus filters → Trace dependencies → Done**. The shortcut follows outgoing `dependsOn` and `derivedFrom` links for up to three hops. The filter applies at every step, so the bundle, source records and unrelated concepts stay outside this trace.

| Start and direction | 1 hop | 2 hops | All reachable |
| --- | --- | --- | --- |
| [Weekly Active Users · outgoing](../../figures/acme-dependencies.svg) | 4 nodes / 3 links | 4 / 4 | 4 / 4 |
| [User Events · incoming](../../figures/acme-impact.svg) | 3 nodes / 2 links | 3 / 3 | 3 / 3 |

The metric depends on Active User and Weekly Active Users count. It also derives directly from User Events. The second hop reveals that the count computation itself derives from User Events. The table appears once, with both paths preserved. The inspector lists that additional link under **Hop 2**. Neither trace gains more links after the second hop in this snapshot.

To reproduce the reverse trace, keep both labels selected, choose **Incoming** and search for User Events. Choose **Only** beside `derivedFrom` to drop the dependency between the metric and the computation while retaining both arrows into the table. An incoming trace starting at the metric has no matching links, so just the metric remains.

## What the user can see

Start at [Weekly Active Users](../../figures/acme-metric.svg). Two distinct arrows reach Active User. The metric measures that term and also depends on it. The computation has both an incoming and an outgoing link relative to the metric. The two verification records give different actors and dates. The connections above and below the metric remain independently selectable.

Switch to [Concepts](../../figures/acme-concepts.svg) to keep the same focus and see document relationships. Double-click User Events, then switch to **All records** to inspect [the four table fields](../../figures/acme-table.svg). Search accepts titles, classes, fields and values. The inspector keeps the parsed Markdown in **Document body**. Searching for a nested field from Concepts opens the corresponding record. Switching back to Concepts from that field takes you to its table.

| Starting point | All records, 1 hop | All records, 2 hops | Concepts, 1 hop | Concepts, 2 hops |
| --- | --- | --- | --- | --- |
| Weekly Active Users | 15 / 16 | 32 / 43 | 6 / 7 | 8 / 13 |
| User Events | 10 / 10 | 28 / 39 | 5 / 5 | 7 / 12 |
| Events | 3 / 3 | 14 / 18 | 2 / 2 | 5 / 5 |
| Analytics API | 4 / 3 | 19 / 25 | 2 / 1 | 6 / 7 |
| Weekly Active Users count | 11 / 11 | 31 / 42 | 4 / 4 | 8 / 13 |

Each cell gives nodes / links with inferred links and type links off. These baseline views follow incoming and outgoing relationships of all types. Arrows retain their original direction. At each step the viewer adds edges incident to the preceding layer. **All** includes isolated nodes as well. The complete Concepts view has eight local documents, one external target and 13 links.

## What changed in the layout

The baseline layered layout placed all the first-hop neighbors on a long row or column. Auto now balances the neighbors around a central record, groups fields and routes each property through its own horizontal label position. The two explicit orientations remain available under **Layout**. ELK handles the wider network.

| Weekly Active Users, one hop | Figure bounds | Approximate fitted node type size |
| --- | --- | --- |
| Previous top-to-bottom | 2213 × 604 | 6.4 px |
| Previous left-to-right | 1287 × 1016 | 6.6 px |
| Auto, all records | 966 × 560 | 11.9 px |
| Auto, concepts | 836 × 252 | 17.1 px |

The comparison uses a 940 × 450 CSS pixel canvas with a 10 px margin and 15.5 px nominal node text. Sizes are estimates from the SVG fit transform. The original two layouts used the original shorter labels, while Auto includes actor names and dates. The whole network still spans approximately 2802 × 1333. **Fit** is useful for orientation, but it reduces node text to about 5 px in that canvas. Hover an item to highlight its immediate connections and read its full label. Zoom or double-click to inspect. In a zoomed view use the small map to pan by clicking, dragging or pressing the arrow keys.

## What was imported

The source is the [Acme Knowledge Bundle at LOKF v0.12.0](https://github.com/nicholsn/lokf/tree/68d754cc39b206d7b3d06e1a2e197ea14f5386d9/examples/acme-knowledge) by Nolan Nichols © 2026, adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundle declares the 0.3 profile. The [snapshot](../../examples/acme-full.json) uses the LOKF parser to preserve index metadata, eight typed documents with their Markdown bodies, and their nested records. It normalizes dates and repeated fields. Navigation text, the update log and executable support files are outside the typed instance graph. Resource paths remain inspectable. No attester or computation ran.

- **31 local records** comprise eight concept documents, the bundle and 22 supporting records. One external RFC target makes 32 visible nodes. The two documents citing the same RFC retain distinct source records. The external address is preserved separately from both. The import found zero missing internal references.
- **43 source links** comprise 30 containment links, 12 local document relationships and one external reference. The source uses direct `hasPart` and `isPartOf` links. The earlier illustrative billing and edge-property examples remain available separately.
- **10 optional inferred links** are additional local `relatedTo` edges from LOKF's projection. Nine come from Markdown and one comes from `executor.resource`. They are stored [separately with their evidence](../../examples/acme-links.json) and shown as purple dashed arrows. Try **Concepts**, search for Run on BigQuery and toggle **Inferred links**. The isolated reference now connects to the computation. Select the link to see the file path and field. With inference enabled, the full record map has 53 edges and the concepts map has 23.

## Checks and limitations

The review included browser inspection, 22 Python tests, [32 focus cases](../../tests/focus.cjs), [38 branch cases](../../tests/branches.cjs), 457 geometry cases and generated-page interaction tests that capture and parse twelve SVG exports. The focus tests cover Acme and a synthetic graph with a longer chain, hidden shortcuts, cycles, parallel links and a disconnected component. The original explorer and **Full dataset** downloads embed the complete bundle. The filters limit traversal, layout, SVG output and the items available in **Preview subgraph**.

The [branch layout test](../../tests/branch-layout.cjs) expanded 1,115 groups across all 32 Acme record starting points and 1,264 groups across 34 LOKF schema classes. Existing boxes and routes stayed fixed. The test found zero overlapping node or label boxes, and none of the 2,715 new routes crossed unrelated node boxes. [Interaction checks](../../tests/branch-viewer.cjs) also cover panning, zooming, dragging, closing shared paths and restoring a branch. A dense graph may extend beyond the viewport. These checks do not rule out line crossings, or collisions after manual edits.

The geometry tests include 246 automatic one-hop projections across all 32 record anchors and all nine concept or external anchors, both inference settings and three spacing choices. No overlapping node or label boxes were detected in the tested automatic layouts. This check does not guarantee legibility at every zoom, eliminate edge crossings or constrain manual placement. See [the reproduction steps](../how-to/reproduce.md) to repeat the tests.
