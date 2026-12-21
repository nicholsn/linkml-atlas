# Viewer controls and keyboard shortcuts

The toolbar changes with the active dataset and view. These controls apply to a full viewer. Shared excerpts expose only the included graph.

## View modes

| Control | Scope |
| --- | --- |
| Dataset selector | Switches the active schema, for example between Film and LOKF in the [demo](https://www.nolan-nichols.com/linkml-atlas/demo.html). Resets drawing history. |
| **Schema** | Class graph with optional **Attributes** and **Expand edges**. |
| **Instances** | Individual records and their links when data is available. **Edge values** shows relationship properties. **Type links** adds class nodes. |
| **Versions** | Structural changes when a baseline is present. **Changes** narrows the drawing to affected items. |
| **Classes** and **Slots** | The model browser. **Beside graph** is available above 980 pixels wide. |
| **Compare classes** | Side-by-side rules and a multi-class matrix within one schema. |
| **Views** | Named drawings, full HTML and reviewed subgraphs. [Export contents](exports.md) |

## Navigation

| Action | Result |
| --- | --- |
| Select a node or relationship | Shows its inspector. The current neighborhood stays in place. |
| Double-click a node or choose **Focus here** | Makes the node the starting point for traversal. |
| **Node only** | Starts with a single node for manual branch expansion. |
| **1 hop**, **2 hops**, **More** | Controls traversal depth. The maximum numeric setting is 10. **All reachable** follows eligible links from the focus until no new items remain. |
| **All** | Shows the whole active layer, including disconnected items. An excerpt is limited to its shared content. |
| Graph **Back** and **Forward** | Revisit drawings in this tab, including positions, camera, selection, filters, group folds and branch undo state. History holds up to 20 previous drawings and clears on reload or dataset change. |
| **Undo** in the branch controls | Reverses a branch edit. |
| **Back** in the model browser | Restores the previous tree selection, search and open field. |
| Drag a node or background | Repositions that node or pans the camera. Manual positions can overlap. |
| Scroll or **+** and **−** | Zooms. **Fit** frames the drawing. **Center selection** is available for large views. |
| **Layout → Rearrange visible nodes** | Clears manual placement for the view and runs layout again. [Layout choices](../how-to/groups.md) |

## Layout names

The generator takes the name in the second column after [`--layout`](cli.md). The final five layouts adapt ideas from [Innermost Loop KB](https://github.com/nicholsn/innermost-loop-kb/blob/main/src/lib/graph-layouts.mjs). Their links show the same Acme records in each arrangement.

| Layout | Name | Placement |
| --- | --- | --- |
| Auto | `auto` | Balances neighbors around the focus for a one-hop instance star. Otherwise uses left to right. |
| Left to right | `right` | ELK layers run horizontally. |
| Top to bottom | `down` | ELK layers run vertically. |
| [Connected neighborhoods](../../figures/acme-fcose.svg) | `fcose` | fCoSE starts with spectral placement and draws linked nodes together. |
| [Spread connections](../../figures/acme-cose.svg) | `cose` | CoSE balances attraction along links with repulsion between nodes. |
| [Connection hubs](../../figures/acme-radial.svg) | `radial` | The most connected nodes sit near the center. Each visible link counts, including parallel links. |
| [Group by type](../../figures/acme-types.svg) | `types` | Records share a frame by type. Schema classes group by visible parent or role. |
| [Community clusters](../../figures/acme-communities.svg) | `communities` | Markov clustering finds dense groups. fCoSE arranges the frames. The member with the most links inside a group supplies its heading. |

Community detection skips type nodes. The [LOKF profile](../../src/linkml_atlas/profiles/lokf.yaml) also sets aside `Issue` and `KnowledgeBundle` records and ignores `covers`, `reported_in`, `isPartOf`, `hasPart` and `concepts` links during clustering. These items still appear in the drawing.

## Keyboard shortcuts

| Focus | Keys | Result |
| --- | --- | --- |
| Search | Enter or ↓ | Opens the first result or moves to the results list. |
| Search results | ↑ or ↓, Escape | Moves among results or returns to search. |
| Node or edge badge | Enter or Space | Inspects the item. |
| Node | Shift + Enter | Focuses the graph on the node. |
| Tree search | ↓ | Moves into the class or slot tree. |
| Tree | ↑ or ↓, Home or End | Moves among visible entries. |
| Tree | ← or → | Closes a branch or goes to its parent, opens a branch or goes to its first child. |
| Tree | Enter or Space | Opens the details or activates a graph match in the sidebar. |
| Matrix | Arrow keys | Moves between populated cells. |
| Dendrogram | Arrow keys, Enter | Moves between joins and inspects the selected branch. |
| Minimap | Arrow keys | Pans the graph. |

## Class comparison rules

Atlas pairs effective fields by name and compares their required status, range, cardinality, pattern, minimum, maximum, role, identifier, key, multivalued flag, inlining and type designator. For simple range unions, the operator (`any_of` or `exactly_one_of`) matters and the order of alternatives does not.

**Constraints** means at least one of those rules differs. **Guidance only** means the only difference Atlas found was a recommendation on one side. **Same rules** means the checks above and the recommendation agree. Descriptions and mappings can still differ.

## Matrix legend

| Cell | Meaning |
| --- | --- |
| **Req** · dark green | Required, an identifier, or a positive lower cardinality bound. Takes precedence over a recommendation. |
| **Rec** · blue | Recommended and optional. |
| **Opt** · gold | Present without a requirement or recommendation. |
| **—** · gray | Absent from that class’s effective fields. |

With **Any class** selected, each legend total counts fields with that status in at least one class. A field can contribute to several totals. **Most varied** sorts by the number of distinct statuses, including absence. **Group by pattern** places rows with identical status sequences together.

A mixed tile summarizes a group of fields or classes. Its fraction counts present cells out of all possible cells. [Read the clustering explanation](../explanation/similarity.md).
