"""A look at the drawings that were made for one parcel, before the page cuts them out of paper: flat colours, no shadows, nothing to install."""

from __future__ import annotations

import json
import math
import re
import struct
import zlib
from collections.abc import Callable, Iterator, Sequence
from typing import NamedTuple, cast

from common import Json, Table, items, table, text

Point = tuple[float, float]
NUMBER = r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"
# How many numbers each command of SVG path data takes.
TAKES = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7, "Z": 0}
WIDE, HIGH, MARGIN, ROW, SMALL = 290, 240, 20, 5, 0.25
FLOOR, PAPER = (150, 128, 138), (196, 176, 184)


class Drawing(NamedTuple):
    where: str
    times: int
    parts: list[Table]


def drawings(content: Json) -> list[Drawing]:
    """Everything in a parcel that is not from the library, once each."""
    found: dict[str, Drawing] = {}

    def look(value: Json, where: str) -> None:
        parts = [table(part) for part in items(table(value).get("parts"))]
        if parts:
            same = json.dumps(parts, sort_keys=True)
            before = found.get(same)
            found[same] = Drawing(before.where, before.times + 1, parts) if before else Drawing(where, 1, parts)
        elif isinstance(value, dict):
            for name, one in value.items():
                look(one, f"{where}.{name}" if where else name)
        elif isinstance(value, list):
            for i, one in enumerate(value):
                look(one, f"{where}[{i}]")

    look(content, "")
    return list(found.values())


def steps(d: str) -> Iterator[tuple[str, bool, list[float]]]:
    for letter, rest in cast("list[tuple[str, str]]", re.findall(r"([a-zA-Z])([^a-zA-Z]*(?:[eE][-+]?\d+[^a-zA-Z]*)*)", d)):
        name, own = letter.upper(), letter.islower()
        size = TAKES.get(name)
        if size is None:
            continue
        # The two flags of an arc may be written without a space after them.
        spaced = re.sub(rf"((?:{NUMBER}[\s,]*){{3}})([01])[\s,]*([01])[\s,]*({NUMBER}[\s,]*{NUMBER})", r"\1 \2 \3 \4 ", rest) if name == "A" else rest
        n = [float(one) for one in cast("list[str]", re.findall(NUMBER, spaced))]
        if size == 0:
            yield name, own, []
        else:
            for i in range(0, len(n) - size + 1, size):
                yield "L" if name == "M" and i else name, own, n[i : i + size]


def cubic(a: Point, b: Point, c: Point, d: Point) -> Callable[[float], Point]:
    def at(t: float) -> Point:
        u = 1 - t
        w = (u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t)
        return sum(k * p[0] for k, p in zip(w, (a, b, c, d))), sum(k * p[1] for k, p in zip(w, (a, b, c, d)))

    return at


def arc(start: Point, end: Point, n: Sequence[float]) -> Callable[[float], Point]:
    """An arc by its two ends, as SVG gives it, turned into a middle and two angles."""
    rx, ry, tilt = abs(n[0]), abs(n[1]), math.radians(n[2])
    if not rx or not ry:
        return lambda t: (start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t)
    cos, sin = math.cos(tilt), math.sin(tilt)
    hx, hy = (start[0] - end[0]) / 2, (start[1] - end[1]) / 2
    x, y = cos * hx + sin * hy, cos * hy - sin * hx
    short = max(1.0, math.hypot(x / rx, y / ry))
    rx, ry = rx * short, ry * short
    under = (rx * y) ** 2 + (ry * x) ** 2
    k = math.sqrt(max(0.0, (rx * ry) ** 2 - under) / (under or 1)) * (-1 if n[3] == n[4] else 1)
    mx, my = k * rx * y / ry, -k * ry * x / rx
    cx, cy = cos * mx - sin * my + (start[0] + end[0]) / 2, sin * mx + cos * my + (start[1] + end[1]) / 2
    first = math.atan2((y - my) / ry, (x - mx) / rx)
    turn = (math.atan2((-y - my) / ry, (-x - mx) / rx) - first) % (2 * math.pi)
    if not n[4]:
        turn -= 2 * math.pi

    def at(t: float) -> Point:
        px, py = rx * math.cos(first + turn * t), ry * math.sin(first + turn * t)
        return cx + px * cos - py * sin, cy + px * sin + py * cos

    return at


def cut(d: str) -> list[list[Point]]:
    """The outlines of one piece of paper, curves as short straight lines."""
    outlines: list[list[Point]] = []
    at: Point = (0.0, 0.0)
    home, held, last = at, at, ""
    for name, own, n in steps(d):
        dx, dy = at if own else (0.0, 0.0)
        points: list[Point] = [(x + dx, y + dy) for x, y in zip(n[::2], n[1::2])]
        mirrored = (2 * at[0] - held[0], 2 * at[1] - held[1])
        if name == "M" or not outlines:
            outlines.append([])
        curve: Callable[[float], Point] | None = None
        if name == "Z":
            points = [home]
        elif name == "H":
            points = [(n[0] + dx, at[1])]
        elif name == "V":
            points = [(at[0], n[0] + dy)]
        elif name in {"C", "S"}:
            first = points[0] if name == "C" else mirrored if last in {"C", "S"} else at
            held = points[-2]
            curve = cubic(at, first, held, points[-1])
        elif name in {"Q", "T"}:
            held = points[0] if name == "Q" else mirrored if last in {"Q", "T"} else at
            pulled = [(e[0] + (held[0] - e[0]) * 2 / 3, e[1] + (held[1] - e[1]) * 2 / 3) for e in (at, points[-1])]
            curve = cubic(at, pulled[0], pulled[1], points[-1])
        elif name == "A":
            points = [(n[5] + dx, n[6] + dy)]
            curve = arc(at, points[0], n)
        outlines[-1] += [curve(i / 12) for i in range(1, 13)] if curve else points
        at, last = points[-1], name
        if name == "M":
            home = at
    return [outline for outline in outlines if len(outline) > 2]


def box(parts: Sequence[Table]) -> tuple[float, float, float, float]:
    """Left, right, top and bottom."""
    every = [point for part in parts for outline in cut(text(part.get("d"))) for point in outline] or [(0.0, 0.0)]
    return min(x for x, _ in every), max(x for x, _ in every), min(y for _, y in every), max(y for _, y in every)


def doubt(parts: Sequence[Table]) -> str:
    """What is odd about the size or the place of a drawing. It has a box of its own, from -100 to 100 across and from -200 up to 0."""
    left, right, top, bottom = box(parts)
    if left < -106 or right > 106 or top < -206 or bottom > 6:
        return f"goes from {left:.0f} to {right:.0f} across and from {top:.0f} to {bottom:.0f} down. The box is -100 to 100 and -200 to 0"
    if max(right - left, bottom - top) < 130:
        return f"is only {right - left:.0f} wide and {bottom - top:.0f} high. Everything else fills a box of 200, so it will look lost"
    if bottom < -12:
        return f"ends {-bottom:.0f} above the ground, which is at 0"
    return ""


def picture(found: Sequence[Drawing], inks: Table) -> bytes:
    """All of them as a PNG, each one large and once more very small, standing on the ground."""
    across, down = WIDE * min(ROW, len(found)), HIGH * math.ceil(len(found) / ROW)
    ground = HIGH - MARGIN
    canvas = [bytearray((FLOOR if y % HIGH >= ground else PAPER) * across) for y in range(down)]

    def colour(name: Json) -> bytes:
        return bytes.fromhex(text(inks.get(text(name))).lstrip("#") or "000000")

    def fill(outlines: list[list[Point]], paint: bytes, x0: float, y0: float, k: float) -> None:
        edges = [(a, b) for outline in outlines for a, b in zip(outline, outline[1:] + outline[:1]) if a[1] != b[1]]
        ys = [y0 + k * a[1] for a, _ in edges] or [0]
        for y in range(max(0, math.floor(min(ys))), min(down, math.ceil(max(ys)))):
            v = (y + 0.5 - y0) / k
            xs = sorted(a[0] + (v - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in edges if (a[1] <= v) != (b[1] <= v))
            for left, right in zip(xs[::2], xs[1::2]):
                start, end = (min(across, max(0, round(x0 + x * k))) for x in (left, right))
                canvas[y][start * 3 : end * 3] = paint * (end - start)

    for i, one in enumerate(found):
        x, y = WIDE * (i % ROW), HIGH * (i // ROW) + ground
        for part in one.parts:
            ink, second = colour(part.get("ink")), colour(part.get("ink2") or part.get("ink"))
            # From a little way off a printed pattern is one colour, somewhere between its two.
            paint = bytes((2 * a + b) // 3 for a, b in zip(ink, second)) if part.get("pattern") not in {None, "plain"} else ink
            outlines = cut(text(part.get("d")))
            fill(outlines, paint, x + 120, y, 1)
            fill(outlines, paint, x + 255, y, SMALL)

    def chunk(kind: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    head = struct.pack(">IIBBBBB", across, down, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", head) + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + row for row in canvas))) + chunk(b"IEND", b"")
