# Arrange a graph and explore one group at a time

Set the scope of the graph before you arrange it. Use [focus filters](trace.md) to narrow a question or **All** for an overview. Atlas computes groups and connection counts from the nodes and links in the drawing.

## Choose a layout

Open **Layout** and pick the view that fits your question. To see how each option arranges the same records, [compare the Acme layouts](../reference/controls.md#layout-names).

| Goal | Layout |
| --- | --- |
| Read the direction of a dependency chain | **Left to right** or **Top to bottom** |
| Inspect the neighbors of one record | **Auto** in Instances |
| Bring connected records together | **Connected neighborhoods** or **Spread connections** |
| Find the nodes with the most visible links | **Connection hubs** |
| Organize records by LinkML class | **Group by type** |
| Find neighborhoods with dense connections | **Community clusters** |

**Group by type** also works in Schema, where it groups classes by visible parent or role. Use **Community clusters** to investigate connections that cross type boundaries. Changing the focus or layout can change group membership.

## Explore one group at a time

1. Select **Group by type** or **Community clusters**, then choose **Collapse all** above the drawing.
2. Open **Groups** to compare member counts and incoming and outgoing connections. An arrow marked **× 4** represents four links with that label and direction.
3. Select a **+** card to reveal just its members. Choose **−** in its heading to close it. Other groups keep their positions.
4. For a combined arrow, select it and choose **Expand source** or **Expand target** to open one end. Under **Reveal a link**, choose an individual relationship to inspect its original endpoints and edge properties.
5. Select **Expand all** to reopen every group. Use **Fit** if a newly revealed member is off screen.

In the [Acme group view](https://www.nolan-nichols.com/linkml-atlas/acme-groups.html), User Events stays open while the surrounding groups remain collapsed. Compare the [summary](../../figures/acme-group-overview.svg) and [expanded table](../../figures/acme-group-detail.svg) to see how the arrows change.

## Fix crowded labels and preserve the arrangement

Set **Spacing** to **Wide** before making manual adjustments. Drag individual nodes to clear crowded labels. Drag the background to pan and use **Fit** to check the whole drawing. **Center selection** brings an item back into view on large graphs.

Opening a branch keeps existing nodes in place. To regroup the newly visible nodes, choose **Layout → Rearrange visible nodes** in a network layout. This clears manual positions. In a flow layout, use **Reset positions** to undo manual placement. [Save a view](share.md) first if you want to keep both arrangements.

Before sharing, decide which groups a recipient may open. [Review the excerpt](redact.md#let-a-recipient-expand-selected-groups) to choose them. If grouping itself would reveal sensitive relationships, use an ungrouped layout.
