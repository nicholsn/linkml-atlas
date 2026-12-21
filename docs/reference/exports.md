# Downloads and saved views

The export control determines what travels with a drawing. Zoom, focus and collapsed groups can hide information that remains in a file.

## What each output contains

| Output | Included content | Reopens interactively? |
| --- | --- | --- |
| **Copy link** | A URL or fragment for an item. The recipient needs access to the same viewer. | Yes, in the original viewer |
| **Views → Save view** | A named drawing stored in this browser for this dataset. No file is created. | Yes, where storage is available |
| **Download standalone HTML** above the local workspace | The original generated viewer and all projected data, before later drawing edits | Yes |
| **Views → Full dataset** or **Full HTML** | The entire active dataset, current or saved drawing, hidden records, source details, any comparison baseline and branch undo history | Yes |
| **Views → Preview subgraph → Download HTML** or **Preview HTML** | A reviewed drawing, including off-screen items, remaining displayed text and contents of groups permitted to expand | Yes, within the excerpt |
| **Export SVG** | The full current drawing, including content outside the viewport and identifiers in the SVG metadata | No |
| Class comparison CSV | Filtered field rows and rules for the pair | No |
| Matrix CSV | Filtered individual fields and classes in matrix order, including rows on other pages | No |
| Matrix SVG | The filtered heatmap with current groups and dendrograms across all pages | No |
| Command-line `--ir` | A JSON list of the normalized graphs and projected records | No |

## What a reviewed excerpt omits

Atlas assigns new internal IDs and retains only the reviewed nodes and edges. It omits source records, properties outside the drawing, source paths, the comparison baseline, the full schema browser, detached branches and prior undo history. A hidden link stays excluded even when both endpoints remain. Groups shared as summaries omit their members.

Text in attributes, change annotations, labels and edge badges can still identify people or data. So can the shared view name or a custom license notice. A hidden value rule applies only to the reviewed download. The original graph, direct SVG export and full dataset remain unchanged. See [review and hide values](../how-to/redact.md).

## Persistence and recovery

HTML downloads from **Views** retain node positions, routes, selection, pan and zoom. A different screen size preserves the zoom and center. A reviewed excerpt keeps the starting filters and branch choices when they reproduce the shared drawing. Otherwise it opens as an overview of that drawing.

The embedded workspace does not retain named views in browser storage. A full viewer’s local saves depend on the browser, site or file location and dataset contents. Replacing data or clearing storage can make earlier saves inaccessible. The graph’s Back and Forward history stays in the tab. A drawing embedded in an HTML file remains available through **Views → Included in this file → Open**.

See [how to save a view](../how-to/share.md) and [why the visible graph changes](../explanation/scope.md).
