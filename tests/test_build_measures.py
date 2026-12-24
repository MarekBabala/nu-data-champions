"""Tests for scripts/build_measures.py: a single wrong reading among 1,600 stops it.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 08:48 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 10:01 CST by Marek Babala (each mistake that the reviewers found)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  this script is the gate between what was read and what the site shows. Each test spoils one real reading and
          expects that the gate stays shut.
Inputs:   the real readings in data/readings/. Nothing is written.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import contextlib
import copy
import csv
import io
import sys
import unittest
from decimal import Decimal
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_measures  # noqa: E402
from build_measures import FORM, FORM_BEFORE, READINGS, Readings, Row  # noqa: E402

type Tables = dict[str, list[Row]]

TABLES: Tables = {}
for path in READINGS.glob("*.csv"):
    with path.open(encoding="utf-8") as file:
        TABLES[path.stem] = list(csv.DictReader(file))

# Typed in by hand for the first match, from the same sources, before any of these scripts existed. Price and home
# states are not here: the first match took them from another year, or from the forms.
BY_HAND = {
    "Northwestern": {
        "getting-in": "7.5", "campus-size": "9018", "city-size": "9434123", "winter-sun": "1.6", "on-campus": "55",
        "borrowing": "24", "small-classes": "76.8", "finishing": "96.1",
    },
    "Illinois": {
        "getting-in": "36.6", "campus-size": "37562", "city-size": "239979", "winter-sun": "2.0", "on-campus": "37",
        "borrowing": "38", "small-classes": "37.5", "finishing": "86.3",
    },
}  # fmt: skip


def spoiled(table: str, value: str | None, **where: str) -> Tables:
    """The real readings with another value in the rows that fit, or without those rows."""
    tables = copy.deepcopy(TABLES)
    rows = [row for row in tables[table] if all(row[name] == what for name, what in where.items())]
    if not rows or value in {row["value"] for row in rows}:
        raise LookupError(f"no such reading, or nothing to spoil: {where}")
    for row in rows:
        if value is None:
            tables[table].remove(row)
        else:
            row["value"] = value
    return tables


class Gate(unittest.TestCase):
    def test_the_real_readings_pass(self) -> None:
        rows = build_measures.build(Readings(TABLES))
        self.assertEqual(len(rows), 180)
        self.assertEqual(
            [(r["school"], r["band"]) for r in rows if not r["value"]], [("Michigan State", "small-classes")]
        )

    def test_what_was_typed_in_by_hand_for_the_first_match_comes_out_again(self) -> None:
        found = {(row["school"], row["band"]): row["value"] for row in build_measures.build(Readings(TABLES))}
        for school, numbers in BY_HAND.items():
            self.assertEqual({band: found[school, band] for band in numbers}, numbers)

    def test_one_wrong_reading_stops_it(self) -> None:
        iowa = {"school": "Iowa"}
        cases = {
            "the program and the eye read different counts": (
                spoiled("forms-by-eye", "9999", source=FORM, item="c1.admitted.women", **iowa), "two readings differ"),
            "nobody read a number a second time": (
                spoiled("forms-by-eye", None, source=FORM, item="i3.20-29", **iowa), "nobody has read i3.20-29"),
            "two Census tables do not agree": (
                spoiled("federal-numbers", "182712", item="metro.people-by-county", **iowa), "city-size.*differ"),
            "NASA's average does not follow from its months": (
                spoiled("federal-numbers", "2.200", item="sun.winter-by-month", **iowa), "winter-sun.*differ"),
            "the school counts other home states": (
                spoiled("forms-by-eye", "43", source=FORM_BEFORE, item="f1.out-of-state.first-years", **iowa),
                "from-afar.*differ"),
            "the school names another price": (
                spoiled("forms-by-eye", "$2000", item="g1.fees", **iowa), "price.*differ"),
            "a number is missing, and nobody says why": (
                spoiled("forms-by-eye", "", source=FORM, item="f1.housing.undergraduates", **iowa)
                | {"forms-by-program": spoiled("forms-by-program", "", item="f1.housing.undergraduates", **iowa)[
                    "forms-by-program"]}, "Iowa has no number for on-campus"),
            "the form contradicts itself": (
                spoiled("forms-by-eye", "61", source=FORM, item="h5.percent", **iowa)
                | {"forms-by-program": spoiled("forms-by-program", "61", item="h5.percent", **iowa)[
                    "forms-by-program"]}, "Iowa: the counts give"),
            "a settled difference is gone": (
                spoiled("forms-by-eye", "8260", source=FORM, school="Indiana", item="b4.final-cohort"),
                "a difference that is not there"),
            "a settled reading has changed since": (
                spoiled("forms-by-program", "8261", school="Indiana", item="b4.final-cohort"), "written for 8260"),
            "a settled number has changed since": (
                spoiled("federal-numbers", "50000", school="UCLA", item="price.tuition"), "written for 67772"),
            "one of two readers by eye read something else": (
                spoiled("forms-by-eye", "9999", source=FORM, school="Ohio State", item="h5.borrowers",
                        reader="reader-7"), "h5.borrowers.*differ"),
            "more students than there are": (
                spoiled("forms-by-eye", "250", source=FORM, item="f1.housing.undergraduates", **iowa)
                | {"forms-by-program": spoiled("forms-by-program", "250", item="f1.housing.undergraduates", **iowa)[
                    "forms-by-program"]}, "250% for on-campus cannot be"),
        }  # fmt: skip
        for what, (tables, complaint) in cases.items():
            with self.subTest(what), self.assertRaisesRegex(ValueError, complaint):
                build_measures.build(Readings(tables))

    def test_first_years_from_nowhere_known_are_neither_near_nor_far(self) -> None:
        rows = {(row["school"], row["band"]): row for row in build_measures.build(Readings(TABLES))}
        # 11,467 first-years, 1,038 of them from abroad, 235 of unknown home, 4,758 from Indiana: 5,436 of 10,194.
        self.assertEqual(rows["Purdue", "from-afar"]["value"], "53")
        self.assertIn("5_436 of 10_194", rows["Purdue", "from-afar"]["where"])

    def test_borrowing_is_what_the_form_prints_for_every_school(self) -> None:
        for row in build_measures.build(Readings(TABLES)):
            if row["band"] == "borrowing":
                printed = Decimal(Readings(TABLES).form[row["school"], "h5.percent"]["value"])
                self.assertEqual(row["value"], build_measures.rounded(printed, 0), row["school"])

    def test_the_table_says_how_often_a_number_was_read_and_whether_that_agreed(self) -> None:
        checked = {(row["school"], row["band"]): row["checked"] for row in build_measures.build(Readings(TABLES))}
        self.assertEqual(checked["Iowa", "finishing"], "read again by eye by one AI agent")
        self.assertEqual(checked["Ohio State", "finishing"], "read again by eye by two AI agents")
        self.assertIn("one difference settled at the source", checked["Indiana", "finishing"])

    def test_a_price_without_all_its_parts_does_not_count_as_a_second_source(self) -> None:
        whole = Readings(TABLES).other_prices("Iowa")
        part = Readings(spoiled("forms-by-eye", None, item="g1.fees", school="Iowa")).other_prices("Iowa")
        self.assertEqual(len([where for where, *_ in whole if "form" in where]), 2)
        self.assertEqual([where for where, *_ in part if "form" in where], [])

    def test_a_wrong_word_on_the_command_line_writes_nothing(self) -> None:
        with mock.patch.object(Path, "write_text") as write, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(build_measures.main(["--chek"]), 2)
        write.assert_not_called()


class SmallParts(unittest.TestCase):
    def test_the_same_number_may_be_printed_in_many_ways(self) -> None:
        housing = "f1.housing.undergraduates"
        same = [
            ("c1.applied.men", "52676", "52676"), ("c1.applied.unknown", "", "0"), (housing, "37", "0.37"),
            ("h5.percent", "26.56", "26.6%"), ("b4.six-year-rate", "96.112", "96%"), (housing, "100", "1.00"),
            (housing, "1", "1%"), (housing, "0.4", "0"),
        ]  # fmt: skip
        other = [
            ("c1.applied.men", "52676", "52667"), ("c1.applied.unknown", "", "4"), (housing, "37", "0.73"),
            ("h5.percent", "26.56", "26.5%"), ("i3.2-9", "37", "0.37"), (housing, "100", "1%"), (housing, "50", "0"),
        ]  # fmt: skip
        self.assertEqual([build_measures.agree(*case) for case in same], [True] * len(same))
        self.assertEqual([build_measures.agree(*case) for case in other], [False] * len(other))

    def test_a_share_of_nothing_is_unknown(self) -> None:
        self.assertEqual(build_measures.part_of(Decimal(0), Decimal(0), "classes")[0], None)
        self.assertEqual(build_measures.part_of(Decimal(1), Decimal(4), "classes"), (Decimal(25), "1 of 4 classes"))

    def test_halves_go_up(self) -> None:
        cases = {("45.05", 1): "45.1", ("0.5", 0): "1", ("2.5", 0): "3", ("44.949", 1): "44.9", ("2", 1): "2.0"}
        for (value, digits), text in cases.items():
            self.assertEqual(build_measures.rounded(Decimal(value), digits), text)

    def test_long_numbers_get_their_commas(self) -> None:
        self.assertEqual(build_measures.with_commas("3_933 of 9_434_123 in 2024-25"), "3,933 of 9,434,123 in 2024-25")

    def test_a_comma_cannot_get_into_the_table(self) -> None:
        row = dict.fromkeys(build_measures.COLUMNS, "x")
        self.assertEqual(build_measures.as_table([row]).count(","), 2 * (len(row) - 1))
        with self.assertRaisesRegex(ValueError, "new cell"):
            build_measures.as_table([{**row, "note": "one, two"}])


if __name__ == "__main__":
    unittest.main()
