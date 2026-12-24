"""Tests for scripts/get_federal_numbers.py: it takes the right cells, and refuses answers that are not what they seem.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 08:48 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 10:01 CST by Marek Babala (unknown home states, and files that are too large)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  the government marks a number that it guessed with a letter beside it, and NASA writes -999 where it knows
          nothing. Both look like numbers. These tests hand the script such answers without asking the internet.
Inputs:   small made-up answers, held in this file.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import io
import json
import sys
import unittest
import zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import get_federal_numbers as federal  # noqa: E402
import get_schools  # noqa: E402

PRICE = {"CHG3AT3": "67158", "CHG3AF3": "1164", "CHG5AY3": "21126", "XCHG3AT3": "R", "XCHG3AF3": "R", "XCHG5AY3": "R"}
METRO = [
    {
        "CBSA": "1",
        "MDIV": "",
        "STCOU": "",
        "LSAD": "Metropolitan Statistical Area",
        "NAME": "Town, IL",
        "POPESTIMATE2025": "30",
    },
    {"CBSA": "1", "MDIV": "", "STCOU": "17001", "LSAD": "County or equivalent", "NAME": "A", "POPESTIMATE2025": "10"},
    {"CBSA": "1", "MDIV": "", "STCOU": "17003", "LSAD": "County or equivalent", "NAME": "B", "POPESTIMATE2025": "20"},
]
COUNTIES = [
    {"STATE": "17", "COUNTY": "001", "POPESTIMATE2025": "10"},
    {"STATE": "17", "COUNTY": "003", "POPESTIMATE2025": "20"},
    {"STATE": "18", "COUNTY": "003", "POPESTIMATE2025": "99"},
]
ADDRESSES = ("https://example.org/average", "https://example.org/months")


def homes(flag: str = "R") -> list[dict[str, str]]:
    counts = {"99": "2000", "17": "500", "90": "200", "18": "77", "57": "9"}
    return [{"LINE": line, "EFRES01": count, "XEFRES01": flag} for line, count in counts.items()]


def nasa(december: float = 1.5, first: int = 2001) -> tuple[bytes, bytes]:
    """NASA's two answers: the long average, and the single months."""
    winter = {"DEC": december, "JAN": 1.6, "FEB": 2.5, "JUL": 6.0}
    months = {f"{year}{month}": 2.0 for year in range(2001, 2026) for month in ("01", "02", "07", "12")}
    average = {
        "header": {"range": f"Monthly average (January {first} - December 2025)", "api": {"version": "v2"}},
        "geometry": {"coordinates": [-87.68, 42.05, 180.0]},
        "properties": {"parameter": {federal.SUN: winter}},
    }
    return json.dumps(average).encode(), json.dumps({"properties": {"parameter": {federal.SUN: months}}}).encode()


class CollegeSurvey(unittest.TestCase):
    def test_first_years_are_counted_by_home(self) -> None:
        found = {item: value for item, value, *_ in federal.home_states(homes(), "17")}
        expected = {"all": "2000", "from-this-state": "500", "from-abroad": "200", "home-unknown": "9"}
        # Nobody is on line 98, and then the government leaves the line out.
        expected["home-not-reported"] = "0"
        self.assertEqual(found, {f"first-years.{who}": count for who, count in expected.items()})

    def test_a_missing_line_that_should_be_there_is_noticed(self) -> None:
        with self.assertRaisesRegex(ValueError, "no line 90"):
            federal.home_states([row for row in homes() if row["LINE"] != "90"], "17")

    def test_a_price_has_three_parts(self) -> None:
        self.assertEqual([value for _, value, *_ in federal.prices(PRICE)], ["67158", "1164", "21126"])

    def test_a_number_that_the_government_filled_in_itself_is_refused(self) -> None:
        with self.assertRaisesRegex(ValueError, "not reported"):
            federal.prices({**PRICE, "XCHG3AF3": "P"})
        with self.assertRaisesRegex(ValueError, "not reported"):
            federal.home_states(homes(flag="A"), "17")


class Download(unittest.TestCase):
    def test_a_file_that_is_far_too_large_is_refused(self) -> None:
        packed = io.BytesIO()
        with zipfile.ZipFile(packed, "w") as files:
            files.writestr("hd2025.csv", "UNITID\n147767\n")
        self.assertEqual(get_schools.ipeds_rows(packed.getvalue(), "HD2025"), [{"UNITID": "147767"}])
        with (
            mock.patch.object(get_schools, "LARGEST", 5),
            mock.patch("urllib.request.urlopen", side_effect=lambda *_, **__: io.BytesIO(b"123456")),
        ):
            with self.assertRaisesRegex(ValueError, "more than 5 bytes"):
                get_schools.download("https://example.org/a")
            with self.assertRaisesRegex(ValueError, "would unpack"):
                get_schools.ipeds_rows(packed.getvalue(), "HD2025")


class Census(unittest.TestCase):
    def test_a_metro_area_is_added_up_from_its_own_counties(self) -> None:
        whole, by_county = federal.metro("1", METRO, COUNTIES)
        self.assertEqual((whole[1], by_county[1]), ("30", "30"))

    def test_a_missing_county_is_noticed(self) -> None:
        with self.assertRaisesRegex(ValueError, "2 counties"):
            federal.metro("1", METRO, COUNTIES[1:])


class Sun(unittest.TestCase):
    def test_winter_is_december_january_and_february(self) -> None:
        average, by_month = federal.winter_sun(*nasa(), ADDRESSES)
        self.assertEqual((average[1], by_month[1]), ("1.867", "2.000"))
        self.assertIn("at 42.05 N 87.68 W", average[3])

    def test_unknown_months_and_other_years_are_refused(self) -> None:
        with self.assertRaisesRegex(ValueError, "no number"):
            federal.winter_sun(*nasa(december=-999), ADDRESSES)
        with self.assertRaisesRegex(ValueError, "other years"):
            federal.winter_sun(*nasa(first=2002), ADDRESSES)


class Table(unittest.TestCase):
    def test_no_cell_holds_a_comma(self) -> None:
        # The place once said "line 99, column EFRES01", and every cell behind it moved one column to the right.
        found = federal.home_states(homes(), "17") + federal.prices(PRICE) + federal.metro("1", METRO, COUNTIES)
        found += federal.winter_sun(*nasa(), ADDRESSES)
        lines = federal.table_lines("Northwestern", found)
        self.assertEqual({line.count(",") for line in lines}, {5})
        with self.assertRaisesRegex(ValueError, "comma"):
            federal.table_lines("Northwestern", [("a", "1", "IPEDS", "line 99, column B", "https://example.org")])


if __name__ == "__main__":
    unittest.main()
