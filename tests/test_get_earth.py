"""Tests for scripts/get_earth.py: the parts that could draw a wrong map, without asking anybody on the internet.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-24 20:35 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 20:35 CST by Marek Babala (created)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  a state line that is missing, or drawn twice, is easy to overlook, and so is a coast that the brightening has
          washed away. The globe is there so that everybody recognizes the place.
Inputs:   two small states made up here, the pictures and lines in apps/web/public/earth/, and
          apps/web/src/stage/earth.js.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import json
import re
import struct
import sys
import unittest
from itertools import pairwise
from pathlib import Path
from unittest.mock import patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import get_earth  # noqa: E402
from get_earth import OUT, PICTURES, Point, Spot  # noqa: E402

SHADER = OUT.parent.parent / "src" / "stage" / "earth.js"
# Two states that lie side by side and share the border at -99, and one far away in the northwest.
WEST = [(-100.0, 40.0), (-100.0, 41.0), (-99.0, 41.0), (-99.0, 40.0), (-100.0, 40.0)]
EAST = [(-99.0, 40.0), (-99.0, 41.0), (-98.0, 41.0), (-98.0, 40.0), (-99.0, 40.0)]
ALASKA = [(-150.0, 60.0), (-150.0, 65.0), (-145.0, 65.0), (-150.0, 60.0)]


def shapefile(*states: list[list[Point]], kind: int = 5) -> bytes:
    """A file as the Census Bureau sends it: 100 bytes about the file, and then one record for each state."""
    records = b""
    for number, rings in enumerate(states, 1):
        corners = [corner for ring in rings for corner in ring]
        starts = [sum(map(len, rings[:i])) for i in range(len(rings))]
        shape = struct.pack("<i4d2i", kind, 0, 0, 0, 0, len(rings), len(corners))
        shape += struct.pack(f"<{len(rings)}i", *starts)
        shape += struct.pack(f"<{2 * len(corners)}d", *[number for corner in corners for number in corner])
        records += struct.pack(">2i", number, len(shape) // 2) + shape
    return bytes(100) + records


def spots(ring: list[Point]) -> list[Spot]:
    return [(round(100 * x), round(100 * y)) for x, y in ring]


def pieces(lines: list[list[Spot]]) -> list[frozenset[Spot]]:
    return [frozenset(piece) for line in lines for piece in pairwise(line)]


class GetEarth(unittest.TestCase):
    def test_every_ring_of_a_shapefile_is_read(self) -> None:
        island = [(-97.0, 30.0), (-97.0, 30.5), (-96.5, 30.0), (-97.0, 30.0)]
        self.assertEqual(get_earth.read_rings(shapefile([WEST, island], [EAST])), [WEST, island, EAST])
        with self.assertRaisesRegex(ValueError, "found a shape of kind 3"):
            get_earth.read_rings(shapefile([WEST], kind=3))

    def test_a_border_between_two_states_is_drawn_once_and_no_piece_is_lost(self) -> None:
        corners = EAST[:-1]
        # The border they share can come first in the ring, in the middle or last.
        for first in range(len(corners)):
            east = [*corners[first:], *corners[: first + 1]]
            with self.subTest(east=east):
                drawn = pieces(get_earth.each_line_once([WEST, east, ALASKA]))
                self.assertEqual(len(drawn), 7)  # two squares with four sides, and one of them is the same
                self.assertEqual(set(drawn), set(pieces([spots(WEST), spots(EAST)])))

    def test_points_that_no_map_can_show_apart_are_one_point(self) -> None:
        bent = [WEST[0], (-100.001, 40.001), *WEST[1:]]
        self.assertEqual(get_earth.each_line_once([bent]), [spots(WEST)])

    def test_a_line_written_as_steps_comes_back_as_it_was(self) -> None:
        line = [(-12473, 4838), (-12400, 4817), (-12333, 4811), (-12270, 4810)]
        steps = get_earth.as_steps(line)
        self.assertEqual(steps[:4], [-12473, 4838, 73, -21])
        self.assertEqual((sum(steps[::2]), sum(steps[1::2])), line[-1])

    def test_dark_land_gets_light_and_the_darkest_lake_stays_water(self) -> None:
        # As NASA has them: West Virginia, a desert, the deep Atlantic, Lake Michigan, and snow in the shade.
        before = [(27, 41, 13), (170, 140, 100), (4, 12, 33), (0, 2, 7), (100, 104, 108)]
        picture = Image.new("RGB", (len(before), 1))
        for x, color in enumerate(before):
            picture.putpixel((x, 0), color)
        after = [get_earth.brighten(picture).getpixel((x, 0)) for x in range(len(before))]
        forest, desert, *waters, snow = [color for color in after if isinstance(color, tuple)]
        self.assertGreater(max(forest), 2 * max(before[0]))
        self.assertGreater(sum(desert), sum(forest))  # What was lighter still is.
        # Water is blue, and not almost black. But it is much darker than a forest, so that every shore can be seen.
        for water in waters:
            self.assertGreater(water[2], 80)
            self.assertGreater(water[2], 2 * max(water[:2]))
            self.assertGreater(sum(forest[:2]), 3 * sum(water[:2]))
        self.assertLess(max(snow) - min(snow), 12)  # Snow stays white, and does not turn into a lake.

    def test_a_message_instead_of_a_picture_stops_the_script(self) -> None:
        # NASA's service says "all is well" also when it sends an explanation instead of a picture.
        with patch("urllib.request.urlopen") as opened:
            answer = opened.return_value.__enter__.return_value
            answer.headers.get_content_type.return_value = "text/xml"
            answer.read.return_value = b"<ServiceException>no such layer</ServiceException>"
            with self.assertRaisesRegex(ValueError, "answered with text/xml instead of image/png: .*no such layer"):
                get_earth.fetch_picture((0, 0, 1, 1), (8, 8))

    def test_when_a_service_fails_no_file_is_touched(self) -> None:
        before = {file.name: file.stat().st_mtime_ns for file in OUT.iterdir()}
        picture = Image.new("RGB", (8, 8))
        with (
            patch("get_earth.fetch_picture", return_value=picture),
            patch("get_earth.fetch", side_effect=ValueError("the Census Bureau is closed today")),
            self.assertRaisesRegex(ValueError, "closed today"),
        ):
            get_earth.main()
        self.assertEqual({file.name: file.stat().st_mtime_ns for file in OUT.iterdir()}, before)

    def test_the_files_on_the_page_are_the_ones_that_the_globe_expects(self) -> None:
        for name, (_, _, size, _) in PICTURES.items():
            with Image.open(OUT / name) as picture:
                self.assertEqual(picture.size, size)
        # The shader has to know which part of the Earth the sharp picture shows. Otherwise the coasts would be off.
        (box,) = re.findall(r"vec4 AMERICA = vec4\(([^)]+)\)", SHADER.read_text())
        self.assertEqual(tuple(map(float, box.split(","))), PICTURES["day-america.avif"][0])
        lines = json.loads((OUT / get_earth.LINES).read_text())
        self.assertGreater(len(lines), 50)
        west, south, east, north = get_earth.TOGETHER
        for steps in lines:
            for numbers, least, most in ((steps[::2], west, east), (steps[1::2], south, north)):
                places = [sum(numbers[: i + 1]) / 100 for i in range(len(numbers))]
                self.assertTrue(least < min(places) and max(places) < most)


if __name__ == "__main__":
    unittest.main()
