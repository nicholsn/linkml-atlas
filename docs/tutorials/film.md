# Read a movie record and its credits

An archivist wants to know whether a movie needs a release year and how to credit one performer twice. Use the fictional Film archive to find the rule, check a movie against it and see which facts belong to each credit.

## Find the release rule

1. Open the [Film demo](https://www.nolan-nichols.com/linkml-atlas/demo.html). In **Schema**, the circles represent classes, or kinds of records. Find **Movie** and follow its dashed **is a** arrow to **CreativeWork**.
2. Open **Classes** in the toolbar. In the tree, select **CreativeWork**. Find `released` in the fields table. Its rule is **Optional**. The count `0..1` means the archive can record a work before it knows the year.
3. Select **Movie** beneath **CreativeWork**. Choose **Required** above the fields table. You should see just three fields, `id`, `name` and `released`.
4. Expand `released`. The comparison shows how Movie tightens the rule it inherits from CreativeWork. A Movie needs exactly one year, stored as an integer.

## Check the release year for After Rain

Close the model browser with **×** and choose **Instances**. The class **Movie** now has a concrete example, *After Rain*. Select the movie and look under **Record values** in the inspector. On a phone, scroll below the drawing to see the inspector.

Find `released`. The value **2025** supplies the year the archivist needs. Leave the movie selected and look for **Mara Chen**. Two arrows connect her to this one movie.

## Inspect the edge properties on each credit

1. Select the **ActedIn** label for **The Cartographer**. Read **From**, **To** and **Edge values** in the inspector.
2. Select the **Narrator** credit. If the labels are small, select **After Rain** again and use the two **ActedIn** entries under **Relationships**.
3. Compare the two results.

| Performer | Movie | `role` | `billing_order` |
| --- | --- | --- | --- |
| Mara Chen | After Rain | The Cartographer | 1 |
| Mara Chen | After Rain | Narrator | 4 |

The endpoints stay the same. In this property graph, each **ActedIn** relationship has its own role and billing order. The archivist can keep one person record, one movie record and two credits.

[![Two ActedIn arrows from Mara Chen to After Rain carry different roles and billing orders](../../figures/credits.svg)](../../figures/credits.svg)

## See where those properties come from

Return to **Schema** and check **Expand edges**. Find **ActedIn** between **Person** and **Movie**. Select it and look under **Attributes** for the two fields you just compared.

Next, [explore class and slot trees beside the graph](../how-to/trees.md) or read [how Atlas represents relationships](../explanation/model.md).
