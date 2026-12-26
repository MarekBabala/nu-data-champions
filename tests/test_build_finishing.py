"""Tests for scripts/build_finishing.py: a wrong reading of one count stops the table of who finishes, by aid.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-26 01:41 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
Last edited:      2026-12-26 01:41 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the page compares how many students with and without aid finished in six years, and a count that was read
          wrongly looks just as good as a right one. Each test spoils one real reading, or one rule of the script,
          and expects that the table is not built, and says why.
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
from decimal import Decimal
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_finishing  # noqa: E402
from build_finishing import EYE, PROGRAM  # noqa: E402
from build_measures import Remark  # noqa: E402
from check_data import GROUPS  # noqa: E402
from files import ROOT  # noqa: E402
from test_build_measures import BY_HAND, TABLES, Tables  # noqa: E402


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


def both(school: str, item: str, value: str) -> Tables:
    """The program and the reader by eye both read another number, so that they agree and only the sums can tell."""
    return spoil(spoil(TABLES, PROGRAM, value, school=school, item=item), EYE, value, school=school, item=item)


def numbers(row: dict[str, str]) -> list[int]:
    return [int(row[f"{group}_{part}"]) for group in GROUPS for part in ("began", "finished")]


class Table(unittest.TestCase):
    def test_the_real_readings_give_one_row_for_each_school_in_the_order_of_schools_csv(self) -> None:
        rows = build_finishing.build(TABLES)
        with (ROOT / "data" / "schools.csv").open(encoding="utf-8") as file:
            self.assertEqual([row["school"] for row in rows], [row["school"] for row in csv.DictReader(file)])
        for row in rows:
            self.assertEqual(list(row), list(build_finishing.COLUMNS))
            self.assertEqual({row["as_of"]}, {"began in fall 2019 and finished by 31 August 2025"})
            for group in GROUPS:
                self.assertTrue(0 < int(row[f"{group}_finished"]) < int(row[f"{group}_began"]), row["school"])

    def test_numbers_that_were_looked_up_in_the_forms_by_hand_come_out_again(self) -> None:
        # Began (line C) and finished (line G) of the three groups, in the order Pell, loan, neither.
        rows = {row["school"]: numbers(row) for row in build_finishing.build(TABLES)}
        by_hand = {
            "Iowa": [819, 525, 763, 555, 3343, 2654],  # page 9 of its form
            "Nebraska": [1003, 582, 663, 445, 2556, 1888],  # its web page
            "Indiana": [1530, 1052, 1132, 873, 5598, 4687],  # its web page
            "USC": [541, 469, 422, 376, 2195, 2007],  # page 7
            "Penn State": [1119, 854, 2145, 1837, 5036, 4398],  # page 7, printed as 1,119.0 and so on
        }
        for school, expected in by_hand.items():
            self.assertEqual(rows[school], expected, school)

    def test_the_rate_of_the_three_groups_together_is_the_measure_that_was_typed_in_by_hand(self) -> None:
        # The first match took Finishing from the forms by hand, before any of these scripts existed.
        rows = {row["school"]: numbers(row) for row in build_finishing.build(TABLES)}
        for school in ("Northwestern", "Illinois"):
            began, finished = (sum(rows[school][start::2]) for start in (0, 1))
            self.assertEqual(f"{100 * Decimal(finished) / Decimal(began):.1f}", BY_HAND[school]["finishing"], school)

    def test_the_table_says_where_the_numbers_stand_and_how_they_were_read_twice(self) -> None:
        rows = {row["school"]: row for row in build_finishing.build(TABLES)}
        places = {
            "Michigan": "questions B4 to B21 (the fall 2019 cohort) on page 8",
            "Minnesota": "questions B4 to B21 (the fall 2019 cohort) on pages 7 to 8",
            "Illinois": "questions B4 to B21 (the fall 2019 cohort) in sheet CDS-B rows 107 to 110",
            "Nebraska": "questions B4 to B21 (the fall 2019 cohort) in table rows 58 to 61",
            "USC": "questions B4 to B21 (the fall 2019 cohort) on page 7",  # line A alone is on page 6
        }
        for school, place in places.items():
            self.assertTrue(rows[school]["where"].startswith(place), rows[school]["where"])
        self.assertEqual(rows["Iowa"]["url"], "https://provost.uiowa.edu/data-and-reports/common-data-set")
        self.assertIn("by eye by one AI agent who did not see what the program had read", rows["Michigan"]["checked"])
        self.assertIn("They agree on all 28 counts", rows["Michigan"]["checked"])
        self.assertIn("They agree on 25 of the 28 counts; the 3 that differ were settled", rows["Iowa"]["checked"])

    def test_the_schools_that_need_a_note_have_one(self) -> None:
        rows = {row["school"]: row for row in build_finishing.build(TABLES)}
        self.assertEqual(
            {school for school, row in rows.items() if row["note"]}, {"Indiana", "Iowa", "Nebraska", "USC"}
        )
        self.assertIn("62% for students with a loan where 445 of 663 is 67.1%", rows["Nebraska"]["note"])
        self.assertIn("83.71% for students with neither aid where 4_687 of 5_598 is 83.73%", rows["Indiana"]["note"])
        self.assertIn("Dashes mean none", rows["Iowa"]["note"])  # three differences, one text
        self.assertEqual(rows["Iowa"]["note"].count("Dashes mean none"), 1)

    def test_every_cell_of_the_table_is_free_of_commas(self) -> None:
        table = build_finishing.as_table(build_finishing.build(TABLES))
        self.assertEqual({line.count(",") for line in table.splitlines()}, {len(build_finishing.COLUMNS) - 1})
        with self.assertRaisesRegex(ValueError, "comma would start a new cell"):
            build_finishing.as_table([{"school": "Iowa", "note": "one, two"}])

    def test_check_says_whether_the_file_is_up_to_date(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            table = Path(folder) / "finishing.csv"
            with mock.patch.object(build_finishing, "TABLE", table), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(build_finishing.main(["--check"]), 1)  # There is no file yet.
                self.assertEqual(build_finishing.main([]), 0)
                self.assertEqual(build_finishing.main(["--check"]), 0)
                table.write_text(table.read_text(encoding="utf-8").replace("Illinois,2160", "Illinois,2161"), "utf-8")
                self.assertEqual(build_finishing.main(["--check"]), 1)
                self.assertEqual(build_finishing.main(["--wrong"]), 2)

    def test_where_the_numbers_stand_in_words(self) -> None:
        where = build_finishing.where_of
        self.assertEqual(where(["page 8", "page 8"]), "on page 8")
        self.assertEqual(where(["page 7", "page 8", "page 7"]), "on pages 7 to 8")
        self.assertEqual(where(["sheet CDS-B; row 107", "sheet CDS-B; row 110"]), "in sheet CDS-B rows 107 to 110")
        with self.assertRaisesRegex(ValueError, "2 kinds of places"):
            where(["page 1", "table row 2"])


class Rates(unittest.TestCase):
    """The page works the rates out from the counts. A form that prints another one has to say so in a note."""

    COUNTS = {  # Ohio State: it prints whole percents with two digits behind the point
        "pell.finished": Decimal(1157), "pell.final": Decimal(1461),
        "loan.finished": Decimal(957), "loan.final": Decimal(1139),
        "neither.finished": Decimal(4555), "neither.final": Decimal(5101),
        "total.finished": Decimal(6669), "total.final": Decimal(7701),
    }  # fmt: skip

    def test_a_form_that_rounds_to_whole_percents_is_not_wrong(self) -> None:
        printed = {"pell": "79.00", "loan": "84.00", "neither": "89.00", "total": "87.00"}
        self.assertEqual(build_finishing.misfits(printed, self.COUNTS), [])
        # The same digits in a form that prints two of them are wrong: 1157 of 1461 is 79.19.
        printed = {"pell": "79.00", "loan": "84.02", "neither": "89.30", "total": "86.60"}
        self.assertEqual(build_finishing.misfits(printed, self.COUNTS), ["pell"])

    def test_a_fraction_and_a_percent_are_the_same_rate(self) -> None:
        self.assertEqual(build_finishing.percent("0.79"), Decimal("79.00"))
        self.assertEqual(build_finishing.percent("79%"), Decimal(79))
        self.assertEqual(build_finishing.percent("79.19"), Decimal("79.19"))
        printed = {"pell": "0.79", "loan": "0.84", "neither": "0.89", "total": "0.87"}
        self.assertEqual(build_finishing.misfits(printed, self.COUNTS), [])

    def test_a_rate_that_was_left_empty_is_not_held_against_anybody(self) -> None:
        self.assertEqual(build_finishing.misfits({"pell": "", "loan": "", "neither": "", "total": ""}, self.COUNTS), [])


class Gate(unittest.TestCase):
    def test_one_wrong_reading_stops_it(self) -> None:
        illinois = {"school": "Illinois"}
        cases = {
            "the reader by eye read another number": (
                spoil(TABLES, EYE, "9999", item="pell.final", **illinois),
                "Illinois: the two readings of pell.final differ",
            ),
            "the program read another number": (
                spoil(TABLES, PROGRAM, "9999", item="loan.four", **illinois),
                "Illinois: the two readings of loan.four differ",
            ),
            "nobody read a count a second time": (
                spoil(TABLES, EYE, None, item="neither.six", **illinois),
                "Illinois: nobody has read neither.six a second time",
            ),
            "nobody read a count with the program": (
                spoil(TABLES, PROGRAM, None, item="total.five", **illinois),
                "Illinois: nobody has read total.five a second time",
            ),
            "both found no number": (
                both("Illinois", "pell.five", ""),
                "Illinois: nobody found a number for pell.five",
            ),
            "the three years do not add up to the finished": (
                both("Illinois", "pell.four", "1442"),
                "Illinois, pell: the three years do not add up to the finished that the form prints",
            ),
            "the start minus those left out is not the final cohort": (
                both("Illinois", "pell.excluded", "2"),
                "Illinois, pell: the start minus those left out is not the final cohort",
            ),
            "the three groups do not add up to the total": (
                both("Illinois", "loan.final", "971"),
                "Illinois: the three groups do not add up to the total in line final",
            ),
            "nobody began in a group": (
                both("Illinois", "loan.final", "0"),
                "Illinois: nobody began in loan, so there is no rate to work out",
            ),
            "more finished than began": (
                both("Illinois", "pell.final", "1000"),
                "Illinois, pell: more finished than began",
            ),
            "a total that is not the one of the measure Finishing": (
                spoil(TABLES, "forms-by-program", "7656", item="b4.final-cohort", **illinois),
                "Illinois: the total of b4.final-cohort was read as 7656, here as 7655",
            ),
            "a count that is no whole number": (
                spoil(TABLES, PROGRAM, "5.5", item="pell.four", **illinois),
                "Illinois, pell.four: '5.5' is no whole number",
            ),
        }
        for what, (tables, complaint) in cases.items():
            with self.subTest(what), self.assertRaisesRegex(ValueError, complaint):
                build_finishing.build(tables)

    def test_a_rate_that_does_not_fit_the_counts_needs_a_note(self) -> None:
        tables = spoil(
            spoil(TABLES, PROGRAM, "50", school="Illinois", item="total.rate"),
            EYE,
            "50",
            school="Illinois",
            item="total.rate",
        )
        with self.assertRaisesRegex(
            ValueError, "Illinois: the form prints rates for total that do not fit its counts. Add a note"
        ):
            build_finishing.build(tables)
        with mock.patch.dict(build_finishing.NOTES, {"Illinois": Remark("6606", "The form prints 50%.")}):
            rows = {row["school"]: row for row in build_finishing.build(tables)}
        self.assertEqual(rows["Illinois"]["note"], "The form prints 50%.")
        without = {name: note for name, note in build_finishing.NOTES.items() if name != "Nebraska"}
        with (
            mock.patch.object(build_finishing, "NOTES", without),
            self.assertRaisesRegex(
                ValueError, "Nebraska: the form prints rates for pell, loan, neither that do not fit"
            ),
        ):
            build_finishing.build(TABLES)

    def test_two_readings_that_say_different_things_of_the_printed_rates_are_refused(self) -> None:
        tables = spoil(TABLES, EYE, "0.5", school="Illinois", item="pell.rate")
        with self.assertRaisesRegex(ValueError, "Illinois: the two readings of the printed rates say different things"):
            build_finishing.build(tables)

    def test_a_difference_that_somebody_settled_at_the_source_lets_the_program_count(self) -> None:
        with (
            mock.patch.object(build_finishing, "SETTLED", {}),
            self.assertRaisesRegex(ValueError, "Iowa: the two readings of pell.excluded differ"),
        ):
            build_finishing.build(TABLES)  # An empty field is not a zero until somebody says so.
        wrong = {("Iowa", f"{group}.excluded"): Remark("1", "Written for another number.") for group in GROUPS}
        with (
            mock.patch.object(build_finishing, "SETTLED", wrong),
            self.assertRaisesRegex(ValueError, "Iowa: the two readings of loan.excluded differ"),
        ):
            build_finishing.build(TABLES)

    def test_a_settlement_without_a_difference_is_refused(self) -> None:
        settled = {**build_finishing.SETTLED, ("Illinois", "pell.final"): Remark("2160", "Nothing to settle.")}
        with (
            mock.patch.object(build_finishing, "SETTLED", settled),
            self.assertRaisesRegex(ValueError, r"\('Illinois', 'pell.final'\): SETTLED explains a difference"),
        ):
            build_finishing.build(TABLES)

    def test_a_note_belongs_to_the_numbers_that_were_looked_at(self) -> None:
        wrong = {"Nebraska": Remark("1", "A note for other numbers.")}
        with (
            mock.patch.dict(build_finishing.NOTES, wrong),
            self.assertRaisesRegex(ValueError, "Nebraska: 2915 finished, but the note was written for 1"),
        ):
            build_finishing.build(TABLES)
        with (
            mock.patch.dict(build_finishing.NOTES, {"Chicago": Remark("1", "A school that is not there.")}),
            self.assertRaisesRegex(ValueError, "Chicago: NOTES has a note for a school that is not in the table"),
        ):
            build_finishing.build(TABLES)


if __name__ == "__main__":
    unittest.main()
