# Generate an offline viewer

Use the Atlas command line to build a self-contained HTML file with nested imports, custom settings or a release comparison.

## Set up Atlas

To work with local files without installing Python, [open them in the browser](open.md). For command-line generation, use Python 3.12. Run these commands in a terminal on macOS or Linux. If you already have the project, start in its root directory and skip the first two commands.

```bash
git clone https://github.com/nicholsn/linkml-atlas.git
cd linkml-atlas
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

On Windows, create the environment with `py -3.12 -m venv .venv` and substitute `.venv\Scripts\python.exe` for `.venv/bin/python` in the examples.

## Build from a schema and its imports

Pass the main schema file. Keep the directory structure of its imports. The [film schema](../../examples/film.yaml) imports `base`, so [base.yaml](../../examples/base.yaml) must stay alongside it. Remote imports must be reachable during generation.

```bash
.venv/bin/python generate.py examples/film.yaml --focus Movie -o build/film.html
```

Open `build/film.html` in a browser. You should see **Movie** and its neighbors. For your schema, substitute the path and exact class name. Omit `--focus` for the profile default or the full schema overview. Quote class names that contain spaces.

## Start at a record

Add [one YAML or JSON document](../reference/inputs.md) and use the record identifier from that document.

```bash
.venv/bin/python generate.py examples/film.yaml --data examples/data.yaml \
  --focus Movie --focus-record movie:after-rain \
  --ir build/film.json -o build/records.html
```

The viewer opens **Instances** at After Rain. Switch to **Schema** to see Movie. If the generator reports an unknown record, omit `--focus-record`, rebuild and look up the exact `id` in `instances.nodes` in the JSON output.

For a large dataset, add `--start-alone` to open just the selected record, then [expand branches](trace.md). For an overview, replace both focus arguments with `--all-records --layout communities`.

## Compare schema versions

Put the current file first and supply the older file with `--compare`. Keep each version's imports with that version.

```bash
.venv/bin/python generate.py examples/film.yaml --compare examples/previous.yaml \
  --focus Movie -o build/releases.html
```

Open **Versions** and [review the changes](versions.md). The Film example shows 12 changes, including the new Screening class. If Atlas warns about different schema IDs, check the two input paths before interpreting the results.

## Open a specific pair

Use two distinct class IDs from the current schema. This [MIxS viewer](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs-comparison.html) opens on MIMS and MIGS bacteria.

```bash
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml \
  --profile mixs --compare-classes Mims MigsBa \
  --schema-license examples/schemas/mixs/LICENSE -o build/pair.html
```

## Open a clustered matrix

List the classes in the desired starting order. These cuts group fields at 50% similarity and classes at 70%. Omit the cuts and add `--cluster both` to start with all leaves visible.

```bash
.venv/bin/python generate.py examples/schemas/mixs/mixs.yaml --profile mixs \
  --matrix Mims MigsBa MigsEu MigsOrg MigsPl MigsVi Mimag Misag Miuvig \
    MimarksC MimarksS MimsMisip MimarksCMisip \
  --cut-rows 50 --cut-columns 70 \
  --schema-license examples/schemas/mixs/LICENSE -o build/checklists.html
```

The [interactive overview](https://www.nolan-nichols.com/linkml-atlas/gallery/mixs-overview.html) shows the same 13 checklists. [Change the measure or export a filtered matrix](compare.md).

## Distribute the result

Open the finished HTML locally to verify its starting view. The recipient needs only a browser. Both the HTML and optional JSON include the full input projection, even with a narrow starting focus. To share fewer records, [preview and export a subgraph](redact.md).

See [command-line options](../reference/cli.md) for allowed combinations and defaults.
