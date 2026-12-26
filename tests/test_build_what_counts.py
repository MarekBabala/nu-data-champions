"""Tests for scripts/build_what_counts.py: a wrong reading of one answer stops the table of what counts in admission.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-26 01:41 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
Last edited:      2026-12-26 01:41 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the page shows how much each of 18 factors counts at each school, and a word that was read wrongly looks
          just as good as a right one. Each test spoils one real reading, or one rule of the script, and expects that
          the table is not built, and says why.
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
import build_what_counts  # noqa: E402
from build_measures import Remark  # noqa: E402
from build_what_counts import FIRST, SECOND  # noqa: E402
from check_data import FACTORS, LEVELS  # noqa: E402
from files import ROOT  # noqa: E402
from test_build_measures import TABLES, Tables  # noqa: E402


def spoil(tables: Tables, table: str, value: str | None, **where: str) -> Tables:
    """A copy of these tables with another value in the rows that fit, or without those rows."""
    tables = copy.deepcopy(tables)
    rows = [row for row in tables[table] if all(row[name] == what for name, what in where.items())]
    if not rows or value in {row["value"] for row in rows}:
        raise LookupError(f"no such reading, or nothing to spoil: {where}")
    for row in rows:
        if value is None:
            tables[table].remove(row)
        else:
            row["value"] = value
    return tables


class Table(unittest.TestCase):
    def test_the_real_readings_give_one_row_for_each_school_in_the_order_of_schools_csv(self) -> None:
        rows = build_what_counts.build(TABLES)
        with (ROOT / "data" / "schools.csv").open(encoding="utf-8") as file:
            self.assertEqual([row["school"] for row in rows], [row["school"] for row in csv.DictReader(file)])
        for row in rows:
            self.assertEqual(list(row), list(build_what_counts.COLUMNS))
            self.assertTrue(all(row[factor] in LEVELS for factor in FACTORS))

    def test_the_tallies_that_another_reader_made_come_out_again(self) -> None:
        # Counted by a third agent, factor by factor over the 18 schools, from the same forms.
        rows = build_what_counts.build(TABLES)
        tallies = {
            "courses": (15, 3, 0, 0),
            "class_rank": (4, 1, 6, 7),
            "grades": (16, 2, 0, 0),
        }
        for factor, expected in tallies.items():
            self.assertEqual(tuple(sum(row[factor] == level for row in rows) for level in LEVELS), expected, factor)

    def test_answers_that_were_looked_up_in_the_forms_by_hand_come_out_again(self) -> None:
        rows = {row["school"]: row for row in build_what_counts.build(TABLES)}
        # Nebraska ticks "important" for four factors and "not considered" for the other 14 (its web page).
        nebraska = {factor: rows["Nebraska"][factor] for factor in FACTORS}
        four = ("courses", "class_rank", "grades", "test_scores")
        self.assertEqual({f for f, level in nebraska.items() if level == "important"}, set(four))
        self.assertEqual({level for f, level in nebraska.items() if f not in four}, {"not considered"})
        # Michigan (page 18 of its form) and Illinois (rows 101 to 119 of its sheet).
        self.assertEqual(
            [rows["Michigan"][factor] for factor in ("grades", "test_scores", "interview", "alumni_family")],
            ["very important", "important", "not considered", "not considered"],
        )
        self.assertEqual(
            [rows["Illinois"][factor] for factor in ("essay", "first_generation", "state_residency")],
            ["important", "very important", "considered"],
        )

    def test_the_table_says_where_the_answers_stand_and_how_they_were_read_twice(self) -> None:
        rows = {row["school"]: row for row in build_what_counts.build(TABLES)}
        places = {
            "Michigan": "question C7 on page 18",
            "Iowa": "question C7 on pages 14 to 15",
            "Illinois": "question C7 in sheet CDS-C rows 101 to 119",
            "Indiana": "question C7 in table rows 207 to 225",
        }
        for school, place in places.items():
            self.assertTrue(rows[school]["where"].startswith(place), rows[school]["where"])
        self.assertIn("general admission (not in programs with specific criteria)", rows["Michigan"]["where"])
        self.assertEqual(rows["Michigan"]["url"], "https://obp.umich.edu/campus-statistics/common-data-set/")
        self.assertIn("two AI agents who did not see each other's answer", rows["Michigan"]["checked"])
        self.assertNotIn("settled", rows["Michigan"]["checked"])
        self.assertEqual({row["as_of"] for row in rows.values()}, {"form for 2025-26"})

    def test_three_schools_say_that_programs_have_their_own_rules(self) -> None:
        rows = {row["school"]: row for row in build_what_counts.build(TABLES)}
        self.assertEqual({school for school, row in rows.items() if row["note"]}, {"Illinois", "Michigan", "Rutgers"})
        self.assertIn("admits by major", rows["Illinois"]["note"])
        self.assertIn("Music Theatre and Dance", rows["Michigan"]["note"])
        self.assertIn("Mason Gross School of the Arts", rows["Rutgers"]["note"])

    def test_every_cell_of_the_table_is_free_of_commas(self) -> None:
        table = build_what_counts.as_table(build_what_counts.build(TABLES))
        self.assertEqual({line.count(",") for line in table.splitlines()}, {len(build_what_counts.COLUMNS) - 1})
        with self.assertRaisesRegex(ValueError, "comma would start a new cell"):
            build_what_counts.as_table([{"school": "Iowa", "note": "one, two"}])

    def test_check_says_whether_the_file_is_up_to_date(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            table = Path(folder) / "what-counts.csv"
            with mock.patch.object(build_what_counts, "TABLE", table), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(build_what_counts.main(["--check"]), 1)  # There is no file yet.
                self.assertEqual(build_what_counts.main([]), 0)
                self.assertEqual(build_what_counts.main(["--check"]), 0)
                table.write_text(table.read_text(encoding="utf-8").replace("very important", "important", 1), "utf-8")
                self.assertEqual(build_what_counts.main(["--check"]), 1)
                self.assertEqual(build_what_counts.main(["--wrong"]), 2)

    def test_where_the_answers_stand_in_words(self) -> None:
        where = build_what_counts.where_of
        self.assertEqual(where(["page 18", "page 18"]), "on page 18")
        self.assertEqual(where(["page 14", "page 15", "page 14"]), "on pages 14 to 15")
        self.assertEqual(where(["sheet CDS-C; row 101", "sheet CDS-C; row 119"]), "in sheet CDS-C rows 101 to 119")
        with self.assertRaisesRegex(ValueError, "2 kinds of places"):
            where(["page 1", "table row 2"])


class Gate(unittest.TestCase):
    def test_one_wrong_reading_stops_it(self) -> None:
        iowa = {"school": "Iowa"}
        cases = {
            "the two readers ticked other boxes": (
                spoil(TABLES, SECOND, "important", item="c7.grades", **iowa),
                "Iowa: the two readings of grades differ",
            ),
            "the first reading ticked another box": (
                spoil(TABLES, FIRST, "important", item="c7.work", school="Michigan"),
                "Michigan: the two readings of work differ",
            ),
            "only one reader read a factor": (
                spoil(TABLES, SECOND, None, item="c7.religion", **iowa),
                "Iowa: c7.religion was not read",
            ),
            "the first reader left a factor out": (
                spoil(TABLES, FIRST, None, item="c7.essay", school="Rutgers"),
                "Rutgers: c7.essay was not read",
            ),
            "a word that is none of the four levels": (
                spoil(TABLES, FIRST, "crucial", item="c7.essay", school="Rutgers"),
                "Rutgers, c7.essay: 'crucial' is none of the four levels",
            ),
            "an empty box": (
                spoil(TABLES, SECOND, "", item="c7.essay", school="Rutgers"),
                "Rutgers, c7.essay: '' is none of the four levels",
            ),
        }
        for what, (tables, complaint) in cases.items():
            with self.subTest(what), self.assertRaisesRegex(ValueError, complaint):
                build_what_counts.build(tables)

    def test_the_same_reader_twice_is_no_second_reading(self) -> None:
        tables = copy.deepcopy(TABLES)
        first = next(row["reader"] for row in tables[FIRST] if row["school"] == "Iowa")
        for row in tables[SECOND]:
            if row["school"] == "Iowa":
                row["reader"] = first
        with self.assertRaisesRegex(ValueError, "Iowa: the two readings come from 1 reader instead of two"):
            build_what_counts.build(tables)

    def test_a_difference_that_somebody_settled_at_the_source_lets_the_first_reading_count(self) -> None:
        tables = spoil(TABLES, SECOND, "important", item="c7.grades", school="Iowa")
        item = ("Iowa", "grades")
        with self.assertRaisesRegex(ValueError, "two readings of grades differ"):
            build_what_counts.build(tables)
        with mock.patch.dict(build_what_counts.SETTLED, {item: Remark("very important", "The second reader erred.")}):
            rows = {row["school"]: row for row in build_what_counts.build(tables)}
        self.assertEqual(rows["Iowa"]["grades"], "very important")
        self.assertIn("The second reader erred.", rows["Iowa"]["note"])
        self.assertIn("the 1 that differ were settled at the source", rows["Iowa"]["checked"])
        with (  # The remark was written for another level than the one that is there now.
            mock.patch.dict(build_what_counts.SETTLED, {item: Remark("considered", "Written long ago.")}),
            self.assertRaisesRegex(ValueError, "two readings of grades differ"),
        ):
            build_what_counts.build(tables)

    def test_a_settlement_without_a_difference_is_refused(self) -> None:
        item = ("Iowa", "grades")
        with (
            mock.patch.dict(build_what_counts.SETTLED, {item: Remark("very important", "Nothing to settle.")}),
            self.assertRaisesRegex(
                ValueError, r"\('Iowa', 'grades'\): SETTLED explains a difference that is not there"
            ),
        ):
            build_what_counts.build(TABLES)

    def test_a_note_belongs_to_the_answers_that_were_looked_at(self) -> None:
        wrong = {"Michigan": Remark("VNVIIINCCICCCINCCV", "A note for other answers.")}
        with (
            mock.patch.dict(build_what_counts.NOTES, wrong),
            self.assertRaisesRegex(
                ValueError, "Michigan: the answers are VNVIIINCCICCCINCCN, but the note was written"
            ),
        ):
            build_what_counts.build(TABLES)
        with (
            mock.patch.dict(build_what_counts.NOTES, {"Chicago": Remark("V", "A school that is not there.")}),
            self.assertRaisesRegex(ValueError, "Chicago: NOTES has a note for a school that is not in the table"),
        ):
            build_what_counts.build(TABLES)


if __name__ == "__main__":
    unittest.main()
