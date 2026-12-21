"""Rebuild the distributed examples in a temporary copy and check the results."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
PRESETS = (
    "--demo -o demo.html",
    "--acme -o acme.html",
    "--acme --layout radial -o acme-hubs.html",
    "--acme --all-records --layout communities -o acme-network.html",
    "--acme --flow outgoing --follow dependsOn --follow derivedFrom --hops 3 -o dependencies.html",
    "--acme --start-alone -o branches.html",
)
EXPORTS = (
    "viewer.cjs figures acme-lineage.html",
    "network-viewer.cjs figures",
    "group-viewer.cjs acme-groups.html figures",
    "expandable-share.cjs acme-selective.html",
    "visible-views.cjs acme-visible.html",
    "share-preview.cjs acme-reviewed.html",
    "path-viewer.cjs acme-path.html",
)
PAGES_PROFILES = ("biolink", "nmdc", "mixs", "meta")


def stage_pages(destination, build, viewers, references):
    """Assemble the public site from the verified build and selected source files."""
    from pages_chrome import with_navigation
    from pages_guide import render_guide
    from check_guide import check_guide

    destination.mkdir(parents=True, exist_ok=False)

    def copy(source, name):
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)

    def page(markup, name, *, viewer=False):
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(with_navigation(markup, name, viewer=viewer), encoding="utf-8")

    for name in sorted(viewers):
        page((build / name).read_text(encoding="utf-8"), name, viewer=True)
    for name in sorted(references):
        if name.parent == Path("gallery"):
            copy(build / name, name)
    for name in ("examples/schemas/sources.json", *(f"profiles/{key}.yaml" for key in PAGES_PROFILES)):
        copy(ROOT / name, name)
    for source in sorted((ROOT / "figures").glob("*.svg")):
        copy(source, source.relative_to(ROOT))
    for source, name in (("site.css", "site.css"), ("chrome.css", "chrome.css"),
                         ("film.css", "film.css"), ("film.js", "film.js"),
                         ("open.js", "open/open.js"), ("open-worker.js", "open/open-worker.js")):
        copy(ROOT / "pages" / source, name)
    for source, name in (("index.html", "index.html"), ("open.html", "open/index.html")):
        page((ROOT / "pages" / source).read_text(encoding="utf-8"), name)

    gallery = (ROOT / "gallery" / "index.html").read_text(encoding="utf-8")
    for name in ("product-review.md", "generalization.md"):
        gallery = gallery.replace(f'href="../{name}"',
                                  f'href="https://github.com/nicholsn/linkml-atlas/blob/main/{name}"')
    page(gallery, "gallery/index.html")
    copy(ROOT / "pages/guide.css", "guide/guide.css")
    for name, content in render_guide(ROOT, destination):
        page(content, name)
    check_guide(destination)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-examples", action="store_true",
                        help="Copy verified standalone HTML examples into the checkout.")
    parser.add_argument("--pages-dir", type=Path,
                        help="Stage the public site in a new directory after verification.")
    parser.add_argument("--update-viewer-checksums", action="store_true",
                        help="Record new HTML checksums after the tests and reference figure checks pass.")
    args = parser.parse_args()
    env = os.environ.copy()
    paths = [ROOT / "node_modules"]
    paths.extend(Path(p).resolve() for p in env.get("NODE_PATH", "").split(os.pathsep) if p)
    env["NODE_PATH"] = os.pathsep.join(map(str, paths))
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        for folder in ("examples", "profiles", "tools", "tests", "vendor", "pages", "docs"):
            shutil.copytree(ROOT / folder, root / folder, ignore=shutil.ignore_patterns("__pycache__"))
        for pattern in ("*.py", "*.js", "*.css", "viewer.html", "LICENSE", "NOTICE"):
            for source in ROOT.glob(pattern):
                shutil.copy2(source, root / source.name)

        def run(*args):
            subprocess.run(args, check=True, cwd=root, env=env)

        python = (sys.executable, "-B")
        run(*python, "-m", "unittest", "discover", "-s", "tests")
        for preset in PRESETS:
            run(*python, "generate.py", *preset.split())
        run(*python, "tools/gallery.py")
        suites = {"class-rules.cjs", "class-matrix-data.cjs", "generalization.cjs", "generalization-viewer.cjs"}
        for task in EXPORTS:
            suite, *outputs = task.split()
            run("node", "tests/" + suite, *outputs)
            suites.add(suite)
        for test in sorted((root / "tests").glob("*.cjs")):
            if test.name not in suites:
                run("node", str(test))

        def artifacts(folder):
            return {path.relative_to(folder) for pattern in (
                "figures/*.svg", "gallery/*.svg", "gallery/*.csv", "gallery/measurements.json"
            ) for path in folder.glob(pattern)}

        built, expected = artifacts(root), artifacts(ROOT)
        if args.pages_dir and not (args.write_examples or args.update_viewer_checksums):
            # The site does not ship the standalone figure snapshots. Some
            # force-directed figures differ across platforms despite passing
            # the same geometry tests.
            built = {path for path in built if path.parent == Path("gallery")}
            expected = {path for path in expected if path.parent == Path("gallery")}
        different = built ^ expected
        different.update(path for path in built & expected if (ROOT / path).read_bytes() != (root / path).read_bytes())
        viewers = {
            path.relative_to(root).as_posix(): sha256(path.read_bytes()).hexdigest()
            for pattern in ("*.html", "gallery/*.html")
            for path in root.glob(pattern) if path.name not in ("viewer.html", "index.html")
        }
        manifest = ROOT / "tests" / "viewers.json"
        checksums = json.loads(manifest.read_text())
        different.update(Path(name) for name in viewers.keys() ^ checksums.keys())
        if not args.update_viewer_checksums:
            different.update(Path(name) for name in viewers.keys() & checksums.keys()
                             if viewers[name] != checksums[name])
        if different:
            sys.exit("Review build differs in " + ", ".join(map(str, sorted(different))))
        if args.update_viewer_checksums:
            manifest.write_text(json.dumps(viewers, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        action = "Updated" if args.update_viewer_checksums else "Verified"
        print(f"Verified {len(built)} reference files. {action} {len(viewers)} standalone viewer checksums.")
        if args.write_examples:
            for name in sorted(viewers):
                shutil.copy2(root / name, ROOT / name)
        if args.pages_dir:
            stage_pages(args.pages_dir, root, viewers, built)
            run("node", "tests/pages/guide.cjs", args.pages_dir.resolve())


if __name__ == "__main__":
    main()
