# Visualization profile settings

A profile is a YAML or JSON object controlling presentation and shortcuts in a generated viewer.

## Selection and precedence

[Configure a visualization profile](../how-to/profiles.md) gives a working example. The [profile loader](../../src/linkml_atlas/profiles/__init__.py) checks field types strictly and rejects unknown keys.

| Generator argument | Profile source |
| --- | --- |
| Omitted | Exact schema ID lookup in [defaults.yaml](../../src/linkml_atlas/profiles/defaults.yaml). Only LOKF currently has an automatic profile. Unlisted schemas use generic settings. |
| `--profile none` | Generic settings, even for a registered schema. |
| `--profile film` | A bare name without an extension selects a profile bundled with the installed package. |
| `--profile review.yaml` | Explicit file path, relative to the working directory or absolute. |

An explicit profile replaces the automatic selection. The [command line](cli.md) can override the profile's focus and layout. Rebuild the viewer to pick up a changed profile. **Open local files** in the browser always uses generic settings.

## Bundled profiles

| Name | Initial class | Distinctive settings |
| --- | --- | --- |
| [film](../../src/linkml_atlas/profiles/film.yaml) | `Movie` | Groups by type, adds the release year to movie labels and offers a cast trace. |
| [lokf](../../src/linkml_atlas/profiles/lokf.yaml) | No profile focus | Concepts layer, record labels, dependency trace, community settings and inferred links. |
| [biolink](../../src/linkml_atlas/profiles/biolink.yaml) | `gene to disease association` | Participant trace and fCoSE. |
| [nmdc](../../src/linkml_atlas/profiles/nmdc.yaml) | `DataGeneration` | Inputs and outputs trace and fCoSE. |
| [mixs](../../src/linkml_atlas/profiles/mixs.yaml) | `MimsSoil` | Three comparison pairs and a 13-checklist matrix. |
| [meta](../../src/linkml_atlas/profiles/meta.yaml) | `schema_definition` | Class definition trace and fCoSE. |

## Top-level settings

All top-level settings are optional. Use the exact key spelling below. Text fields require a nonblank string unless stated otherwise. Quote a release such as `"2.0"` so YAML treats it as text.

| Key | Type and effect |
| --- | --- |
| `schemaId` | String. When present, must equal the schema's `id`. |
| `shortName` | String displayed in the dataset selector. |
| `release` | String displayed in place of the source version. The graph retains the schema version. |
| `attribution` | String shown under **Source and notation**. |
| `focus` | Exact class ID in the current schema. |
| `layout` | One of `auto`, `right`, `down`, `fcose`, `cose`, `radial`, `types`, `communities`. |
| `labels` | Ordered list of [record label rules](#record-labels). |
| `comparisons` | List of objects with `label`, `left` and `right`. The last two are distinct class IDs. |
| `matrices` | List of objects with `label` and `classes`, an ordered list of at least two distinct class IDs. Matrix uses the first set by default. |
| `trace` | One shortcut in **Focus filters**. |
| `communities` | Object controlling inputs to community detection. |
| `documents` | Object defining a [document layer](#document-layer). |
| `inferred` | Object describing [inferred links](#inferred-links) supplied separately. |

Comparison and matrix presets populate controls. Use `--compare-classes` or `--matrix` to open a specific panel at launch.

## Record labels

Each item in `labels` is a rule. Atlas uses the first rule that yields a label. The generic fallback checks `name`, `title` and `label` in order, then uses an explicit identifier or the class label.

| Rule key | Type and effect |
| --- | --- |
| `classes` | Optional nonempty list of exact class IDs. Omit for all record classes. |
| `slots` | Required nonempty list of value fields. The first available value wins by default. |
| `join` | Optional text separator, which may be empty. All listed values must be available for this rule to apply. |
| `format` | `text` by default. `date` takes the first ten characters. `basename` takes the last path segment after removing trailing slashes. |
| `detailSlot` | Optional value field for a subtitle. |
| `detailFormat` | Same choices as `format`, defaulting to `text`. |

Nulls and empty strings count as missing. With a class restriction, each named class must have at least one candidate value field. Joined fields and any detail field must all exist as value fields on that class.

## Trace and community settings

| Key | Type and effect |
| --- | --- |
| `trace.label` | Required shortcut name. |
| `trace.predicates` | Required nonempty list of displayed relationship labels. The shortcut appears only when every label is present in the current layer. |
| `trace.flow` | `out` by default, or `in` or `both`. The command-line equivalents are `outgoing`, `incoming` and `both`. |
| `trace.hops` | Integer from 1 to 10, default 3. |
| `communities.containers` | List of record class IDs to group separately. Default empty. |
| `communities.ignore` | List of displayed relationship labels excluded from clustering. The edges remain visible and traversable. Default empty. |

## Document layer

The `documents` object marks members of a root collection as documents. The viewer can switch between those members with external targets and the full record graph.

| Key within `documents` | Type and effect |
| --- | --- |
| `root` | Required class ID marked `tree_root`. |
| `slot` | Required class-valued field on that root identifying members. |
| `titleSlot`, `fallbackTitle` | Optional root field supplying a collection title and fallback string. The default fallback is `Document collection`. |
| `baseSlot` | Optional root field supplying the local IRI prefix. |
| `externalSchemes` | List of URI schemes without the colon, such as `[https, urn]`. Default empty. |
| `label`, `plural` | Singular and plural interface names, defaulting to `Document` and `Documents`. |
| `hint` | Optional description of the document layer. |
| `descriptionSlot` | Optional field displayed as the document's description. |
| `bodySlot`, `bodyLabel` | Optional field shown as expandable text and its heading. The heading defaults to the field name. |

A missing document reference with an allowed scheme can appear as an external target. The local prefix takes precedence. Missing local references generate warnings. A URL in an ordinary scalar field creates no node.

## Inferred links

The `inferred` object requires a display `label` and a `relationshipId` identifying the relationship. Its optional `descriptions` mapping supplies text keyed by the evidence's `origin`. For example, the LOKF profile uses `relatedTo` and `Concept.relatedTo`.

The separate `--inferred-links` file is a JSON array. This entry comes from the [Acme snapshot](../../examples/acme-links.json).

```json
[
  {
    "source": "https://acme.example/knowledge/datasets/events",
    "target": "https://acme.example/knowledge/tables/user-events",
    "document": "datasets/events.md",
    "origin": "prose",
    "href": "/tables/user-events.md",
    "text": "User Events"
  }
]
```

Each object requires string `source` and `target` IDs for resolved local records. With a document layer, both must be members. The generator rejects repeated directed pairs and pairs that already have an authored edge with that label. Remaining keys travel as evidence. **Inferred links** starts off in the viewer.
