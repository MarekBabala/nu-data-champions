"""Tests for scripts/read_forms.py: it finds the right number, and it stops when a form contradicts itself.

Version:          1.2.0 (3 edits)
Created by:       Marek Babala
Created:          2026-12-24 08:48 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-25 17:14 CST by Marek Babala (tests for first-years who enrolled)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  a program that reads 18 forms alone has to notice by itself when something does not fit. These tests hand it
          forms in which one thing is wrong.
Inputs:   small made-up lines, held in this file, and three real forms in BigTen_CDS/. Without those the tests that
          need them say SKIPPED.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import read_forms  # noqa: E402
from files import ROOT  # noqa: E402
from form_lines import Cell, Line  # noqa: E402


def line(*cells: str) -> Line:
    return Line("page 1", tuple(Cell(text, 100 * at, 100 * at + 50) for at, text in enumerate(cells)))


def graduation(year: str = "2019", rate: str = "96.1%") -> list[Line]:
    return [
        line(f"C  Final cohort of fall {year}", "300", "400", "1,306", "2,006"),
        line("D", "200", "300", "1,100", "1,600"),
        line("E", "60", "70", "150", "280"),
        line("F", "20", "10", "18", "48"),
        line("G", "280", "380", "1,268", "1,928"),
        line("H", "93.3%", "95.0%", "97.1%", rate),
    ]


def admission_lines(shifted: bool = False, blank_unknown: bool = False) -> list[Line]:
    """C1 of a form: three counts by sex, the table by status (which nobody reads here), and the table by home state.

    Two forms store the word "enrolled" in the lines by sex shifted by 29 places, which is how it looks in a file.
    """
    enrolled = read_forms.ENROLLED_SHIFTED if shifted else "enrolled"

    def counts(what: str, men: str, women: str, unknown: str) -> list[Line]:
        return [
            line(f"Total first-time, first-year {who} who {what}", *([number] if number else []))
            for who, number in (("males", men), ("females", women), ("students of unknown sex", unknown))
        ]

    return [
        *counts("applied", "100", "200", "1"),
        *counts("were admitted", "50", "60", "0"),
        *counts(enrolled, "20", "30", "" if blank_unknown else "1"),
        line("Total full-time, first-time, first-year males who enrolled", "98"),
        line("Total part-time, first-time, first-year males who enrolled", "97"),
        line("Total first-time, first-year (degree-seeking) who applied", "50", "250", "1", "0", "301"),
        line("Total first-time, first-year (degree-seeking) who were admitted", "40", "70", "0", "0", "110"),
        line("Total first-time, first-year (degree-seeking) enrolled", "10", "40", "1", "0", "51"),
    ]


class Numbers(unittest.TestCase):
    def test_a_cell_gives_its_number_whatever_stands_around_it(self) -> None:
        cases = {
            "52,676": [52676],
            "$1,214.00": [1214],
            "37%": [37],
            "0.37": [0.37],
            "➔ 1,928": [1928],
            "12 7": [12, 7],
            "1%%": [1],
        }
        for text, numbers in cases.items():
            with self.subTest(text):
                self.assertEqual([n.value for n in read_forms.numbers_in(Cell(text, 0, 10))], numbers)
        for text in ("", "C1", "2-9", "1,23", "fall 2019", "N/A"):
            with self.subTest(text):
                self.assertEqual(read_forms.numbers_in(Cell(text, 0, 10)), [])

    def test_the_next_text_ends_the_numbers_of_a_line(self) -> None:
        numbers = read_forms.numbers(line("Total", "7", "8", "Another table", "9"))
        self.assertEqual([number.value for number in numbers], [7, 8])

    def test_a_share_is_read_as_percent_however_it_is_written(self) -> None:
        cases = (["0.79", "1"], [79, 100]), (["79%", "55"], [79, 55]), (["1%", "0.63"], [1, 63]), (["1%"], [1])
        for cells, expected in cases:
            shares = read_forms.percents(read_forms.numbers(line("F1", *cells)))
            self.assertEqual([share.value for share in shares], expected)

    def test_an_empty_field_does_not_push_the_next_number_into_its_column(self) -> None:
        full = line("First-years", "1", "2", "3", "4", "5", "6")
        some = Line("page 1", tuple(cell for at, cell in enumerate(full.cells) if at not in (3, 6)))
        self.assertEqual(read_forms.in_columns(read_forms.numbers(some), [some, full], 6), [1, 2, None, 4, 5, None])

    def test_two_numbers_in_one_column_are_refused(self) -> None:
        with self.assertRaisesRegex(ValueError, "same column"):
            read_forms.in_columns(read_forms.numbers(line("F1", "4 5")), [line("F1", "1", "2", "3")], 3)


class Questions(unittest.TestCase):
    def test_graduation_takes_the_last_column_of_the_lines_that_add_up(self) -> None:
        found = read_forms.graduation(graduation())
        self.assertEqual([answer.value for answer in found.values()], [2006, 1928, 96.1])

    def test_graduation_refuses_another_year_and_numbers_that_do_not_add_up(self) -> None:
        for spoiled in (graduation(year="2018"), graduation(rate="69.1%")):
            with self.assertRaises(ValueError):
                read_forms.graduation(spoiled)

    def test_class_sizes_are_those_of_the_first_table(self) -> None:
        head = line("Undergraduate class size", "2-9", "10-19", "20-29", "30-39", "40-49", "50-99", "100+", "Total")
        sizes = [line("Sections", *"12345678"), line("Subsections", *"99999999")]
        found = read_forms.class_sizes([head, sizes[0], head, sizes[1]])
        self.assertEqual([found[f"i3.{size}"].value for size in ("2-9", "100+", "total")], [1, 7, 8])
        empty = read_forms.class_sizes([head, head, sizes[1]])
        self.assertEqual({answer.value for answer in empty.values()}, {None})

    def test_a_missing_class_size_does_not_move_the_others(self) -> None:
        head = line("Undergraduate class size", "2-9", "10-19", "20-29", "30-39", "40-49", "50-99", "100+", "Total")
        gap = Line("page 1", tuple(cell for at, cell in enumerate(line("Sections", *"12345678").cells) if at != 5))
        with self.assertRaisesRegex(ValueError, "one of the class sizes is missing"):  # The next line shows the gap.
            read_forms.class_sizes([head, gap, line("Subsections", *"99999999"), head])
        with self.assertRaisesRegex(ValueError, "one of the class sizes is missing"):  # Only the sum gives it away.
            read_forms.class_sizes([head, line("Sections", "10", "20", "30", "50", "60", "70", "240"), head])

    def test_admission_reads_the_three_counts_by_sex_and_the_total_of_each(self) -> None:
        found = {item: answer.value for item, answer in read_forms.admission(admission_lines()).items()}
        self.assertEqual(
            found,
            {
                "c1.applied.men": 100, "c1.applied.women": 200, "c1.applied.unknown": 1,
                "c1.admitted.men": 50, "c1.admitted.women": 60, "c1.admitted.unknown": 0,
                "c1.enrolled.men": 20, "c1.enrolled.women": 30, "c1.enrolled.unknown": 1,
                "c1.applied.total": 301, "c1.admitted.total": 110, "c1.enrolled.total": 51,
            },
        )  # fmt: skip

    def test_a_blank_line_of_unknown_sex_does_not_turn_the_total_into_that_line(self) -> None:
        found = read_forms.admission(admission_lines(blank_unknown=True))
        self.assertEqual((found["c1.enrolled.unknown"].value, found["c1.enrolled.total"].value), (None, 51))

    def test_two_forms_that_store_the_word_enrolled_29_places_too_low_are_read_as_well(self) -> None:
        self.assertEqual(
            read_forms.ENROLLED_SHIFTED, "HQUROOHG"
        )  # The same letters as in the PDFs of Rutgers and UCLA.
        found = read_forms.admission(admission_lines(shifted=True))
        self.assertEqual(
            [found[f"c1.enrolled.{who}"].value for who in ("men", "women", "unknown", "total")], [20, 30, 1, 51]
        )

    def test_the_counts_of_one_form_have_to_add_up_to_its_totals(self) -> None:
        found = read_forms.admission(admission_lines())
        self.assertNotIn("admission", read_forms.contradictions(found))
        for what in ("applied", "admitted", "enrolled"):
            with self.subTest(what):
                total = found[f"c1.{what}.total"].value or 0
                spoiled = found | {f"c1.{what}.total": read_forms.Answer(total + 1, "page 1")}
                self.assertIn(f"{what} by sex", read_forms.contradictions(spoiled)["admission"])

    def test_an_empty_housing_field_stays_empty(self) -> None:
        on = line("Percent who live in college-owned housing", "99%", "40%")
        off = Line(
            "page 1", tuple(cell for at, cell in enumerate(line("Percent who live off", "1%", "60%").cells) if at != 1)
        )
        found = read_forms.housing([on, off])
        self.assertEqual([answer.value for answer in found.values()], [99, 40, None, 60])


class WholeForms(unittest.TestCase):
    """With the real forms of two schools."""

    def setUp(self) -> None:
        if not (ROOT / "BigTen_CDS").is_dir():
            print("SKIPPED: a test with real forms, because they are not here. scripts/get_forms.py fetches them")
            self.skipTest("needs the forms")

    def test_a_form_that_contradicts_itself_stops_the_script_until_somebody_has_looked(self) -> None:
        with (
            mock.patch.dict(read_forms.SETTLED, clear=True),
            self.assertRaisesRegex(ValueError, "Nebraska contradicts"),
        ):
            read_forms.read_form("Nebraska")

    def test_a_settled_contradiction_that_is_gone_stops_it_too(self) -> None:
        with (
            mock.patch.dict(read_forms.SETTLED, {("Northwestern", "housing"): "made up"}),
            self.assertRaisesRegex(ValueError, "nothing is wrong there"),
        ):
            read_forms.read_form("Northwestern")

    def test_every_number_is_held_against_another_one(self) -> None:
        good = read_forms.read_form("Northwestern")
        self.assertEqual(read_forms.contradictions(good), {})
        for item, question in {
            "b1.full-time.men": "enrollment",
            "f1.housing.first-years": "housing",
            "f1.housing.undergraduates": "housing",
            "h5.borrowers": "borrowing",
            "i3.10-19": "class_sizes",
        }.items():
            with self.subTest(item):
                spoiled = good | {item: read_forms.Answer((good[item].value or 0) + 50, "page 1")}
                self.assertEqual(list(read_forms.contradictions(spoiled)), [question])
        nothing = good | {"c1.applied.total": read_forms.Answer(0, "page 1")}  # A total of zero is a total too.
        self.assertEqual(list(read_forms.contradictions(nothing)), ["admission"])

    def test_those_who_enrolled_are_read_in_a_form_with_a_total_and_in_one_without(self) -> None:
        northwestern = read_forms.read_form("Northwestern")  # Its table by home state is empty: no total.
        enrolled = [northwestern[f"c1.enrolled.{who}"].value for who in ("men", "women", "unknown", "total")]
        self.assertEqual(enrolled, [1000, 1139, 0, None])
        self.assertEqual(northwestern["c1.enrolled.men"].place, "page 15")
        nebraska = read_forms.read_form("Nebraska")  # A web page: no PDF, no Excel.
        self.assertEqual(nebraska["c1.enrolled.total"].value, 4734)

    def test_ucla_prints_its_enrolled_in_shifted_letters_and_prints_0_as_the_total(self) -> None:
        ucla = read_forms.read_form("UCLA")
        enrolled = [ucla[f"c1.enrolled.{who}"].value for who in ("men", "women", "unknown", "total")]
        self.assertEqual(enrolled, [2547, 3652, 354, 0])
        self.assertEqual(ucla["c1.enrolled.total"].place, "page 14")
        with (
            mock.patch.dict(read_forms.SETTLED, clear=True),
            self.assertRaisesRegex(ValueError, "UCLA contradicts itself"),
        ):
            read_forms.read_form("UCLA")


if __name__ == "__main__":
    unittest.main()
