# Open local files and resolve errors

Use the [local-file workspace](https://www.nolan-nichols.com/linkml-atlas/open/) to explore a LinkML schema and optional data without installing software or uploading your files.

## Load the schema and its imports

1. Choose the main YAML or JSON file under **LinkML schema**. If you want to check that your browser can start the engine first, use **Try the film files**.
2. Under **Imported schemas**, select the local YAML dependencies together, including files imported by other dependencies. For example, `imports: [base]` needs `base.yaml`. Atlas includes `linkml:types`.
3. Leave **Instance data** empty and choose **Open in Atlas**. When the viewer appears, open **Classes** and check for a class defined in an imported file.
4. To add records, choose one YAML or JSON document under **Instance data**. Choose **Open in Atlas** again, review any warnings and switch to **Instances**. Use **All** if the opening neighborhood hides a record you expect.

For imports in nested folders, remote imports, custom profiles, a comparison baseline or files totaling over 25 MB, [generate the viewer with Python](generate.md).

## Resolve a loading problem

| Message or symptom | What to check |
| --- | --- |
| The browser engine could not start | Check your connection to the Atlas site. Reload the page and try the Film files before choosing your own files. |
| Missing schema import | Check spelling and case, and include every referenced local file. A folder path in an import requires the CLI. |
| Select each schema filename only once | Remove duplicates. Keep the main file out of **Imported schemas**. |
| Exactly one `tree_root` is required | Check the combined schema for a single root class. Supply an object with that class’s fields at the top level. |
| Duplicate record identifier | Give each record a unique ID. Refer to an existing record by its ID where a reference is expected. |
| Unresolved reference | Check the ID against the target record, including its prefix and case. The placeholder in the drawing identifies the missing endpoint. |
| Unexpected or missing fields | Match the schema’s field names and nesting. Check the [accepted input shapes](../reference/inputs.md) and validate the data with your LinkML tools. |

## Keep or clear the result

The engine reads your selected files in memory. **Clear workspace** removes them and the current viewer from the page. Files you already downloaded remain on your device.

Use **Download standalone HTML** above the viewer to keep the original generated file. To preserve later edits to the drawing, use **Views** inside the viewer and [download the current view](share.md). For a smaller file that omits private data, [review a subgraph](redact.md) before sharing it.

For practice with known inputs, [build a library graph](../tutorials/local-files.md).
