# Review changes between releases

Compare two versions of the same model to find structural changes that may affect people who supply or consume records. To compare two classes in one release, use [Compare classes](compare.md) instead.

## Choose a baseline

Open the [Film demo](https://www.nolan-nichols.com/linkml-atlas/demo.html) to try the workflow with a baseline already included. For your own releases, follow the [Python setup instructions](generate.md) and pass the current schema first and the earlier schema after `--compare`.

```bash
.venv/bin/python generate.py examples/film.yaml --compare examples/previous.yaml --focus Movie -o film-review.html
```

Keep the imports used by each release beside that version. Open the HTML and choose **Versions**. If that control is missing, check that the viewer includes a baseline. If Atlas reports different schema IDs, confirm the files belong to the releases you intended to compare.

## Investigate a changed requirement

1. Review the counts of changed, added and removed items. The bundled Film comparison reports **12 changes**.
2. Search for `Movie.released` and choose the change. Compare **Before** and **After**. The year went from `integer [0..1]` to `integer [1]`. Existing movies without a year need review.
3. Choose **Changes** to return to the affected classes. Choose **All** to see surrounding classes. Check **Schema → Classes** to see the requirement in the current model.
4. Record the class, field, old and new rules, and a concrete check for data owners. For the Film change, count records missing a release year before adopting the new schema.

## Investigate a new relationship

In the demo’s dataset selector, choose **LOKF**. Choose **Versions** and search for `Concept.superseded_by`. The change adds an optional link from Concept back to Concept. A self-link on the class diagram means that one concept can point to another concept. It does not require a record to point to itself.

## Decide what still needs testing

Atlas matches displayed classes, fields and relationships by ID. A rename can appear as a removal and an addition. Check those pairs before describing a breaking change. The comparison covers structure, field patterns, numeric bounds and explicit choices in matched enumerations used by displayed fields. Long choice differences show three entries per side plus a count.

Review documentation, mappings, enum meanings, external code sets and additional rules separately. Validate representative old records against the new schema before deciding whether a migration is necessary. A **Full dataset** download includes the baseline. [Check the export scope](../reference/exports.md) before sending the review.
