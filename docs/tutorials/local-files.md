# Build a graph from two YAML files

Make a tiny library where two books share an author. You’ll see how a reference in one file becomes a link in the graph, then deliberately break that reference and repair it.

## Meet the two files

Download [shelf.yaml](files/shelf.yaml) and [books.yaml](files/books.yaml). Save them as plain text with their original filenames. You can do this tutorial in a browser and any text editor.

**shelf.yaml** is the schema. It describes what a book and an author can contain. Look for this part of the Book definition.

```yaml
author:
  range: Author
  required: true
```

**books.yaml** is the data. Look at the two `author` entries. They both contain `a1`. Near the bottom of the file, Ada Park has `id: a1`. Predict how many author records you’ll see.

## Open the schema first

1. Go to [Open local files](https://www.nolan-nichols.com/linkml-atlas/open/). Under **LinkML schema**, choose **shelf.yaml**. Leave the other inputs empty.
2. Choose **Open in Atlas**. The first run downloads the browser engine. Wait for **Viewer ready**.
3. Find **Book** and **Author**. Select the **author** arrow. Its cardinality is **1**, so each book needs one author.
4. Open **Classes** and search for `Shelf`. This root holds the collections of books and authors. Atlas leaves that wrapper out of the opening graph. Close the model browser with **×**.

## Add the books

1. Keep the same schema selected. Under **Instance data**, choose **books.yaml** and select **Open in Atlas** again.
2. Choose **Instances** and **All**. You should see *Winter Light* and *River Walk*, each pointing to **Ada Park**. There are three records and two links.
3. Select **Ada Park**. Both books reference the same record. The position of the author at the end of the file didn’t prevent either reference from resolving.

## Find and fix a broken reference

Save a copy of **books.yaml** as **broken.yaml**. In the *River Walk* entry only, change `author: a1` to `author: a2`. Keep the author’s own ID unchanged.

Choose **broken.yaml** under **Instance data** and rebuild. Read the warning above the viewer. In **Instances → All**, follow the second book’s arrow to the unresolved `a2`. That placeholder shows exactly which link needs attention.

Reopen the original **books.yaml**. Check that the warning disappears and the two books point to one author again. Choose **Download standalone HTML**, open the downloaded file and switch to **Instances** to see your library offline.

Next, [open a schema with imports](../how-to/open.md) or [see how Atlas handles identifiers and references](../reference/inputs.md).
