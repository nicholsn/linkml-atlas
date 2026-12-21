# Share a reviewed subgraph

Use **Views → Preview subgraph** to create an interactive HTML file containing a specific part of the graph. Start from a [focused drawing or path](trace.md). Panning or zooming away from items leaves them in the review.

## Let a recipient expand selected groups

If the drawing has no collapsed groups, continue to [review nodes, links and values](#preview-exactly-what-you-share).

1. Under **Groups**, check only the groups the recipient may explore. Each unchecked group keeps a summary card, printed counts and connecting arrows.
2. Review the members of each checked group under **Nodes**, **Links** and **Values**. Checking a group puts its reviewed members into the file immediately. A recipient can find them through search or **All** even while the group is closed.
3. To remove a summary card and its arrows entirely, uncheck the card in **Nodes**. If you later want to make it expandable, first restore the card and any hidden summary fields.

In the [Acme group view](https://www.nolan-nichols.com/linkml-atlas/acme-groups.html), checking only **Community 2 · Weekly Active Users count** lets a reader open those seven members. [See the resulting excerpt](https://www.nolan-nichols.com/linkml-atlas/acme-selective.html). Groups already open in the sender’s drawing appear in the ordinary review lists.

## Preview exactly what you share

Enter a **Shared view name** that is safe to distribute. Search each list separately.

| To remove | Action | Check the result |
| --- | --- | --- |
| A record or class | Uncheck it in **Nodes**. | Its links and values are unavailable until you restore it. |
| One relationship | Uncheck its arrow in **Links**. | Both endpoints remain. Check the link number for parallel edges. |
| A label, attribute or edge property | Uncheck the occurrence in **Values**. | Other properties remain. A hidden record name becomes a neutral label. |

**Hide matches** affects the current list’s search results. Clear the search to see everything again. After changing which groups may open, recheck combined arrows. Atlas can suppress an entire summary arrow to keep an excluded link hidden.

## Hide a value everywhere

1. Uncheck one occurrence in **Values**. Amber highlights show where the value still appears in the remaining text or shared name. Use **Previous** and **Next** to review matches and select the match description to locate an off-screen item.
2. Choose **Hide everywhere** beside the value or in the amber notice. Atlas removes matching properties or replaces containing labels with neutral ones. Check the shared name again.
3. Review alternate spellings, abbreviations and details that could identify a record indirectly. Matching ignores case and includes longer labels. For instance, `Active User` matches `Weekly Active Users`. A numeric value of `1` leaves `10` alone.

The rule also applies to items you restore later. To remove a rule, select **×** beside it under **Hidden everywhere**. Individual exclusions remain in effect. The highlights and the exclusion list stay out of the downloaded file.

**Hide everywhere** checks the displayed text and shared view name. Review any custom [`--schema-license` notice](../reference/cli.md) separately. It travels with the HTML.

## Check the recipient’s copy

Use **Enlarge**, **Fit**, search and **All** in **Recipient preview**. Try opening a permitted group. Check the counts and confirm that excluded material is absent. **Restart** restores the preview’s opening view. Only edits to the name and checklists affect the download.

Choose **Download HTML**. If it is unavailable, check that the file has a name and at least one included node, then wait for the preview to finish. **Reset** clears the draft edits and returns collapsed groups to summaries. **Back** discards the draft.

The working graph remains unchanged. **Full dataset** and direct **Export SVG** downloads bypass the preview edits.
