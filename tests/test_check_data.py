"""Tests for scripts/check_data.py: every kind of mistake it promises to find is really found.

Version:          1.5.0 (5 edits)
Created by:       Marek Babala
Created:          2026-12-24 04:56 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-25 17:14 CST by Marek Babala (mistakes in admissions.csv and cities.csv)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the page trusts the tables, so the check that guards them must not sleep. Each test hands it
          one mistake and expects exactly one complaint.
Inputs:   seven small made-up tables, held in this file.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import check_data  # noqa: E402

GOOD = {
    "schools.csv": "school,lat,lon,source,url\n"
    "Illinois,40.1,-88.2,IPEDS,https://example.org/a\n"
    "Northwestern,42.1,-87.7,IPEDS,https://example.org/a\n",
    "rivalries.csv": "school_a,school_b,name,sport,trophy_since,first_met,source,url\n"
    "Illinois,Northwestern,Trophy,football,2009,1892,A newspaper,https://example.org/b\n",
    "school-colors.csv": "school,primary,secondary,source,url\n"
    "Illinois,#FF5F05,#13294B,Its guide,https://example.org/f\n"
    "Northwestern,#4E2A84,#FFFFFF,Its guide,https://example.org/g\n",
    "admissions.csv": "school,applied,admitted,enrolled,as_of,source,where,url,checked,note\n"
    "Illinois,83045,30384,9207,fall 2025,Its form,question C1,https://example.org/h,read twice,\n"
    "Northwestern,52676,3933,2139,fall 2025,Its form,question C1,https://example.org/i,read twice,\n",
    "cities.csv": "city,state,people,lat,lon,source,where,url\n"
    "Chicago,IL,9400000,41.8,-87.7,A census,metro area,https://example.org/j\n"
    "Evanston,IL,75000,42.0,-87.7,A census,place,https://example.org/k\n",
    "ten-measures.csv": "band,label,better,unit,school,value,as_of,source,url,note\n"
    "price,Price,less,$ a year,Illinois,53582,2025,Its form,https://example.org/c,\n"
    "price,Price,less,$ a year,Northwestern,,2025,Its form,https://example.org/d,Left empty by the school\n",
    "readings/forms-by-eye.csv": "school,item,value,source,place,url,reader,note\n"
    "Illinois,h5.percent,37%,Its form,page 35,https://example.org/c,reader-1,\n"
    "Illinois,h5.percent,37.0%,Its form,page 35,https://example.org/c,reader-2,\n"
    "Northwestern,g1.fees,$1214.00,Its form,page 31,https://example.org/d,reader-1,\n"
    "Northwestern,g1.year,2025-2026,Its form,page 32,https://example.org/d,reader-1,\n",
}

# The other nine measures, all alike.
GOOD["ten-measures.csv"] += "".join(
    f"measure-{number},Other,more,points,{school},{number},2026,A list,https://example.org/e,\n"
    for number in range(2, 11)
    for school in ("Illinois", "Northwestern")
)

MISTAKES = {
    "a comma in a cell": ("ten-measures.csv", "53582", "53,582"),
    "a cell in quotation marks": (
        "ten-measures.csv",
        "53582,2025,Its form",
        '53582,2025,"Its form"',
    ),
    "a row without a source": ("ten-measures.csv", "53582,2025,Its form", "53582,2025,"),
    "a row without an address": ("rivalries.csv", "https://example.org/b", "a book"),
    "a table that has no place for a source": ("rivalries.csv", "source,url", "sauce,url"),
    "words instead of a number": ("ten-measures.csv", "53582", "unknown"),
    "digits of another alphabet": ("ten-measures.csv", "53582", "５3582"),
    "a number below zero": ("ten-measures.csv", "53582", "-5"),
    "two different years": ("ten-measures.csv", "53582,2025", "53582,2024"),
    "two different units": ("ten-measures.csv", "$ a year,Illinois", "$ a month,Illinois"),
    "a school that nobody knows": ("ten-measures.csv", "$ a year,Illinois", "$ a year,Chicago"),
    "the same school twice": ("ten-measures.csv", "$ a year,Northwestern", "$ a year,Illinois"),
    "a missing number without a reason": ("ten-measures.csv", "Left empty by the school", ""),
    "a school that was forgotten": (
        "ten-measures.csv",
        "price,Price,less,$ a year,Illinois,53582,2025,Its form,https://example.org/c,\n",
        "",
    ),
    "a place that lost its minus sign": ("schools.csv", "-87.7", "87.7"),
    "a pair in the wrong order": ("rivalries.csv", "Illinois,Northwestern", "Northwestern,Illinois"),
    "a color that is none": ("school-colors.csv", "#4E2A84", "purple"),
    "a color with a letter missing": ("school-colors.csv", "#FF5F05", "#FF5F0"),
    "a school without its colors": (
        "school-colors.csv",
        "Illinois,#FF5F05,#13294B,Its guide,https://example.org/f\n",
        "",
    ),
    "a year that is none": ("rivalries.csv", "1892", "92"),
    "a school without its admissions": (
        "admissions.csv",
        "Northwestern,52676,3933,2139,fall 2025,Its form,question C1,https://example.org/i,read twice,\n",
        "",
    ),
    "the same school twice in the admissions": (
        "admissions.csv",
        "Northwestern,52676,3933,2139,fall 2025,Its form,question C1,https://example.org/i,read twice,\n",
        "Northwestern,52676,3933,2139,fall 2025,Its form,question C1,https://example.org/i,read twice,\n" * 2,
    ),
    "admissions of a school that nobody knows": (
        "admissions.csv",
        "Northwestern,52676,3933,2139,fall 2025,Its form,question C1,https://example.org/i,read twice,\n",
        "Northwestern,52676,3933,2139,fall 2025,Its form,question C1,https://example.org/i,read twice,\n"
        "Chicago,9,5,2,fall 2025,Its form,question C1,https://example.org/i,read twice,\n",
    ),
    "a count that is no number": ("admissions.csv", "52676", "many"),
    "a count of nobody": ("admissions.csv", "2139", "0"),
    "a count that is not a whole number": ("admissions.csv", "83045", "83045.5"),
    "more admitted than applied": ("admissions.csv", "52676,3933", "52676,52677"),
    "more enrolled than admitted": ("admissions.csv", "3933,2139", "3933,3934"),
    "admissions without their column of enrolled": ("admissions.csv", "enrolled", "joined"),
    "a city twice": (
        "cities.csv",
        "Evanston,IL,75000,42.0,-87.7,A census,place,https://example.org/k\n",
        "Evanston,IL,75000,42.0,-87.7,A census,place,https://example.org/k\n" * 2,
    ),
    "a city with half a person": ("cities.csv", "75000", "75000.5"),
    "a city without people": ("cities.csv", "75000", "0"),
    "a city with a comma in its number of people": ("cities.csv", "9400000", "9,400,000"),
    "a city that lost its minus sign": ("cities.csv", "-87.7,A census,place", "87.7,A census,place"),
    "a city too far north": ("cities.csv", "42.0,-87.7", "62.0,-87.7"),
    "a city in the tropics": ("cities.csv", "42.0,-87.7", "12.0,-87.7"),
    "a city far west of the mainland": ("cities.csv", "-87.7,A census,place", "-157.8,A census,place"),
    "a city in the Atlantic": ("cities.csv", "-87.7,A census,place", "-40.7,A census,place"),
    "a city without its column of people": ("cities.csv", "people", "folks"),
    "a comma in a cell of a reading": ("readings/forms-by-eye.csv", "page 31", "page 31, on top"),
    "a reading from a school that nobody knows": ("readings/forms-by-eye.csv", "Northwestern,g1.fees", "NU,g1.fees"),
    "a reading that is no number": ("readings/forms-by-eye.csv", "$1214.00", "about $1214"),
    "a reading without its place": ("readings/forms-by-eye.csv", "page 31", ""),
    "one reader who read the same number twice": ("readings/forms-by-eye.csv", "reader-2", "reader-1"),
}


class CheckData(unittest.TestCase):
    def test_good_tables_pass(self) -> None:
        self.assertEqual(check_data.problems(GOOD), [])

    def test_each_mistake_is_found_once(self) -> None:
        for what, (table, right, wrong) in MISTAKES.items():
            with self.subTest(what):
                self.assertEqual(GOOD[table].count(right), 1)
                spoiled = {**GOOD, table: GOOD[table].replace(right, wrong)}
                self.assertEqual(len(check_data.problems(spoiled)), 1)

    def test_a_word_that_does_not_say_which_way_is_better_is_found(self) -> None:
        # Written the same way in both rows, so that only the word itself is wrong. The page would take it for "more".
        spoiled = {**GOOD, "ten-measures.csv": GOOD["ten-measures.csv"].replace(",less,", ",lower,")}
        self.assertEqual(len(check_data.problems(spoiled)), 1)

    def test_the_rows_may_stand_in_any_order(self) -> None:
        head, *rows = GOOD["ten-measures.csv"].splitlines()
        school_by_school = "\n".join([head, *sorted(rows, key=lambda row: row.split(",")[4])])
        self.assertEqual(check_data.problems({**GOOD, "ten-measures.csv": school_by_school}), [])
        spoiled = school_by_school.replace(",53582,2025,", ",53582,2024,")
        self.assertEqual(len(check_data.problems({**GOOD, "ten-measures.csv": spoiled})), 1)

    def test_a_share_above_a_hundred_is_found(self) -> None:
        shares = GOOD["ten-measures.csv"].replace(",points,", ",% of all,")
        self.assertEqual(check_data.problems({**GOOD, "ten-measures.csv": shares}), [])
        spoiled = shares.replace("Illinois,10,2026", "Illinois,101,2026")
        self.assertEqual(len(check_data.problems({**GOOD, "ten-measures.csv": spoiled})), 1)

    def test_there_are_as_many_measures_as_faders(self) -> None:
        rows = GOOD["ten-measures.csv"].splitlines()
        for some in (rows[:-2], rows[:1]):
            self.assertEqual(len(check_data.problems({**GOOD, "ten-measures.csv": "\n".join(some)})), 1)

    def test_a_town_may_share_its_name_with_one_in_another_state(self) -> None:
        cities = GOOD["cities.csv"] + "Evanston,WY,12000,41.3,-110.9,A census,place,https://example.org/k\n"
        self.assertEqual(check_data.problems({**GOOD, "cities.csv": cities}), [])

    def test_a_table_that_no_check_knows_is_found(self) -> None:
        unknown = {**GOOD, "something-new.csv": "a,source,url\n1,A list,https://example.org/l\n"}
        self.assertEqual(len(check_data.problems(unknown)), 1)

    def test_an_empty_file_is_found(self) -> None:
        self.assertTrue(check_data.problems({**GOOD, "rivalries.csv": ""}))


if __name__ == "__main__":
    unittest.main()
