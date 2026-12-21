# Configure a visualization profile

Give everyone who opens a generated viewer the same starting class, layout, record labels and optional shortcuts. Keep these choices in a separate YAML or JSON file so you can reuse them across builds.

## Try a bundled profile

From a [configured Atlas checkout](generate.md), select the [Film profile](../../profiles/film.yaml) by name.

```bash
.venv/bin/python generate.py examples/film.yaml --data examples/data.yaml \
  --profile film -o build/film-profile.html
```

Open the file. The graph starts at Movie, grouped by type. In **Instances**, After Rain has the release year as a subtitle. Choose another [bundled profile](../reference/profiles.md) only for its matching schema.

## Make a profile for a review

Suppose a reviewer needs to tell similarly named films apart and trace who employs the cast. Save the following as `review.yaml` in the Atlas project root.

```yaml
schemaId: https://example.org/film/archive
shortName: Film review
focus: Movie
layout: right
labels:
  - classes: [Movie]
    slots: [name, released]
    join: " · "
  - classes: [Movie]
    slots: [name]
trace:
  label: Find cast and employers
  predicates: [ActedIn, works_for]
  flow: both
  hops: 2
comparisons:
  - label: Check release requirements
    left: CreativeWork
    right: Movie
```

Run the generator with the new file.

```bash
.venv/bin/python generate.py examples/film.yaml --data examples/data.yaml \
  --profile review.yaml --focus-record movie:after-rain -o build/review.html
```

1. Check that **Instances** opens at **After Rain · 2025**. The first label rule needs both fields. The second uses the name alone when the year is missing.
2. Under **Focus filters**, choose **Find cast and employers**. You should see four nodes and five links. The first hop follows credits back to the actors. The second follows `works_for` to Atlas Films. Both directions are needed because the credits point *toward* the movie.
3. In **Schema → Compare classes**, choose **Check release requirements** to see how Movie refines CreativeWork.

## Adapt it to another schema

- Copy the schema's `id` into `schemaId`. Use exact class and field names for `focus`, `classes` and `slots`. Pick scalar fields for labels.
- Copy relationship labels as displayed in **Focus filters** into `predicates`. If the shortcut is missing, check that every label occurs in the active layer.
- Remove the example comparison or replace its class IDs. Add a named matrix with the format in [mixs.yaml](../../profiles/mixs.yaml).
- Rebuild the HTML after edits. Override just the launch settings with `--focus` or `--layout`. To check the generic behavior, replace the profile argument with `--profile none`.

The [profile reference](../reference/profiles.md) covers dates, document layers, community settings and inferred links.
