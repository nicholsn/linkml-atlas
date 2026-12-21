"""Stage the pinned browser runtime and Python projection for the Pages build."""
import argparse
from email.parser import BytesParser
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from linkml_atlas.assets import NOTICES, TEMPLATE, VIEWER_ASSETS

PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/"
CORE = {
    "pyodide.mjs": "1bb8cc14f9405aaa7cd4e00c12edd0a8539de9cc026618d6ee5a9663f367dc70",
    "pyodide.asm.mjs": "22514b8be6980e28a02c8b1d6387ce8dfe666fc4edf8d547cff5dce29ff4d972",
    "pyodide.asm.wasm": "e14d49ceca9b4a0e274ea918f3a898de2d3880b6e5573a6cfe1a2267ecc70329",
    "python_stdlib.zip": "2bd3394a145bfbbe5bbc9d9d6ab9136abbb986c6fef6c142b3a2962227aa5c28",
    "pyodide-lock.json": "5dc2fc119108bc148c7457dc86e7675b5c87e1cafd420b9c34c1eaef7b36c010",
}
LICENSE = "https://raw.githubusercontent.com/pyodide/pyodide/314.0.8/LICENSE"
LICENSE_HASH = "1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5"
CPYTHON = "https://raw.githubusercontent.com/python/cpython/v3.14.2/"
CPYTHON_LICENSE_HASH = "b0e25a78cffb43f4d92de8b61ccfa1f1f98ecbc22330b54b5251e7b6ba010231"
PACKAGES = ("pydantic", "pyyaml", "requests", "click", "deprecated", "jsonschema", "pyparsing")


def write_application(archive):
    """Preserve the checkout layout in Pyodide without shipping local data."""
    for module in ("__init__", "assets", "generate", "model", "compare", "profiles"):
        filename = f"linkml_atlas/{module}.py"
        archive.write(ROOT / filename, filename)
    for filename in (TEMPLATE, *VIEWER_ASSETS.values(), *NOTICES.values()):
        archive.write(ROOT / filename, filename)
    archive.write(ROOT / "pages/browser.py", "atlas_browser.py")


def prepare_runtime(target):
    target.mkdir(parents=True, exist_ok=True)

    def download(name, checksum, source=PYODIDE, *, output=None):
        path = target / (output or name)
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
            with urlopen(source + name, timeout=60) as response:
                content = response.read()
            if hashlib.sha256(content).hexdigest() != checksum:
                raise ValueError(f"Unexpected checksum for {name}")
            path.write_bytes(content)
        return path

    for name, checksum in CORE.items():
        download(name, checksum)
    download("LICENSE", LICENSE_HASH, LICENSE.removesuffix("LICENSE"))
    download("LICENSE", CPYTHON_LICENSE_HASH, CPYTHON, output="LICENSE-CPYTHON")
    packages = json.loads((target / "pyodide-lock.json").read_text())["packages"]
    required = set()

    def include(package):
        key = package.lower().replace("_", "-")
        if key not in required:
            required.add(key)
            for dependency in packages[key]["depends"]:
                include(dependency)

    for package in PACKAGES:
        include(package)
    for key in sorted(required):
        info = packages[key]
        download(info["file_name"], info["sha256"])
    (target / "packages.json").write_text(json.dumps(PACKAGES), encoding="utf-8")


def bundle(target):
    with TemporaryDirectory() as tmp:
        subprocess.run([sys.executable, "-m", "pip", "download", "--disable-pip-version-check",
                        "--no-deps", "--only-binary=:all:", "-d", tmp,
                        "-r", ROOT / "pages" / "browser-requirements.txt"], check=True)
        with ZipFile(target / "atlas.zip", "w", compression=ZIP_DEFLATED) as out:
            for wheel in sorted(Path(tmp).glob("*.whl")):
                with ZipFile(wheel) as archive:
                    for name in archive.namelist():
                        if not name.endswith("/"):
                            out.writestr(name, archive.read(name))
            write_application(out)


def write_package_notices(target):
    """Collect the upstream notice files that accompany the shipped wheels."""
    notices = {}
    for archive_path in sorted(target.glob("*.whl")) + [target / "atlas.zip"]:
        with ZipFile(archive_path) as archive:
            for name in archive.namelist():
                if not name.endswith(".dist-info/METADATA"):
                    continue
                metadata = BytesParser().parsebytes(archive.read(name))
                package = metadata["Name"]
                version = metadata["Version"]
                expression = metadata.get("License-Expression") or metadata.get("License", "")
                directory = name.removesuffix("METADATA")
                paths = [path for path in archive.namelist()
                         if path.startswith(directory) and Path(path).name.upper().startswith(
                             ("LICENSE", "LICENCE", "NOTICE", "COPYING", "COPYRIGHT")) and not path.endswith("/")]
                lines = [f"{package} {version}", f"Package: https://pypi.org/project/{package}/{version}/"]
                if expression.strip():
                    lines.append(f"Declared license: {expression.strip()}")
                for path in sorted(paths):
                    lines.extend(("", path.removeprefix(directory), archive.read(path).decode("utf-8", errors="replace").strip()))
                notices[package] = "\n".join(lines)
    header = ("LinkML Atlas browser package notices\n"
              "Pyodide 314.0.8: https://github.com/pyodide/pyodide/tree/314.0.8 (see LICENSE)\n"
              "CPython 3.14.2: https://github.com/python/cpython/tree/v3.14.2 (see LICENSE-CPYTHON)\n"
              "Atlas attribution: https://github.com/nicholsn/linkml-atlas/blob/main/THIRD_PARTY_NOTICES.md")
    separator = "\n\n" + "=" * 72 + "\n\n"
    (target / "PACKAGE-NOTICES.txt").write_text(
        separator.join([header, *(notices[name] for name in sorted(notices, key=str.casefold))]) + "\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    args = parser.parse_args()
    target = args.site / "open" / "runtime"
    prepare_runtime(target)
    bundle(target)
    write_package_notices(target)
    for filename in ("film.yaml", "base.yaml", "data.yaml"):
        example = args.site / "open" / "example" / filename
        example.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / "examples" / filename, example)


if __name__ == "__main__":
    main()
