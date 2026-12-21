# Why the visible graph changes

Two people can open the same Acme data and see four records or all 32, depending on which relationships their views follow.

## The data, the drawing and the screen

The **dataset** is the information available in the viewer. The **projection** is the set of nodes and links Atlas has chosen to draw. The **viewport** is the part of that drawing visible on screen. Zooming in can hide a label beyond the edge of the screen while leaving it in the drawing and in an export.

The *focus* determines where the neighborhood starts. The *selection* determines what the inspector describes. In the Acme example, Weekly Active Users can remain the focus while someone selects a neighboring computation to read its details.

## Why a second hop can add only one arrow

The active layer sets the available routes. Acme’s **Concepts** layer includes the User Events document. **All records** also includes its individual fields. **Inferred links** can add routes before Atlas searches. **Type links** adds class context after the search, so two records sharing a type gain no shortcut through that type.

A hop is a step along one link. From Weekly Active Users in **All records**, two hops in both directions with every relationship enabled reach all 32 nodes. A shared bundle connects otherwise distant documents. Which records does this metric depend on? For that narrower question, the useful links are outgoing `dependsOn` and `derivedFrom` arrows.

![The metric depends on Active User and Weekly Active Users count. Both the metric and the count derive from User Events.](../../figures/acme-dependencies.svg)

The first hop reaches three neighbors. The second adds the computation’s own `derivedFrom` link to User Events. The table already appears in the drawing, so four nodes and three arrows become four nodes and four arrows. More hops add nothing in this example.

## Why a branch and a path can give different answers

A **branch** asks what else a particular node connects to. Opening `fields` on User Events adds four field records, even though `fields` was outside the automatic dependency trace. Closing a branch hides records that lose their last open route from the starting point. A second route can keep the table visible.

A **path** asks how two named endpoints connect. Atlas searches the active layer beyond the visible branches and hop limit, using the allowed relationship labels and chosen direction. It returns one route with the fewest links. The route from the count to `user_id` needs both `derivedFrom` and `fields`. A filter that permits only dependency links rules out that route even when a manually opened branch shows the field.

## What a collapsed group conceals

Type groups collect records by class. Community groups reflect patterns of connectivity in the drawing. Neither adds assertions to the schema. In the [Acme group overview](../../figures/acme-group-overview.svg), 17 links between groups appear as ten directed arrows. Another 26 links run inside closed groups. The label `concepts × 4` counts four links with the same label and direction. The [expanded User Events group](../../figures/acme-group-detail.svg) reveals the table and its fields.

## Why two identical drawings can share different data

The [full Acme lineage](https://www.nolan-nichols.com/linkml-atlas/acme-lineage.html) and the [reviewed excerpt](https://www.nolan-nichols.com/linkml-atlas/acme-visible.html) both open on eight nodes and eight links. The first file can reveal all 32 records. In the second, **All** can reveal only those eight nodes.

**Full dataset** preserves the underlying dataset, even with branches and groups closed. **Preview subgraph** starts from the whole drawing, including items off screen. A closed group starts as a summary. Making it expandable includes its reviewed members in the file immediately. Even a summary can disclose names, counts and connections.

See [how to trace selected relationships](../how-to/trace.md), [how to review a subgraph](../how-to/redact.md) and [what each download contains](../reference/exports.md).
