"""Stage the pinned browser runtime and Python projection for the Pages build."""
import argparse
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
PACKAGES = ("pydantic", "pyyaml", "requests", "click", "deprecated", "jsonschema", "pyparsing")
SOURCES = ("generate.py", "model.py", "compare.py", "profiles.py", "viewer.html")


def prepare_runtime(target):
    target.mkdir(parents=True, exist_ok=True)

    def download(name, checksum, source=PYODIDE):
        path = target / name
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
            for filename in (*SOURCES, *(p.name for p in ROOT.glob("*.js")),
                             *(p.name for p in ROOT.glob("*.css"))):
                out.write(ROOT / filename, filename)
            for path in sorted((ROOT / "vendor").iterdir()):
                if path.is_file():
                    out.write(path, path.relative_to(ROOT).as_posix())
            out.write(ROOT / "pages" / "browser.py", "atlas_browser.py")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path)
    args = parser.parse_args()
    target = args.site / "open" / "runtime"
    prepare_runtime(target)
    bundle(target)
    for filename in ("film.yaml", "base.yaml", "data.yaml"):
        example = args.site / "open" / "example" / filename
        example.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / "examples" / filename, example)


if __name__ == "__main__":
    main()
