# Schema and instance inputs

Atlas reads LinkML schemas and optional instance documents in YAML or JSON. A schema alone is enough for class, slot and matrix views.

## Input channels

| Input | Open local files | Python generator |
| --- | --- | --- |
| Main schema | One `.yaml`, `.yml` or `.json` file with classes | Positional schema path |
| Imports | Standard bundled LinkML imports and user-selected YAML dependencies in one directory, with unique filenames | Relative imports resolved from the importing schema, plus accessible remote imports |
| Instances | One YAML or JSON file | `--data FILE` |
| Total selected file size | Up to 25 MiB (26,214,400 bytes) | Limited by available resources |
| Additional configuration | Generic display settings | Profiles, inferred links, starting views, notices and a previous schema |

The [browser workspace](https://www.nolan-nichols.com/linkml-atlas/open/) downloads its engine from the site. The worker processes selected files in memory with remote loading disabled. The [command line](cli.md) can access remote schema imports during generation.

## Document structure

With instance data, the combined schema needs exactly one class with `tree_root: true`. The document must be a mapping whose keys are fields on that root. A bare list of records cannot supply the root.

In the [library schema](../tutorials/files/shelf.yaml), `Shelf` declares `books` and `authors`. A minimal matching document looks like this.

```yaml
books:
  - id: b1
    name: Winter Light
    author: a1
authors:
  - id: a1
    name: Ada Park
```

| Shape | Interpretation |
| --- | --- |
| Literal or enum value | Property of a record or relationship |
| Scalar in a class-valued field | Reference to the target record by ID |
| Nested mapping in a single class-valued field | Embedded record |
| List in a multivalued field | Multiple values, records or references |
| Mapping keyed by ID in a multivalued class-valued field | The target needs an identifier or key. An explicit identifier inside an entry must match its map key. |
| Compact binary relationship | A relationship record needs exactly one source and one target. An inlining owner can supply the source when the model defines one unambiguous owner. |

## Record identity and warnings

Each record ID must be unique across the document. Atlas uses the identifier or key when available and a document path otherwise. It collects records before resolving links, so a target can appear later in the file. A compatible type designator can select a subclass by name or unambiguous class URI.

Duplicate identifiers, invalid keyed records and missing binary endpoints stop the build. An unresolved reference produces a placeholder and a warning. Unknown fields, an incompatible target class or an ambiguous type designator can also produce warnings. An unrecognized field is skipped. Atlas uses the expected class when it cannot resolve the type designator.

A successful drawing establishes what Atlas could project. Use a LinkML validator to check complete data conformance. See [loading problems](../how-to/open.md#resolve-a-loading-problem) and [how the model becomes a graph](../explanation/model.md).
