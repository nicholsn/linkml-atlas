# Compare fields and constraints across classes

Use **Schema → Compare classes** in a full viewer with at least two classes. Choose **Side by side** for exact rule differences or **Matrix** for a checklist across many classes. These tools include inherited fields and classes outside your current graph.

## Compare classes side by side

1. Set **A** to the source class and **B** to the destination. Use the center arrow to swap them.
2. Choose **B only** and check **Required on either side**. These are fields the destination requires that the source lacks. In the [MIxS comparison](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs-comparison.html), MIGS bacteria requires `isol_growth_condt` and `num_replicons`, both absent from MIMS.
3. Clear that checkbox. Choose **A only** for fields that could be lost, then **Shared** for fields with the same LinkML name. Verify that each shared name represents the same concept.
4. Choose **Constraints** to find changes to ranges, cardinalities, patterns or other rules. Expand a row to compare the declarations and choose **Inspect field** for examples or choices. **Guidance only** isolates changes between optional and recommended.
5. Select **Export CSV** to download the filtered rows and both sets of rules. Use **Clear filters** first for a complete comparison.

To narrow the comparison, choose **Attributes** for literal values and choices or **References** for links to classes. A field that changes category appears in both filters. **Same rules** covers only the [rules Atlas compares](../reference/controls.md#class-comparison-rules). Check the original schema for class rules, dynamic value sets and complex expressions before deciding if a record will validate.

## Compare multiple classes in a matrix

1. Choose **Matrix** and click the class count or preset name beside it. Select a preset, choose **Current pair**, or use **Clear selection** to start fresh.
2. Search by class name or title. Check individual entries or use **Select matches** to add all results. Clear the search and enable **Selected only** to review the entire list. Select at least two classes and choose **Apply**.
3. Filter the rows to answer your question.

| Question | Filter |
| --- | --- |
| Which fields could go on one common form? | **Shared by all** |
| Which fields must everyone supply? | **Required by all** |
| Which fields belong to one class alone? | **Unique** |
| Where does status differ, including an absent field? | **Varies** |
| Where do classes that use the field assign different statuses? | **Mixed status** |

Choose a status in the legend and a column heading to limit the test to one class. Select a filled cell for its definition. A dash means the class lacks that field. Use the pair comparison for changes in ranges or bounds that leave the cell status unchanged.

[![Required, recommended, optional and absent fields across 13 MIxS checklists](../../gallery/mixs-matrix-preview.svg)](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs-matrix.html)

## Cluster matrix rows and columns

1. Set your filters first. Both trees use all matching rows, including later pages.
2. Under **Cluster**, enable **Rows** to find fields used together and **Columns** to find similar classes. Choose **Shared presence** for membership or **Exact status** to distinguish requirements from recommendations and optional fields.
3. Select a join in either tree to inspect its members and score. Choose the pair under **Closest pair**, then **Compare these classes side by side** to examine their full rules.
4. To locate fields with identical profiles, select the **matching groups** count when available and choose a group. See [how similarity works](../explanation/similarity.md) for help interpreting a score.

## Collapse and expand matrix groups

Enable **Cut rows** or **Cut columns** on a clustered axis. Lower its slider to combine more branches. Select a mixed tile for exact counts and members. In the [MIxS overview](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs-overview.html), **28/40** means 28 of 40 field and class combinations are present.

Use **+** to open a group and **−** to close it. To reveal just two children, select the triangle and choose **Split one level**. To fold a different branch, select its join and choose **Collapse branch**.

**Expand all** shows individual entries. **Reset to cuts** discards manual changes. Changing the classes, filters or similarity measure rebuilds the trees and reapplies the cuts.

For a figure with the current groups, choose **Export SVG**. For individual statuses in filtered tree order, choose **Export CSV**. Both exports include matches beyond the current page.
