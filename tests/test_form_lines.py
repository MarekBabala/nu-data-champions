"""Tests for scripts/form_lines.py: a PDF, an Excel file and a web page all become the same lines.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 08:48 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 10:00 CST by Marek Babala (two looks that disagree about long numbers)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  if two words land in the wrong line or a hidden column shows up, a number moves to another question, and it
          still looks like a number. The real forms are tried by scripts/read_forms.py --check.
Inputs:   small made-up words, sheets and web pages, held in this file.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import sys
import tempfile
import unittest
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import form_lines  # noqa: E402
import read_forms  # noqa: E402
from form_lines import Cell, Word  # noqa: E402


def word(text: str, left: float, height: float = 100) -> Word:
    """A word of ten points high, about five points wide for each letter."""
    return Word(text, left, left + 5 * len(text), height, height + 10)


class Pdf(unittest.TestCase):
    def test_words_at_one_height_form_a_line_and_a_wide_gap_starts_a_new_cell(self) -> None:
        words = [
            word("1,928", 200),
            word("Total", 0),
            word("graduates", 28),
            word("2,006", 200, 60),
            word("Cohort", 0, 61),
        ]
        lines = form_lines.to_lines(words, "page 6")
        self.assertEqual(
            [[cell.text for cell in line.cells] for line in lines], [["Total graduates", "1,928"], ["Cohort", "2,006"]]
        )
        self.assertEqual({line.place for line in lines}, {"page 6"})

    def test_letters_that_are_stored_29_places_too_low_are_put_right(self) -> None:
        def low(text: str) -> str:
            return "".join(chr(ord(letter) - 29) for letter in text)

        self.assertEqual(form_lines.unscrambled(low("CLASS 1,814")), "CLASS 1,814")
        self.assertEqual(form_lines.unscrambled("total" + low(" 1,814")), "total 1,814")
        for true_text in ("Class", "1,814", "I-3.", "(CDS)"):
            self.assertEqual(form_lines.unscrambled(true_text), true_text)

    def test_two_looks_at_a_picture_help_each_other_but_may_not_disagree(self) -> None:
        one, other = [word("8,930", 0)], [word("8,930", 0), word("3757", 100)]
        self.assertEqual([w.text for w in form_lines.both(one, other)], ["8,930", "3757"])
        for seen, again in (("3757", "3751"), ("18,746", "18,796"), ("$37183", "$37153"), ("45.5%", "48.5%")):
            with self.subTest(seen):
                (unsure,) = form_lines.both([word(seen, 100)], [word(again, 100)])
                self.assertFalse(read_forms.numbers_in(Cell(unsure.text, 0, 10)))
        (sure,) = form_lines.both([word("$3,757", 100)], [word("3757.", 100)])
        self.assertEqual(sure.text, "$3,757")


class Excel(unittest.TestCase):
    def test_hidden_columns_and_other_sheets_stay_out_and_percentages_are_read_as_shown(self) -> None:
        book = openpyxl.Workbook()
        sheet = book.create_sheet("CDS-F")
        sheet.append(["Percent who live in college housing", "last year", 0.392])
        sheet["C1"].number_format = "0.0%"
        sheet.column_dimensions["B"].hidden = True
        book.create_sheet("Notes").append(["not a part of the form"])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "form.xlsx"
            book.save(path)
            (line,) = form_lines.read(path)
        self.assertEqual([cell.text for cell in line.cells], ["Percent who live in college housing", "39.2%"])
        self.assertEqual(line.place, "sheet CDS-F, row 1")


class WebPage(unittest.TestCase):
    def test_rows_and_the_text_between_them_come_out_and_scripts_do_not(self) -> None:
        lines = form_lines.read_web_page(
            "<p>H4. The class of <b>2025</b></p><script>var a = 1;</script>"
            "<table><tr><td>Any loan</td><td></td><td> 3,010 </td></tr></table><div>The end</div>"
        )
        self.assertEqual(
            [(line.place, line.text) for line in lines],
            [
                ("below table row 0", "H4. The class of 2025"),
                ("table row 1", "Any loan 3,010"),
                ("below table row 1", "The end"),
            ],
        )

    def test_a_kind_of_file_that_nobody_can_read_is_refused(self) -> None:
        with self.assertRaisesRegex(ValueError, "docx"):
            form_lines.read(Path("form.docx"))


if __name__ == "__main__":
    unittest.main()
