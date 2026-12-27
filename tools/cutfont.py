# /// script
# requires-python = ">=3.12"
# dependencies = ["fonttools[woff]==4.60.1", "skia-pathops==0.8.0.post2"]
# ///
"""Cuts a scissor-cut display face out of an open-licensed base font.

Curves become short straight cuts, every vertex is nudged, and each letter is cut three times.
Usage: cutfont.py <base.ttf> <out.woff2> <family> [axis=value ...]
"""

import math
import random
import sys
from pathlib import Path

import pathops
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

Point = tuple[float, float]
Contour = list[Point]

ALTERNATES = 3
# The page draws letters as real paper and picks alternates by code point: base + PRIVATE_USE + k * PRIVATE_STEP.
PRIVATE_USE, PRIVATE_STEP = 0xE000, 0x200
CHARS = "".join(
    chr(c)
    for low, high in ((0x20, 0x7E), (0xA0, 0x17F), (0x1A0, 0x1A1), (0x1AF, 0x1B0), (0x218, 0x21B), (0x1E80, 0x1EF9), (0x2010, 0x2026), (0x20AC, 0x20AC))
    for c in range(low, high + 1)
)


def flatten(path: pathops.Path, steps: int) -> list[Contour]:
    contours: list[Contour] = []
    current: Contour = []
    for verb, pts in path:
        if verb == pathops.PathVerb.MOVE:
            current = [pts[0]]
        elif verb == pathops.PathVerb.LINE:
            current.append(pts[0])
        elif verb == pathops.PathVerb.QUAD:
            start, (ctrl, end) = current[-1], pts
            for s in range(1, steps + 1):
                t = s / steps
                u = 1 - t
                current.append((u * u * start[0] + 2 * u * t * ctrl[0] + t * t * end[0], u * u * start[1] + 2 * u * t * ctrl[1] + t * t * end[1]))
        elif verb == pathops.PathVerb.CLOSE and len(current) > 2:
            if math.dist(current[0], current[-1]) < 1:
                current.pop()
            contours.append(current)
            current = []
    return contours


def distance(p: Point, a: Point, b: Point) -> float:
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dy)
    return math.dist(p, a) if length == 0 else abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / length


def simplify(points: Contour, tolerance: float) -> Contour:
    if len(points) < 3:
        return points
    index, worst = 0, 0.0
    for i in range(1, len(points) - 1):
        d = distance(points[i], points[0], points[-1])
        if d > worst:
            index, worst = i, d
    if worst <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[: index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)


def snip(contour: Contour, tolerance: float) -> Contour:
    """Simplify a closed contour, starting from its two farthest-apart points so the cut order stays stable."""
    a = max(range(len(contour)), key=lambda i: contour[i][0] + contour[i][1])
    rotated = contour[a:] + contour[:a]
    b = max(range(len(rotated)), key=lambda i: math.dist(rotated[0], rotated[i]))
    return simplify(rotated[: b + 1], tolerance)[:-1] + simplify([*rotated[b:], rotated[0]], tolerance)[:-1]


def cut(contours: list[Contour], rng: random.Random, tolerance: float, wobble: float, tilt: float, advance: float) -> list[Contour]:
    angle = math.radians(rng.uniform(-tilt, tilt))
    cx, cy = advance / 2, 350.0
    out: list[Contour] = []
    for contour in contours:
        pts = snip(contour, tolerance * rng.uniform(0.75, 1.3))
        if len(pts) < 3:
            continue
        new: Contour = []
        for x, y in pts:
            x, y = x + rng.uniform(-wobble, wobble), y + rng.uniform(-wobble, wobble)
            dx, dy = x - cx, y - cy
            new.append((cx + dx * math.cos(angle) - dy * math.sin(angle), cy + dx * math.sin(angle) + dy * math.cos(angle)))
        out.append(new)
    return out


def extend_gpos(font: TTFont, alternates: dict[str, list[str]]) -> None:
    """Give the alternates the kerning of the letter they were cut from."""
    if "GPOS" not in font:
        return
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            table = getattr(sub, "ExtSubTable", sub)
            if table.LookupType != 2:
                continue
            if table.Format == 2:
                for classes in (table.ClassDef1.classDefs, table.ClassDef2.classDefs):
                    for name, cls in list(classes.items()):
                        for alt in alternates.get(name, []):
                            classes[alt] = cls
            else:
                for pair_set in table.PairSet:
                    for record in list(pair_set.PairValueRecord):
                        for alt in alternates.get(record.SecondGlyph, []):
                            clone = type(record)()
                            clone.__dict__.update(record.__dict__)
                            clone.SecondGlyph = alt
                            pair_set.PairValueRecord.append(clone)
                    pair_set.PairValueRecord.sort(key=lambda r: font.getGlyphID(r.SecondGlyph))
                sets = dict(zip(table.Coverage.glyphs, table.PairSet, strict=True))
                for name in list(sets):
                    for alt in alternates.get(name, []):
                        sets[alt] = sets[name]
                order = sorted(sets, key=font.getGlyphID)
                table.PairSet = [sets[g] for g in order]
                table.PairSetCount = len(order)
                table.Coverage.glyphs = order
                continue
            glyphs = set(table.Coverage.glyphs)
            for name in list(glyphs):
                glyphs.update(alternates.get(name, []))
            table.Coverage.glyphs = sorted(glyphs, key=font.getGlyphID)


def main() -> None:
    base, out, family, *axes = sys.argv[1:]
    font = TTFont(base)
    options = {k: float(v) for k, v in (a.split("=") for a in axes)}
    tolerance, wobble, tilt = options.pop("tol", 16.0), options.pop("wob", 7.0), options.pop("tilt", 1.6)
    if "fvar" in font:
        font = instancer.instantiateVariableFont(font, options)
    scale = 1000 / font["head"].unitsPerEm
    subset_options = Options()
    subset_options.layout_features = ["kern"]  # sensitive-ok: the name of a font feature
    subset_options.name_IDs = [0, 13, 14]
    subset_options.notdef_outline = True
    subsetter = Subsetter(subset_options)
    subsetter.populate(text=CHARS)
    subsetter.subset(font)

    glyph_set = font.getGlyphSet()
    glyf, hmtx = font["glyf"], font["hmtx"]
    originals = [g for g in font.getGlyphOrder() if g != ".notdef"]
    shapes: dict[str, list[Contour]] = {}
    for name in originals:
        path = pathops.Path()
        recording = DecomposingRecordingPen(glyph_set)
        glyph_set[name].draw(recording)
        recording.replay(path.getPen(glyphSet=glyph_set))
        path.simplify(fix_winding=True, keep_starting_points=False)
        shapes[name] = flatten(path, 10)

    alternates: dict[str, list[str]] = {}
    order = font.getGlyphOrder()
    for name in originals:
        advance, _ = hmtx[name]
        names = [name] + [f"{name}.cut{i}" for i in range(1, ALTERNATES)] if shapes[name] else [name]
        alternates[name] = names[1:]
        for k, target in enumerate(names):
            rng = random.Random(f"{name}/{k}/2026")
            pen = TTGlyphPen(None)
            lift = rng.uniform(-9, 9) / scale if shapes[name] else 0
            for contour in cut(shapes[name], rng, tolerance / scale, wobble / scale, tilt, advance):
                pen.moveTo((round(contour[0][0]), round(contour[0][1] + lift)))
                for x, y in contour[1:]:
                    pen.lineTo((round(x), round(y + lift)))
                pen.closePath()
            glyph = pen.glyph()
            glyf[target] = glyph
            hmtx[target] = (advance, getattr(glyph, "xMin", 0) or 0)
            if target not in order:
                order.append(target)
    font.setGlyphOrder(order)
    glyf.glyphOrder = order
    for table in font["cmap"].tables:
        if table.isUnicode():
            for code, name in list(table.cmap.items()):
                for k, alt in enumerate(alternates.get(name, [])):
                    if code < PRIVATE_STEP:
                        table.cmap[PRIVATE_USE + k * PRIVATE_STEP + code] = alt
    extend_gpos(font, alternates)

    lettered = [g for g in originals if alternates[g]]
    classes = [" ".join(lettered)] + [" ".join(alternates[g][i] for g in lettered) for i in range(ALTERNATES - 1)]
    addOpenTypeFeaturesFromString(
        font,
        f"""
        @c0 = [{classes[0]}]; @c1 = [{classes[1]}]; @c2 = [{classes[2]}];
        feature calt {{ sub @c0 @c0' by @c1; sub @c1 @c0' by @c2; }} calt;
        feature ss01 {{ sub @c0 by @c1; }} ss01;
        feature ss02 {{ sub @c0 by @c2; }} ss02;
        """,
        tables=["GSUB"],
    )
    name_table = font["name"]
    for name_id, value in {1: family, 2: "Regular", 3: f"{family} 2026", 4: family, 6: family.replace(" ", "")}.items():
        name_table.setName(value, name_id, 3, 1, 0x409)
    for tag in ("fpgm", "prep", "cvt ", "gasp", "DSIG", "STAT", "MVAR", "HVAR", "avar", "vmtx", "vhea", "VORG"):
        if tag in font:
            del font[tag]
    font.flavor = "woff2" if out.endswith("woff2") else None
    font.save(out)
    print(f"{family}: {len(order)} glyphs, {Path(out).stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
