# LinkML Atlas product review

[Build the interactive examples](../../README.md#build-the-examples) to open the HTML files named below.

**December 16, 2026** · [Open the four-schema gallery](../../gallery/index.html) · Explore the Acme bundle (`acme.html`) · Open the isolated path (`acme-path.html`)

## Decision

Make Atlas the place where someone can answer **“What does this field mean here?”** and **“How do these two things connect?”** and share the evidence offline. Keep the diagram stable during lookup. Make a new drawing an explicit choice, give the user a way back, and make the contents of an export clear.

The strongest evidence came from two extremes. MIxS has 40,989 effective field uses, yet its class overview has no ordinary reference arrows. NMDC has 337 outgoing references on a single class. Drawing more detail on the canvas would make the second problem worse and leave the first one largely unsolved. The release adds a field inspector, a way to isolate one reference, shortest paths, navigation history and a broader release comparison. It keeps the existing layout engines.

## Who uses this and why

LinkML supports [modeling and generation](https://linkml.io/linkml/), [inheritance and refinement](https://linkml.io/linkml/schemas/inheritance.html), [controlled values](https://linkml.io/linkml/schemas/enums.html), [data validation](https://linkml.io/linkml/data/validating-data.html) and [property graphs with information on edges](https://linkml.io/linkml/howtos/model-property-graphs.html). Its [examples of use](https://linkml.io/linkml/examples.html) include both biomedical knowledge graphs and metadata for environmental samples and workflows. This makes the person modeling a class, the person filling in a spreadsheet and the person reviewing a graph distinct audiences.

These six personas are hypotheses about jobs people do. We ran task walkthroughs on the pre-change files and retested on generated HTML. Evidence comes from the pinned schemas, CLI runs, simulated browser interactions in jsdom and spot checks in a browser. No participants were recruited. Counts describe these fixtures. They provide no estimate of market share, adoption, completion time or how easily people discover a control.

## Walkthroughs and outcomes

### 1. Schema maintainer preparing a modeling discussion

**Task.** Explain why a Biolink gene–disease association has a narrower predicate than the global declaration. Check how the LinkML metamodel expresses an alternative range. Leave the original class drawing intact for the discussion.

**Before.** The Biolink participant preset correctly reduced eight classes and seven links to three classes and two links. Slots exposed the global `uriorcurie` range. Search for `predicate` filled 35 rows without the opening class. The model has 108 classes with this name and three effective ranges. In the metamodel, `maximum_number_dimensions` opened the correct owner but left 32 unselected attributes and a tooltip to inspect.

**Now.** Open the effective predicate (`gallery/biolink.html#class=gene+to+disease+association&field=predicate`). The selected association has a required `GeneToDiseasePredicateEnum` with three explicit options. Switch the use list to `uriorcurie`, or enter via **Slots → All slots → predicate → View field**. The metamodel example (`gallery/meta.html#class=array_expression&field=maximum_number_dimensions`) explains the integer or boolean choice in place. The [field tests](../../tests/field-viewer.cjs) check lookup, class switching and keyboard navigation.

**Remaining friction.** The list groups uses by field spelling. Independent local attributes can share a name. A future comparison should distinguish identity by declaration and mapping, and explain each refinement along a mixin chain.

### 2. Metadata steward preparing a submission

**Task.** Start with an unfamiliar MIxS soil checklist. Find required attributes, decide how to enter the season and library layout, and verify the origin and encoding of a field without leaving the checklist.

**Before.** The local list exposed all 98 inherited attributes. Searching globally for “library layout” or `MIXS:0000829` gave no result. `collection_date` presented 35 owners out of 325. Choosing the first `season` result moved the user to Agriculture with 160 rows. The four season values were absent from the viewer.

**Now.** In MimsSoil (`gallery/mixs.html`), **Attributes → Required only** leaves 12 rows. Search for season by its URI (`gallery/mixs.html#class=MimsSoil&field=season`), read the four explicit values and meanings, and follow the origin to Soil. Searching “library layout” resolves to `lib_layout` with 275 uses and four options. The `collection_date` result opens all 325 uses with the current class first. The same checklist has 56 field patterns and 73 fields with example values. [The regression](../../tests/field-viewer.cjs) compares the drawing before and after inspection.

**Remaining friction.** Recommended and optional fields remain distinct from required fields. A checklist export and a handoff to validation would help submission work. External code sets and computed enum rules can change which values are actually allowed.

### 3. Integration engineer connecting schemas to data

**Task.** Map the NMDC latitude and longitude slot to its value class. Then generate a fresh, unprofiled model with keyed samples and trace a missing reference.

**Before.** One hop from Biosample showed 13 classes and 339 links. Of the 337 outgoing references, 178 went to QuantityValue and 134 to TextValue. Filtering by “latitude” worked. The source key `lat_lon` matched neither branch nor focus filters. In a separate Project fixture, A1 → A2 → A3 rendered correctly and warned about missing A3. Its inspector looked like an ordinary instance with a synthetic status. A mistyped class failed without a suggestion.

**Now.** Open Biosample.lat_lon (`gallery/nmdc.html#class=Biosample&field=lat_lon`), check the URI, mappings and pattern, then choose **Show only this link**. The graph shows Biosample → GeolocationValue, two classes and one arrow. **Back** restores DataGeneration with 11 classes and ten links. Both filters now accept `lat_lon`. A3 is labeled **Unresolved reference** with an explanation. The CLI suggests close class and relationship names, reports malformed YAML as a command error and creates nested JSON output folders. [CLI tests](../../tests/test_focus.py) · [Profile isolation](../../tests/profile-viewer.cjs) · [NMDC interaction](../../tests/field-viewer.cjs)

**Remaining friction.** Atlas expects a mapping with one tree root for instance loading. The four gallery projects were tested as schemas. Their native instance serializations still need fixtures. The separate LOKF directory reader supplies ordinary data to the profiled generator.

### 4. Release reviewer checking downstream impact

**Task.** Locate a tightened field, a removed arrow and a set of edits that change acceptable data without changing the class graph. Decide what needs manual review.

**Before.** The film comparison (`demo.html`) correctly reported 12 edits and isolated the removed `Movie.awards` arrow. Searching the printed ID `Movie.released` gave no result. A controlled release changed the accession pattern, raised the concentration minimum from 0 to 10 and replaced pending with discarded. Atlas reported zero changes. LOKF 0.11.0 to 0.12.0 showed four structural changes.

**Now.** Compare accepts the printed change ID. The [controlled release](../../tests/test_fields.py) yields three changes, with before and after details. [LOKF](../../figures/lokf-comparison.svg) shows nine changes across eight classes. The five additional rows are edits to `by` on Exclusion, Generation, Refutation, Revision and Verification. The change list displays scope and warns if schema IDs differ. Comparing an input to itself yields zero. [Viewer regression](../../tests/viewer.cjs)

**Remaining friction.** Counts refer to changed declarations. The number of affected data records depends on the data. Atlas compares explicit members of matching enums referenced by displayed fields. Large deltas are abbreviated. Meaning changes, arbitrary rules, mappings, external values and compatibility judgments need separate review. For long patterns use the inspector because SVG cards shorten text.

### 5. Knowledge engineer explaining lineage

**Task.** Explain how the count computation reaches `user_id`, preserve the authored directions, then return to a manually arranged branch. Distinguish parallel film credits with the same endpoints.

**Before.** Starting at **Weekly Active Users count**, two hops yielded 31 nodes and 42 links. Outgoing only gave 26 and 29. Filtering to `derivedFrom` and `fields` gave six and five. Opening the fields branch brought all four siblings. Search discarded the previous branch undo stack.

**Now.** In Acme (`acme.html`), select the computation, choose **Find path**, enter `user id`, choose **Outgoing** and preview two hops. **Show path** keeps just the computation, User Events and user_id. Parallel choices allow selection of Narrator alone in the film graph. The [path suite](../../tests/path-viewer.cjs) checks direction, cycles, inferred layers, filters, parallel edges and 12,288 distances against an independent all-pairs algorithm. [Navigation tests](../../tests/branch-viewer.cjs) restore the camera, manually moved nodes and working Undo after search.

**Remaining friction.** Shortest means fewest eligible links. A bundle membership link can be technically short and semantically unhelpful. Choose the relationship filters first. The viewer selects one route among ties, with a choice of parallel links on that route. More route alternatives and weighted costs need separate design.

### 6. Publisher preparing a diagram for an external reader

**Task.** Share one lineage, check for unintended detail, then reopen the exact file as a recipient. Also publish a clustered view with a single approved group available for drill-down.

**Before.** Reviewed export already supported value exclusions, remaining-match highlighting and selective group expansion. Filtering six nodes to three required removing sibling fields manually. The full export included the complete dataset even from a small drawing, with a short text warning.

**Now.** The path opens with **3 nodes · 2 links** beside the preview option. Full dataset states **34 classes · 32 records**, with 43 authored links, 10 inferred links and the previous schema disclosed separately. Open the excerpt (`acme-path.html`), search for `event_name` and try **All**. Only the three included nodes are available. A file inspection confirms the three sibling names, Acme source URLs and SQL are absent. The selective group example (`acme-selective.html`) still opens only the approved group. [Preview tests](../../tests/share-preview.cjs) · [Group export tests](../../tests/expandable-share.cjs)

**Remaining friction.** Review displayed names, summary counts, geometry and surrounding context. Literal matching cannot identify every sensitive concept. A full download remains a separate choice. Previously saved views are tied to the data fingerprint. Retain older HTML to reopen views associated with older data.

## Product comparison

This is a comparison of documented workflows and design choices. The external products were assessed from their primary documentation, publications and repositories. Only Atlas received the task tests above.

| Tool and source | Useful precedent | Decision for Atlas |
| --- | --- | --- |
| [LinkML Mermaid ER diagrams](https://linkml.io/linkml/generators/erdiagram.html) | A schema can generate an ER diagram directly in a documentation workflow. | Keep a straightforward CLI and SVG. Put hundreds of inherited fields in a searchable inspector. |
| [ohi LinkML Playground](https://linkml.ohi.dev/playground/) and [documentation generator](https://linkml.ohi.dev/docs/generators/docs/) | ER diagrams and linked pages for schema elements can sit alongside linting and other generated outputs. | Give documentation authors direct links to a class-specific field. Leave editing and validation to dedicated tools. |
| [VOWL and WebVOWL](https://journals.sagepub.com/doi/10.3233/SW-150200) | Class circles and separately labeled properties give different concepts distinct visual forms. | Retain that visual vocabulary. Let the same field open from a yellow row or the inspector. Qualify inherited definitions with their owner. |
| [Protégé Usage view](https://protegeproject.github.io/protege/views/usage/) | A filtered, navigable list of references answers where a selected entity occurs. | Group field matches and let the reader pivot between effective definitions. LinkML name reuse makes the owner essential. |
| [DataHarmonizer](https://github.com/cidgoh/DataHarmonizer) | A local, LinkML-driven spreadsheet connects specifications with data entry and validation. | Put required status, examples, patterns and enum choices together. Keep the validation boundary visible. |
| [Stardog Explorer](https://docs.stardog.com/stardog-applications/explorer/) | Path expansion can connect two classes or two instances in their respective graphs. | Use the active schema or instance layer and spell out the search scope. Let either endpoint come from outside the current neighborhood. |
| [Neo4j Bloom](https://neo4j.com/docs/bloom-user-guide/current/bloom-visual-tour/bloom-scene-interactions/) | Selecting two nodes can reveal a shortest path. | Preview the steps before changing the canvas. Let the reader choose parallel relationships and restore the previous drawing. |
| [Cytoscape desktop](https://manual.cytoscape.org/en/stable/Finding_and_Filtering_Nodes_and_Edges.html) | A selected subnetwork can become its own network. | Make a focused answer independently explorable and spell out the exact extent of a reviewed download. |
| [oasdiff](https://www.oasdiff.com/) | Contract review distinguishes individual schema edits and breaking-change policies. | Surface changed constraints with before and after evidence. Defer automated compatibility classifications until LinkML-specific rules and fixtures exist. |

The combination worth keeping is effective LinkML definitions, reversible schema and instance exploration, and an offline excerpt whose recipient can explore only the included content. An editor, hosted graph store and data-entry application would each require separate workflows and operational commitments.

## Priorities and release decisions

The ranking weighs the consequence of a wrong answer, how many tasks encounter the problem, direct evidence and implementation cost. Reach below names the relevant jobs from this review. Effort is a relative engineering estimate. A small change reuses an existing view, a medium change adds one workflow, and a large change needs a new data contract or subsystem.

| Order | Opportunity | Reach and evidence | Effort | Decision |
| --- | --- | --- | --- | --- |
| 1 | Effective field lookup, constraints, enum choices and one-link isolation | Maintainer, steward, integrator and reviewer. Missing answers on all four schemas. | Medium | Shipped together because they use the same normalized definition. |
| 2 | Constraint-aware comparison | Reviewer and maintainer. A controlled release produced a false clean result. | Medium | Shipped using the field metadata from 1. |
| 3 | Filtered path between endpoints | Engineer, publisher and modeler. Three extra siblings after filtering, plus ambiguous parallel edges. | Medium | Shipped with an exact branch projection and offline replay. |
| 4 | Recover the prior drawing | All exploratory roles. Search discarded manual branch work. | Small | Shipped using validated saved-view snapshots, limited to 20 prior drawings per tab. |
| 5 | Export scope and input diagnostics | Publisher and integrator. Over-sharing and misreading placeholders have disproportionate consequences. | Small | Shipped counts, explicit warnings, suggestions and a labeled placeholder. |
| 6 | Compare two classes side by side and export a field checklist | Steward and maintainer. Many repeated definitions, uncertain preferred format. | Medium | Next experiment. Prototype a differences-only table for two MIxS checklists. |
| 7 | Inspect multiple candidate routes and summarize dense parallel links | Engineer and integrator. NMDC is dense and paths can tie. | Medium | Next experiment. Preserve individual arrow identities and test whether an aggregate obscures direction. |
| 8 | Validate records, resolve dynamic vocabularies or infer breaking changes | Integrator and reviewer. Material risk of misleading completeness. | Large | Defer. First collect real instance fixtures and define how results from a validator should map to field paths. |
| 9 | Another layout engine or general schema editor | No demonstrated blocker in this task set that requires either. | Large | Defer pending direct user evidence. |

## Reviewing a schema with a business owner

Two simulated personas reviewed the hierarchy mockups. The business owner needed to decide what a record must contain. The data modeler needed to show where each rule came from. Both accepted the revised design in the second round. This was a design walkthrough with no recruited participants.

**First round.** Option A put the tree beside the network. It kept connections visible, but the narrow inspector left the owner guessing whether to link to a record or enter one inline. Option B gave the tree and field table a dedicated browser, drawing on [Protégé’s class and property views](https://protegewiki.stanford.edu/wiki/Protege4Views). The extra space let both roles review a rule and its source together. We chose B with an explicit **Show in graph** action.

**Revised design.** The owner could expand a field to read allowed choices and their meanings in place. The modeler could compare the global declaration with the [slot rules for each class](https://linkml.io/linkml/schemas/slots.html). The tree follows [LinkML `is_a` relationships](https://linkml.io/linkml/schemas/inheritance.html). Mixins and class-local fields have separate labels. **Back** retraces the review path, which can cross branches of the hierarchy.

The dedicated browser opens first. **Beside graph** keeps the same tree available on wider screens for exploring the network. Use [Browse class and slot hierarchies](../how-to/trees.md) to repeat the checks in the [Film walkthrough](../../tests/hierarchy-viewer.cjs) and [gallery tests](../../tests/generalization-viewer.cjs).

| Review question | Evidence for a decision |
| --- | --- |
| Can a movie have an unknown release year? | Follow **Entity → CreativeWork → Movie**. `released` is optional on CreativeWork and required on Movie. |
| What should the owner supply for a studio and filming locations? | Movie links to an Organization for `studio` and can embed several LocationUse records. Expand `predicate` to distinguish `filmed_in` from `set_in`, then return to Movie with the prior selection intact. |
| Can a Biolink association use any predicate identifier? | Find `predicate` under `association slot`. Compare its global `uriorcurie` range with the required `GeneToDiseasePredicateEnum` on `gene to disease association`. Return to the filtered slot list without changing the drawing. |

## Evidence and next research

Run [the review harness](../../tools/review.py) following [the setup instructions](../how-to/reproduce.md). It regenerates the examples in a temporary copy, checks the [pinned inputs](../../examples/schemas/sources.json), runs the interaction and geometry suites and compares generated files byte for byte. [Measurements](../../gallery/measurements.json) cover 32 gallery drawings with zero measured node, header or badge overlaps and zero route intersections with unrelated boxes. Lines can still cross. A large overview can be unreadable at fit-to-screen scale.

Browser spot checks covered MIxS season lookup, NMDC reference isolation and Back, and Acme path preview, application and export counts. The automated tests inspect the HTML and SVG generated for download and reopen files offline. They do not certify OS download dialogs, assistive technology, device coverage or readability at every zoom.

For a moderated study, give each participant one of the tasks above without the control names. Record first action, time to a correct answer, backtracking, wrong interpretations and whether the participant can reproduce the answer from a shared file. In particular, ask a steward to distinguish the literal from the ontology meaning, a reviewer to explain what zero changes guarantees and a publisher to predict exactly what a recipient can expand. Inspect the exported file against that prediction. A mistaken disclosure should take priority over another convenience feature.
