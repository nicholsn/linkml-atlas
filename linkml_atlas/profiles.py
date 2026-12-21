"""Declarative visualization profiles. Only viewer options enter the output."""

from pathlib import Path
from typing import Annotated, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError
from pydantic.alias_generators import to_camel

from .assets import ROOT


class _Options(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, alias_generator=to_camel)


Text = Annotated[str, StringConstraints(pattern=r"\S")]
Names = Annotated[list[Text], Field(min_length=1)]
Format = Literal["text", "date", "basename"]


def _format(value, style):
    if style == "date":
        return str(value)[:10]
    if style == "basename":
        return str(value).rstrip("/").rsplit("/", 1)[-1]
    return str(value)


class LabelRule(_Options):
    """Use the first available scalar or join all the required slots."""
    classes: Names | None = None
    slots: Names
    format: Format = "text"
    join: str | None = None
    detail_slot: Text | None = None
    detail_format: Format = "text"

    def apply(self, node):
        if self.classes and node["classId"] not in self.classes:
            return False
        props = node["properties"]
        values = [props[key] for key in self.slots if props.get(key) not in (None, "")]
        if not values or (self.join is not None and len(values) < len(self.slots)):
            return False
        node["label"] = (_format(values[0], self.format) if self.join is None else
                         self.join.join(_format(v, self.format) for v in values))
        if self.detail_slot and props.get(self.detail_slot) not in (None, ""):
            node["detail"] = _format(props[self.detail_slot], self.detail_format)
        return True


class Documents(_Options):
    # Data lookup rules are only needed when reading the instance document.
    root: Text = Field(exclude=True)
    slot: Text = Field(exclude=True)
    base_slot: Text | None = Field(default=None, exclude=True)
    title_slot: Text | None = Field(default=None, exclude=True)
    fallback_title: Text = Field(default="Document collection", exclude=True)
    external_schemes: list[Text] = Field(default_factory=list, exclude=True)
    label: Text = "Document"
    plural: Text = "Documents"
    hint: Text | None = None
    body_slot: Text | None = None
    body_label: Text | None = None
    description_slot: Text | None = None

    def is_external(self, ident, data):
        base = data.get(self.base_slot)
        if isinstance(base, str) and base and ident.startswith(base):
            return False
        scheme, delimiter, _ = ident.partition(":")
        return bool(delimiter and any(scheme.lower() == s.lower() for s in self.external_schemes))


class Communities(_Options):
    containers: list[Text] = Field(default_factory=list)
    ignore: list[Text] = Field(default_factory=list)


class Trace(_Options):
    label: Text
    predicates: Names
    flow: Literal["out", "in", "both"] = "out"
    hops: int = Field(default=3, ge=1, le=10)


class Inferred(_Options):
    label: Text
    relationship_id: Text
    descriptions: dict[Text, Text] = Field(default_factory=dict)


class ClassComparison(_Options):
    label: Text
    left: Text
    right: Text


class ClassMatrix(_Options):
    label: Text
    classes: list[Text] = Field(min_length=2)


class Profile(_Options):
    schema_id: Text | None = Field(default=None, exclude=True)
    labels: list[LabelRule] = Field(default_factory=list, exclude=True)
    short_name: Text | None = None
    release: Text | None = None
    attribution: Text | None = None
    focus: Text | None = None
    layout: Literal["auto", "down", "right", "fcose", "cose", "radial", "types", "communities"] | None = None
    documents: Documents | None = None
    communities: Communities | None = None
    comparisons: list[ClassComparison] | None = None
    matrices: list[ClassMatrix] | None = None
    trace: Trace | None = None
    inferred: Inferred | None = None

    def display(self):
        return self.model_dump(mode="json", by_alias=True, exclude_none=True)

    def validate_schema(self, schema):
        if self.focus and self.focus not in schema.classes:
            raise ValueError(f"Unknown profile focus class {self.focus!r}")
        for pair in self.comparisons or []:
            if pair.left == pair.right:
                raise ValueError(f"Profile comparison {pair.label!r} requires two distinct classes")
            for name in (pair.left, pair.right):
                if name not in schema.classes:
                    raise ValueError(f"Unknown class {name!r} in profile comparison {pair.label!r}")
        for matrix in self.matrices or []:
            if len(set(matrix.classes)) != len(matrix.classes):
                raise ValueError(f"Profile matrix {matrix.label!r} requires distinct classes")
            for name in matrix.classes:
                if name not in schema.classes:
                    raise ValueError(f"Unknown class {name!r} in profile matrix {matrix.label!r}")
        for rule in self.labels:
            for cls in rule.classes or []:
                if cls not in schema.classes:
                    raise ValueError(f"Unknown profile label class {cls!r}")
                scalar = {key for key, slot in schema.slots[cls].items()
                          if slot["range"] not in schema.classes}
                if scalar.isdisjoint(rule.slots):
                    raise ValueError(f"No profile label slot from {rule.slots} is a value on {cls}")
                required = set(rule.slots) if rule.join is not None else set()
                if rule.detail_slot:
                    required.add(rule.detail_slot)
                if missing := required - scalar:
                    raise ValueError(f"Unknown profile value slots on {cls}: {sorted(missing)}")
        docs = self.documents
        if docs:
            if not schema.classes.get(docs.root, {}).get("treeRoot"):
                raise ValueError(f"Profile documents.root must name a tree_root class, got {docs.root!r}")
            slots = schema.slots[docs.root]
            if slots.get(docs.slot, {}).get("range") not in schema.classes:
                raise ValueError(f"Profile documents.slot must name a class-valued slot on {docs.root}")
            for field in (docs.title_slot, docs.base_slot):
                if field and field not in slots:
                    raise ValueError(f"Unknown profile document slot {docs.root}.{field}")


def load_profile(spec, schema):
    """Select the bundled default by schema ID, or use an explicit file."""
    if spec == "none":
        return Profile()
    directory = ROOT / "profiles"
    schema_id = schema.view.schema.id
    path = directory / "defaults.yaml"
    try:
        if spec is None:
            defaults = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
            if not isinstance(defaults, dict) or not all(isinstance(v, str) for v in defaults.values()):
                raise ValueError("profiles/defaults.yaml must map schema IDs to profile names")
            spec = defaults.get(schema_id)
            if spec is None:
                return Profile()
        path = Path(spec)
        if path.name == str(spec) and not path.suffix:
            path = directory / (path.name + ".yaml")
        profile = Profile.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
    except (OSError, yaml.YAMLError, ValidationError) as exc:
        raise ValueError(f"Invalid visualization profile {path}: {exc}") from exc
    if profile.schema_id and profile.schema_id != schema_id:
        raise ValueError(f"Profile {path.name} expects {profile.schema_id}, got {schema_id}")
    profile.validate_schema(schema)
    return profile
