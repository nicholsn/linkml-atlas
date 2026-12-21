# Find the closest MIxS checklists

Two submission teams want to reuse a form. You’ll find the pair with the greatest overlap among 13 MIxS checklists, then look for a field that only one team must supply. You’ll see how the closest pair changes when you account for which fields are required.

## Read the matrix

Open the [clustered MIxS matrix](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs-clustered.html). The example uses MIxS 7.0.1. Each column represents a checklist and each row represents a field. The little trees alongside the matrix group similar columns and rows.

1. Check that **Rows** and **Columns** are selected under **Cluster** and that the measure is **Shared presence**. Look for **116 of 116 fields**. If you see fewer, choose **Clear filters**.
2. Scan across a row. **Req**, **Rec** and **Opt** mean required, recommended and optional. A dash means the field is absent. For this first comparison, all three codes count as present.
3. Under **Closest pair**, select **93.4%**. You should see `MigsBa` (MIGS bacteria) and `MigsEu` (MIGS eukaryote).

Read **Field coverage**. The two checklists use 61 distinct fields between them. Both include 57 of those fields, giving a shared presence of 57 / 61, or 93.4%. Only 51 of the 57 have the same status.

[![A preview of the MIxS matrix with 13 checklist columns and a tree grouping related checklists](../../gallery/mixs-clustered-preview.svg)](../../gallery/mixs-clustered-preview.svg)

## Find a rule that changes the form

Choose **Compare these classes side by side** at the bottom of the details. Select **Constraints**. Two rows remain, `num_replicons` and `ref_biomaterial`.

Expand `num_replicons` and compare the two declarations. Both teams can enter an integer. The bacteria checklist requires one value. The eukaryote checklist permits zero or one. A shared form could reuse the input and change whether it requires a response based on the chosen checklist.

## Change what counts as a match

1. Choose **Matrix** to return to the 13 checklists.
2. Change **Shared presence** to **Exact status**. Before opening the new result, consider what happens to the six fields in the original pair whose statuses differ.
3. Under **Closest pair**, select **90.7%**. The new pair is `MigsOrg` and `MigsPl`. They agree on the status of all 49 fields they share, out of 54 fields in total.

The original pair now scores 51 / 61, or **83.6%**. A team planning which inputs to build and a team planning which inputs to require can reasonably choose different starting points.

Next, [compare your own classes](../how-to/compare.md) or explore [how Atlas measures similarity](../explanation/similarity.md).
