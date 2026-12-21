# Atlas rebuild and persona review

**Historical record.** The [December 16 review](product-review.md) covers the current release. The earlier four-change result below predates field pattern comparisons. The regenerated LOKF comparison now shows nine changes.

**December 14 follow-up.** The [full Acme review](acme-review.md) supersedes the five-node LOKF example and test counts below. The original findings document the first prototype review.

This review uses simulated tasks. It does not claim feedback from recruited users. Use the same tasks to run a moderated review with a colleague. Give them only the task column, record wrong turns and time to first correct answer, and check their answer against the source.

## Work graph

```mermaid
flowchart LR
  A[SchemaView and input validation] --> B[Typed multigraph]
  B --> C[Focus and inheritance]
  B --> D[Record and role mapping]
  B --> E[Version comparison]
  C --> F[ELK layout and SVG]
  D --> F
  E --> F
  F --> G[Persona tasks and evidence]
  G --> H{Pass all tasks?}
  H -->|No| I[Minimize failure and add regression]
  I --> B
  H -->|Yes| J[Package offline demo]
```

Keep two distinct graphs. The work graph above schedules independent reviews once the data model is agreed. The data graph keeps class, slot, record and relationship identities separate. Preserve direction, role names and parallel edges. Build focus, instance and comparison views as projections. An edge must always have both endpoints in its view. Collapsing a relationship is reversible only with two unambiguous endpoints.

## Review loops

1. **Establish a baseline.** Read the old generator, identify manual inheritance rules, hidden edge values, missing comparison and common overlap cases. Freeze a small fixture with a known answer for each task. Run the same code against the LOKF snapshot.
2. **Build the shortest useful path.** Resolve real schemas with SchemaView, select a class, change the radius and reset. Check topology against the input before tuning layout.
3. **Exercise each branch.** Test values and roles, changes, positioning and export independently. Use adversarial examples such as parallel edges, an implicit subject, a third participant, a mixin, a self-loop and a removed class.
4. **Review the result.** Capture the rendered SVG and interaction state. Log each failure with a reproducible case. Fix it at the source, rerun that task, then repeat the affected neighboring tasks.
5. **Release the demo.** Stop when the scripted tasks below pass, the generated file runs offline, and remaining limitations are recorded. Keep source and examples together so a new schema can repeat the loop.

## Acceptance tasks

| Reviewer | Task | Check |
| --- | --- | --- |
| Schema author | Explain the origin of the film name and the rule on the release year. | SchemaView resolves the imported mixin and the child's required refinement. A scalar is distinct from a reference. |
| Domain reader · 1 | Find Dataset in LOKF. Find its parent and child, expand one hop to two, then return to the full graph. | Concept and Table remain distinguishable. Extra degree makes a measurable difference on a connected example. Focus has no dangling links. |
| Figure editor · 2 | Change layout direction, move a node, revisit the view and export it. | ELK supplies stable positions. A saved position survives reload when browser storage permits it. Reset restores the automatic layout. Figure bounds include labels. |
| Data steward · 3 | Identify both of Mara's credits without merging them. | Distinct edge IDs and visible role values, including Narrator. Hiding values preserves the edges. |
| Graph modeler · 4 | Trace an inlined location and a screening through all its participants. | The owner supplies the missing source, the predicate supplies the edge label, and the third participant stays attached to a visible relationship node. |
| Release reviewer · 5 | Locate a removed class, an added attribute, and a tightened relationship. | Compare real inputs by stable ID. Show old and new values, preserve removed items and check that comparing a schema to itself is empty. |

A failed semantic check blocks the associated view. A visual failure returns to layout or rendering. A missed interaction returns to the controls. A simulated pass still leaves discoverability and human reading speed for a moderated session.

## Findings from the rebuilt demo

These results come from simulated tasks, automated checks and browser inspection on December 12, 2026. There were no recruited participants. The evidence establishes whether the tasks have correct answers in the viewer. It does not measure whether people will discover the controls or how quickly they can read a diagram.

| Persona | Finding and action | Evidence after the change |
| --- | --- | --- |
| Schema author | The earlier projection could drop inherited record links. Use SchemaView's induced slots for records and keep the declaring class on each field. | `Movie.name` comes from imported `Named`. `CreativeWork.released` is optional, while `Movie.released` is required. A regression also covers a keyed subtype with an inherited reference. [Movie figure](../../figures/movie.svg) |
| Domain reader · focus | Fitting the entire two-hop LOKF graph made labels too small. Open dense neighborhoods centered at a readable zoom and keep Fit available. | From `Dataset`, one hop shows 5 classes and 4 links. Two hops show 30 classes and 45 links. All shows 33 classes and 52 links with `Relation` represented by an edge. The inspector reports 17 inherited scalar attributes on Dataset. [Dataset figure](../../figures/lokf-dataset.svg) |
| Figure editor · layout | A whole node must include its field panel. ELK also needs space for edge badges. A focus ring initially obscured arrowheads, so it now sits under the routes. | 125 automatic layout cases passed. The browser restored a dragged position across reload. The interaction check reset a pinned node, changed direction and spacing, and captured six SVGs with their actual export bounds. |
| Data steward · edge properties | A long role used to truncate the billing order. Reserve separate lines for the first two properties. | The Cartographer has order 1 and Narrator has order 4 on separate edges between the same people and film. Hiding values preserves identities. An adapted Acme relation displays `hasPart` and `relation_label`. [Credits](../../figures/credits.svg) · [Acme](../../figures/lokf-records.svg) |
| Graph modeler · participant roles | Collapsing a multi-party record would lose a participant. Keep a visible node when the schema is ambiguous or contains a third participant. | `Screening` reaches movie, venue and host. The embedded `LocationUse` record uses its movie as subject, `filmed_in` as predicate and Portland as object. Expanding the edge keeps both ends. [Model tests](../../tests/test_model.py) |
| Release reviewer · comparison | Starting with 52 LOKF links obscured the four changes. Open Compare on affected classes and include before and after values for changed attributes. | The film example has 7 additions, 3 removals and 2 edits. It includes removal of `Award`, addition of `Movie.runtime_minutes` and a required `Person.works_for`. Comparing the same graph to itself returns zero. [LOKF comparison](../../figures/lokf-comparison.svg) |

### LOKF 0.11.0 → 0.12.0

| Element | Before | After |
| --- | --- | --- |
| `KnowledgeBundle.license` | `uriorcurie [0..1]` | `string [0..1]` |
| `Parameter.type` | `ParameterType [0..1]` | `string [1]` |
| `Verification.at` | `datetime [0..1]` | `datetime [1]` |
| `Concept.superseded_by` | Absent | `Concept → Concept [0..1]` |

This comparison covers displayed structural definitions. An individual [self-link figure](../../figures/lokf-change.svg) records the fourth change.

### Verification and next review

- [Python tests](../../tests/test_model.py) and [comparison tests](../../tests/test_compare.py) cover 13 cases using real schemas and controlled fixtures.
- [Geometry tests](../../tests/geometry.cjs) check visible endpoints, distinct routes, box overlap and routing through unrelated nodes. They exercise two directions, three spacings, both datasets and a crowded synthetic cast of 32 performers with 64 credits. Automatic geometry checks cannot establish label readability at every zoom. A manually dragged node can overlap another.
- [Interaction checks](../../tests/viewer.cjs) run the generated HTML with jsdom, exercise the controls, intercept the export button's Blob, parse the SVG and check labels and bounds. The browser's download event timed out during review. The files in [figures](../../figures/) were captured from that same export function and rendered independently. Saving through the browser's native download UI remains unconfirmed.
- The next moderated review should ask readers to find the two credits and the new self-link without coaching. Record misread arrow direction, confusion between selection and focus, time to the first correct answer and readability at their preferred window size. For any failure, keep the smallest example that reproduces it and rerun the related semantic, geometry and interaction checks.
