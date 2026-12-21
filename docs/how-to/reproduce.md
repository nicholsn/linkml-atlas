# Rebuild and verify the examples

Run the same checks used to publish Atlas, then produce local copies of the demos, gallery and guide.

## Prepare a checkout

Complete [the Python setup](generate.md#set-up-atlas) and install Node.js 22. In the active virtual environment, install the checkout in editable mode with the `site` extra to include the guide renderer. Use `'.[site,lokf]'` if you also plan to [import Markdown bundles](lokf.md).

```bash
python -m pip install -e '.[site]'
npm ci
python -B tools/review.py --write-examples
```

The [review harness](../../tools/review.py) rebuilds the examples in a temporary copy, runs the Python and JavaScript tests, compares reference figures and measurements byte for byte, and verifies the standalone HTML checksums. With `--write-examples` it also copies the verified viewers into the checkout. Omit the flag to run checks alone.

Open `demo.html`, `acme.html` or `gallery/index.html` in your browser. For the source inputs and expected results, see the [schema evaluation](../reviews/generalization.md), [Acme layout review](../reviews/acme-review.md), [product review](../reviews/product-review.md) and [earlier prototype findings](../reviews/review-plan.md).

## Investigate a failure

After building the examples, run the relevant check directly. For example, the following commands cover schema projection, synchronized selections and graph paths.

```bash
python -B -m unittest discover -s tests -v
node tests/hierarchy-sync.cjs
node tests/path-viewer.cjs
```

For just the gallery, run `python -B tools/gallery.py`. This regenerates the gallery viewers, SVGs and comparison files from [pinned schema snapshots](../../examples/schemas/sources.json). Check the [test sources](https://github.com/nicholsn/linkml-atlas/tree/main/tests) for targeted checks.

If a reference changes, inspect the outputs and confirm the change is intentional. The `--update-viewer-checksums` option records new HTML checksums after the other checks pass.

## Check a wheel in a fresh environment

Build a wheel and install it into a fresh environment to check that the distribution contains the viewer assets, profiles and example files. Run the following on macOS or Linux from the project root. Use a new output directory for each build so the wildcard selects a single wheel.

```bash
python -m pip wheel --no-deps . --wheel-dir build/wheels
python -m venv build/wheel-test
build/wheel-test/bin/python -m pip install build/wheels/*.whl
(
  cd build/wheel-test || exit 1
  bin/gen-atlas --demo -o demo.html
  bin/gen-atlas --acme -o acme.html
)
```

Open the two HTML files in `build/wheel-test/`. Check that the Film demo opens on Movie and the Acme view opens on Weekly Active Users. Both use the base installation.

## Preview the website

Choose a new output directory. The following commands mirror the Pages build and serve it on your computer. The browser asset step downloads the engine and package dependencies for **Open local files**.

```bash
python -B tools/review.py --pages-dir build/site
python -B tools/browser_assets.py build/site
python -m http.server 8000 --bind 127.0.0.1 --directory build/site
```

Open [the local guide](http://127.0.0.1:8000/guide/) while the server is running. Check a tutorial link, search for a command and try the file picker. Stop the server with Ctrl + C.

To add a guide page, put its Markdown file in the appropriate section under `docs/`. Start with a single level-one title, a short summary and level-two headings for its sections. Add the link in [GUIDE.md](../../GUIDE.md). The Pages build checks the contents list, local links, section anchors and previous guide bookmarks.
