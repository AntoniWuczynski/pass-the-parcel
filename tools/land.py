#!/usr/bin/env python3
"""Cuts the coastlines of the world down to a few thousand straight snips.

    python3 tools/land.py > src/kinds/places/land.ts

The coasts are Natural Earth's (public domain), as packed in the npm package world-atlas.
"""

from __future__ import annotations

import heapq
import json
import math
from pathlib import Path
from typing import TypedDict, cast

Point = tuple[float, float]
Ring = list[Point]


class Transform(TypedDict):
    scale: list[float]
    translate: list[float]


class Geometry(TypedDict):
    arcs: list[list[list[int]]]


class Land(TypedDict):
    geometries: list[Geometry]


class Objects(TypedDict):
    land: Land


class Topology(TypedDict):
    transform: Transform
    arcs: list[list[list[int]]]
    objects: Objects


SOURCE = Path(__file__).resolve().parent.parent / "node_modules/world-atlas/land-50m.json"
# Degrees squared. Smaller corners than this are cut off, smaller islands are left out.
CORNER = 0.035
ISLAND = 0.018


def rings(topology: Topology) -> list[Ring]:
    (kx, ky), (tx, ty) = topology["transform"]["scale"], topology["transform"]["translate"]
    arcs: list[Ring] = []
    for arc in topology["arcs"]:
        x = y = 0
        line: Ring = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            line.append((x * kx + tx, y * ky + ty))
        arcs.append(line)
    out: list[Ring] = []
    for geometry in topology["objects"]["land"]["geometries"]:
        for polygon in geometry["arcs"]:
            # Only the outside of each piece of land. Lakes would be holes, and nobody goes on holiday in one.
            ring: Ring = []
            for i in polygon[0]:
                part = arcs[i] if i >= 0 else arcs[~i][::-1]
                ring += part[1:] if ring else part
            out.append(unrolled(ring[:-1]))
    return out


def unrolled(ring: Ring) -> Ring:
    """Land that crosses the edge of the map goes on past 180 degrees, and does not run back across the whole world."""
    out = ring[:1]
    for x, y in ring[1:]:
        out.append((x - 360 * round((x - out[-1][0]) / 360), y))
    middle = (min(x for x, _ in out) + max(x for x, _ in out)) / 2
    turns = 360 * round(middle / 360)
    return [(x - turns, y) for x, y in out]


def area(a: Point, b: Point, c: Point) -> float:
    # A degree of longitude is worth less near the poles.
    k = math.cos(math.radians(b[1]))
    return abs((a[0] - c[0]) * (b[1] - a[1]) - (a[0] - b[0]) * (c[1] - a[1])) / 2 * k


def simplify(ring: Ring) -> Ring:
    """Takes out the corner that matters least, again and again."""
    n = len(ring)
    before = [(i - 1) % n for i in range(n)]
    after = [(i + 1) % n for i in range(n)]
    gone = [False] * n
    size = [area(ring[before[i]], ring[i], ring[after[i]]) for i in range(n)]
    queue = [(size[i], i) for i in range(n)]
    heapq.heapify(queue)
    left = n
    while queue and left > 4:
        worth, i = heapq.heappop(queue)
        if gone[i] or worth != size[i]:
            continue
        if worth > CORNER:
            break
        gone[i] = True
        left -= 1
        a, b = before[i], after[i]
        after[a], before[b] = b, a
        for j in (a, b):
            size[j] = max(worth, area(ring[before[j]], ring[j], ring[after[j]]))
            heapq.heappush(queue, (size[j], j))
    return [p for p, g in zip(ring, gone) if not g]


def surface(ring: Ring) -> float:
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2


def snips(ring: Ring) -> str:
    corners = [(round(x * 20), round(y * 20)) for x, y in ring]
    steps = corners[:1] + [(b[0] - a[0], b[1] - a[1]) for a, b in zip(corners, corners[1:])]
    return " ".join(f"{x},{y}" for x, y in steps if (x, y) != (0, 0))


def main() -> None:
    topology = cast("Topology", json.loads(SOURCE.read_text(encoding="utf-8")))
    kept = sorted((simplify(r) for r in rings(topology) if surface(r) * math.cos(math.radians(r[0][1])) > ISLAND), key=surface, reverse=True)
    lines = [snips(ring) for ring in kept if max(y for _, y in ring) > -60]
    print("/** The coasts of the world, one piece of land to a line, in twentieths of a degree: longitude and latitude of the first corner,")
    print(" * then the way to each next one. Made by tools/land.py. */")
    print("export const LAND = `" + "\n".join(lines) + "`;")


if __name__ == "__main__":
    main()
