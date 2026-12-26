"""Tests for scripts/read_forms.py: it finds the right number, and it stops when a form contradicts itself.

Version:          1.3.0 (4 edits)
Created by:       Marek Babala
Created:          2026-12-24 08:48 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-26 02:37 CST by Marek Babala (tests for the graduation table by aid and the check)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  a program that reads 18 forms alone has to notice by itself when something does not fit. These tests hand it
          forms in which one thing is wrong. They also hold the whole graduation table (B4 to B21, four columns and
          eight lines) to the sums of the form, and the comparison with finishing-by-program.csv to its numbers.
Inputs:   small made-up lines, held in this file, and some real forms in BigTen_CDS/, and the readings in
          data/readings/. Without the forms the tests that need them say SKIPPED, and without tesseract the one with
          pictures of pages does. Writes only in a folder that a test makes and removes.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import contextlib
import csv
import io
import shutil
import sys
import tempfile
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


def placed(place: str, *cells: str) -> Line:
    return Line(place, line(*cells).cells)


def finishing_lines(
    began: tuple[str, ...] = ("301", "400", "1,310", "2,011"), out: tuple[str, ...] = ("1", "0", "4", "5")
) -> list[Line]:
    """The table B4 to B21 of a made-up school, with all eight lines. Lines A and B are on other pages than C to H.

    Above A stands another table with four numbers in a line, and between the lines stand labels and a line that
    has only three numbers: none of them may be taken for A or B.
    """
    return [
        placed("page 5", "Some other table", "1", "2", "3", "4"),
        placed("page 6", "A  Initial 2019 cohort of first-time, full-time", *began),
        placed("page 6", "• Deceased"),
        placed("page 7", "B  Of the initial 2019 cohort, how many did not persist", *out),
        placed("page 7", "• Armed Forces", "7", "8", "9"),
        *graduation(),
    ]


def with_line(lines: list[Line], letter: str, *cells: str) -> list[Line]:
    """The same lines, but the one of the graduation table with this letter says something else."""
    return [line(letter, *cells) if one.cells[0].text.split()[0] == letter else one for one in lines]


def only_the_table(text: str, schools: set[str]) -> str:
    """The rows of a reading that belong to some schools, with the header."""
    lines = text.splitlines()
    return "\n".join([lines[0], *(row for row in lines[1:] if row.split(",")[0] in schools)]) + "\n"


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


class Finishing(unittest.TestCase):
    """The whole graduation table B4 to B21: four columns, lines A to H."""

    def test_all_eight_lines_of_the_four_columns_are_read_each_with_the_place_of_its_own_line(self) -> None:
        found = read_forms.finishing(finishing_lines())
        by = {aid: [found[f"{aid}.{step}"].value for step in read_forms.STEPS] for aid in read_forms.AID}
        self.assertEqual(by["pell"], [301, 1, 300, 200, 60, 20, 280, 93.3])
        self.assertEqual(by["loan"], [400, 0, 400, 300, 70, 10, 380, 95])
        self.assertEqual(by["neither"], [1310, 4, 1306, 1100, 150, 18, 1268, 97.1])
        self.assertEqual(by["total"], [2011, 5, 2006, 1600, 280, 48, 1928, 96.1])
        places = {step: found[f"total.{step}"].place for step in read_forms.STEPS}
        self.assertEqual(places["initial"], "page 6")
        self.assertEqual(places["excluded"], "page 7")
        self.assertEqual({places[step] for step in read_forms.STEPS[2:]}, {"page 1"})
        self.assertEqual({answer.note for answer in found.values()}, {""})

    def test_the_items_are_those_of_the_file_that_build_finishing_reads_and_in_its_order(self) -> None:
        with (ROOT / "data" / "readings" / "finishing-by-program.csv").open(encoding="utf-8") as file:
            items = [row["item"] for row in csv.DictReader(file) if row["school"] == "Illinois"]
        self.assertEqual(list(read_forms.finishing(finishing_lines())), items)

    def test_a_rate_is_a_percent_with_two_digits_whether_the_form_stores_a_share_or_a_percent(self) -> None:
        cases = {
            "a share that Excel stores in full": ["0.8097222222222222", "0.8649484536082475", "0.8879558", "0.9611"],
            "a percent that a form shows in full": ["80.07761966%", "86.47260274%", "90.13191273%", "96.111665%"],
            "a percent with a different number of digits": ["64.1%", "72.74%", "79%", "96%"],
        }
        expected = [[80.97, 86.49, 88.8, 96.11], [80.08, 86.47, 90.13, 96.11], [64.1, 72.74, 79, 96]]
        for (name, shown), rates in zip(cases.items(), expected, strict=True):
            with self.subTest(name):
                spoiled = [*finishing_lines()[:-1], line("H", *shown)]
                found = read_forms.finishing(spoiled)
                self.assertEqual([found[f"{aid}.rate"].value for aid in read_forms.AID], rates)

    def test_a_dash_in_line_b_is_none_where_lines_a_and_c_are_the_same_number_and_the_output_says_so(self) -> None:
        for dash in ("-", "\u2013", "\u2014"):
            with self.subTest(repr(dash)):
                same = ("300", "400", "1,306", "2,006")
                found = read_forms.finishing(finishing_lines(began=same, out=(dash, dash, dash, "0")))
                self.assertEqual([found[f"{aid}.excluded"].value for aid in read_forms.AID], [0, 0, 0, 0])
                self.assertEqual([bool(found[f"{aid}.excluded"].note) for aid in read_forms.AID], [True] * 3 + [False])
                self.assertIn("dash", found["pell.excluded"].note)
                self.assertEqual(found["pell.excluded"].place, "page 7")

    def test_a_dash_where_lines_a_and_c_differ_stops_it_and_so_does_a_dash_in_line_a(self) -> None:
        with self.assertRaisesRegex(ValueError, "a dash in the pell column, but lines A and C differ"):
            read_forms.finishing(finishing_lines(out=("-", "0", "4", "5")))
        with self.assertRaisesRegex(ValueError, "line A has no number in the loan column"):
            read_forms.finishing(finishing_lines(began=("301", "-", "1,310", "2,011")))

    def test_a_number_that_breaks_one_of_the_forms_own_sums_stops_it(self) -> None:
        cases = {
            "A minus B is C": (finishing_lines(began=("302", "400", "1,310", "2,012")), "in the pell column A minus B"),
            "the groups add up to the total in line A": (
                finishing_lines(began=("301", "400", "1,310", "2,012"), out=("1", "0", "4", "6")),
                "in line A the three groups do not add up",
            ),
            "the groups add up to the total in line E": (
                with_line(
                    with_line(finishing_lines(), "E", "61", "70", "150", "280"), "G", "281", "380", "1268", "1928"
                ),
                "in line E the three groups do not add up",
            ),
            "there are two lines above C": ([finishing_lines()[1], *graduation()], "no lines A and B above line C"),
            "D + E + F is G, which is how the table is found": (
                with_line(finishing_lines(), "D", "201", "300", "1100", "1600"),
                "no graduation table whose numbers add up",
            ),
        }
        for name, (lines, problem) in cases.items():
            with self.subTest(name), self.assertRaisesRegex(ValueError, problem):
                read_forms.finishing(lines)

    def test_a_field_that_holds_only_a_dash_is_a_field_but_a_dash_in_a_label_is_not(self) -> None:
        for text, expected in {"B - Of the initial": [], "-5": [], "\u2014": [None], "": []}.items():
            with self.subTest(text):
                self.assertEqual(read_forms.fields(line(text)), expected)
        self.assertEqual(read_forms.fields(line("B", "\u2014", "\u2013", "-", "0")), [None, None, None, 0])
        self.assertEqual(read_forms.fields(line("B", "\u2014", "5", "Another table", "\u2014")), [None, 5])


def reading(rate: str = "64.1", four: str = "398", place: str = "page 9", rows: int = 2) -> str:
    """A small reading file: two numbers of Iowa."""
    cells = [("pell.rate", rate), ("pell.four", four)][:rows]
    return "school,item,value,source,place,url\n" + "".join(
        f"Iowa,{item},{value},Common Data Set 2025-2026,{place},https://x.example\n" for item, value in cells
    )


class Comparison(unittest.TestCase):
    """A reading in a file against the forms."""

    def test_two_texts_for_the_same_number_are_no_difference(self) -> None:
        for one, other in (("76.0", "76"), ("64.1", "64.10"), ("", ""), ("1119", "1119.0")):
            with self.subTest(one, other=other):
                self.assertTrue(read_forms.same_number(one, other))
        for one, other in (("76", "77"), ("", "0"), ("0", ""), ("76", "76%"), ("x", "y")):
            with self.subTest(one, other=other):
                self.assertFalse(read_forms.same_number(one, other))
        self.assertEqual(read_forms.differences(reading(rate="64.10"), reading()), [])

    def test_a_number_that_is_not_the_same_a_place_that_moved_and_a_missing_row_are_each_told(self) -> None:
        cases = {
            "Iowa pell.four: the file says 399, the form says 398": reading(four="399"),
            "Iowa pell.four: the file says nothing, the form says 398": reading(four=""),
            "Iowa pell.four: the file says it stands in page 8, the form has it in page 9": (
                reading(rate="64.1").replace(
                    "pell.four,398,Common Data Set 2025-2026,page 9", "pell.four,398,Common Data Set 2025-2026,page 8"
                )
            ),
            "Iowa pell.four: the file has no such number": reading(rows=1),
        }
        for message, written in cases.items():
            with self.subTest(message):
                self.assertEqual(read_forms.differences(written, reading()), [message])
        self.assertEqual(read_forms.differences(reading(), reading(rows=1)), ["Iowa pell.four: the forms have none"])
        self.assertEqual(len(read_forms.differences("", reading())), 2)  # There is no file yet.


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

    def test_iowa_prints_dashes_for_those_left_out_and_the_output_says_it_read_them_as_none(self) -> None:
        iowa = read_forms.finishing(read_forms.lines_of("Iowa"))
        self.assertEqual([iowa[f"{aid}.excluded"].value for aid in read_forms.AID], [0, 0, 0, 0])
        self.assertEqual([bool(iowa[f"{aid}.excluded"].note) for aid in read_forms.AID], [True, True, True, False])
        self.assertEqual({iowa[f"pell.{step}"].place for step in read_forms.STEPS}, {"page 9"})
        self.assertEqual([iowa[f"pell.{step}"].value for step in read_forms.STEPS[2:]], [819, 398, 118, 9, 525, 64.1])
        self.assertEqual(iowa["total.rate"].value, 75.82)

    def test_penn_state_prints_1_119_0_and_a_sheet_in_excel_keeps_its_rates_in_full(self) -> None:
        penn_state = read_forms.finishing(read_forms.lines_of("Penn State"))
        self.assertEqual(
            [penn_state[f"pell.{step}"].value for step in ("initial", "final", "finished")], [1120, 1119, 854]
        )
        self.assertEqual([penn_state[f"{aid}.rate"].value for aid in read_forms.AID], [76, 86, 87, 85])
        illinois = read_forms.finishing(read_forms.lines_of("Illinois"))  # 0.8097222222222222 is stored, not 80.97
        self.assertEqual([illinois[f"{aid}.rate"].value for aid in read_forms.AID], [80.97, 86.49, 88.8, 86.3])
        self.assertEqual(illinois["pell.initial"].place, "sheet CDS-B, row 105")

    def test_a_table_that_is_split_over_pages_has_each_line_in_the_place_of_its_own(self) -> None:
        usc = read_forms.finishing(read_forms.lines_of("USC"))
        self.assertEqual(usc["pell.initial"].place, "page 6")  # Only line A is on the page before the others.
        self.assertEqual({usc[f"pell.{step}"].place for step in read_forms.STEPS[1:]}, {"page 7"})
        michigan = read_forms.finishing(read_forms.lines_of("Michigan"))
        self.assertEqual([michigan[f"pell.{step}"].place for step in ("initial", "excluded", "six", "rate")], [
            "page 7", "page 8", "page 8", "page 9"
        ])  # fmt: skip

    def test_the_file_says_what_the_forms_say_for_a_school_of_every_kind_of_form(self) -> None:
        schools = {"Illinois", "Indiana", "Iowa", "Michigan", "Nebraska", "Penn State", "USC"}  # xlsx, html and pdf
        fresh = read_forms.as_table({name: read_forms.finishing(read_forms.lines_of(name)) for name in sorted(schools)})
        written = (ROOT / "data" / "readings" / "finishing-by-program.csv").read_text(encoding="utf-8")
        self.assertEqual(read_forms.differences(only_the_table(written, schools), fresh), [])
        wrong = only_the_table(written, schools).replace("Nebraska,pell.four,399,", "Nebraska,pell.four,398,")
        self.assertEqual(
            read_forms.differences(wrong, fresh),
            ["Nebraska pell.four: the file says 398, the form says 399"],
        )

    def test_ohio_states_numbers_are_drawn_and_are_read_in_a_picture_of_the_page(self) -> None:
        if not shutil.which("tesseract"):
            print("SKIPPED: a test with pictures of pages, because tesseract is not here")
            self.skipTest("needs tesseract")
        found = read_forms.finishing(read_forms.lines_of("Ohio State"))
        self.assertEqual(
            [found[f"pell.{step}"].value for step in read_forms.STEPS], [1461, 0, 1461, 878, 226, 53, 1157, 79]
        )
        self.assertEqual(
            [found[f"total.{step}"].value for step in read_forms.STEPS[:-1]], [7707, 6, 7701, 5480, 1031, 158, 6669]
        )
        written = (ROOT / "data" / "readings" / "finishing-by-program.csv").read_text(encoding="utf-8")
        fresh = read_forms.as_table({"Ohio State": found})
        self.assertEqual(read_forms.differences(only_the_table(written, {"Ohio State"}), fresh), [])

    def test_the_script_writes_both_readings_and_its_check_names_the_number_that_differs(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            forms, aid = Path(folder) / "forms-by-program.csv", Path(folder) / "finishing-by-program.csv"
            with (
                mock.patch.object(read_forms, "OUT", forms),
                mock.patch.object(read_forms, "FINISHING_OUT", aid),
                mock.patch.object(read_forms, "SCHOOLS", {"Iowa": 1, "Nebraska": 2}),
            ):

                def run(*arguments: str) -> tuple[int, str]:
                    said = io.StringIO()
                    with contextlib.redirect_stdout(said):
                        return read_forms.main(list(arguments)), said.getvalue()

                code, said = run("--check")
                self.assertEqual(code, 1)  # There are no files yet.
                self.assertIn("finishing-by-program.csv differs from the forms:", said)
                self.assertIn("Iowa loan.initial: the file has no such number", said)
                self.assertIn("and 54 more", said)
                self.assertIn(
                    "Iowa, 3 numbers (pell.excluded, loan.excluded, neither.excluded): the form prints a dash", said
                )
                code, said = run()
                self.assertEqual(code, 0)
                self.assertEqual(aid.read_text(encoding="utf-8").count("\n"), 1 + 2 * 32)
                code, said = run("--check")
                self.assertEqual(code, 0)
                self.assertIn("says what the forms say (64 numbers)", said)
                aid.write_text(
                    aid.read_text(encoding="utf-8").replace("Iowa,pell.rate,64.1,", "Iowa,pell.rate,64.10,"), "utf-8"
                )
                self.assertEqual(run("--check")[0], 0)  # Another text for the same number.
                aid.write_text(
                    aid.read_text(encoding="utf-8").replace("Iowa,pell.four,398,", "Iowa,pell.four,399,"), "utf-8"
                )
                code, said = run("--check")
                self.assertEqual(code, 1)
                self.assertIn("Iowa pell.four: the file says 399, the form says 398", said)


if __name__ == "__main__":
    unittest.main()
