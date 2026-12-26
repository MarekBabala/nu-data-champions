"""Tests for scripts/build_admissions.py: a wrong reading of one school stops the table of first-years.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-25 17:13 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
Last edited:      2026-12-25 17:13 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the three counts of each school (applied, admitted, enrolled) become the crowds at the top of the page.
          Each test spoils one real reading, or one rule of the script, and expects that the table is not built, and
          says why.
Inputs:   the real readings in data/readings/. Nothing is written, except in a folder that the test makes and removes.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import contextlib
import copy
import csv
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_admissions  # noqa: E402
import build_measures  # noqa: E402
from build_measures import FORM, Readings, Remark  # noqa: E402
from files import ROOT  # noqa: E402
from test_build_measures import TABLES, Tables, spoiled  # noqa: E402


def without(table: str, **where: str) -> Tables:
    """The real readings without the rows of this table that fit."""
    tables = copy.deepcopy(TABLES)
    tables[table] = [row for row in tables[table] if not all(row[name] == what for name, what in where.items())]
    return tables


def both(program: Tables, eye: Tables) -> Tables:
    """The program's table from one set of spoiled readings and the eye's table from another."""
    return {**eye, "forms-by-program": program["forms-by-program"]}


class Table(unittest.TestCase):
    def test_the_real_readings_give_one_row_for_each_school_in_the_order_of_schools_csv(self) -> None:
        rows = build_admissions.build(Readings(TABLES))
        with (ROOT / "data" / "schools.csv").open(encoding="utf-8") as file:
            self.assertEqual([row["school"] for row in rows], [row["school"] for row in csv.DictReader(file)])
        for column in ("applied", "admitted", "enrolled"):
            self.assertTrue(all(row[column].isdigit() and int(row[column]) > 0 for row in rows))

    def test_the_sums_that_were_compared_by_hand_come_out_again(self) -> None:
        rows = {row["school"]: row for row in build_admissions.build(Readings(TABLES))}
        for what, total in {"applied": 1_313_075, "admitted": 569_675, "enrolled": 129_215}.items():
            self.assertEqual(sum(int(row[what]) for row in rows.values()), total)
        got = {school: tuple(int(rows[school][what]) for what in build_admissions.COUNTS) for school in rows}
        self.assertEqual(got["Northwestern"], (52_676, 3_933, 2_139))
        self.assertEqual(got["UCLA"], (145_086, 13_659, 6_553))
        self.assertEqual((got["Michigan"][2], got["Rutgers"][2]), (8_178, 8_178))  # a coincidence, and a note says so
        self.assertIn("coincidence", rows["Michigan"]["note"])

    def test_every_cell_of_the_table_is_free_of_commas(self) -> None:
        table = build_admissions.as_table(build_admissions.build(Readings(TABLES)))
        self.assertEqual({line.count(",") for line in table.splitlines()}, {len(build_admissions.COLUMNS) - 1})
        with self.assertRaisesRegex(ValueError, "comma would start a new cell"):
            build_admissions.as_table([{"school": "Iowa", "note": "one, two"}])

    def test_check_says_whether_the_file_is_up_to_date(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            table = Path(folder) / "admissions.csv"
            with mock.patch.object(build_admissions, "TABLE", table), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(build_admissions.main(["--check"]), 1)  # There is no file yet.
                self.assertEqual(build_admissions.main([]), 0)
                self.assertEqual(build_admissions.main(["--check"]), 0)
                table.write_text(table.read_text(encoding="utf-8").replace("fall 2025", "fall 2024"), encoding="utf-8")
                self.assertEqual(build_admissions.main(["--check"]), 1)
                self.assertEqual(build_admissions.main(["--wrong"]), 2)


class Gate(unittest.TestCase):
    def test_one_wrong_reading_stops_it(self) -> None:
        iowa, rutgers = {"school": "Iowa"}, {"school": "Rutgers"}
        cases = {
            "the program and the eye read different numbers of applicants": (
                spoiled("forms-by-eye", "9999", source=FORM, item="c1.applied.women", **iowa),
                "two readings of c1.applied.women differ"),
            "the program and the eye read different numbers of admitted": (
                spoiled("forms-by-program", "9999", item="c1.admitted.men", **iowa), "two readings of c1.admitted.men"),
            "nobody read the admitted a second time": (
                without("forms-by-eye", source=FORM, item="c1.admitted.men", **iowa),
                "nobody has read c1.admitted.men"),
            "the program and the eye read different totals of those who enrolled": (
                spoiled("forms-by-eye", "5562", source=FORM, item="c1.enrolled.total", **iowa),
                "two readings of c1.enrolled.total differ"),
            "the eye counts other numbers of those who enrolled by status": (
                spoiled("forms-by-eye", "9999", source=FORM, item="c1.enrolled.full-time.men", **iowa),
                "reader-13 counted 13383 who enrolled by status, the program 5561"),
            "one of two readers by eye counts other numbers of those who enrolled": (
                spoiled("forms-by-eye", "9999", source=FORM, item="c1.enrolled.full-time.men", reader="reader-14",
                        **rutgers), "reader-14 counted 14176 who enrolled by status"),
            "the eye counts other lines by sex where the table by status is empty": (
                spoiled("forms-by-eye", "9999", source=FORM, item="c1.enrolled.women", school="UCLA",
                        reader="reader-13"), "reader-13 counted 12900 who enrolled by sex"),
            "a reader left a part of the table by status unread": (
                without("forms-by-eye", source=FORM, item="c1.enrolled.part-time.women", **iowa),
                "reader-13 has not read c1.enrolled.part-time.women"),
            "a reader of the empty table by status has not read the lines by sex": (
                without("forms-by-eye", source=FORM, item="c1.enrolled.men", school="UCLA", reader="reader-15"),
                "reader-15 has not read c1.enrolled.men"),
            "nobody counted those who enrolled by eye": (
                {**TABLES, "forms-by-eye": [row for row in TABLES["forms-by-eye"] if not (
                    row["school"] == "Iowa" and row["item"].startswith("c1.enrolled."))]},
                "nobody has read those who enrolled by eye"),
            "a total of the form that does not fit the lines by sex, read the same twice": (
                both(spoiled("forms-by-program", "5562", item="c1.enrolled.total", **iowa),
                     spoiled("forms-by-eye", "5562", source=FORM, item="c1.enrolled.total", **iowa)),
                "the lines by sex give 5561 who enrolled, the total in the form says 5562"),
            "a total of those who applied that does not fit": (
                spoiled("forms-by-program", "31455", item="c1.applied.total", **iowa),
                "the lines by sex give 31454 who applied"),
            "an empty table that prints another total than 0": (
                both(spoiled("forms-by-program", "6553", item="c1.enrolled.total", school="UCLA"),
                     spoiled("forms-by-eye", "6553", source=FORM, item="c1.enrolled.total", school="UCLA")),
                "UNFILLED says the total of enrolled is 0, but it is 6553"),
            "more were admitted than applied": (
                both(spoiled("forms-by-program", "99999", item="c1.admitted.women", school="Northwestern"),
                     spoiled("forms-by-eye", "99999", source=FORM, item="c1.admitted.women", school="Northwestern")),
                "more were admitted"),
            "more enrolled than were admitted": (
                both(spoiled("forms-by-program", "9999", item="c1.enrolled.women", school="Northwestern"),
                     TABLES), "more enrolled"),
        }  # fmt: skip
        for what, (tables, complaint) in cases.items():
            with self.subTest(what), self.assertRaisesRegex(ValueError, complaint):
                build_admissions.build(Readings(tables))

    def test_a_difference_that_somebody_settled_at_the_source_lets_the_program_count(self) -> None:
        tables = spoiled("forms-by-eye", "9999", source=FORM, item="c1.applied.women", school="Iowa")
        item = ("Iowa", "c1.applied.women")
        with self.assertRaisesRegex(ValueError, "two readings of c1.applied.women differ"):
            build_admissions.build(Readings(tables))
        with mock.patch.dict(build_measures.SETTLED, {item: Remark("18432", "The agent misread it.")}):
            rows = {row["school"]: row for row in build_admissions.build(Readings(tables))}
        self.assertEqual(rows["Iowa"]["applied"], "31454")
        with (  # The remark was written for another number than the one that is there now.
            mock.patch.dict(build_measures.SETTLED, {item: Remark("18433", "Written long ago.")}),
            self.assertRaisesRegex(ValueError, "two readings of c1.applied.women differ"),
        ):
            build_admissions.build(Readings(tables))

    def test_a_count_that_the_program_did_not_find_is_refused(self) -> None:
        tables = copy.deepcopy(TABLES)
        for row in tables["forms-by-program"]:
            if row["school"] == "Iowa" and row["item"] in {f"c1.enrolled.{sex}" for sex in ("men", "women", "unknown")}:
                row["value"] = ""
        with self.assertRaisesRegex(ValueError, "Iowa: the program found no number of those who enrolled"):
            build_admissions.build(Readings(tables))

    def test_the_table_says_where_each_number_stands_and_how_it_was_read_twice(self) -> None:
        rows = {row["school"]: row for row in build_admissions.build(Readings(TABLES))}
        places = {
            "Northwestern": "question C1 on page 15",
            "Michigan": "question C1 on pages 13 to 14",
            "Illinois": "question C1 in sheet CDS-C rows 11 to 23",
            "Indiana": "question C1 in table rows 138 to 150",
        }
        for school, place in places.items():
            self.assertTrue(rows[school]["where"].startswith(place), rows[school]["where"])
        self.assertEqual(rows["Northwestern"]["url"], "https://enrollment.northwestern.edu/data/common-data-set.html")
        self.assertIn("the parts by status that one AI agent counted by eye", rows["Northwestern"]["checked"])
        self.assertNotIn("total in the form", rows["Northwestern"]["checked"])  # It prints no total.
        self.assertIn("the parts by status that two AI agents counted by eye", rows["Michigan"]["checked"])
        self.assertIn("and to the total in the form", rows["Michigan"]["checked"])
        self.assertIn(
            "lines by sex that the program read were read again by eye by two AI agents", rows["UCLA"]["checked"]
        )
        self.assertNotIn("total in the form", rows["UCLA"]["checked"])  # It prints 0, which is not a total.

    def test_a_form_that_prints_zero_as_a_total_is_held_to_it_unless_it_is_known_to_be_unfilled(self) -> None:
        with (
            mock.patch.object(build_admissions, "UNFILLED", ()),
            self.assertRaisesRegex(ValueError, "UCLA: the lines by sex give 145086 who applied, the total in the form"),
        ):
            build_admissions.build(Readings(TABLES))

    def test_a_note_belongs_to_the_number_that_was_looked_at(self) -> None:
        wrong = {"Michigan": Remark("1", "A note for another number.")}
        with (
            mock.patch.dict(build_admissions.NOTES, wrong),
            self.assertRaisesRegex(ValueError, "Michigan: 8178 enrolled, but the note was written for 1"),
        ):
            build_admissions.build(Readings(TABLES))
        with (
            mock.patch.dict(build_admissions.NOTES, {"Chicago": Remark("1", "A school that is not there.")}),
            self.assertRaisesRegex(ValueError, "Chicago: NOTES has a note for a school that is not in the table"),
        ):
            build_admissions.build(Readings(TABLES))

    def test_a_count_that_is_no_whole_number_is_refused(self) -> None:
        tables = spoiled("forms-by-program", "5.5", item="c1.enrolled.men", school="Iowa")
        with self.assertRaisesRegex(ValueError, "is no whole number"):
            build_admissions.build(Readings(tables))


if __name__ == "__main__":
    unittest.main()
