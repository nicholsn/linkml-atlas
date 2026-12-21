"""LinkML Atlas schema projection, comparison and standalone viewer generation."""
from dataclasses import dataclass
from pathlib import Path
import warnings


@dataclass(frozen=True)
class AtlasGenerator:
    """Generate standalone HTML for a schema and optional instance data."""

    schema: str | Path

    def generate(self, output: str | Path, *, data: str | Path | None = None,
                 profile: str | Path | None = None, focus: str | None = None,
                 previous: str | Path | None = None, ir: str | Path | None = None,
                 schema_license: str | Path | None = None) -> Path:
        """Write the viewer, report model warnings and return the output path."""
        from .generate import dataset, render

        graph = dataset(self.schema, data=data, previous=previous, focus=focus, profile=profile)
        for message in graph["warnings"]:
            warnings.warn(message, stacklevel=2)
        render([graph], output, ir=ir, schema_license=schema_license)
        return Path(output)
