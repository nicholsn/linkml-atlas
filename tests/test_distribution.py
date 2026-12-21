"""Check that each entry point can find the same viewer outside the source tree."""
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from linkml_atlas.assets import NOTICES, ROOT, TEMPLATE, VIEWER_ASSETS
from tools.browser_assets import write_application


class DistributionTest(unittest.TestCase):
    def test_viewer_manifest(self):
        template = (ROOT / TEMPLATE).read_text(encoding="utf-8")
        markers = re.findall(r"@@([A-Z_]+)@@", template)
        self.assertCountEqual(markers, [*VIEWER_ASSETS, *NOTICES, "DATA"])
        for filename in (TEMPLATE, *VIEWER_ASSETS.values(), *NOTICES.values()):
            self.assertTrue((ROOT / filename).is_file(), filename)

    def test_importer_can_start_without_atlas_dependencies(self):
        subprocess.run([sys.executable, "-B", "-S", ROOT / "import_lokf.py", "--help"],
                       check=True, stdout=subprocess.DEVNULL)

    def test_cli_module_and_extracted_browser_app_agree(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name in ("base.yaml", "film.yaml", "data.yaml"):
                shutil.copyfile(ROOT / "examples" / name, folder / name)
            command = [sys.executable, "-B"]
            args = [folder / "film.yaml", "--data", folder / "data.yaml", "--profile", "none"]
            subprocess.run([*command, ROOT / "generate.py", *args, "-o", "script.html"],
                           cwd=folder, check=True, stdout=subprocess.DEVNULL)
            subprocess.run([*command, "-m", "linkml_atlas", *args, "-o", folder / "module.html"],
                           cwd=ROOT, check=True, stdout=subprocess.DEVNULL)

            # Use the same archive layout as the Web Worker, with the test
            # environment's LinkML dependencies and only the shipped Atlas files.
            with ZipFile(folder / "atlas.zip", "w") as archive:
                write_application(archive)
            with ZipFile(folder / "atlas.zip") as archive:
                self.assertFalse(any(name.startswith(("examples/", "profiles/", "docs/"))
                                     for name in archive.namelist()))
                archive.extractall(folder / "atlas")
            program = """
import sys
sys.path.insert(0, 'atlas')
from atlas_browser import build_view
build_view('.', 'film.yaml', 'data.yaml')
"""
            subprocess.run([*command, "-I", "-c", program], cwd=folder, check=True, stdout=subprocess.DEVNULL)
            expected = (folder / "script.html").read_bytes()
            for name in ("module.html", "atlas-output.html"):
                self.assertTrue((folder / name).read_bytes() == expected, name)
