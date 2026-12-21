"""Check that each entry point can find the same viewer outside the source tree."""
from pathlib import Path
import re
import shutil
import subprocess
import sys
import sysconfig
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from linkml_atlas import AtlasGenerator
from linkml_atlas.assets import NOTICES, TEMPLATE, VIEWER_ASSETS, resource
from tools.browser_assets import write_application

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


class DistributionTest(unittest.TestCase):
    def test_viewer_manifest(self):
        template = resource(TEMPLATE).read_text(encoding="utf-8")
        markers = re.findall(r"@@([A-Z_]+)@@", template)
        self.assertCountEqual(markers, [*VIEWER_ASSETS, *NOTICES, "DATA"])
        for filename in (TEMPLATE, *VIEWER_ASSETS.values(), *NOTICES.values()):
            self.assertTrue(resource(filename).is_file(), filename)

    def test_installed_commands(self):
        for name in ("gen-atlas", "gen-atlas-lokf"):
            command = shutil.which(name, path=sysconfig.get_path("scripts")) or shutil.which(name)
            self.assertIsNotNone(command, f"Install the project before testing {name}")
            subprocess.run([command, "--help"], check=True, stdout=subprocess.DEVNULL)

    def test_cli_module_and_extracted_browser_app_agree(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            for name in ("base.yaml", "film.yaml", "data.yaml"):
                shutil.copyfile(EXAMPLES / name, folder / name)
            command = [sys.executable, "-B"]
            args = [folder / "film.yaml", "--data", folder / "data.yaml", "--profile", "none"]
            cli = shutil.which("gen-atlas", path=sysconfig.get_path("scripts")) or "gen-atlas"
            subprocess.run([cli, *args, "-o", "script.html"],
                           cwd=folder, check=True, stdout=subprocess.DEVNULL)
            subprocess.run([*command, "-m", "linkml_atlas", *args, "-o", folder / "module.html"],
                           cwd=folder, check=True, stdout=subprocess.DEVNULL)
            output = AtlasGenerator(folder / "film.yaml").generate(
                folder / "api.html", data=folder / "data.yaml", profile="none")
            self.assertEqual(output, folder / "api.html")

            # Use the same archive layout as the Web Worker, with the test
            # environment's LinkML dependencies and only the shipped Atlas files.
            with ZipFile(folder / "atlas.zip", "w") as archive:
                write_application(archive)
            with ZipFile(folder / "atlas.zip") as archive:
                self.assertFalse(any(name.endswith((".yaml", ".json", "import_lokf.py", "cli.py"))
                                     for name in archive.namelist()))
                archive.extractall(folder / "atlas")
            program = """
import sys
sys.path.insert(0, 'atlas')
import linkml_atlas
from pathlib import Path
assert Path(linkml_atlas.__file__).resolve().is_relative_to(Path('atlas').resolve())
from atlas_browser import build_view
build_view('.', 'film.yaml', 'data.yaml')
"""
            subprocess.run([*command, "-I", "-c", program], cwd=folder, check=True, stdout=subprocess.DEVNULL)
            expected = (folder / "script.html").read_bytes()
            for name in ("module.html", "api.html", "atlas-output.html"):
                self.assertTrue((folder / name).read_bytes() == expected, name)
