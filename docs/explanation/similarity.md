# What matrix similarity means

Two checklists can ask for nearly the same information and still disagree about which answers a submitter must provide.

## What a cell says

The matrix matches **exact LinkML field names** across classes. Each column includes inherited fields, mixins, class-specific refinements and references. Each cell describes a rule on a class. It says nothing about how often people fill in that field.

Atlas marks a field **Required** if the schema requires it explicitly, uses it as an identifier or sets a positive minimum count. This takes precedence over **Recommended**. An **Optional** field is available without either rule. **Absent** means the class does not include the field.

![Five MIxS fields with required, recommended, optional and absent cells across 13 checklists](../../gallery/mixs-matrix-preview.svg)

For example, `num_replicons` is required for MIGS bacteria, optional for MIGS eukaryote, recommended for MIGS virus and absent from ten other checklists. One row can therefore appear in several status filter counts. **Varies** includes differences caused by absence. **Mixed status** compares the classes where the field exists.

## Why the closest pair changes

The MIxS 7.0.1 example has 116 different fields across 13 checklists. MIGS bacteria and MIGS eukaryote each include 59 fields. They share 57 and each has two of its own. Together they use 61 distinct fields.

Both measures divide by those 61 fields. The other 55 are absent from both checklists. Counting those as agreements would make two small checklists look more alike simply because other teams use many different fields.

| Question | What counts as a match | Result for this pair |
| --- | --- | --- |
| Could we reuse the same inputs? | **Shared presence** counts fields used by both classes, regardless of status. This is Jaccard similarity. | 57 / 61 = **93.4%** |
| Could we reuse the same requirement settings? | **Exact status** counts shared fields whose required, recommended or optional status agrees. | 51 / 61 = **83.6%** |

The six disagreements include two changes in requirement and four changes in recommendation. With exact status, the closest pair becomes `MigsOrg` and `MigsPl`. All 49 of their shared fields agree in status, out of 54 in their union, giving **90.7%**.

Even a 100% status match leaves questions about ranges, patterns and value bounds. The [side-by-side comparison](../how-to/compare.md) exposes those differences.

## What a dendrogram branch means

The tree beside the matrix is a *dendrogram*. The column tree compares classes across fields. The row tree compares fields across classes. In MIxS, `target_gene` and `pcr_primers` occur on the same three checklists. They match perfectly by presence. All three require the first field and recommend the second, so exact status separates them.

Atlas builds each tree using **average linkage**. A join’s similarity is the mean score for every pair with one member on each side. When a branch of two classes meets a branch of three, Atlas averages six pair scores. Each original class carries equal weight, including classes with identical profiles.

The [clustering algorithm](../../src/linkml_atlas/viewer/matrix/class-cluster.js) uses distance equal to one minus similarity. Identical profiles meet at zero distance, closest to the labels. Two empty profiles also meet there, but neither qualifies for **Closest pair**. Stable ordering resolves ties. An earlier join among equal scores carries no extra meaning.

## What a cut changes

A 70% cut groups branches whose join scores reach 70%. An individual pair within a group may score lower because the join represents an average. A 100% cut still groups identical profiles. Changing filters or the chosen measure can change the trees themselves.

In the [MIxS overview](../../gallery/mixs-overview.svg), a 50% row cut and a 70% column cut compress 116 fields and 13 checklists to 11 rows and six columns. The tile **28/40** describes coverage. Across eight fields and five checklists, 3 cells are required, 13 recommended, 12 optional and 12 absent. The first three counts add up to 28 present cells. The fraction measures how many cells contain a field, independently of the similarity threshold.

The [MIxS tutorial](../tutorials/checklists.md) walks through both measures. The [gallery results](../reviews/generalization.md#checklist-and-field-clusters) include the complete comparison figures and data.
