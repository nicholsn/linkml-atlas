# Save a drawing or send it to someone

Decide what the recipient needs before choosing an export. A link opens one item in a viewer they can already access. A saved view preserves a drawing for you. A standalone HTML file lets someone explore offline.

## Link to a node or relationship

1. Select the node, arrow or relationship label. For two links between the same nodes, confirm the edge properties in the inspector.
2. Choose **Copy link**. If the browser blocks clipboard access, copy the selected text manually.
3. Open the link in a new tab and check the selection. For example, [Mara Chen’s Narrator credit](https://www.nolan-nichols.com/linkml-atlas/demo.html#record=person%3Amara&edgeKey=e74f785aa95aeabef93f42c0300f6924) should show billing order 4.

A local viewer or browser-generated preview copies only the part starting with `#`. Append it to the address of the same downloaded HTML file. The recipient needs their own copy. For identifiers, repeated records and changed data, see [link formats](../reference/links.md).

## Save and reopen a view

1. Set the filters, expand branches, collapse groups and arrange the nodes. Pan and zoom to the desired opening view.
2. Choose **Views**, enter a **View name** and select **Save view**. To overwrite a saved name, confirm **Replace view**. Choose a new name to keep both drawings.
3. Return to the same viewer and dataset in the same browser. Under **Views → In this browser**, choose **Open** beside the name. Save again to keep later edits.

If the view is missing, check the browser profile, file location and dataset version. Changes to the data or clearing browser storage can make a local view unavailable. In the embedded local-file workspace, use a download from **Views** to keep your drawing. **Download standalone HTML** above the viewer saves the original generated file.

## Download interactive HTML

Open **Views** and choose what the recipient can explore. You can export the current drawing without saving first.

| Recipient needs | Current drawing | Previously saved drawing |
| --- | --- | --- |
| A focused excerpt with reviewed nodes, links and values | **Preview subgraph** | **Preview HTML** beside the saved name |
| All data in the active dataset | **Full dataset** | **Full HTML** beside the saved name |

For an excerpt, [review and remove sensitive content](redact.md) before choosing **Download HTML**. A full dataset file includes hidden records, source details, branch undo history and any comparison baseline. Zooming or collapsing groups leaves that data in the file.

Open the downloaded file in a browser. Under **Views → Included in this file**, choose **Open** to return to its starting drawing. In a shared excerpt, **All** stays within the shared data. A recipient can export a smaller excerpt.

For a static figure, use **Export SVG**. It includes the whole drawing, even beyond the viewport. [Check what each export contains](../reference/exports.md) before distributing it.
