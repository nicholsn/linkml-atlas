# LinkML Atlas guide

The [Atlas website](https://www.nolan-nichols.com/linkml-atlas/) hosts the public examples. To run them from a checkout, [build the examples](README.md#build-the-examples) before opening the standalone HTML files named in this guide.

## Open your own files in the browser

Open the [local-file workspace](https://www.nolan-nichols.com/linkml-atlas/open/) and select a LinkML schema in YAML or JSON. Select imported YAML files alongside it if they are referenced by relative imports in the same directory. Standard `linkml:types` and other bundled metamodel components are available. Add an optional YAML or JSON instance document matching the schema's `tree_root`, then choose **Open in Atlas**. Switch to **Instances** to see the records.

The browser downloads a Pyodide runtime and runs the Atlas generator in a worker. The selected files are held in memory and are never uploaded. **Clear workspace** removes the viewer and any selected files from the page. Use the [Python CLI](#generate-your-own-figure) for remote imports, nested import directories, custom visualization profiles, or files over the workspace's 25 MB total limit.

The embedded viewer does not retain saved views in browser storage. Use its view download controls or open the downloaded standalone file. A standalone download includes your entire input projection, including records outside the current view. To share a smaller excerpt, choose **Views → Preview subgraph**.

[Read the December 16 product review](product-review.md) for the six persona walkthroughs, comparison with other tools, priorities and evidence behind this release.

**Try a task** · Expand a MIxS cluster (`gallery/mixs-overview.html`) · Explore all 13 MIxS checklists (`gallery/mixs-matrix.html`) · Compare a pair (`gallery/mixs-comparison.html`) · Read a MIxS field (`gallery/mixs.html#class=MimsSoil&field=season`) · Isolate an NMDC reference (`gallery/nmdc.html#class=Biosample&field=lat_lon`) · Explore the three-node Acme path (`acme-path.html`)

**[Open the schema gallery](gallery/index.html)** to compare Biolink (`gallery/biolink.html`), NMDC (`gallery/nmdc.html`), MIxS (`gallery/mixs.html`) and the LinkML metamodel (`gallery/meta.html`). Each file includes its entire schema projection and opens on a small neighborhood. [Read the results and limitations](generalization.md).

Open the offline demo (`demo.html`) in a browser. Atlas uses LinkML SchemaView, VOWL-inspired SVG, ELK and Cytoscape.js. The generated HTML contains the data and all the code needed to explore it. No server or build step is needed to view it.

**Open User Events in context (`acme-groups.html`)** to explore a group of five records alongside four collapsed groups. The file includes all of Acme so you can expand any group.

**Try the selectively shared view (`acme-selective.html`)**. Click **+** on **Community 2 · Weekly Active Users count** to see seven more records. Three other cards are summaries. Their members are absent from this file.

**Start at Weekly Active Users (`acme-hubs.html`)** to see its 14 neighbors in a ring, or **explore the full Acme network (`acme-network.html`)** with 32 records and 43 links. Open **Layout** to compare five network layouts on the same data. Switch to **Concepts** in the full network for the nine-node document view.

**Open the eight-node Acme lineage (`acme-visible.html`)** to explore Weekly Active Users and the four User Events fields in a file that contains just those eight nodes and eight links. Open the same drawing with the full bundle (`acme-lineage.html`) to explore beyond it. You can also start from a single node (`branches.html`), trace dependencies automatically (`dependencies.html`) or open the full Acme Knowledge Bundle (`acme.html`) with the default one-hop view. [Read the layout review](acme-review.md) for the record counts and limits.

## A two-minute tour

1. In **Fictional film archive**, select **Movie**. Its yellow panel shows local declarations and refinements. The inspector also lists inherited attributes. The required `name` comes from `Named`. The child class makes `released` required.
2. Select **Instances**. Follow Mara Chen to After Rain twice. Her credits have different roles and billing orders. Select a badge to see its source path. **Type links** adds class nodes. **All** reveals every participant in the screening.
3. Return to **Schema** and enable **Expand edges**. Follow the two endpoints of `ActedIn` or the owner and object of `LocationUse`. `Screening` stays a class because it has three participants.
4. Choose **LOKF · 0.12.0**. Follow `Dataset` to its parent `Concept` and its child `Table`. **Instances** opens Events in the complete Acme bundle. Double-click User Events to see all four fields and both `hasPart` and `isPartOf`.
5. Choose **Versions** to see nine changes since LOKF 0.11.0, including revisions to five `by` patterns. Search for `Concept.superseded_by` to isolate the new self-link. **Changes** returns to the affected classes. **All** adds the surrounding schema.
6. Change **Layout** and spacing. Drag a node to save its position for this particular view. **Reset positions** or **Rearrange visible nodes** restores automatic placement. **Export SVG** saves the whole current projection, including content beyond the viewport.

The archive and its characters are fictional. “Cinema graph” in the earlier prototype was a sample title. Atlas uses each input schema's title or name, with a short label for the LOKF example.

### Browse class and slot hierarchies

Open **Classes** or **Slots** in the viewer. Each tree follows the schema’s `is_a` links. Search keeps the parents of each match visible. Use the chevrons to open a branch, or press ↓ from the search box and use the arrow keys in the tree. Left closes a branch or goes to its parent. Right opens it or moves to its first child. Enter moves into the details.

**Review a record together.** In the [Film demo](https://www.nolan-nichols.com/linkml-atlas/demo.html), open **Classes** and follow **Entity → CreativeWork → Movie**.

1. Select **Required** to see what a movie record needs. Expand `released` to see how an optional year on CreativeWork becomes required on Movie. The **Defined on** column identifies the source, including mixins such as Named.
2. Clear **Required**. For `studio`, link to an existing Organization. For `locations`, supply embedded LocationUse records. Follow **LocationUse** and expand `predicate` to read what `filmed_in` and `set_in` mean. **Back** restores the prior search, filters and open field.
3. Expand a field and choose **Find in Slots** to compare the rules for that field across classes. **Browse class** takes you from a use back to its class.

**Review a relationship.** In [Biolink](https://www.nolan-nichols.com/linkml-atlas/gallery/biolink.html), open **Slots** and search for `treats` to see its four-level path. Then search for `predicate`. The global slot accepts a `uriorcurie` value. Under **Uses by class**, search for and expand **gene to disease association**. That class requires one of three choices. Other classes can use a different range.

The tree’s range filter uses the slot definition with inherited or default ranges. The table’s range filter uses the rule on each class. **Objects** point to classes, **Literals** are values such as strings or dates, and **Choices** are enumerations. **Other** covers open or unknown ranges. **Local** identifies fields defined within a class. **Unbound** finds global slots with no class uses. Where the schema specifies no parent, entries appear at the top level. Mixins and slot groups have their own links in the details.

### Keep the tree and graph in sync

Open **Classes** or **Slots** and choose **Beside graph** on a screen wider than 980 pixels. In the [Film demo](https://www.nolan-nichols.com/linkml-atlas/demo.html#class=Movie&edge=Movie.studio), try the following steps.

1. Select **Movie** in the graph. The tree switches to **Classes**, opens Entity and CreativeWork, and highlights Movie. Select the **studio** arrow or its label to switch to **Slots** and highlight the field defined on Movie. Atlas keeps compatible tree filters and clears those that would hide the selection.
2. Click **locations** in the tree to select the LocationUse relationship. Selecting a visible item keeps the current drawing, including branch positions and graph filters. Typing in the tree search lets you browse. Press Enter to select a result. For an item outside the drawing, Atlas opens a focused view. Use the graph’s **Back** arrow to return.
3. Select **ActedIn** to see its relationship class. With **Expand edges** enabled, its two participant arrows select the `subject` and `object` slots. Selecting a literal field such as `runtime_minutes` highlights the field on its owning class in the inspector. An unused slot has no graph target.
4. In **Instances**, select a record to reveal its class. If several records or relationships match a tree item, use the match picker below the tree. For example, you can switch between Mara Chen’s two credits on After Rain by role.

Choose **Full browser** to return to the table. On smaller screens the tree sits above the details. Open the corresponding tree after a graph selection to see the highlighted item. In the full browser, **Show in graph** sends your selection back to the drawing. Full offline viewers support the same interactions. Shared excerpts omit the schema catalog.

### Compare multiple classes in a matrix

Open the interactive MIxS matrix (`gallery/mixs-matrix.html`) · [Full heatmap (SVG)](gallery/mixs-matrix.svg) · [All 116 rows (CSV)](gallery/mixs-matrix.csv)

![Five fields that show all four statuses across MIxS checklists](gallery/mixs-matrix-preview.svg)

In **Schema → Compare classes → Matrix**, open the class selector next to **Matrix**. Choose a preset or search the whole schema and check at least two classes. **Select matches** adds the current search results to your selection. **Selected only** lets you review them before choosing **Apply**. A profile can start the matrix with a named set. Without a preset, Atlas starts with the current pair.

Each column represents a class. Rows match exact LinkML field names across the selected classes, including inherited fields, mixins and class-valued slots. The fraction on each row counts the classes that use the field. The bars above the columns summarize the displayed statuses, and the field counts below the bars exclude absent cells.

| Cell | Meaning |
| --- | --- |
| **Req** · dark green | Required by the class, an identifier or a positive lower cardinality bound. This status takes precedence over a recommendation. |
| **Rec** · blue | Recommended and not required. |
| **Opt** · gold | Present with no requirement or recommendation. |
| **—** · gray | Absent from that class's effective field list. |

- Use **Shared by all**, **Required by all** or **Unique** to see common fields, universal requirements or fields used by exactly one selected class. **Varies** includes changes in membership. **Mixed status** compares just the classes where the field is present.
- Select a legend entry to filter for that status. The count is the number of matching fields. With **Any class**, a field can contribute to several counts. Choose a column header or the class menu to restrict that test to one class. Search by field name, label, range or URI. **Most varied** puts the largest number of distinct statuses first. **Group by pattern** puts identical status sequences together.
- Select a filled cell to inspect its class-specific definition. Use the arrow keys between filled cells. Use **Side by side** for detailed constraint differences between two classes. The matrix describes presence only. It does not test data validity or compare patterns, ranges and value bounds.
- **Export CSV** and **Export SVG** include all matching rows, including later pages. The CSV gives the full field name, title, URI and spelled-out statuses. The HTML includes the full schema projection.

Generate a matrix directly with the schema path before `--matrix` and the class IDs in the desired order.

```bash
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml --profile mixs --matrix Mims MigsBa MigsEu MigsOrg MigsPl MigsVi Mimag Misag Miuvig MimarksC MimarksS MimsMisip MimarksCMisip --schema-license examples/schemas/mixs/LICENSE -o checklists.html
```

A full single-schema explorer accepts repeated class IDs as separate URL parameters, for example three MIGS checklists (`gallery/mixs.html#matrix=MigsBa&matrix=MigsEu&matrix=MigsVi`). Each ID must be distinct. Choose one initial view with `--matrix` or `--compare-classes`.

### Cluster matrix rows and columns

Explore both dendrograms (`gallery/mixs-clustered.html`) · [Shared presence SVG](gallery/mixs-clustered.svg) · [Exact status SVG](gallery/mixs-clustered-status.svg) · [MIxS findings](generalization.md#checklist-and-field-clusters)

![First 16 fields in the clustered MIxS matrix](gallery/mixs-clustered-preview.svg)

Enable **Rows** to group fields with similar class membership. Enable **Columns** to group classes with similar fields. Disable either to restore the previous sort or original class order. [Collapse groups by similarity](#collapse-and-expand-matrix-groups) to simplify a dense heatmap.

- **Shared presence** uses Jaccard similarity. Divide the number of entries present on both sides by the number present on either side. A required entry and an optional one both count as present.
- **Exact status** uses the same denominator. The numerator counts only entries that are required on both sides, recommended on both or optional on both. Neither measure counts shared absences. Two completely empty profiles are grouped at distance zero and excluded from the closest pair.
- Select a join to see the two groups, their similarity, and the entries they have in common. You can also Tab to a tree, use the arrow keys and press Enter. Choose **Closest pair** to inspect the highest scoring populated class pair, then compare the full class definitions side by side. Return to Matrix to resume the filtered heatmap.
- **Matching groups** lists groups of two or more fields with identical profiles for the chosen measure. Select a group to scroll to its rows. Try the group containing `target_gene` and `pcr_primers`, then switch to **Exact status** to see why they separate.

[The clustering engine](class-cluster.js) uses average linkage (UPGMA) with distance equal to one minus similarity. At each join the displayed percentage is the mean of all cross-branch pair scores. Joins closest to the labels have the highest similarity. Each axis uses its own distance range. Items with identical profiles retain their individual weights in subsequent joins. Stable ordering resolves ties. A tied subgroup has no special significance, and membership in a schema does not measure co-occurrence in instance records.

Use `--cluster rows`, `--cluster columns` or `--cluster both` with `--matrix`. The default measure is `presence`. Add `--cluster-metric status` to require exact status matches.

```bash
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml --profile mixs --matrix Mims MigsBa MigsEu MigsOrg MigsPl MigsVi Mimag Misag Miuvig MimarksC MimarksS MimsMisip MimarksCMisip --cluster both --schema-license examples/schemas/mixs/LICENSE -o clustered.html
```

### Collapse and expand matrix groups

Open the MIxS overview (`gallery/mixs-overview.html`) · [Overview SVG](gallery/mixs-overview.svg)

The overview compresses 116 fields × 13 checklists into 11 rows × 6 columns. Select the **28/40** tile to see how often five MIGS checklists use eight fields. Each colored segment shows a status in proportion to its count. The fraction gives present cells over total cells. Select a tile to see exact counts and expand either axis.

1. Check **Cut rows** or **Cut columns** and adjust the similarity slider. The overview starts at 50% for rows and 70% for columns. Each cut groups joins at or above the threshold, using the average similarity across the two branches. Individual pairs can score lower. A 100% cut still groups identical profiles.
2. Use **+** to open one group and **−** to close it. Select a join to **Collapse branch**. Select a triangle to **Expand branch** or choose **Split one level** to see just its two children. **Expand all** shows individual entries. **Reset to cuts** restores the groups defined by the sliders.
3. Changing filters, classes or the similarity measure rebuilds the trees and reapplies the cuts. **Export SVG** captures the current groups. **Export CSV** always includes individual cells in filtered tree order.

With `--matrix`, each cut accepts a percentage from 0 to 100 and enables clustering on its axis. Use both options for the overview, or cut just one axis.

```bash
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml --profile mixs --matrix Mims MigsBa MigsEu MigsOrg MigsPl MigsVi Mimag Misag Miuvig MimarksC MimarksS MimsMisip MimarksCMisip --cut-rows 50 --cut-columns 70 --schema-license examples/schemas/mixs/LICENSE -o overview.html
.venv/bin/python generate.py examples/film.yaml --matrix Movie CreativeWork Person --cluster-metric status --cut-rows 80 -o film-groups.html
```

### Compare classes side by side

Open MIMS and MIGS bacteria (`gallery/mixs-comparison.html`) or choose **Compare classes** in the **Schema** view of any full explorer with at least two classes. The selectors include wrappers and classes outside the current graph. Atlas starts from your selected class and suggests an example pair or a class with a similar field set. Use the center arrow to swap sides.

1. Choose **Shared**, **A only** or **B only** to compare membership. The color bar shows the proportions in A only, both and B only.
2. **Constraints**, **Guidance only** and **Same rules** partition the shared fields. For example, the 44 fields shared by MIMS and MIGS bacteria break down into 4, 11 and 29. Choose **B only** and check **Required on either side** to find the two required fields unique to MIGS bacteria.
3. Search by name, title, URI or range. **Attributes** selects scalar and enum fields. **References** selects class-valued slots. A field that crosses categories appears under both. Counts update as you filter. **Export CSV** downloads the displayed rows with the rules and declarations on both sides.
4. Expand a row to inspect the two definitions, including parent and mixin declarations. **Inspect field** opens that side's detailed usage, examples and enum choices. Closing the comparison preserves the drawing. Open the [gallery table](gallery/index.html#checklists) for three examples and their CSV files.

[The comparison code](class-compare.js) matches exact LinkML slot names on the two effective classes, including inherited slots and local refinements. It compares presence, cardinality, range, literal pattern, lower and upper value bounds, identifier, key, multivalued, inlining, type designation and relationship role. An identifier or positive lower count makes a field required. Required takes precedence over recommended. Changes between recommended and optional alone count as guidance.

**Same rules** means the compared facets match. Titles, URIs, mappings, examples and origins can still differ. Atlas compares named ranges and the simple scalar alternatives it projects. Check complex expressions, dynamic value sets, type definitions and class-level rules separately before deciding whether data will validate. Use **Versions** for changes between releases. Shared subgraph files omit class comparison and the full schema catalog.

### Choose a layout

Atlas adapts the five network views from [Innermost Loop KB](https://github.com/nicholsn/innermost-loop-kb/blob/main/src/lib/graph-layouts.mjs) to measured LinkML cards, hierarchy circles and relationship badges. Click a layout name below to compare SVGs of the same Acme records.

| Layout | Generator option | What to look for |
| --- | --- | --- |
| [Connected neighborhoods](figures/acme-fcose.svg) | `--layout fcose` | fCoSE starts with spectral placement and draws linked nodes together. Try it on a selected concept and its neighbors. |
| [Spread connections](figures/acme-cose.svg) | `--layout cose` | Classic CoSE balances attraction and repulsion. Try this for a compact overview of the full Acme bundle. |
| [Connection hubs](figures/acme-radial.svg) | `--layout radial` | The most connected nodes sit near the center. Degree counts visible links, including separate links between the same pair. |
| [Group by type](figures/acme-types.svg) | `--layout types` | Records share a frame by LinkML type. Schema classes use their visible parent or role, including mixins and relationship classes. |
| [Community clusters](figures/acme-communities.svg) | `--layout communities` | Markov clustering finds dense neighborhoods, then fCoSE arranges the frames. Each heading names the member with the most links inside the group. |

**Left to right** (`right`) and **Top to bottom** (`down`) use layered ELK routing. **Auto** (`auto`) balances a one-hop instance star around the focus and otherwise uses a left-to-right layout. The original starting layouts remain the defaults.

The grouping and hub counts apply to the visible projection. For community detection, Atlas sets aside type nodes. The [LOKF profile](profiles/lokf.yaml) also sets aside `Issue` and `KnowledgeBundle` records and ignores `covers`, `reported_in`, `isPartOf`, `hasPart` and `concepts` links during clustering. These nodes and links still appear on the canvas. An inflation factor of 1.7 gives Acme three communities of 5, 7 and 16 records, three unclustered records and a single bundle. These groups are visual aids and make no new assertions in the schema.

Expanding a branch leaves the rest of the drawing in place. **Layout → Rearrange visible nodes** clears manual positions for this view, recomputes grouping and includes newly expanded nodes. Changing layout or spacing also runs placement again. Saved views preserve the positions and membership of the displayed groups. A reviewed HTML excerpt remaps group members to the retained nodes and rebuilds headings from the shared values. As with node positions, the grouping itself can reveal relationships. Choose an ungrouped layout before sharing if that matters.

### Explore one group at a time

1. Choose **Community clusters** or **Group by type**, then **Collapse all**. Each summary occupies space inside its original frame. Its arrowheads show direction, and **× 4** means four relationships with the same name. In the [Acme overview](figures/acme-group-overview.svg), 17 relationships between groups appear as 10 directed arrows. The other 26 links stay inside groups.
2. Click a **+** card or use **Groups** to see member counts and incoming and outgoing link counts. Open just **User Events** to see [its table and four fields](figures/acme-group-detail.svg). Click the **−** heading to close it. Enter and Space also operate the controls.
3. Select the **concepts × 4** arrow. Use **Expand source** or **Expand target** to open one end. Choose a relationship in **Reveal a link** to open just the groups containing its endpoints and inspect the original link, including any edge properties.
4. **Expand all** restores the detailed drawing. Throughout these steps Atlas keeps the camera, manually dragged positions, other group cards and ordinary links in place. Summary arrows can reroute around newly revealed items. If a group extends beyond the screen at your current zoom, **Fit** frames the drawing.

The **Groups** panel works across Schema, Instances and Versions. Folding changes the display only. It leaves traversal filters and branch history intact. Changing focus or switching layouts builds a fresh grouping.

### Navigation

In a hosted viewer, select **Home** or the **LinkML Atlas** logo in the top bar to return to the landing page. The same bar links to the film demo, schema gallery, local-file workspace, and this guide. Standalone HTML exports work offline.

On the home page, switch **Film archive** between **Schema** and **Instances**. Mara Chen has two credits in *After Rain*. Select either **ActedIn** edge to see its own `role` and `billing_order`, or pop out the movie to compare all its credits.

Select a node or edge and choose **Copy link** in the inspector. Try [Mara’s Narrator credit](https://www.nolan-nichols.com/linkml-atlas/demo.html#record=person%3Amara&edgeKey=e74f785aa95aeabef93f42c0300f6924). The link selects that credit even if the archive lists the roles in a different order. In a viewer with several datasets, the link also selects the right dataset. A link opens the existing viewer, so the recipient needs access to it. Use **Views** to share a particular drawing or limit what someone can see.

Atlas uses `record` and `edge` for explicit identifiers. For unnamed items, `recordKey` or `edgeKey` identifies the item by its contents. An edge key includes the relationship, its directed endpoints, predicate and properties. Editing those values can invalidate a link. Give identical records distinct LinkML identifiers to link to them individually. If the target edge becomes ambiguous, Atlas shows the record instead of guessing.

On a website, **Copy link** copies the full URL. For local files and browser-generated previews, it copies just the part beginning with `#`. Append that part to the address of the downloaded HTML file. This keeps your local file path private. If clipboard access is blocked, Atlas selects the text for you to copy manually.

Search accepts class and field names or record names and values. Press Enter for the first result. Selecting a node inspects it. Choose **Focus here**, double-click a node or press Shift + Enter to start from it. By default a hop follows incoming and outgoing links. A one-hop view includes links incident to the focus. The second hop adds links incident to its immediate neighbors. An unfiltered view keeps both roles of an expanded relationship class together.

Drag a node to reposition it. Its arrows follow the outline as you move it, and neighboring nodes stay in place. Drag the background to pan. Scroll or use **+** and **−** to zoom. **Fit** frames the projection. Dense focused views start at a readable scale. **Center selection** returns to the selected item when the overview would be small. Browser storage is local to the browser and view. When it is unavailable, positions last for the session. Manual placement can introduce overlaps.

The **Back** and **Forward** arrows beside the view title revisit up to 20 recent drawings in this tab. They restore the selection, camera, manual positions, filters, group folds and branch undo stack. Use **Undo** to reverse a single branch edit. Navigation history clears on dataset change or reload and stays out of downloads. To keep a drawing across sessions, save it in **Views**. The new field metadata changes dataset fingerprints, so keep older HTML files to access views saved against their original data.

### Look up a field

1. Open MIxS (`gallery/mixs.html`). Search for `season`, `MIXS:0000829` or `MimsSoil.season`. In Schema, search groups matching fields by name and prefers the selected class. A field name may occur on unrelated classes. Class names, field titles, slot URIs, mappings, ranges and compact spellings are searchable. Use the arrow keys and Enter to open a result.
2. The list shows each class's effective range and cardinality. Filter by class, declaring class, range or inheritance status. Select **Soil** in the inheritance note to see the declaration. Changing the selected use leaves the graph in place. **Focus class** navigates to the owner. Press Escape to close.
3. On a class, choose **Attributes** to jump to the scalar list. Toggle **Required only** and select a row to see available examples, URI, mappings, bounds, pattern and explicit enum choices. You can also click a yellow field on the graph. External and computed value sets can differ from the listed choices.
4. For a declared reference such as Biosample.lat_lon (`gallery/nmdc.html#class=Biosample&field=lat_lon`), choose **Show only this link** to start a fresh view containing just that arrow. Press **Back** to restore the prior drawing. The command is offered when Atlas has a direct slot arrow for this owner. Use the origin link for inherited declarations.

Documentation can link to one effective field in a single-schema explorer by appending `#class=MimsSoil&field=season` to the HTML URL. Encode each parameter as a URL component. The viewer opens the dialog on initial load. Shared excerpts and saved starting views ignore these parameters.

### Connect two nodes

1. Open Acme (`acme.html`) and search for **Weekly Active Users count**. Select **Find path** in the inspector. In **To**, enter `user id` and press Enter. Choose **Outgoing**. The preview follows `derivedFrom` to **User Events** and `fields` to **user_id**.
2. Choose **Show path** to isolate those three records. Expand other branches as needed. **Back** restores the previous drawing. Use **Views → Preview subgraph** to create a file like this exact excerpt (`acme-path.html`). **Full dataset** includes all records and the comparison baseline when present.
3. In Schema or Instances, Atlas finds one shortest path by link count on the active layer. It applies the checked relationship types and chosen direction before searching beyond the current hop limit. The starting neighborhood and branch edits do not restrict the search. Instance type overlays turn off when you show a path. A shared file can search only its included nodes and links. Summary arrows describe groups.
4. **Incoming** follows arrows backwards. **Both** can mix directions. Arrows on the diagram retain the original orientation. Equal-length routes use graph order. Where several links connect consecutive nodes, choose the exact relationship in the preview. Try **Mara Chen** to **After Rain** in the film demo (`demo.html`) under **Instances** to choose a specific credit.

### Save, reopen and share a view

1. Arrange the graph in Schema, Instances or Versions. Choose **Views**, give it a name and choose **Save view**. To update an existing name, confirm **Replace view**. Edits to an open view stay separate until you save again.
2. Return to the same file in the same browser. Under **Views → In this browser**, choose **Open** beside the name. You can keep several views. Browser storage is scoped to the site or local file and the dataset contents. Changing the data, moving the file or clearing storage can make local views unavailable.
3. To download interactive HTML, open **Views** and choose one of the two options below. You can download the current drawing without saving it first. **Preview HTML** and **Full HTML** beside a saved name use that saved drawing, even if you have changed the graph since then.

| Download | Contents |
| --- | --- |
| **Preview subgraph** | Review the whole drawing, including off-screen items. Each collapsed group starts as a summary. Choose which groups to make expandable and review their members, links and values. |
| **Full dataset** | The entire active dataset, including hidden records, source details, any comparison baseline and the view's branch undo history. The recipient can reopen collapsed groups. Other datasets and named views stay out. |

### Let a recipient expand selected groups

1. Open User Events in context (`acme-groups.html`). Choose **Views → Preview subgraph**. The **Groups** tab appears when the drawing has collapsed communities or type groups.
2. Check **Community 2 · Weekly Active Users count**. Its seven members and their connections are now available in **Nodes**, **Links** and **Values**. Hide individual items there. The counts at the top include everything in the file, even behind a closed card.
3. In the recipient preview, click that group's **+** to check the drill-down. The other three collapsed groups have no **+**. To omit a summary card and its arrows entirely, uncheck it in **Nodes**.
4. Choose **Download HTML** to create a file like this example (`acme-selective.html`). User Events stays open. The recipient starts with the selected group closed and can expand it without moving other nodes. **Reset** restores the summary-only defaults. Sharing again requires a fresh choice for each collapsed group.

**Checked groups put their reviewed data in the HTML immediately.** Recipients can also find those members through search or **All**. Unchecked groups still show the printed summary labels, counts and connecting arrows. Their individual members, properties and internal links are omitted. Groups already open in the sender's drawing are included in the ordinary review lists.

Changing the selection keeps individual hides and **Hide everywhere** rules. A hidden relationship can also hide a combined arrow that would reveal it. To make a manually hidden summary expandable, first restore the summary and any individually hidden summary fields under **Nodes** and **Values**.

### Preview exactly what you share

Open the eight-node lineage (`acme-visible.html`) and choose **Views → Preview subgraph**. Use the three searchable lists to make a seven-node example (`acme-reviewed.html`).

1. In **Nodes**, uncheck `event_name`. Its link disappears too. A hidden node disables its links and values. Checking the node again restores your previous choices.
2. In **Links**, uncheck the `derivedFrom` arrow from Weekly Active Users to User Events. Keep the one from Weekly Active Users count. Removing a link keeps both endpoints, even if a node becomes disconnected.
3. In **Values**, uncheck the record name `user_id`. The field stays connected with a neutral label. You can also remove individual types, dates, schema attributes, comparison values and edge properties. Try hiding one actor's role in the film example (`demo.html`) while retaining the billing order. Link numbers identify parallel edges in the checklist.
4. Review the shared name and the counts. **Enlarge** gives you more room to explore. Try search, **All**, or **Fit** in the recipient preview. **Restart** returns to the file's opening view. These interactions are temporary. Only the checklist and shared name edit the file.
5. Choose **Download HTML**. The [preview](preview.js) runs the same HTML that gets downloaded, isolated from your saved views. **Reset** clears the checklist edits and restores the original name. **Back** discards this draft. Neither editing nor downloading changes the working graph.

### Hide a value everywhere

In **Views → Preview subgraph → Values**, uncheck one occurrence to see where else the value remains. Amber marks identify matching values in the list, the graph and the shared name. **Previous** and **Next** move between matching fields, including off-screen items. Click the match description to locate the current one. Each matching field counts once per hidden value, even if the inspector repeats it. The review marks stay out of the downloaded file.

Choose **Hide everywhere** beside a value or in the amber notice to remove matching text across the whole drawing. Atlas removes the matching property or replaces the containing label with a neutral name while keeping the connections. If the shared name contains the value, Atlas also changes it. The preview checks the resulting graph and name before enabling the download.

- Matching ignores case and includes longer labels. For example, hiding `Active User` in the lineage (`acme-visible.html`) also masks `Weekly Active Users` and `Weekly Active Users count`. Numeric values match whole numbers, so hiding billing order `1` leaves `10` alone.
- **Hide matches** affects the current search results in one list, including matches in descriptions. **Hide everywhere** uses the selected value across all lists, even when search or a hidden endpoint excludes a row. The rule stays in effect when you recheck an item.
- Click **×** beside an entry under **Hidden everywhere** to remove that rule. Individual hides and other rules stay in effect. **Reset** clears the entire draft. No exclusion list is stored in the file.

The check uses displayed data, including shortened text and the shared name. Review alternate spellings, abbreviations and other identifying context separately. **Full dataset** and direct SVG exports use the original graph and do not apply these preview edits.

[Visible export](subgraph.js) assigns new IDs and keeps only drawn links, even when a hidden link joins two shared nodes. It omits underlying records, unshown properties, source paths, comparison baselines, detached branches and prior undo history. Attribute panels, change annotations and edge badges retain their displayed text. The inspector uses that same text. The starting filters and branch choices are kept where they reproduce the drawing. Otherwise the shared overview opens with the same geometry.

Recipients can search, filter, drag, follow branches and save a smaller copy offline. **All** stays within the shared graph. **Restore view** returns to the original shared drawing. Both file types preserve node positions, routes, selection, pan and zoom. On another screen size Atlas preserves zoom and center. Use **Views → Included in this file → Open** to reopen the starting view even if local storage is blocked.

### Open and collapse individual branches

1. Open the branch demo (`branches.html`). In any other Schema or Instances view, select a node and choose **Node only** for the same starting point. You can also edit branches directly in an existing graph.
2. Select **+ dependsOn** on Weekly Active Users. The metric stays where it is. Two linked records appear. The inspector shows the visible link count over the available count for each relationship type.
3. Single-click **Weekly Active Users count** in the graph or under the expanded relationship. In **Branches → Outgoing**, expand **derivedFrom**. Select **User Events** and expand **fields** to see [the four table fields](figures/acme-branches.svg).
4. Try **Incoming** on User Events. Expanding a partially visible relationship shows its remaining links. Once all links are visible, **−** collapses the group. The arrows retain their original direction. Each action affects one relationship type at one node, including any parallel links.
5. Collapse a branch to hide records left without a path from the starting point. A record still reachable by another open path stays visible. Reopening restores the dependent branches. **Undo** reverses one change. **Reset branches** restores the starting graph.

Branch edits preserve the viewport and the positions of existing nodes, labels and routes. Lost sight of a destination? Choose its name under the relationship to visit it, or use **Fit**. [The incremental layout](branches.js) reuses a collapsed node's position when that space is still free.

Focus filters set the starting graph. Manual expansions can follow any relationship in the active layer, including links outside those filters. Selecting a node keeps the branch graph. Use **Back** after changing focus, global filters, hop count, record layer or mode. Save a view before reloading. Explicit layout changes can rearrange the drawing.

### Follow specific relationships

1. Start at Weekly Active Users. Open **Focus filters → Trace dependencies → Done**. The LOKF profile defines this shortcut. It follows outgoing `dependsOn` and `derivedFrom` links for up to three hops when both labels occur in the layer. The inspector groups links by the first hop that reaches them. Choose a link to read its details.
2. To customize the trace, choose **Only** beside one relationship and check any others. A hop can use any checked label. Counts beside the checkboxes cover the active layer, including relationships farther along a path. **Outgoing** follows arrows, **Incoming** traces them backwards and **Both** allows either direction at every step. The diagram always preserves the original arrows.
3. Set a limit of 1–10 hops in the toolbar or choose **All reachable** in the hop menu. The viewer checks type and direction before following each link. A hidden bundle membership link cannot serve as a shortcut. Each node is expanded once, even when paths form a cycle.
4. To see what uses the User Events table, choose **Incoming** with both labels checked and search for **User Events**. The filters and hop limit stay active when you change focus. **Reset to one hop** clears both filters. **All** then opens the overview, including isolated nodes.

Schema and Instances remember their own filters. Versions keeps its change controls. **Concepts** and **Inferred links** change which links are available before traversal. **Type links** adds class context after traversal. The layout direction only changes how the graph is drawn.

### Example figures

| View | SVG |
| --- | --- |
| Class hierarchy and relationships | [Movie and its neighbors](figures/movie.svg) |
| Two roles on parallel edges | [Film credits](figures/credits.svg) |
| Schema with inherited fields | [LOKF Dataset](figures/lokf-dataset.svg) |
| Complete Acme bundle | [32 nodes and 43 links](figures/lokf-records.svg) |
| Weekly Active Users | [All records within one hop](figures/acme-metric.svg) · [Concepts within one hop](figures/acme-concepts.svg) |
| User Events | [Table and four fields](figures/acme-table.svg) |
| Dependency paths | [Outgoing from the metric](figures/acme-dependencies.svg) · [Incoming to the table](figures/acme-impact.svg) |
| Selected branches | [Metric, computation, table and fields](figures/acme-branches.svg) |
| Release review | [Nine changes on eight classes](figures/lokf-comparison.svg) · [One new self-link](figures/lokf-change.svg) |

## Generate your own figure

Run these commands from the extracted project directory. Tested with Python 3.12.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python generate.py examples/film.yaml --data examples/data.yaml --compare examples/previous.yaml --focus Movie -o film.html --ir film.json
.venv/bin/python generate.py examples/lokf.yaml --focus Dataset -o schema.html
.venv/bin/python generate.py --demo -o demo.html
.venv/bin/python generate.py --acme -o acme.html
.venv/bin/python generate.py --acme --layout radial -o acme-hubs.html
.venv/bin/python generate.py --acme --all-records --layout communities -o acme-network.html
.venv/bin/python generate.py --acme --flow outgoing --follow dependsOn --follow derivedFrom --hops 3 -o dependencies.html
.venv/bin/python generate.py --acme --start-alone -o branches.html
```

Use `--all-records` with `--data` to start in Instances with every record. Use `--start-alone` with `--focus-record ID` or `--focus CLASS` to start from one node. These settings are alternatives to a preset traversal. The layout option works with all three starting points.

To open a filtered view of your data, use `--focus-record ID` for instances or `--focus CLASS` for the schema. Repeat `--follow LABEL` for each exact displayed relationship label. Choose `--flow outgoing`, `incoming` or `both` and set `--hops` to 1–10 or `reachable`. Defaults are all labels, both directions and one hop from the focus. In a multi-dataset demo the options apply to the first dataset.

Pass the current schema as the positional argument. All options except `-o` are optional. Supply the previous schema via `--compare`. Keep each version's relative imports alongside it. Generation needs access to any imports that are not already local. The optional `--ir` JSON contains a list of normalized graphs. Omit `--data` for a schema-only visualization. Atlas is a standalone CLI prototype. It has no registration in the upstream LinkML CLI.

**Data stays in the generated files.** HTML and optional JSON produced by the command line contain the supplied records, even when hidden by focus. For a smaller interactive file, open the HTML and choose **Views → Preview subgraph**. SVG export includes the visible projection and identifiers in its metadata.

### Open a specific pair

Use two distinct class IDs from the current schema. The comparison opens above the usual graph. An explicit or profile focus remains in place, otherwise the graph starts at the first class.

```bash
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml --profile mixs --compare-classes Mims MigsBa --schema-license examples/schemas/mixs/LICENSE -o checklists.html
```

A full single-schema explorer also accepts a URL fragment such as #left=MigsBa&right=MigsEu (`gallery/mixs.html#left=MigsBa&right=MigsEu`). Opening a saved graph or shared excerpt honors its original view. The comparison HTML includes the entire schema. Use the filtered CSV to share selected rows.

### Configure a visualization profile

The generator accepts a bundled name or a YAML or JSON path. Omit `--profile` to use [automatic selection](profiles/defaults.yaml) by exact schema ID. Only LOKF has an automatic profile. Use `--profile none` to disable it. Explicit `--focus` and `--layout` take precedence over profile defaults.

```bash
.venv/bin/python generate.py examples/film.yaml --profile film --data examples/data.yaml -o credits.html
.venv/bin/python generate.py examples/schemas/biolink/biolink-model.yaml --profile biolink -o biolink.html
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml --profile profiles/mixs.yaml --focus MimsWater -o water.html
.venv/bin/python generate.py examples/lokf.yaml --profile none -o generic.html
```

Start with [the film example](profiles/film.yaml) or [the full LOKF profile](profiles/lokf.yaml). Copy it to a local file, update the schema ID and use the field names from your own schema. Profiles contain data only. [The loader](profiles.py) rejects unknown options, incompatible IDs, invalid layouts and unknown focus classes.

| Setting | Effect |
| --- | --- |
| `schemaId` | Optional exact-match guard. Register a named profile in [defaults.yaml](profiles/defaults.yaml) to apply it automatically. |
| `shortName`, `release`, `attribution` | Dataset label, displayed release and source note. The original schema version stays in the graph. |
| `focus`, `layout` | Initial schema class ID and layout name. Use the canonical class ID, including any spaces. |
| `matrices` | Optional list of named sets. Each has a `label` and an ordered `classes` list of at least two distinct class IDs. The first set is the default for Matrix. See [mixs.yaml](profiles/mixs.yaml). |
| `comparisons` | Optional list of example pairs, each with a `label` and distinct `left` and `right` class IDs. See [mixs.yaml](profiles/mixs.yaml). |
| `labels` | Ordered record label rules. Limit a rule with `classes`. The first available scalar in `slots` wins, or `join` combines all listed values. `format` and `detailFormat` accept `text`, `date` and `basename`. Use `detailSlot` for the subtitle. |
| `trace` | One focus shortcut with a `label`, displayed `predicates`, `flow` of `in`, `out` or `both`, and 1–10 `hops`. The shortcut appears when the current layer contains all those predicates. |
| `communities` | `containers` groups selected record types separately. `ignore` excludes displayed edge labels from clustering. Their edges remain visible and traversable. |
| `documents` | Names the tree `root` and its collection `slot`. Collection members get a separate layer. Optional title, body, description, base namespace, external schemes and UI labels are illustrated in [lokf.yaml](profiles/lokf.yaml). |
| `inferred` | Sets `label`, `relationshipId` and optional evidence `descriptions` for `--inferred-links`. Supply a JSON list of objects with string `source` and `target` IDs and optional evidence. Endpoints must be local records, or collection members when a document layer is configured. |

The full viewer receives the display settings. A reviewed excerpt receives the selected drawing and its text, without the profile or slot catalog. A custom `--schema-license` file is embedded as a notice and travels with downloads. Keep private material out of that file. Existing HTML viewers contain their original code. Regenerate them to apply profile changes.

### Load a LOKF directory

The demo builds use the packaged JSON snapshots. To read Markdown directly, set `LOKF` to a local LOKF checkout with its Python environment installed. Run the first command with the LOKF environment and the second with Atlas. The importer uses LOKF 0.12.0's official parser. It reads concept documents without running their computations or attesters.

```bash
"$LOKF/.venv/bin/python" import_lokf.py "$LOKF/examples/acme-knowledge" -o bundle.json --links links.json
.venv/bin/python generate.py "$LOKF/lokf.yaml" --data bundle.json --inferred-links links.json --focus Metric --focus-record https://acme.example/knowledge/metrics/weekly-active-users -o bundle.html
```

For another bundle, substitute the directory and use a record ID from its own data. Omit both focus arguments to open the schema overview. The optional links file keeps LOKF's inferred `relatedTo` edges separate from authored assertions. The importer was tested with Acme's absolute concept IDs. Other bundles with relative IDs, local extensions or additional vocabularies may need normalization.

## Drawing rules and limits

| Input | Presentation |
| --- | --- |
| `is_a` or mixin | Dashed arrow to the parent or mixin. Dashed circles identify abstract classes. |
| Scalar or enum | Yellow panel for up to three local fields, with a count for the rest. The inspector shows effective fields, origins and cardinality. A star marks required values and # marks identifiers. |
| Class-valued slot | Directed reference with cardinality. The schema draws a declaration once. Records retain links inherited from ancestors. |
| Binary relationship | Amber arrow with its own identity. Roles can identify the subject, object and predicate. A single unambiguous inlining owner can provide the subject. |
| Relationship record | Up to two values on the badge, with the remaining count and full details available on selection. Separate records can connect the same endpoints. |
| Extra participants or ambiguous roles | A visible relationship node preserves the links. Expand edges to inspect binary relationship classes too. |

- [model.py](model.py) uses SchemaView for imports, induced slots, mixins and refinements. The optional YAML or JSON data must have a single document mapping, one `tree_root` and distinct record IDs. Missing IDs use document paths. Lists, keyed mappings, compatible type designators and forward references are supported. Unresolved references remain visible and generate warnings. This loader projects data for diagrams. Run full LinkML validation separately.
- [compare.py](compare.py) compares displayed classes, slots and relationships by ID. It includes effective field patterns, minimum and maximum values and changes to explicit choices of matched enums used by displayed fields. Enum differences show up to three entries per side and a count of the rest. Search for a change by its printed ID, such as `Movie.released`. Renames appear as removal and addition. Instance values, editorial text, enum meanings, external code sets, mappings and arbitrary rules fall outside the comparison. Check data compatibility separately.
- [Classes and Slots](#browse-class-and-slot-hierarchies) include inherited fields, class-local declarations and unused global slots. Schema search also finds unused slots and accepts forms such as `SchemaDefinition` for `schema_definition`. Large inspectors offer separate attribute and branch filters.
- [graph.js](graph.js) projects the graph and implements Auto and layered layouts. [force.js](force.js) passes only local keys, dimensions and topology to the headless layout engine. [network.js](network.js) handles group frames, hub rings, collision resolution and routes around cards, captions and earlier link badges. [app.js](app.js) handles selection, positioning and SVG. Collection-only wrappers remain searchable. Binary classes become edges in compact mode. LOKF therefore has 34 source classes and 33 visible circles in the compact overview.
- High-degree graphs may require zoom or focus. Crossings and routes behind labels can still occur. Layout works on the in-memory projection, so very large datasets may be slow. The application uses [WebVOWL](https://github.com/VisualDataWeb/WebVOWL) as a visual reference. Its instance and comparison symbols are Atlas conventions.

## Reproduce the review

See the [product review](product-review.md) and [earlier prototype findings](review-plan.md). After installing the Python requirements and `npm ci`, run `.venv/bin/python tools/review.py` to rebuild in a temporary folder, run the Python and JavaScript suites, and check the HTML examples against the saved checksums and compare SVGs and measurements byte for byte. This release was checked on Node 22 and Python 3.12.

For individual checks use the following commands after regenerating the six presets above. The layout tests use the bundled engines. The interaction tests use jsdom. The final commands save the SVG figures and interactive examples using the viewer's export functions.

```bash
.venv/bin/python -m unittest discover -s tests -v
node tests/focus.cjs
node tests/branches.cjs
node tests/branch-layout.cjs
node tests/geometry.cjs
node tests/network-geometry.cjs
node tests/group-geometry.cjs
node tests/expandable-geometry.cjs
npm ci
node tests/branch-viewer.cjs
node tests/saved-views.cjs
node tests/profile-viewer.cjs
node tests/viewer.cjs figures acme-lineage.html
node tests/network-viewer.cjs figures
node tests/group-viewer.cjs acme-groups.html figures
node tests/expandable-share.cjs acme-selective.html
node tests/visible-views.cjs acme-visible.html
node tests/share-preview.cjs acme-reviewed.html
node tests/path-viewer.cjs acme-path.html
node tests/field-viewer.cjs
node tests/class-rules.cjs
node tests/class-comparison.cjs
node tests/class-matrix-data.cjs
node tests/class-matrix.cjs
node tests/class-cluster.cjs
node tests/cluster-viewer.cjs
node tests/cut-viewer.cjs
```

Run `.venv/bin/python tools/gallery.py` with the same dependencies to check the pinned inputs, compare generic and profiled projections, regenerate the four explorers and SVGs, build the MIxS pair and matrix examples with their CSV and SVG exports, and run the [matrix](tests/class-matrix-data.cjs), [class rules](tests/class-rules.cjs), [geometry](tests/generalization.cjs) and [offline viewer](tests/generalization-viewer.cjs) checks. [The release manifest](examples/schemas/sources.json) records source paths and file checksums. The gallery uses the bundled release snapshots and local LinkML runtime imports.

## Sources and notices

Atlas code is licensed under [Apache 2.0](LICENSE). Original Atlas documentation, website copy, fictional film materials, and original figures are licensed under [CC BY 4.0](LICENSE-CONTENT). See [NOTICE](NOTICE) for scope and [Third-party notices](THIRD_PARTY_NOTICES.md) for upstream dependencies, schemas, and data. Generated viewers include the Atlas and layout-engine notices. Any schema and data that you supply keep their own terms.

The browser workspace uses [Pyodide 314.0.8](https://github.com/pyodide/pyodide/tree/314.0.8) under [MPL 2.0](https://github.com/pyodide/pyodide/blob/314.0.8/LICENSE). It uses the bundled versions of PyYAML and Pydantic and projects schemas with LinkML Runtime 1.12.1.
The published site includes the [browser package notices](https://www.nolan-nichols.com/linkml-atlas/open/runtime/PACKAGE-NOTICES.txt).

The HTML includes [Cytoscape.js](https://github.com/cytoscape/cytoscape.js) 3.34.3 and [cytoscape-fcose](https://github.com/iVis-at-Bilkent/cytoscape.js-fcose) 2.2.0 with [dependency notices](vendor/CYTOSCAPE-LICENSES.md). The offline build uses a private seeded random stream for repeatable placement. To rebuild the bundled dependency, install the pinned packages listed in [tools/build-cytoscape.cjs](tools/build-cytoscape.cjs) in a separate directory, then run `node tools/build-cytoscape.cjs /path/to/that/directory`. Generating or viewing HTML needs no npm install.

The schema snapshots are from Nolan Nichols's [LOKF 0.12.0](https://github.com/nicholsn/lokf/blob/v0.12.0/lokf.yaml) and [0.11.0](https://github.com/nicholsn/lokf/blob/v0.11.0/lokf.yaml), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 0.12.0 file matches commit `68d754cc39b206d7b3d06e1a2e197ea14f5386d9`. The [Acme Knowledge Bundle](https://github.com/nicholsn/lokf/tree/v0.12.0/examples/acme-knowledge) by Nolan Nichols © 2026 is adapted under the same license. The full demo uses the parsed records in `examples/acme-full.json` and the optional projection in `examples/acme-links.json`. The earlier `examples/lokf-data.yaml` remains a separate five-node test fixture with a custom `relation_label`. The SVGs are visual adaptations of the included inputs.

The unmodified [elkjs 0.12.1 bundle](https://www.npmjs.com/package/elkjs/v/0.12.1) is distributed under [EPL 2.0](vendor/ELK-LICENSE.md). See the [elkjs source](https://github.com/kieler/elkjs) and [Eclipse Layout Kernel](https://github.com/eclipse-elk/elk). Its license is included in the generated HTML. For LinkML background see [SchemaView](https://linkml.io/linkml/developers/schemaview.html) and [property graph modeling](https://linkml.io/linkml/howtos/model-property-graphs.html).
