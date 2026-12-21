# Check what a class requires

Use the class and slot trees to check which fields a record needs, what each field accepts and where its rules come from.

## Review a record with its owner

1. Open **Classes** in a full viewer. Search for the class by name or URI. Use the arrows beside its parents to open the inheritance path.
2. Under **Fields**, turn on **Required**. Read **Rule** for the number of values a field accepts. For example, `1` means exactly one and `1..*` means at least one.
3. Check **What to provide**. For a linked record, supply a reference. For an embedded record, follow its class link to check the fields inside it. For a choice, expand the field to read the listed options and their meanings.
4. Check **Defined on** for the source class or mixin. Expand the field to look for a change from the parent rule. In the [Film archive](https://www.nolan-nichols.com/linkml-atlas/demo.html#class=Movie), `released` is optional on CreativeWork and required on Movie.
5. Clear **Required** to review recommended and optional fields. After following a class or slot link, choose **Back** above the tree to recover the previous search, filters and expanded field.

## Look up a field

If you know a field but need its owner, use the main **Schema** search. Enter a name, URI or qualified name such as [`MimsSoil.season`](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs.html#class=MimsSoil&field=season). Try a title, mapping or range if you don’t know the exact spelling.

Narrow the uses by class, range or status (**Declared** or **Inherited**). Select a use to see its range, cardinality, examples and constraints. Follow the origin of an inherited field to its declaring class.

For a direct reference such as [`Biosample.lat_lon`](https://www.nolan-nichols.com/linkml-atlas/gallery/nmdc.html#class=Biosample&field=lat_lon), choose **Show only this link** to isolate the arrow. If that action is missing, check the declaring class. A literal has no arrow. Choose **Focus class** to find it in the inspector.

## Check whether a slot changes across classes

1. Expand a field and choose **Find in Slots**, or open **Slots** directly. Check the declaring class on entries marked **local**. Two fields with the same name can have different declarations.
2. Read the slot’s declared range and any inherited or default range. In **Uses by class**, find the receiving class and expand its row. Use that row’s effective range when deciding what to supply.
3. If a search misses a field, clear the range filter in the tree. It tests the slot definition. The filter above the table tests each class’s rule. For example, [Biolink](https://www.nolan-nichols.com/linkml-atlas/gallery/biolink.html) declares `predicate` as a `uriorcurie`, while **gene to disease association** limits it to three choices.
4. Choose **Browse class** to check the surrounding fields. Use **Unbound** to find global slots with no class uses.

Entries with no `is_a` parent appear at the top level. Look in the details for separate mixin and slot group links.

## Keep the tree and graph in sync

On screens wider than 980 pixels, choose **Beside graph**. Select a node or an arrow in the graph to reveal its class or slot in the tree. Atlas opens its parents and clears any tree filters that hide the match.

Click a tree entry or press Enter on a search result to select it in the graph. Use the match picker below the tree when several records or arrows match. Visible items keep their positions. For an item outside the drawing, use the graph’s **Back** arrow to return from the new focus.

For a relationship such as `ActedIn`, turn on **Expand edges** in Schema to select its participant slots separately. An unused slot has no graph target.

Choose **Full browser** to return to the table. On smaller screens, open **Classes** or **Slots** after selecting a graph item. Choose **Show in graph** to send a selection back. If neither tree is available in a shared excerpt, ask for the full schema viewer.
