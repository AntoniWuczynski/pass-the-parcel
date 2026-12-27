#!/usr/bin/env python3
"""Puts the words into the page.

    python3 build.py parcel.json                 checks it and writes parcel.html beside it
    python3 build.py parcel.json --out page.html
    python3 build.py parcel.json --check         only looks for mistakes
    python3 build.py parcel.json --short         lets a parcel of two or three layers through

Needs nothing but Python 3.9 and the files it came with.
"""

from __future__ import annotations

import argparse
import difflib
import html
import json
import re
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple, cast

# Whoever starts this with `python3 -I`, because it was sent to them, starts it without this folder.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from common import PRIVATE, Json, Table, items, load, number, speak, table, text
from draw import Drawing, doubt, drawings, picture

ASSETS = Path(__file__).resolve().parent.parent / "assets"
# Other names for languages that the skill has words in.
ALSO = {"no": "nb", "nn": "nb", "zh-hant": "zh-tw", "zh-hk": "zh-tw", "zh-mo": "zh-tw"}
TYPES = {"object": "a { }", "array": "a list", "string": "text", "integer": "a whole number", "number": "a number", "boolean": "true or false"}


class Problem(NamedTuple):
    where: str
    what: str


def is_a(value: Json, kind: str) -> bool:
    if kind == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if kind == "number":
        return number(value) is not None
    return isinstance(value, {"object": dict, "array": list, "string": str, "boolean": bool}[kind])


def among(wrong: str, right: list[str]) -> str:
    close = difflib.get_close_matches(wrong, right, 3, 0.5)
    if close:
        return f"Did you mean {' or '.join(close)}?"
    return f"It can be: {', '.join(right)}" if len(right) <= 40 else "See references/things.md for what there is."


class Checker:
    """Compares a value with the part of JSON Schema that the page's own schema uses, in words a person can act on."""

    def __init__(self, schema: Table) -> None:
        self.schema: Table = schema
        self.defs: Table = table(schema.get("$defs"))

    def resolve(self, schema: Table) -> Table:
        name = text(schema.get("$ref"))
        return table(self.defs.get(name.rsplit("/", 1)[-1])) if name else schema

    def options(self, schema: Table) -> Iterator[Table]:
        """Everything it can be instead of one thing. A choice within a choice is one long choice."""
        for option in items(schema.get("oneOf")) + items(schema.get("anyOf")):
            one = self.resolve(table(option))
            yield from list(self.options(one)) or [one]

    def check(self, value: Json, schema: Table, where: str = "") -> Iterator[Problem]:
        schema = self.resolve(schema)
        options = list(self.options(schema))
        if options:
            yield from self.choose(value, options, where)
            return
        kind = text(schema.get("type"))
        if kind and not is_a(value, kind):
            yield Problem(where, f"has to be {TYPES[kind]}")
            return
        allowed = items(schema.get("enum"))
        if allowed and value not in allowed:
            yield Problem(where, f"there is no {json.dumps(value, ensure_ascii=False)} here. {among(str(value), [str(a) for a in allowed])}")
        if isinstance(value, str):
            yield from self.words(value, schema, where)
        elif isinstance(value, list):
            yield from self.several(value, schema, where)
        elif isinstance(value, dict):
            yield from self.fields(value, schema, where)
        else:
            n, least, most = number(value), number(schema.get("minimum")), number(schema.get("maximum"))
            if n is not None and least is not None and n < least:
                yield Problem(where, f"{n:g} is too small, the least is {least:g}")
            if n is not None and most is not None and n > most:
                yield Problem(where, f"{n:g} is too big, the most is {most:g}")

    def words(self, value: str, schema: Table, where: str) -> Iterator[Problem]:
        most = number(schema.get("maxLength"))
        if not value.strip() and schema.get("minLength"):
            yield Problem(where, "is empty. Fill it in or leave it out")
        if most is not None and len(value) > most:
            yield Problem(where, f"is {len(value)} characters long, {len(value) - int(most)} too many")
        pattern = text(schema.get("pattern"))
        if pattern and not re.search(pattern, value):
            yield Problem(where, f"{json.dumps(value[:60], ensure_ascii=False)} is not written the right way. {self.example(pattern)}")

    @staticmethod
    def example(pattern: str) -> str:
        for known, hint in (
            (r"\d{4}-", "Dates look like 2026-03-31"),
            ("[01]", "Times look like 07:45"),
            ("Mm", "It has to be SVG path data that starts with M"),
            ("[A-Za-z]{3,14}", "One word of 3 to 14 letters from A to Z"),
        ):
            if known in pattern:
                return hint
        return f"It has to match {pattern}"

    def several(self, value: list[Json], schema: Table, where: str) -> Iterator[Problem]:
        first = [table(s) for s in items(schema.get("prefixItems"))]
        least, most = number(schema.get("minItems")), number(schema.get("maxItems"))
        if first:
            least = most = len(first)
        if least is not None and len(value) < least:
            yield Problem(where, f"has {len(value)}, and needs at least {least:g}")
        if most is not None and len(value) > most:
            yield Problem(where, f"has {len(value)}, and there is room for {most:g}")
        rest = table(schema.get("items"))
        for i, one in enumerate(value):
            own = first[i] if i < len(first) else rest
            if own:
                yield from self.check(one, own, f"{where}[{i}]")

    def fields(self, value: Table, schema: Table, where: str) -> Iterator[Problem]:
        known = table(schema.get("properties"))
        names = table(schema.get("propertyNames"))
        others = schema.get("additionalProperties")
        dot = f"{where}." if where else ""
        for need in items(schema.get("required")):
            if text(need) not in value:
                yield Problem(where, f'"{need}" is missing')
        for name, one in value.items():
            if name in known:
                yield from self.check(one, table(known[name]), dot + name)
            elif isinstance(others, dict):
                yield from self.check(name, names, dot + name)
                yield from self.check(one, others, dot + name)
            else:
                yield Problem(where, f'"{name}" does not belong here. {among(name, list(known))}')

    def choose(self, value: Json, options: list[Table], where: str) -> Iterator[Problem]:
        """Picks the option that the value is trying to be, so that only its own mistakes are listed."""
        for key in ("kind", "view"):
            known = [text(table(table(o.get("properties")).get(key)).get("const")) for o in options]
            if not all(known):
                continue
            got = text(table(value).get(key))
            if got in known:
                yield from self.check(value, options[known.index(got)], where)
            else:
                yield Problem(f"{where}.{key}", f'there is no "{got}" here. {among(got, known)}')
            return
        # Several lists of names are one long list, or a slip of the pen would be compared with the first of them only.
        names = [name for o in options for name in items(o.get("enum"))]
        if names:
            options = [{"type": "string", "enum": names}, *(o for o in options if not o.get("enum"))]
        tries = [list(self.check(value, o, where)) for o in options]
        if all(tries):
            fitting = [t for o, t in zip(options, tries) if is_a(value, text(o.get("type")))]
            yield from min(fitting or tries, key=len)


def at(value: Json, path: str) -> Json:
    for step in path.split("."):
        value = table(value).get(step)
    return value


def pages_of(content: Table) -> Iterator[tuple[str, Table, Table]]:
    for i, layer in enumerate(items(content.get("layers"))):
        for j, page in enumerate(items(table(layer).get("pages"))):
            yield f"layers[{i}].pages[{j}]", table(layer), table(page)


# What cannot be the other way round: chapter, page, the smaller or earlier one, the larger or later one.
RISING = (("critic", "wall", "broken", "n"), ("dreams", "sheep", "from", "n"), ("temple", "bell", "from", "to"), ("temple", "stairs", "n", "of"))


def above(a: Json, b: Json) -> bool:
    x, y = number(a), number(b)
    return x > y if x is not None and y is not None else isinstance(a, str) and isinstance(b, str) and a > b


def order(content: Table, checker: Checker) -> Iterator[Problem]:
    """What the shape of the file alone cannot say."""
    kinds: dict[str, dict[str, Table]] = {}
    for option in items(table(at(checker.schema, "properties.layers.items")).get("oneOf")):
        known = table(table(option).get("properties"))
        views = [table(v) for v in items(table(at(known, "pages.items")).get("oneOf"))]
        kinds[text(at(known, "kind.const"))] = {text(at(v, "properties.view.const")): v for v in views}
    before = ("", -1)
    for where, layer, page in pages_of(content):
        views_here = kinds.get(text(layer.get("kind")), {})
        name = text(page.get("view"))
        if name not in views_here:
            continue
        now = (where.split(".")[0], list(views_here).index(name))
        if now[0] == before[0] and now[1] <= before[1]:
            yield Problem(where, f"pages of this kind come in this order, each at most once: {', '.join(views_here)}")
        before = now
        need = text(views_here[name].get("needs"))
        if need and not at(content, need):
            yield Problem(where, f'"{name}" draws "{need}", which this parcel does not have')
        for kind, view, low, high in RISING:
            if (kind, view) == (layer.get("kind"), name) and above(page.get(low), page.get(high)):
                yield Problem(where, f'"{low}" is {page.get(low)} and "{high}" is {page.get(high)}, which cannot be')


def topics(content: Table) -> Iterator[Problem]:
    counted = list(table(at(content, "counts.topics")))
    if len(counted) > 9:
        yield Problem("counts.topics", f"has {len(counted)}, and there are colours for 9. Join the smallest ones up")
    for i, layer in enumerate(items(content.get("layers"))):
        groups = [text(table(group).get("name")) for group in items(table(layer).get("groups"))]
        pages = items(table(layer).get("pages"))
        said = [(f"groups[{k}].name", name) for k, name in enumerate(groups)]
        said += [(f"pages[{j}].only[{k}]", text(name)) for j, page in enumerate(pages) for k, name in enumerate(items(table(page).get("only")))]
        # What was counted beats what was typed in, so a name that was not counted would never be seen.
        known = counted if len(counted) > 1 else groups
        if table(layer).get("kind") == "heap" and not known:
            yield Problem(f"layers[{i}]", 'needs "groups", which say what the scraps are about, because this parcel has no "counts.topics"')
            continue
        for where, name in said:
            if name not in known:
                yield Problem(f"layers[{i}].{where}", f'there is no topic "{name}" in this parcel. {among(name, known)}')


def proofs(content: Table) -> Iterator[Problem]:
    for where, _, page in pages_of(content):
        proof = text(page.get("proof"))
        if proof and proof != "opinion" and not page.get("source"):
            yield Problem(where, f'says "{proof}" and has no "source". Say where it comes from, in a sentence')


def spoken_to(content: Table) -> Iterator[Problem]:
    name = text(content.get("name"))
    known = re.compile(rf"(?<!\w){re.escape(name)}(?!\w)") if name else None
    named = [where for where, _, page in pages_of(content) if known and any(known.search(text(page.get(part))) for part in ("title", "body", "source"))]
    if named:
        yield Problem(", ".join(named), f'talks about {name}, and {name} is the one reading it. Say "you", unless the name is how your language says that')


def strings(value: Json, where: str = "") -> Iterator[tuple[str, str]]:
    if isinstance(value, str):
        yield where, value
    elif isinstance(value, list):
        for i, one in enumerate(value):
            yield from strings(one, f"{where}[{i}]")
    elif isinstance(value, dict):
        for name, one in value.items():
            yield from strings(one, f"{where}.{name}" if where else name)


MACHINE = (
    (r"\u2014", "has a long dash. A full stop or a comma will do"),
    (
        r"(?i)\b(?:delv(?:e|ed|ing)|tapestry|testament to|vibrant|bustling|nestled|embark(?:ed)?|unwavering|game.?changer|in the realm of|ever-evolving)\b",
        "sounds like a machine wrote it",
    ),
    (
        r"(?i)\b(?:it|this|that) (?:was|is|wasn['\u2019]t|isn['\u2019]t) (?:not )?(?:just|only|merely) [^.]{3,60}(?:, it|\. it| but )",
        'is a "not just this, but that" sentence. Say the second half',
    ),
    (r"(?i)\bwhat a (?:year|journey|ride)\b|\bhere['\u2019]s to\b|\bkeep (?:shining|going|being you)\b", "could be printed in anybody's card"),
)


def private(content: Table) -> Iterator[tuple[bool, Problem]]:
    for where, said in (*strings(content), *(("counts.topics", name) for name in table(at(content, "counts.topics")))):
        if where.endswith(".d") or re.fullmatch(r"[\d:-]+", said):
            continue
        for what, worst, pattern in PRIVATE:
            if re.search(pattern, said):
                yield worst, Problem(where, f"looks like it has {what} in it")


def spoken(content: Table) -> list[str]:
    """The page's own words that this parcel will show."""
    words = table(load(ASSETS / "words.json"))
    kinds = ["page"] + [text(table(layer).get("kind")) for layer in items(content.get("layers"))]
    return [word for kind in dict.fromkeys(kinds) for word in table(words.get(kind))]


def translated(content: Table) -> Table:
    """Those words in the parcel's language, if they come with the skill. What the parcel says itself comes first."""
    parts = text(content.get("language")).lower().split("-")
    known: Table = {}
    for code in ("-".join(parts[: n + 1]) for n in range(len(parts))):
        path = ASSETS / "words" / f"{ALSO.get(code, code)}.json"
        if code and path.is_file():
            known.update(table(load(path)))
    return {**{word: known[word] for word in spoken(content) if word in known}, **table(content.get("ui"))}


def titled(content: Table) -> str:
    """What the page is called if nobody gave it a title."""
    said = {**table(table(load(ASSETS / "words.json")).get("page")), **table(content.get("ui"))}
    return text(said.get("title")).replace("{name}", text(content.get("name"))).replace("{year}", str(content.get("year")))


def short(content: Table) -> Iterator[Problem]:
    n = len(items(content.get("layers")))
    if n < 5:
        more = "whatever was given up, waited for, asked too often or never finished makes a layer"
        yield Problem("layers", f"only {n}, so it is over very soon. Go through your notes again: {more}. If there is honestly nothing left, say --short")


def style(content: Table) -> Iterator[Problem]:
    for where, said in strings(content):
        if where.startswith("ui.") or where.endswith((".d", ".notes")):
            continue
        for pattern, what in MACHINE:
            if re.search(pattern, said):
                yield Problem(where, what)
    if not (text(content.get("language")) or "en").lower().startswith("en"):
        missing = [word for word in spoken(content) if word not in table(content.get("ui"))]
        if missing:
            yield Problem("ui", f"these words of the page itself are still in English (see assets/words.json): {', '.join(missing)}")


def drawn(found: list[Drawing]) -> Iterator[Problem]:
    for where, _, parts in found:
        if odd := doubt(parts):
            yield Problem(where, odd)


def pack(content: Table, title: str) -> str:
    page = (ASSETS / "page.html").read_text(encoding="utf-8")
    # The page is one long script tag from here on, so nothing in the words may look like the end of it.
    words = json.dumps(content, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    page = re.sub(r"<title>.*?</title>", lambda _: f"<title>{html.escape(title)}</title>", page, count=1)
    return re.sub(r'(<script type="application/json" id="content">).*?(</script>)', lambda m: m.group(1) + words + m.group(2), page, count=1, flags=re.S)


def show(heading: str, problems: list[Problem]) -> None:
    if problems:
        print(f"\n{heading}")
        for where, what in problems:
            print(f"  {where or 'the file'}: {what}")


def main() -> int:
    speak()
    parser = argparse.ArgumentParser(description="Puts the words into the page.")
    _ = parser.add_argument("content", type=Path)
    _ = parser.add_argument("--out", type=Path)
    _ = parser.add_argument("--check", action="store_true", help="only look for mistakes")
    _ = parser.add_argument("--short", action="store_true", help="fewer than five layers, because there was nothing else")
    args = parser.parse_args()
    source, out, only_check, is_short = cast("Path", args.content), cast("Path | None", args.out), cast("bool", args.check), cast("bool", args.short)

    try:
        content = table(load(source))
        counts = content.get("counts")
        if isinstance(counts, str):
            content["counts"] = load(source.parent / Path(counts).name)
    except json.JSONDecodeError as e:
        print(f"{source} is not JSON yet: {e}")
        return 1
    except OSError as e:
        print(f"Cannot read that: {e}")
        return 1

    if ui := translated(content):
        content["ui"] = ui
    # In Claude Code the topics are the names of folders, and whoever gets the page can read them. Only a heap shows them.
    if not any(table(layer).get("kind") == "heap" for layer in items(content.get("layers"))):
        _ = table(content.get("counts")).pop("topics", None)
    checker = Checker(table(load(ASSETS / "schema.json")))
    wrong = list(checker.check(content, checker.schema))
    wrong = wrong or list(order(content, checker)) + list(topics(content))
    found = list(private(content))
    wrong += [p for worst, p in found if worst]
    wrong += [] if is_short else list(short(content))
    show("To put right:", wrong)
    show("Nobody should find these by accident. Take them out unless they were asked for:", [p for worst, p in found if not worst])
    own = [] if wrong else drawings(content)
    show("Worth another look:", list(proofs(content)) + list(spoken_to(content)) + list(style(content)) + list(drawn(own)))
    if wrong:
        return 1

    layers = items(content.get("layers"))
    title = (text(content.get("title")) or titled(content)).replace("*", "")
    print(f"\n{title}: {len(layers)} layers, {len(list(pages_of(content)))} pages. Nothing wrong with it.")
    if only_check:
        return 0
    target = out or source.with_suffix(".html")
    target.parent.mkdir(parents=True, exist_ok=True)
    _ = target.write_text(pack(content, title), encoding="utf-8")
    print(f"Wrote {target.resolve()} ({target.stat().st_size // 1024} KB)")
    if own:
        sketches = target.with_name("drawings.png")
        _ = sketches.write_bytes(picture(own, table(at(checker.schema, "$defs.ink.colours"))))
        print(f"\nWhat you drew yourself is in {sketches.resolve()}, from left to right: {', '.join(one.where for one in own)}")
        print("Look at it. Draw again whatever a stranger would not know at once.")
    print("\nIt is still wrapped. When you hand it over, say where you got it from and nothing about what is in it.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
