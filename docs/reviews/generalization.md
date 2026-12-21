# How well does Atlas generalize?

[Build the interactive examples](../../README.md#build-the-examples) to open the HTML files named below.

[Open the offline gallery](../../gallery/index.html) · [Measurements](../../gallery/measurements.json) · [Profile configuration](../how-to/profiles.md)

All four release schemas loaded without editing the source YAML. The tested profiles pick a starting class, layout and trace. Running the same inputs with `--profile none` produced identical normalized classes, fields, relationships, global slot catalogs and warning lists. Each file contains the full projection, so readers can go beyond the opening view.

**December 16 update.** The [product review](product-review.md) adds field inspection, single-reference isolation, path finding and constraint comparison. The generic and profiled builds also agree on enum definitions. The [measurements](../../gallery/measurements.json) count 34 enums with 343 explicit entries in Biolink, 156 with 1,407 in NMDC, 144 with 966 in MIxS and five with 22 in the metamodel. See the Biolink predicate (`gallery/biolink.html#class=gene+to+disease+association&field=predicate`) and compare its effective range across 108 classes.

The main difference is what a useful diagram needs to show. Biolink has an independent slot hierarchy. NMDC has many parallel references. MIxS expresses most of its variation through inherited fields. The LinkML metamodel has recursive references and alternative ranges. A focused view is more useful for reading labels than a complete overview at screen scale.

## Coverage

| Interactive file | Source classes | Overview nodes | Inheritance and mixin links | Class references | Overview links | Effective fields¹ | Unbound global slots² |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Biolink 4.6.0 (`gallery/biolink.html`) | 318 | 316 | 438 | 291 | 729 | 10,973 | 328 |
| NMDC 11.27.0 (`gallery/nmdc.html`) | 86 | 85 | 66 | 488 | 554 | 1,726 | 54 |
| MIxS 7.0.1 (`gallery/mixs.html`) | 347 | 346 | 651 | 0 | 651 | 40,989 | 0 |
| LinkML metamodel 1.12.0 (`gallery/meta.html`) | 46 | 46 | 66 | 107 | 173 | 1,241 | 10 |

¹ Each use of a slot on a class counts once, including inherited and class-valued slots. A reference declared on an ancestor generally has just one arrow. Collection-only roots stay searchable and are left out of the overview.

² A global slot is counted here when no class uses its declaration. A class-local attribute with the same name has its own entry. The [slot tree](../how-to/trees.md) shows the hierarchy, declared endpoints and class-specific rules.

### Biolink

Start with [gene to disease association](../../gallery/biolink.svg). The opening view contains eight classes and seven links. **Focus filters → Follow participants** isolates the subject and object. Try **Slots** to browse the 328 unbound entries or all 588 global declarations. A class-only projection previously made those unbound entries invisible. The catalog shows the slot hierarchy independently of the class graph. [Profile](../../src/linkml_atlas/profiles/biolink.yaml) · [Source release](https://github.com/biolink/biolink-model/releases/tag/v4.6.0) · [Apache 2.0](../../examples/schemas/biolink/LICENSE)

### NMDC

Start with [DataGeneration](../../gallery/nmdc.svg) and choose **Follow inputs and outputs**. The two-hop trace has 12 nodes and 12 links. For a stress case, search for `Biosample`. It has 337 outgoing class references, many to the same value classes. Open Biosample.lat_lon (`gallery/nmdc.html#class=Biosample&field=lat_lon`) and choose **Show only this link** to see the single arrow to GeolocationValue. Both branch and relationship filters accept the field name and the printed title. The release is tagged 11.27.0 and the packaged YAML's own version field says 0.0.0. The profile displays the release tag and the normalized graph retains the source value. [Profile](../../src/linkml_atlas/profiles/nmdc.yaml) · [Source release](https://github.com/microbiomedata/nmdc-schema/releases/tag/v11.27.0) · [CC0](../../examples/schemas/nmdc/LICENSE)

### MIxS

Open [MimsSoil](../../gallery/mixs.svg) and filter its 98 scalar attributes by field name, range or declaring class. **Follow inherited fields** traces the parent and mixins. The 344 class-valued fields are on the collection-only `MixsCompliantData` wrapper. Search for it to browse those collections. The 651 arrows in the overview all represent inheritance or mixins.

Many combinations share the same initial words. Atlas wraps class names across up to three lines and preserves both ends of very long names. All 347 MIxS captions are distinct in the tested input. With repeated attributes stored once, the current file occupies about 6.3 MiB including field constraints, examples, enum choices and the offline viewer. The build reconstructs the graph and compares every field to the ordinary JSON representation. [Profile](../../src/linkml_atlas/profiles/mixs.yaml) · [Source release](https://github.com/GenomicsStandardsConsortium/mixs/releases/tag/v7.0.1) · [CC0](../../examples/schemas/mixs/LICENSE)

#### Matrix of all 13 checklists

Interactive matrix (`gallery/mixs-matrix.html`) · [Full SVG](../../gallery/mixs-matrix.svg) · [CSV](../../gallery/mixs-matrix.csv) · [Controls and generation](../how-to/compare.md#compare-multiple-classes-in-a-matrix)

The preset contains the 13 direct subclasses of `Checklist` in MIxS 7.0.1. Environmental extensions and combined classes remain available through the picker. Of 116 distinct fields, 27 are shared by all 13 checklists, 10 are required everywhere and 11 occur in only one checklist. Counting absent cells as a status, 94 fields vary. Restricting the test to classes that define each field leaves 43 fields with mixed statuses.

| Status | Cells across all 13 checklists | Fields with this status in at least one checklist |
| --- | ---: | ---: |
| Required | 189 | 38 |
| Recommended | 338 | 76 |
| Optional | 203 | 50 |
| Absent | 778 | 89 |

The 1,508 cells each have one status. The field counts overlap. For example, `num_replicons` is required for MIGS bacteria, recommended for MIGS virus, optional for MIGS eukaryote and absent from the other ten. Four other fields also exhibit all four statuses.

![Five fields showing all four statuses across the 13 direct checklist classes](../../gallery/mixs-matrix-preview.svg)

[Data tests](../../tests/class-matrix-data.cjs) compare the preset against direct subclasses and verify every status against effective fields. [Viewer tests](../../tests/class-matrix.cjs) exercise the picker, filters, inspection, keyboard navigation, paginated results and export. Selecting every class in this release gives 347 columns and 1,178 distinct fields.

#### Checklist and field clusters

Collapsible overview (`gallery/mixs-overview.html`) · [Overview SVG](../../gallery/mixs-overview.svg) · Expanded trees (`gallery/mixs-clustered.html`) · [Controls and algorithm](../how-to/compare.md#cluster-matrix-rows-and-columns)

With shared presence and [similarity cuts](../how-to/compare.md#collapse-and-expand-matrix-groups) of 50% for fields and 70% for checklists, the 116 × 13 matrix fits into 11 rows × 6 columns. Each cut includes joins whose average similarity reaches the threshold. Select **28/40** where the eight fields including `encoded_traits` meet the five MIGS checklists. Of those 40 cells, 3 are required, 13 recommended, 12 optional and 12 absent. Expand either axis to inspect the original fields or checklists. The [cut controls test](../../tests/cut-viewer.cjs) exercises the interactive overview.

These results use all 116 fields and all 13 direct checklist classes. The matrix shows the same data in both modes. The definition of a match changes.

| Measure | Closest populated pair | Matches / union | Similarity | Distinct field profiles | Groups of at least two identical profiles |
| --- | --- | ---: | ---: | ---: | ---: |
| [Shared presence](../../gallery/mixs-clustered.svg) · [CSV](../../gallery/mixs-clustered.csv) | MigsBa and MigsEu | 57 / 61 | 93.4% | 25 | 15 |
| [Exact status](../../gallery/mixs-clustered-status.svg) · [CSV](../../gallery/mixs-clustered-status.csv) | MigsOrg and MigsPl | 49 / 54 | 90.7% | 51 | 16 |

MigsBa and MigsEu differ in status on six shared fields, so their exact status similarity is 51/61 (83.6%). MigsOrg and MigsPl agree in status on all 49 shared fields.

In the row tree, six fields occur on exactly `MimarksC`, `MimarksS` and `MimarksCMisip`. Those checklists require `target_gene` and recommend `chimera_check`, `pcr_cond`, `pcr_primers`, `seq_quality_check` and `target_subfragment`. Another group contains 16 fields found only on `MimsMisip` and `MimarksCMisip`. Switching to exact status separates those into five required, nine recommended and two optional fields.

[Algorithm tests](../../tests/class-cluster.cjs) check merge distances, weighting, ties, empty profiles, input order and the full 347-class projection. [Interaction tests](../../tests/cluster-viewer.cjs) check the ordered cells, both trees, branch selection, matching groups, filters, field inspection, CSV and SVG exports.

#### Compare MIxS checklists

The interactive comparison (`gallery/mixs-comparison.html`) uses the LinkML Runtime definitions from MIxS 7.0.1. The first two examples compare checklists directly. The last holds the checklist fixed and changes the environmental extension. Each count covers effective fields, including inherited fields. The final three numeric columns divide up the shared fields.

| Class A and class B | Shared | A only | B only | Different constraints | Guidance only | Same rules | All rows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| MIMS and MIGS bacteria (`gallery/mixs-comparison.html`) | 44 | 2 | 15 | 4 | 11 | 29 | [CSV](../../gallery/Mims-vs-MigsBa.csv) |
| MIGS bacteria and MIGS eukaryote (`gallery/mixs.html#left=MigsBa&right=MigsEu`) | 57 | 2 | 2 | 2 | 4 | 51 | [CSV](../../gallery/MigsBa-vs-MigsEu.csv) |
| MIMS + Soil and MIMS + Water (`gallery/mixs.html#left=MimsSoil&right=MimsWater`) | 50 | 48 | 75 | 1 | 0 | 49 | [CSV](../../gallery/MimsSoil-vs-MimsWater.csv) |

- **MIMS and MIGS bacteria** share four fields that MIGS bacteria requires. MIMS recommends `assembly_qual`, `assembly_software` and `number_contig` and leaves `ref_biomaterial` optional. Only MIMS includes `mid` and `size_frac`. Of the 15 fields unique to MIGS bacteria, two are required, `isol_growth_condt` and `num_replicons`.
- **MIGS bacteria and MIGS eukaryote** each have 59 fields. Bacteria requires `num_replicons` and `ref_biomaterial`, which are optional for eukaryote. Bacteria alone has `encoded_traits` and `rel_to_oxygen`. Eukaryote alone has `ploidy` and `propagation`.
- **MIMS + Soil and MIMS + Water** differ on just one shared field. Expand `elev` to see how Soil requires elevation while Water and the MIMS mixin recommend it. The two combined classes have 98 and 125 fields respectively.

The [rule tests](../../tests/class-rules.cjs) exercise all 78 pairs among the 13 direct subclasses of `Checklist`. Across those pairs, the only observed differences in shared rules were required status with its associated cardinality, and recommendation. The [viewer tests](../../tests/class-comparison.cjs) cover filtering, class-valued fields, row inspection, inheritance, swaps, CSV downloads and shared excerpts. See [matching rules and limits](../how-to/compare.md#compare-classes-side-by-side).

### LinkML metamodel

Open [schema_definition](../../gallery/meta.svg), then **Follow class definitions**. Search for `ArrayExpression` to find `array_expression`. Its `maximum_number_dimensions` field accepts integer or boolean. The previous projection drew an arrow to `Anything`. Atlas now recognizes simple scalar or enum alternatives under a `linkml:Any` wrapper and retains the original range expression in JSON. More complex expressions keep their declared range. The layered layout also widens nested self-links around neighboring badges. [Profile](../../src/linkml_atlas/profiles/meta.yaml) · [Source release](https://github.com/linkml/linkml-model/releases/tag/v1.12.0) · [CC0](../../examples/schemas/meta/LICENSE)

## What was checked

[The reproducible build](../../tools/gallery.py) verifies the [pinned files](../../examples/schemas/sources.json), loads each schema twice with LinkML Runtime 1.12.1, checks the packed HTML against the resolved model, and runs four JavaScript suites.

- [Geometry](../../tests/generalization.cjs) checks eight drawings per schema. It measures the opening view, its trace preset, two full overviews (layered and fCoSE), and the focused community and type layouts with groups both open and closed. All 32 had finite geometry, valid endpoints, zero overlapping node, header or badge boxes and zero route segments crossing the interior of an unrelated box. Line-to-line crossings can still occur. Large network views place badges first and check nearby obstacles during routing to avoid building a visibility graph over every corner for each link.
- [Viewer tests](../../tests/generalization-viewer.cjs) open the actual generated files in jsdom, exercise search, controls, attributes, slot navigation where available, SVG export and selective HTML preview. Each reduced file reopens independently with the intended nodes and links. The four opening views contain 8, 11, 4 and 10 nodes respectively.
- [Profile tests](../../tests/test_profiles.py) and [viewer isolation tests](../../tests/profile-viewer.cjs) check automatic selection, overrides, validation, unrelated schemas that reuse class names, record labels, document and inferred link behavior, clustering and export boundaries. The Acme regression fixture retains 32 nodes, 43 authored links and 10 additional inferred links.

**Scope.** These are schema-level tests on specific releases. They do not establish compatibility with instance serializations from those four projects. Instance testing used Acme, the film archive and small purpose-built fixtures. Atlas does not validate data, infer all logical constraints or fully represent alternate class ranges and enum semantics. The separate LOKF importer still needs the LOKF parser for Markdown bundles. Its output is ordinary data for the profiled generator.
