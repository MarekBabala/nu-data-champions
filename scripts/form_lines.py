"""Turns any published form into lines of cells, whatever kind of file it is.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 08:14 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 10:00 CST by Marek Babala (two looks at a picture that disagree give no number)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  the 18 universities answer the same questions, but one publishes a PDF, the next an Excel file,
          the next a web page. Here they all become the same thing: lines, each with its cells from left
          to right. So read_forms.py has to know every question only once.
Inputs:   the path of one form in BigTen_CDS/ (.pdf, .xlsx or .html). For a form whose numbers are drawn
          instead of written it also needs tesseract, a program that reads text in pictures.
Outputs:  read() gives back the lines. Each knows its place, such as "page 12" or "sheet CDS-B, row 16".
          Writes nothing. Stops at a kind of file it does not know, and when tesseract is missing.
Run:      nobody runs it by itself; scripts/read_forms.py does.
"""

import csv
import io
import os
import re
import shutil
import subprocess
from collections.abc import Collection, Iterable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

import openpyxl
import pypdfium2
import pypdfium2.raw as pdfium


@dataclass(frozen=True)
class Cell:
    """Some text that stands together, and where it begins and ends from left to right."""

    text: str
    left: float
    right: float


@dataclass(frozen=True)
class Line:
    place: str
    cells: tuple[Cell, ...]

    @property
    def text(self) -> str:
        return " ".join(cell.text for cell in self.cells)


def read(path: Path, drawn: Collection[int] = ()) -> list[Line]:
    """All lines of a form, from top to bottom. Where the numbers are drawn, only the pages in `drawn` are read."""
    if path.suffix == ".pdf":
        return read_pdf(path, drawn)
    if path.suffix == ".xlsx":
        return read_excel(path)
    if path.suffix == ".html":
        return read_web_page(path.read_text(encoding="utf-8"))
    raise ValueError(f"{path.name}: I can read .pdf, .xlsx and .html, not {path.suffix}")


# PDF. A PDF knows no lines and no tables, only letters and where each one is printed.


@dataclass
class Word:
    text: str
    left: float
    right: float
    bottom: float
    top: float

    @property
    def middle(self) -> float:
        return (self.bottom + self.top) / 2


def to_lines(words: Iterable[Word], place: str) -> list[Line]:
    """Words at the same height form a line. A gap about as wide as a letter is high starts a new cell."""
    rows: list[tuple[float, list[Word]]] = []
    for word in sorted(words, key=lambda word: -word.middle):
        for height, row in rows[-4:]:
            if abs(height - word.middle) <= 0.35 * (word.top - word.bottom):
                row.append(word)
                break
        else:
            rows.append((word.middle, [word]))
    lines = []
    for _, row in rows:
        cells: list[Cell] = []
        for word in sorted(row, key=lambda word: word.left):
            if cells and word.left - cells[-1].right < 0.9 * (word.top - word.bottom):
                before = cells.pop()
                cells.append(Cell(f"{before.text} {word.text}", before.left, word.right))
            else:
                cells.append(Cell(word.text, word.left, word.right))
        lines.append(Line(place, tuple(cells)))
    return lines


# In two forms a part of the letters is stored 29 places too low: "Class" is stored as "&ODVV". On the page they
# look right, because the font inside the file is shifted by the same 29 places.
SHIFT = 29
NOT_A_LETTER = " \t\r\n\xa0\x00\ufffe\ufeff"


def unscrambled(word: str) -> str:
    """A shifted digit or space falls among the control characters, which no true text uses. That gives it away.

    Shifted letters are never small ones. So small letters before the first control character are true text, to which
    a shifted word was glued.
    """
    signs = [at for at, letter in enumerate(word) if "\x03" <= letter < " "]
    if not signs:
        return word
    start = signs[0] if any(letter.islower() for letter in word[: signs[0]]) else 0
    return word[:start] + "".join(letter if letter.islower() else chr(ord(letter) + SHIFT) for letter in word[start:])


def words_on(page: Any) -> list[Word]:
    """The words of a page: letters that follow each other without a space, at the same height."""
    letters = page.get_textpage()
    words: list[Word] = []
    open_word = False
    for number in range(letters.count_chars()):
        letter = chr(pdfium.FPDFText_GetUnicode(letters, number))
        if letter in NOT_A_LETTER:
            open_word = False
            continue
        letter = "-" if letter == "\x02" else letter  # The library's sign for a hyphen at the end of a line.
        left, bottom, right, top = letters.get_charbox(number, loose=True)
        last = words[-1] if open_word else None
        if last and abs(bottom - last.bottom) < 1.5 and -2 < left - last.right < 0.6 * (top - bottom):
            last.text += letter
            last.right, last.top = max(right, last.right), max(top, last.top)
            last.bottom = min(bottom, last.bottom)
        else:
            words.append(Word(letter, left, right, bottom, top))
        open_word = True
    for word in words:
        word.text = unscrambled(word.text)
    return words


def read_pdf(path: Path, drawn: Collection[int]) -> list[Line]:
    document = pypdfium2.PdfDocument(path)
    has_fields = document.get_formtype() != pdfium.FORMTYPE_NONE
    if has_fields:
        document.init_forms()
    if drawn:
        return [line for place, words in words_in_pictures(document, drawn) for line in to_lines(words, place)]
    lines = []
    for number in range(len(document)):
        page = document[number]
        if has_fields:  # What was typed into a field becomes a part of the page only now.
            page.flatten()
            page = document[number]
        lines += to_lines(words_on(page), f"page {number + 1}")
    return lines


# A PDF whose numbers are drawn: each digit is an outline, like in a logo. For a person that looks the same, but
# there is no text to take out. So we make a picture of the page and let a program read it.
DOTS_PER_POINT = 300 / 72  # 300 dots per inch, what tesseract is made for


def words_in_pictures(document: Any, pages: Collection[int]) -> list[tuple[str, list[Word]]]:
    if not shutil.which("tesseract"):
        raise FileNotFoundError("tesseract is missing. README.md says how to install it.")
    pictures = []
    for number in pages:  # One after the other: this library does not work side by side.
        page = document[number - 1]
        without_table_lines(page)
        file = io.BytesIO()
        page.render(scale=DOTS_PER_POINT).to_pil().convert("L").save(file, "PNG")
        pictures.append((f"page {number}", file.getvalue(), page.get_height()))
    # tesseract looks at each page twice: once as lines of text, once as words scattered over a page. Each way
    # overlooks a few numbers that the other one sees.
    jobs = [(picture, height, layout) for _, picture, height in pictures for layout in ("6", "11")]
    with ThreadPoolExecutor(max_workers=os.cpu_count()) as workers:
        seen = list(workers.map(recognise, *zip(*jobs, strict=True)))
    return [(place, both(*seen[2 * at : 2 * at + 2])) for at, (place, _, _) in enumerate(pictures)]


def both(one: list[Word], other: list[Word]) -> list[Word]:
    """Everything that at least one of two looks at the same page has seen.

    If they see two different numbers, neither counts: "37183≠37153" is no number, so whoever needs it stops there.
    """
    words = list(one)
    for word in other:
        same = [w for w in one if w.left < (word.left + word.right) / 2 < w.right and w.bottom < word.middle < w.top]
        if not same:
            words.append(word)
            continue
        one_way, other_way = (re.sub("[$,%]", "", seen.text).rstrip(".") for seen in (same[0], word))
        if one_way != other_way and all(re.fullmatch(r"[\d.]*\d", number) for number in (one_way, other_way)):
            words[words.index(same[0])] = replace(same[0], text=f"{one_way}≠{other_way}")
    return words


def without_table_lines(page: Any) -> None:
    """Takes away frames and rules, which stop tesseract from seeing the number inside. They are flatter or higher
    than any letter."""
    for thing in list(page.get_objects(max_depth=1)):
        if thing.type == pdfium.FPDF_PAGEOBJ_PATH:
            left, bottom, right, top = thing.get_bounds()
            if top - bottom > 14 or (top - bottom < 2.5 and right - left > 14):
                page.remove_obj(thing)


def recognise(picture: bytes, page_height: float, layout: str) -> list[Word]:
    """The words in a picture, with their positions counted from the bottom of the page, like in a PDF."""
    answer = subprocess.run(
        ["tesseract", "stdin", "stdout", "--psm", layout, "tsv"],
        input=picture, capture_output=True, check=True, timeout=120, env={**os.environ, "OMP_THREAD_LIMIT": "1"},
    )  # fmt: skip
    words = []
    for row in csv.DictReader(io.StringIO(answer.stdout.decode()), delimiter="\t", quoting=csv.QUOTE_NONE):
        if row["level"] == "5" and row["text"].strip():  # Level 5 is a word; the others are blocks and lines.
            left, top, width, height = (int(row[name]) / DOTS_PER_POINT for name in ("left", "top", "width", "height"))
            words.append(Word(row["text"], left, left + width, page_height - top - height, page_height - top))
    return words


# Excel


def shown(cell: Any) -> str:
    """What stands in the cell. Excel keeps 39.2% as 0.392, and shows it as a percentage."""
    if isinstance(cell.value, int | float) and "%" in str(cell.number_format):
        return f"{cell.value * 100:.10g}%"
    return " ".join(str(cell.value).split())


def read_excel(path: Path) -> list[Line]:
    """The sheets of the form itself, CDS-A to CDS-J, without the columns that the school has hidden.

    An Excel file is XML inside. Python's own XML reader refuses one that was made to blow up while it is read.
    """
    lines = []
    for sheet in openpyxl.load_workbook(path, data_only=True).worksheets:
        if not sheet.title.startswith("CDS-"):
            continue
        hidden = {
            column
            for group in sheet.column_dimensions.values()
            if group.hidden and group.min and group.max
            for column in range(group.min, group.max + 1)
        }
        for number, row in enumerate(sheet.iter_rows(), start=1):
            cells = [(cell.column, shown(cell)) for cell in row if cell.value is not None and cell.column not in hidden]
            if found := tuple(Cell(text, column, column) for column, text in cells if text):
                lines.append(Line(f"sheet {sheet.title}, row {number}", found))
    return lines


# Web page


class WebPage(HTMLParser):
    """Collects the rows of all tables, and the text between them."""

    BLOCKS = ("p", "div", "li", "br", "h1", "h2", "h3", "h4", "h5", "h6", "table")

    def __init__(self) -> None:
        super().__init__()
        self.lines: list[Line] = []
        self.rows = 0
        self.row: list[str] | None = None
        self.cell: str | None = None
        self.text = ""
        self.unseen = 0  # inside a script or a style sheet

    def finish_text(self) -> None:
        if text := " ".join(self.text.split()):
            self.lines.append(Line(f"below table row {self.rows}", (Cell(text, 0, 0),)))
        self.text = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in ("script", "style"):
            self.unseen += 1
        elif tag == "tr":
            self.finish_text()
            self.row = []
            self.rows += 1
        elif tag in ("td", "th") and self.row is not None:
            self.cell = ""
        elif tag in self.BLOCKS and self.cell is None:
            self.finish_text()

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style"):
            self.unseen -= 1
        elif tag in ("td", "th") and self.row is not None and self.cell is not None:
            self.row.append(" ".join(self.cell.split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if cells := tuple(Cell(text, column, column) for column, text in enumerate(self.row) if text):
                self.lines.append(Line(f"table row {self.rows}", cells))
            self.row = None
        elif tag in self.BLOCKS and self.cell is None:
            self.finish_text()

    def handle_data(self, data: str) -> None:
        if self.unseen:
            return
        if self.cell is not None:
            self.cell += data
        elif self.row is None:
            self.text += data


def read_web_page(text: str) -> list[Line]:
    page = WebPage()
    page.feed(text)
    page.close()
    page.finish_text()
    return page.lines
