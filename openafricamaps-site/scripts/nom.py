"""
Writes the outlines of the name, for the 3D scene of the footer.

    python scripts/nom.py        (needs: pip install fonttools)

Font: Readex Pro 600 (SIL Open Font License), the one of the titles.
"""
import json
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

NAME = "OpenAfricaMaps"
STEPS = 5
TRACKING = -0.02

font = TTFont("node_modules/@fontsource/readex-pro/files/readex-pro-latin-600-normal.woff")
glyphs, chars, em = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm


def flat(name):
    """The rings of a glyph, with its curves cut into short lines."""
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    rings, ring = [], []
    for move, points in pen.value:
        if move == "moveTo":
            ring = [points[0]]
        elif move == "lineTo":
            ring.append(points[0])
        elif move == "qCurveTo":
            if points[-1] is None:
                raise SystemExit("A ring without a point on the curve")
            controls, end = list(points[:-1]), points[-1]
            for i, (cx, cy) in enumerate(controls):
                x, y = ring[-1]
                last = i == len(controls) - 1
                nx, ny = end if last else ((cx + controls[i + 1][0]) / 2, (cy + controls[i + 1][1]) / 2)
                for step in range(1, STEPS + 1):
                    t = step / STEPS
                    ring.append(((1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * nx, (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * ny))
        elif move == "curveTo":
            x, y = ring[-1]
            (ax, ay), (bx, by), (nx, ny) = points
            for step in range(1, STEPS + 1):
                t, u = step / STEPS, 1 - step / STEPS
                ring.append((u**3 * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t**3 * nx, u**3 * y + 3 * u * u * t * ay + 3 * u * t * t * by + t**3 * ny))
        elif move == "closePath":
            rings.append(ring[:-1] if ring[0] == ring[-1] else ring)
    return rings


def area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def inside(point, ring):
    x, y = point
    odd = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            odd = not odd
    return odd


letters, at = [], 0
for char in NAME:
    name = chars[ord(char)]
    rings = flat(name)
    turn = area(max(rings, key=lambda ring: abs(area(ring)))) > 0
    solids = [[ring] for ring in rings if (area(ring) > 0) == turn]
    for hole in (ring for ring in rings if (area(ring) > 0) != turn):
        next(solid for solid in solids if inside(hole[0], solid[0])).append(hole)
    # Every letter turns around its own middle, on the line it stands on.
    advance = font["hmtx"][name][0]
    middle = advance / 2
    letters.append({"x": round((at + middle) / em, 4), "shapes": [[[round(v / em, 4) for x, y in ring for v in (x - middle, y)] for ring in solid] for solid in solids]})
    at += advance + TRACKING * em

with open("public/donnees/nom.json", "w", encoding="utf8") as file:
    json.dump({"width": round((at - TRACKING * em) / em, 4), "letters": letters}, file, separators=(",", ":"))
print(NAME, round(at / em, 2), [len(letter["shapes"]) for letter in letters])
