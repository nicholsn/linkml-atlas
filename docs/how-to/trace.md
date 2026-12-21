# Trace a dependency through the graph

Choose **Schema** to follow model relationships or **Instances** to trace actual records. Use filters to follow a rule across many hops, branches to investigate one node at a time, or a path when you know both endpoints.

## Follow specific relationships

1. Search for the starting node, or select it and choose **Focus here**. Check the name above the drawing. A single click can inspect a neighbor while the original node remains the focus.
2. Open **Focus filters**. Choose **Outgoing** to follow arrows, **Incoming** to trace them backwards or **Both** to allow either direction at each step.
3. Choose **Only** beside the first relationship. Check any additional labels. The counts cover the entire active layer, so you can select labels that appear later in a chain.
4. Choose **Done**. Set **1 hop**, **2 hops**, or use **More** for up to 10 hops or **All reachable**. Atlas applies the same direction and allowed labels at every hop.

In the [Acme dependency view](https://www.nolan-nichols.com/linkml-atlas/dependencies.html), **Trace dependencies** sets three outgoing hops using `dependsOn` and `derivedFrom`. To find what relies on the User Events table, choose **Incoming** and then search for **User Events**. Arrows keep their original orientation.

If a link is missing, check the layer. In Acme, **Concepts** excludes individual table fields. Use **All records** to include them. Enable **Inferred links** only if you want to follow those links too. **Type links** adds class labels and connections after traversal.

Choose **Reset to one hop** in **Focus filters** to clear direction and relationship restrictions. **All** then shows the full active layer, including disconnected nodes.

## Open and collapse individual branches

1. Select a node. Choose **Node only** for a clean starting point, or keep the current drawing.
2. In **Branches**, choose **Outgoing** or **Incoming**. The count beside each label shows visible links over available links. Click **+** to add the remaining links of that type.
3. Click a newly revealed node or its name under the branch. Continue expanding from there. Double-clicking changes the focus, so use a single click to keep the surrounding graph.
4. Click **−** to close a branch. Nodes that still have another open path stay visible. **Undo** reverses a branch edit. **Reset branches** returns to the starting drawing.

Manual expansion can reveal links outside the focus filters. Changing focus, filters or depth starts a new trace. Use the graph’s **Back** arrow to recover the earlier drawing or [save it for later](share.md).

## Connect two nodes

1. Select a node and choose **Find path**. Check **From**, search in **To** and select a destination.
2. Choose a direction and inspect the shortest route by link count. For parallel links, choose the exact relationship for that step. This lets you distinguish two credits between the same actor and movie.
3. Choose **Show path** to isolate the route. Open side branches as needed or [prepare an excerpt](redact.md). **Back** restores the original drawing.

The search can go beyond the hop limit and open branches. It still respects the active layer and relationship filters. If there’s no route, try **Both**, broaden the filters or check whether the file is a shared excerpt with only part of the graph.
