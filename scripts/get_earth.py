"""Fetch NASA's picture of the Earth by day and the lines of the US states, and make them ready for the page.

Version:          2.0.0 (2 edits)
Created by:       Marek Babala
Created:          2026-12-24 02:45 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-25 02:35 CST by Marek Babala (the Earth by day, and state lines, not lights at night)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  the page shows where the two schools are, on an Earth that everybody knows at first sight: coasts, the Great
          Lakes, the states. This script makes its pictures and lines again from the public services of NASA and the
          US Census Bureau, so nobody has to trust, or keep, a file of unknown origin.
Inputs:   NASA Global Imagery Browse Services (GIBS), layer BlueMarble_ShadedRelief_Bathymetry: August 2004, without
          clouds, with the sea floor. US Census Bureau, cartographic boundary file of the states, 2025, made for maps
          of 1 : 20,000,000. Both are public and need no key.
Outputs:  apps/web/public/earth/day-america.avif  longitude -180 to -30, latitude 0 to 85, 3600 x 2040
          apps/web/public/earth/day-world.avif    the whole Earth, 2048 x 1024
          apps/web/public/earth/state-lines.json  the outline of the US and the lines between its states: a list of
          lines, each a list of whole numbers in hundredths of a degree. The first two are where the line starts,
          longitude first, and every two after that are a step from the point before.
Run:      uv run scripts/get_earth.py
"""

import io
import json
import struct
import sys
import urllib.parse
import urllib.request
import zipfile
from itertools import pairwise
from pathlib import Path

from PIL import Image, ImageChops, ImageEnhance

PICTURES_FROM = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
STATES_FROM = "https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip"
OUT = Path(__file__).resolve().parent.parent / "apps" / "web" / "public" / "earth"

# File name: (west, south, east, north), size to ask for, size to keep, AVIF quality.
PICTURES = {
    "day-america.avif": ((-180, 0, -30, 85), (3600, 2040), (3600, 2040), 45),
    "day-world.avif": ((-180, -90, 180, 90), (4096, 2048), (2048, 1024), 45),
}
LINES = "state-lines.json"
LARGEST = 100_000_000  # bytes. NASA's pictures have some ten millions; anything far larger is not one of them.
# West, south, east and north of the 48 states that lie together. Alaska, Hawaii and Puerto Rico have no school here.
TOGETHER = (-125.0, 24.0, -66.0, 50.0)

type Point = tuple[float, float]  # longitude and latitude, in degrees
type Spot = tuple[int, int]  # the same in whole hundredths of a degree, about a kilometer: closer than a map can show


def fetch(address: str, kind: str) -> bytes:
    """A file from the internet. The script introduces itself by its job, never by a name (rule SEC-3)."""
    question = urllib.request.Request(address, headers={"User-Agent": "map-reader"})  # noqa: S310 (fixed addresses)
    with urllib.request.urlopen(question, timeout=50) as answer:  # noqa: S310
        found, body = answer.headers.get_content_type(), answer.read(LARGEST + 1)
    if found != kind:
        raise ValueError(f"{address} answered with {found} instead of {kind}: {body[:200]!r}")
    if len(body) > LARGEST:
        raise ValueError(f"{address} sends more than {LARGEST:,} bytes. That cannot be the right file")
    return bytes(body)


def fetch_picture(box: tuple[int, int, int, int], size: tuple[int, int]) -> Image.Image:
    question = urllib.parse.urlencode(
        {
            "SERVICE": "WMS", "VERSION": "1.1.1", "REQUEST": "GetMap", "LAYERS": "BlueMarble_ShadedRelief_Bathymetry",
            "STYLES": "", "SRS": "EPSG:4326", "FORMAT": "image/png",
            "BBOX": ",".join(map(str, box)), "WIDTH": size[0], "HEIGHT": size[1],
        }
    )  # fmt: skip
    picture = Image.open(io.BytesIO(fetch(f"{PICTURES_FROM}?{question}", "image/png")))
    if picture.size != size:
        raise ValueError(f"asked NASA for {size}, got {picture.size}")
    return picture.convert("RGB")


def curve(power: float, most: float, least: float = 0) -> list[int]:
    """What becomes of each of the 256 steps between dark and light. A power below 1 lifts the dark ones. Nothing comes
    out darker than `least`, and what is close to it is lifted softly, so that no edge shows."""
    lifted = [most * (step / 255) ** power for step in range(256)]
    return [min(255, round((least**4 + light**4) ** 0.25)) for light in lifted]


def brighten(picture: Image.Image) -> Image.Image:
    """NASA's picture is as dark as the ground is when it is measured. This lifts it to what an eye expects: the land
    a lot, the water less, so that every coast stands out. The Great Lakes are almost black there, and get as much
    light as the deep sea. No line is moved and nothing is painted in."""
    land = ImageEnhance.Color(picture.point(curve(0.60, 290) * 3)).enhance(0.95)
    water = picture.point(curve(0.80, 215, 10) + curve(0.70, 225, 38) + curve(0.55, 235, 88))
    red, _, blue = picture.split()
    # Only water is so much bluer than red, also the darkest lake. Snow in the shade is a little bluish too, but bright.
    bluer = ImageChops.subtract(blue, red.point([min(255, 3 * step // 2) for step in range(256)]))
    is_water = bluer.point([min(255, 40 * step) for step in range(256)])
    return Image.composite(water, land, is_water)


def read_rings(shapes: bytes) -> list[list[Point]]:
    """The borders in a shapefile, each a closed ring of points. How such a file is built:
    https://www.esri.com/content/dam/esrisites/sitecore-archive/Files/Pdfs/library/whitepapers/pdfs/shapefile.pdf"""
    rings, at = [], 100
    while at < len(shapes):
        (words,) = struct.unpack_from(">i", shapes, at + 4)
        kind, parts, points = struct.unpack_from("<i32x2i", shapes, at + 8)
        if kind != 5:
            raise ValueError(f"expected only polygons (5), found a shape of kind {kind}")
        starts = struct.unpack_from(f"<{parts}i", shapes, at + 52)
        numbers = struct.unpack_from(f"<{2 * points}d", shapes, at + 52 + 4 * parts)
        corners = list(zip(numbers[::2], numbers[1::2], strict=True))
        rings += [corners[start:end] for start, end in pairwise([*starts, points])]
        at += 8 + 2 * words
    return rings


def each_line_once(rings: list[list[Point]]) -> list[list[Spot]]:
    """Two neighbours share a border, and each of them has it in its own ring. This keeps every piece once, joined to
    lines as long as possible, and leaves out what does not lie in the 48 states."""
    west, south, east, north = TOGETHER
    lines: list[list[Spot]] = []
    seen: set[frozenset[Spot]] = set()
    for ring in rings:
        if not all(west < x < east and south < y < north for x, y in ring):
            continue
        spots = [(round(100 * x), round(100 * y)) for x, y in ring]
        going_on = False  # Does the next piece begin where the last line ended?
        for start, end in pairwise(spots):
            if start == end:
                continue
            piece = frozenset((start, end))
            if piece in seen:
                going_on = False
                continue
            seen.add(piece)
            if not going_on:
                lines.append([start])
            lines[-1].append(end)
            going_on = True
    return lines


def as_steps(line: list[Spot]) -> list[int]:
    """Where a line starts, and then only the way from point to point, which packs well."""
    steps = [(x - a, y - b) for (a, b), (x, y) in pairwise(line)]
    return [number for pair in [line[0], *steps] for number in pair]


def main() -> int:
    # First everything is fetched, then everything is written. If a service fails, the page keeps a set that fits.
    pictures = {name: brighten(fetch_picture(box, ask)) for name, (box, ask, _, _) in PICTURES.items()}
    with zipfile.ZipFile(io.BytesIO(fetch(STATES_FROM, "application/zip"))) as folder:
        (shapes,) = [file for file in folder.infolist() if file.filename.endswith(".shp")]
        if shapes.file_size > LARGEST:
            raise ValueError(f"{shapes.filename} would unpack to {shapes.file_size:,} bytes. That cannot be right")
        lines = each_line_once(read_rings(folder.read(shapes)))
    if not 50 < len(lines) < 500:
        raise ValueError(f"expected some hundred lines between 48 states, found {len(lines)}")

    OUT.mkdir(parents=True, exist_ok=True)
    for name, (_, _, keep, quality) in PICTURES.items():
        picture = pictures[name].resize(keep, Image.Resampling.LANCZOS)
        picture.save(OUT / name, "AVIF", quality=quality, speed=4)
        print(f"{name}: {keep[0]} x {keep[1]}, {(OUT / name).stat().st_size // 1024} KB")
    (OUT / LINES).write_text(json.dumps([as_steps(line) for line in lines], separators=(",", ":")) + "\n")
    points = sum(map(len, lines))
    print(f"{LINES}: {len(lines)} lines with {points} points, {(OUT / LINES).stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
