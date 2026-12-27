from __future__ import annotations

import struct
import zlib

import pytest
from common import Table
from draw import HIGH, MARGIN, PAPER, WIDE, Drawing, cut, doubt, drawings, picture

INKS: Table = {"poppy": "#f0452b", "night": "#15183a", "white": "#ffffff"}
POPPY, NIGHT = (0xF0, 0x45, 0x2B), (0x15, 0x18, 0x3A)
SQUARE = "M-90 0 V-180 H90 V0 Z"


def paper(d: str, ink: str = "poppy", **more: str) -> Table:
    return {"d": d, "ink": ink, **more}


class Seen:
    """Reads a PNG back, so that a test can point at a place in a drawing and ask what colour it is."""

    def __init__(self, *parts: Table) -> None:
        data = picture([Drawing("", 1, list(parts))], INKS)
        self.width: int
        self.height: int
        self.width, self.height = struct.unpack(">II", data[16:24])
        body, i = b"", 8
        while i < len(data):
            size = int.from_bytes(data[i : i + 4], "big")
            if data[i + 4 : i + 8] == b"IDAT":
                body += data[i + 8 : i + 8 + size]
            i += size + 12
        self.rows: bytes = zlib.decompress(body)

    def at(self, x: int, y: int) -> tuple[int, ...]:
        start = (HIGH - MARGIN + y) * (self.width * 3 + 1) + 1 + (120 + x) * 3
        return tuple(self.rows[start : start + 3])


def test_later_pieces_lie_on_top() -> None:
    seen = Seen(paper(SQUARE), paper("M-20 -80 h40 v-40 h-40 z", "night"))
    assert (seen.width, seen.height) == (WIDE, HIGH)
    assert [seen.at(-80, -20), seen.at(0, -100), seen.at(-95, -20)] == [POPPY, NIGHT, PAPER]


def test_a_hole_is_a_hole() -> None:
    assert Seen(paper(SQUARE + " M-40 -60 H40 V-140 H-40 Z")).at(0, -100) == PAPER


def test_a_pattern_is_a_colour_in_between() -> None:
    assert Seen(paper(SQUARE, "night", ink2="white", pattern="dots")).at(0, -100) == (99, 101, 123)


def test_small_ones_stand_beside_the_large_ones() -> None:
    assert Seen(paper(SQUARE)).at(135, -20) == POPPY


@pytest.mark.parametrize(
    "d",
    [
        "M-50 -100 a50 50 0 1 1 100 0 a50 50 0 1 1 -100 0 Z",
        "M-50-100a50,50 0 11100 0a50,50 0 11-100 0z",
        "M-50 -100 C-50 -127.6 -27.6 -150 0 -150 S50 -127.6 50 -100 S27.6 -50 0 -50 S-50 -72.4 -50 -100 Z",
        "M-50 -100 Q-50 -150 0 -150 T50 -100 T0 -50 T-50 -100",
    ],
)
def test_everything_that_makes_a_circle(d: str) -> None:
    every = [point for outline in cut(d) for point in outline]
    assert max(x for x, _ in every) == pytest.approx(50, abs=12)
    assert min(y for _, y in every) == pytest.approx(-150, abs=12)
    assert Seen(paper(d)).at(0, -100) == POPPY


def test_a_flat_arc_is_a_line_and_nonsense_is_nothing() -> None:
    assert cut("M0 0 A0 5 0 0 1 10 0 L10 10 Z")[0][12] == (10, 0)
    assert cut("M5 5 B1 2") == []


def test_drawings_are_found_anywhere_and_counted_once() -> None:
    one: Table = {"thing": {"parts": [paper(SQUARE)]}}
    other: Table = {"thing": {"parts": [paper(SQUARE, "night")]}}
    layer: Table = {"wrap": one, "things": ["loaf", other, one]}
    found = drawings({"layers": [layer]})
    assert [(d.where, d.times) for d in found] == [("layers[0].wrap.thing", 2), ("layers[0].things[1].thing", 1)]


@pytest.mark.parametrize(
    ("d", "expected"),
    [
        (SQUARE, ""),
        ("M-90 0 V-60 H90 V0 Z", ""),
        ("M-90 0 V-180 H140 V0 Z", "goes from -90 to 140 across"),
        ("M-90 40 V-180 H90 V40 Z", "from -180 to 40 down"),
        ("M-30 0 V-60 H30 V0 Z", "is only 60 wide and 60 high"),
        ("M-90 -40 V-190 H90 V-40 Z", "ends 40 above the ground"),
    ],
)
def test_odd_sizes_are_noticed(d: str, expected: str) -> None:
    assert expected in doubt([paper(d)])
    assert bool(doubt([paper(d)])) == bool(expected)
