import json
from pathlib import Path

import build
import pytest

LINE = {"type": "string", "minLength": 1, "maxLength": 20}
# A small game with two kinds of chapter, so that these tests do not change when the real one does.
SCHEMA = {
    "$defs": {
        "ink": {"colours": {"poppy": "#f0452b"}},
        "thing": {"anyOf": [{"type": "string", "enum": ["loaf", "piano"]}, {"type": "object", "properties": {"parts": {"type": "array"}}, "required": ["parts"]}]},
    },
    "type": "object",
    "properties": {
        "name": LINE,
        "year": {"type": "integer", "minimum": 2020, "maximum": 2100},
        "language": {"type": "string"},
        "title": LINE,
        "counts": {"type": "object", "properties": {"topics": {"type": "object", "propertyNames": LINE, "additionalProperties": {"type": "array", "items": {"type": "integer"}}}}},
        "ui": {"type": "object", "propertyNames": {"type": "string", "enum": ["title", "open", "heapKey"]}, "additionalProperties": LINE},
        "layers": {
            "type": "array",
            "minItems": 1,
            "items": {
                "oneOf": [
                    {
                        "type": "object",
                        "properties": {
                            "kind": {"type": "string", "const": "heap"},
                            "groups": {"type": "array", "items": {"type": "object", "properties": {"name": LINE}, "required": ["name"]}},
                            "pages": {
                                "type": "array",
                                "minItems": 1,
                                "items": {
                                    "oneOf": [
                                        {
                                            "type": "object",
                                            "properties": {
                                                "view": {"type": "string", "const": "pile"},
                                                "title": LINE,
                                                "proof": {"type": "string", "enum": ["counted", "opinion"]},
                                                "source": {"type": "string"},
                                                "thing": {"anyOf": [{"type": "string", "enum": ["table", "road"]}, {"$ref": "#/$defs/thing"}]},
                                                "torn": {"type": "integer"},
                                                "all": {"type": "integer"},
                                                "only": {"type": "array", "items": LINE},
                                            },
                                            "required": ["view", "title"],
                                            "additionalProperties": False,
                                        },
                                        {
                                            "type": "object",
                                            "properties": {
                                                "view": {"type": "string", "const": "columns"},
                                                "title": LINE,
                                                "on": {"type": "string", "pattern": r"^\d{4}-\d\d-\d\d$"},
                                            },
                                            "required": ["view", "title"],
                                            "additionalProperties": False,
                                            "needs": "counts.topics",
                                        },
                                    ]
                                },
                            },
                        },
                        "required": ["kind", "pages"],
                        "additionalProperties": False,
                    },
                    {
                        "type": "object",
                        "properties": {
                            "kind": {"type": "string", "const": "zoo"},
                            "pages": {"type": "array", "items": {"type": "object", "properties": {"view": {"type": "string", "const": "gate"}, "title": LINE}}},
                        },
                        "required": ["kind", "pages"],
                    },
                ]
            },
        },
    },
    "required": ["name", "year", "layers"],
    "additionalProperties": False,
}
PAGE = '<!doctype html><html lang="en-GB"><title>x</title><script type="application/json" id="content">null</script><script>go()</script></html>'


@pytest.fixture(autouse=True)
def assets(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    folder = tmp_path / "assets"
    folder.mkdir()
    _ = (folder / "schema.json").write_text(json.dumps(SCHEMA))
    _ = (folder / "words.json").write_text(json.dumps({"page": {"title": "{name}’s {year}", "open": "Open"}, "heap": {"heapKey": "Topics"}}))
    _ = (folder / "page.html").write_text(PAGE)
    monkeypatch.setattr(build, "ASSETS", folder)
    monkeypatch.setattr(build, "RISING", (("heap", "pile", "torn", "all"),))
    return folder
