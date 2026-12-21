"""Run the Atlas generator against files staged in the browser's memory."""
from pathlib import Path

from linkml_runtime import URI_TO_LOCAL
from linkml_runtime.utils import schemaview

from linkml_atlas.generate import dataset, render

_load_schema = schemaview.load_schema_wrap


def build_view(folder, schema, data=None):
    root = Path(folder).resolve()

    def local_schema(path, *, base_dir=None, **kwargs):
        if path in URI_TO_LOCAL:
            return _load_schema(URI_TO_LOCAL[path], **kwargs)
        if ":" in path or path.startswith("//"):
            raise ValueError(f"Remote import {path!r} is unavailable in the browser. "
                             "Use a relative import and select its local YAML file.")
        candidate = (Path(base_dir or root) / path).resolve()
        if not candidate.is_relative_to(root):
            # Nested imports inside the distributed LinkML metamodel are local too.
            bundled = {Path(value).resolve() for value in URI_TO_LOCAL.values()}
            if candidate not in bundled:
                raise ValueError(f"Schema import {path!r} points outside the selected files.")
        if not candidate.is_file() and candidate.suffix == ".yaml":
            alternative = candidate.with_suffix(".yml")
            if alternative.is_file():
                candidate = alternative
        if not candidate.is_file():
            raise ValueError(f"Missing schema import {path!r}. Select the imported YAML file and try again.")
        return _load_schema(str(candidate), **kwargs)

    schemaview.load_schema_wrap = local_schema
    try:
        graph = dataset(root / schema, root / data if data else None, profile="none")
        if not graph["classes"]:
            raise ValueError("The schema has no classes to visualize.")
        output = root / "atlas-output.html"
        render([graph], output)
        return output.read_text(encoding="utf-8"), graph["warnings"]
    finally:
        schemaview.load_schema_wrap = _load_schema
