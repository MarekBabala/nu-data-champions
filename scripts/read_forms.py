"""Reads six questions and the graduation table out of the 18 forms for 2025-26, and notes where each number stands.

Version:          1.3.0 (4 edits)
Created by:       Marek Babala
Created:          2026-12-24 08:16 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-26 02:37 CST by Marek Babala (reads the whole graduation table by aid, with a check)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the first of two readings of the schools' own numbers (rule SRC-2 in AGENTS.md). A program does not get
          tired and can be asked again. The second reading was done by eye, without seeing this one:
          data/readings/forms-by-eye.csv and finishing-by-eye.csv. build_measures.py, build_admissions.py and
          build_finishing.py compare the two. Besides the six questions this reads the whole graduation table of
          B4 to B21, the one that build_finishing.py needs: four columns, lines A to H.
Inputs:   the form of each school for 2025-26 in BigTen_CDS/, and the list of all forms there with their web addresses.
          scripts/get_forms.py fetches them.
Outputs:  data/readings/forms-by-program.csv and finishing-by-program.csv, one row for each number: school, item,
          value, source, place, url. An empty value means that the program found no number in the field. With
          --check it writes nothing and exits with 1 if either file does not say what the forms say. The first is
          held to the text, the second to the numbers: 76.0 and 76 are the same. It says what it decided by a form's
          own sums, for example Iowa's dashes. Stops if it cannot find a question, if two numbers in a form
          contradict each other and SETTLED does not say why, or if a sum of the graduation table does not hold
          (A minus B is C, D + E + F is G, the three groups are the total). A number that was read wrongly, from
          a picture or not, breaks one of them. Without --check it writes both files.
Run:      uv run scripts/read_forms.py, or uv run scripts/read_forms.py --check
"""

import csv
import io
import re
import sys
from collections.abc import Callable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

import form_lines
from files import ROOT
from form_lines import Cell, Line
from get_schools import SCHOOLS

FORM = "2025-2026"
OUT = ROOT / "data" / "readings" / "forms-by-program.csv"
FINISHING_OUT = ROOT / "data" / "readings" / "finishing-by-program.csv"
# Its numbers are drawn, not written, so they have to be recognised in pictures of these pages. That takes a while,
# so only the pages with our six questions are read.
DRAWN = {"Ohio State": (5, 6, 8, 9, 13, 14, 28, 34, 35, 40)}

# Numbers in a form that do not fit together, looked at on the page and settled (rule SRC-2).
SETTLED = {
    ("UCLA", "enrollment"): "Table B2 counts 26,983 because its first two columns leave out the first-year students; "
    "table B1 counts everybody.",
    (
        "Nebraska",
        "borrowing",
    ): "The form says 1,885 of 3,206 graduates borrowed and calls it 46%. 1,885 of 3,206 is 59%.",
    ("UCLA", "admission"): "The table of applicants by home state is empty, so the form adds it up to 0. Table C1 is "
    "complete.",
}


@dataclass(frozen=True)
class Number:
    value: float
    middle: float  # where it stands, from left to right
    percent: bool = False  # whether a % sign stands behind it


@dataclass(frozen=True)
class Answer:
    value: float | None  # None: no number in the field
    place: str
    note: str = ""  # something that the reader of the output should know about this number


type Answers = dict[str, Answer]

NUMBER = re.compile(r"\$?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?%{0,2}")  # Illinois prints one of its shares as 1%%.


def numbers_in(cell: Cell) -> list[Number]:
    """The numbers in a cell that holds nothing else. Two that stand close together can share one cell."""
    words = re.sub(r"^[^\w\s$]\s", "", cell.text).split()  # An arrow may point at the number.
    if not words or not all(NUMBER.fullmatch(word) for word in words):
        return []
    middle = (cell.left + cell.right) / 2
    return [Number(float(re.sub(r"[$,%]", "", word)), middle, "%" in word) for word in words]


def numbers(line: Line) -> list[Number]:
    """The numbers behind the label. The next text ends them: some Excel sheets hold a second table on the right."""
    found: list[Number] = []
    for cell in line.cells:
        here = numbers_in(cell)
        if found and not here:
            break
        found += here
    return found


def percents(values: list[Number]) -> list[Number]:
    """Some schools write 37 percent as 0.37. But 1% with its sign is one percent, not a hundred."""
    if any(number.value > 1 and not number.percent for number in values):
        return values
    return [number if number.percent else Number(number.value * 100, number.middle, True) for number in values]


def in_columns(values: list[Number], nearby: list[Line], count: int) -> list[float | None]:
    """Puts each number into its column when some fields are empty. The fullest line nearby shows where they are."""
    if len(values) == count:
        return [number.value for number in values]
    row: list[float | None] = [None] * count
    columns = max((numbers(line) for line in nearby if len(numbers(line)) <= count), key=len)
    for number in values:
        column = min(range(len(columns)), key=lambda at: abs(columns[at].middle - number.middle))
        if row[column] is not None:
            raise ValueError(f"{len(values)} numbers, and two of them stand in the same column")
        row[column] = number.value
    return row


def says(line: Line, words: str) -> bool:
    return bool(re.search(words, line.text, re.IGNORECASE))


def starts(line: Line, words: str) -> bool:
    return bool(re.match(words, line.cells[0].text, re.IGNORECASE))


SEXES = ("men", "women", "unknown")


def enrollment(lines: list[Line]) -> Answers:
    """B1: students who want a degree, in fall 2025. Either one table with six columns, or two with three."""
    rows = [at for at, line in enumerate(lines) if starts(line, r"total degree-seeking( undergraduate students)?$")]
    found: Answers = {}
    for part, at in zip(("full-time", "part-time"), rows, strict=False):
        # In some forms the numbers stand in the middle of a label of two lines.
        line = next(line for line in lines[at : at + 3] if len(numbers(line)) > 1)
        values = numbers(line)
        if len(values) > len(SEXES):
            six = in_columns(values, lines[at : at + 12], 6)
            for which, item in enumerate(f"b1.{part}.{sex}" for part in ("full-time", "part-time") for sex in SEXES):
                found[item] = Answer(six[which], line.place)
            break
        for sex, value in zip(SEXES, in_columns(values, lines[at - 5 : at + 4], len(SEXES)), strict=True):
            found[f"b1.{part}.{sex}"] = Answer(value, line.place)
    # B2 counts the same students by race. The line below "unknown" is the total; its middle column is what we want.
    race = next(at for at, line in enumerate(lines) if starts(line, "race and/or ethnicity unknown"))
    total = next(line for line in lines[race + 1 :] if len(numbers(line)) > 1)
    found["b2.total"] = Answer(numbers(total)[1].value, total.place)
    return found


def graduation_rows(lines: list[Line]) -> tuple[list[int], list[list[Number]]]:
    """Lines C to H of the table B4 to B21: where each one stands in `lines`, and its four numbers.

    The labels run over several lines, and in each form the numbers stand beside another one of them. But the
    numbers themselves say which line is which: D + E + F = G, and G divided by C is H.
    """
    rows = [(at, values) for at, line in enumerate(lines) if len(values := numbers(line)) == 4]
    for start in range(len(rows) - 5):
        c, d, e, f, g, h = ([number.value for number in values] for _, values in rows[start : start + 6])
        rate = percents(rows[start + 5][1])[3].value
        if all(d[i] + e[i] + f[i] == g[i] for i in range(4)) and c[3] and abs(100 * g[3] / c[3] - rate) < 1:
            first, last = rows[start][0], rows[start + 5][0]
            around = " ".join(line.text for line in lines[first : last + 1])
            if "2019" not in around or "2018" in around:
                raise ValueError(f"{lines[first].place}: this table is not about the students of fall 2019")
            return [at for at, _ in rows[start : start + 6]], [values for _, values in rows[start : start + 6]]
    raise ValueError("no graduation table whose numbers add up")


def graduation(lines: list[Line]) -> Answers:
    """B4 to B21: of those who started in fall 2019, how many had a degree after six years. The total column only."""
    where, (c, _, _, _, g, h) = graduation_rows(lines)
    return {
        "b4.final-cohort": Answer(c[3].value, lines[where[0]].place),
        "b4.graduated-in-six-years": Answer(g[3].value, lines[where[4]].place),
        "b4.six-year-rate": Answer(percents(h)[3].value, lines[where[5]].place),
    }


# The same table again, in full, for build_finishing.py: four columns (a Pell Grant, a subsidized loan without
# one, neither, and the total) and the eight lines A to H of the form.
AID = ("pell", "loan", "neither", "total")
STEPS = ("initial", "excluded", "final", "four", "five", "six", "finished", "rate")
DASH = re.compile(r"[-\u2013\u2014]+")  # a hyphen, an en dash or an em dash


def figures(line: Line) -> list[Number | None]:
    """Like numbers(), but a cell with nothing in it except a dash is a field that the school left empty: None."""
    found: list[Number | None] = []
    for cell in line.cells:
        here: list[Number | None] = [*numbers_in(cell)] or ([None] if DASH.fullmatch(cell.text.strip()) else [])
        if found and not here:
            break
        found += here
    return found


def fields(line: Line) -> list[float | None]:
    """The values of figures(): a number, or None for a dash."""
    return [None if field is None else field.value for field in figures(line)]


def finishing(lines: list[Line]) -> Answers:
    """B4 to B21 in full: lines A to H of the four columns, each number with the place of its own line.

    Lines C to H are found like in graduation(). Lines A and B stand above C: they are the two nearest lines with
    four fields. Nothing here trusts that blindly. A minus B has to be C, D + E + F has to be G, and the three groups
    have to add up to the total in every line. A number that a picture of the page misread, or a line that is not
    the one it seems, breaks one of these sums, and then the script stops.

    Line B may have dashes (Iowa's has, in three columns). A dash is read as none only where A and C are the same
    number, so that the form's own sum holds with a zero. Anywhere else the script stops.

    Not held to anything here: the rates in line H of the three groups. Some forms print a rate that is not their own
    counts divided, so build_finishing.py compares them with the counts and asks for a note. A rate is rounded to two
    digits, as a form that stores 0.8097222 shows it. Ohio State draws its numbers: they come from pictures of pages.
    """
    where, rows = graduation_rows(lines)
    above = [at for at in range(where[0] - 1, -1, -1) if len(fields(lines[at])) == 4]
    if len(above) < 2:
        raise ValueError(f"{lines[where[0]].place}: there are no lines A and B above line C")
    at_b, at_a = above[:2]  # The nearest one is B.
    final = [number.value for number in rows[0]]
    initial: list[float] = []
    excluded: list[float] = []
    notes: list[str] = []
    for aid, begin, out, end in zip(AID, fields(lines[at_a]), fields(lines[at_b]), final, strict=True):
        note = ""
        if begin is None:
            raise ValueError(f"{lines[at_a].place}: line A has no number in the {aid} column")
        if out is None:
            if begin != end:
                raise ValueError(f"{lines[at_b].place}: a dash in the {aid} column, but lines A and C differ")
            out, note = 0, "the form prints a dash, read as none: line A and line C are the same number"
        elif begin - out != end:
            raise ValueError(f"{lines[at_b].place}: in the {aid} column A minus B is not C")
        initial.append(begin)
        excluded.append(out)
        notes.append(note)
    counts = {"initial": initial, "excluded": excluded}
    counts |= {step: [number.value for number in row] for step, row in zip(STEPS[2:-1], rows[:5], strict=True)}
    counts["rate"] = [round(number.value, 2) for number in percents(rows[5])]
    places = dict(zip(STEPS, (lines[at].place for at in (at_a, at_b, *where)), strict=True))
    for letter, step in zip("ABCDEFG", STEPS[:-1], strict=True):
        if sum(counts[step][:3]) != counts[step][3]:
            raise ValueError(f"{places[step]}: in line {letter} the three groups do not add up to the total")
    return {
        f"{aid}.{step}": Answer(counts[step][column], places[step], notes[column] if step == "excluded" else "")
        for column, aid in enumerate(AID)
        for step in STEPS
    }


# Two forms (Rutgers and UCLA) store the word "enrolled" 29 places too low, as form_lines.py explains. It has only
# letters, so form_lines.py cannot know that it is shifted. Here we know the word, so we can look for it.
ENROLLED_SHIFTED = "".join(chr(ord(letter) - form_lines.SHIFT) for letter in "enrolled")


def admission(lines: list[Line]) -> Answers:
    """C1: first-year students who applied, those who were admitted, and those who enrolled."""
    found: Answers = {}
    ends = f"applied|admitted|enrolled|{ENROLLED_SHIFTED}"
    for line in lines:
        label = line.cells[0].text
        match = re.match(rf"total (number of )?first-time, first-year.*({ends})$", label, re.IGNORECASE)
        if not match:
            continue
        what, values = match[2].lower(), numbers(line)
        what = "enrolled" if what == ENROLLED_SHIFTED.lower() else what
        if re.search(r"\b(men|males?)\b", label):
            who = "men"
        elif re.search(r"\b(women|females?)\b", label):
            who = "women"
        elif len(values) > 1 or f"c1.{what}.unknown" in found:
            who = "total"  # A second table gives the same students by where they come from. Its last column is the sum.
            values = values[-1:]
        else:
            who = "unknown"
        found.setdefault(f"c1.{what}.{who}", Answer(values[0].value if values else None, line.place))
    return found


def housing(lines: list[Line]) -> Answers:
    """F1: percent who live in the university's own housing: first-year students, then all undergraduates."""
    at = next(at for at, line in enumerate(lines) if starts(line, "percent who live in college"))
    end = next(end for end in range(at, len(lines)) if starts(lines[end], "percent who live off"))
    found: Answers = {}
    for name, rows in (("housing", lines[at:end]), ("off-campus", lines[end : end + 1])):
        line = next((line for line in rows if numbers(line)), rows[0])
        two = in_columns(percents(numbers(line)), lines[at : end + 1], 2)
        for who, value in zip(("first-years", "undergraduates"), two, strict=True):
            found[f"f1.{name}.{who}"] = Answer(value, line.place)
    return found


def borrowing(lines: list[Line]) -> Answers:
    """H4 and H5: graduates of 2025 who had started there, and how many of them had borrowed."""
    for at, line in enumerate(lines):
        if not says(line, "number of students in the 2025 undergraduate cla|^H4") or starts(line, r"H\.\d"):
            continue
        end = next((end for end in range(at + 1, len(lines)) if says(lines[end], r"\bH5\b")), len(lines))
        # In some forms the sentence is spread out so far that the year in it stands alone, like an answer.
        answers = [line for line in lines[at:end] if numbers(line) and not says(line, r"\bthe 202\d?$")]
        graduates = answers[0] if answers else None
        if graduates and end < len(lines):
            borrowers = next(line for line in lines[end:] if len(numbers(line)) >= 3)
            count, share, *_ = numbers(borrowers)
            return {
                "h4.graduates": Answer(numbers(graduates)[0].value, graduates.place),
                "h5.borrowers": Answer(count.value, borrowers.place),
                "h5.percent": Answer(percents([share])[0].value, borrowers.place),
            }
    raise ValueError("no answer to question H4")


SIZES = ("2-9", "10-19", "20-29", "30-39", "40-49", "50-99", "100+")


def class_sizes(lines: list[Line]) -> Answers:
    """I3: how many classes have 2 to 9 students, 10 to 19, and so on."""
    heads = [at for at, line in enumerate(lines) if says(line, r"2\W9\b.*100\+")]
    end = next((head for head in heads if head > heads[0]), heads[0] + 6)  # The next table counts something else.
    table = lines[heads[0] + 1 : end]
    line = next((line for line in table if len(numbers(line)) > 1), None)
    if not line:
        return {f"i3.{size}": Answer(None, lines[heads[0]].place) for size in (*SIZES, "total")}
    values = in_columns(numbers(line), table, len(SIZES) + 1)
    *sizes, total = values
    if None in sizes or (total is None and sizes[-1] == sum(size or 0 for size in sizes[:-1])):
        raise ValueError(f"{line.place}: one of the class sizes is missing")
    return {f"i3.{size}": Answer(value, line.place) for size, value in zip((*SIZES, "total"), values, strict=True)}


QUESTIONS: tuple[Callable[[list[Line]], Answers], ...] = (
    enrollment, graduation, admission, housing, borrowing, class_sizes,
)  # fmt: skip


def contradictions(found: Answers) -> dict[str, str]:
    """Where the numbers of one form do not fit together, by question. Each form says most things twice."""

    def add(*items: str) -> float:
        return sum(found[item].value or 0 for item in items if item in found)

    def value(item: str) -> float | None:
        return found[item].value if item in found else None

    wrong = {}
    everyone = add(*(f"b1.{part}.{sex}" for part in ("full-time", "part-time") for sex in SEXES))
    if everyone != value("b2.total"):
        wrong["enrollment"] = f"B1 adds up to {everyone:g}, B2 says {value('b2.total')}"
    for what in ("applied", "admitted", "enrolled"):
        total = value(f"c1.{what}.total")
        if total is not None and total != (parts := add(*(f"c1.{what}.{sex}" for sex in SEXES))):
            wrong["admission"] = f"{parts:g} {what} by sex, {total:g} by home"
    for who in ("first-years", "undergraduates"):
        off, on = value(f"f1.off-campus.{who}"), value(f"f1.housing.{who}")
        if off is not None and on is not None and abs(off + on - 100) > 1:
            wrong["housing"] = f"{on:g}% of the {who} on campus and {off:g}% off campus"
    share = 100 * add("h5.borrowers") / (add("h4.graduates") or 1)
    if abs(share - add("h5.percent")) > 0.6:
        wrong["borrowing"] = f"the counts give {share:.1f}%, the form says {add('h5.percent'):g}%"
    classes = value("i3.total")
    if classes is not None and classes != (parts := add(*(f"i3.{size}" for size in SIZES))):
        wrong["class_sizes"] = f"the sizes add up to {parts:g}, the form says {classes:g}"
    return wrong


def lines_of(school: str) -> list[Line]:
    """All lines of the form of one school, from the picture of its pages if its numbers are drawn."""
    paths = list((ROOT / "BigTen_CDS" / school).glob(f"*_CDS_{FORM}.*"))
    if len(paths) != 1:
        raise FileNotFoundError(f"{school}: {len(paths)} forms for {FORM} instead of one. Run scripts/get_forms.py")
    return form_lines.read(paths[0], drawn=DRAWN.get(school, ()))


def read_form(school: str, lines: list[Line] | None = None) -> Answers:
    """All answers of one school. Stops at a contradiction that nobody has looked at yet."""
    lines = lines_of(school) if lines is None else lines
    found: Answers = {}
    for question in QUESTIONS:
        try:
            found |= question(lines)
        except (StopIteration, ValueError, IndexError) as problem:
            raise ValueError(f"{school}, {question.__name__}: {problem or 'not found in the form'}") from problem
    wrong = contradictions(found)
    settled = {question for name, question in SETTLED if name == school}
    if new := {question: what for question, what in wrong.items() if question not in settled}:
        raise ValueError(f"{school} contradicts itself: {new}")
    if gone := settled - wrong.keys():
        raise ValueError(f"{school}: SETTLED explains {gone}, but nothing is wrong there")
    return found


def read_finishing(school: str, lines: list[Line]) -> Answers:
    """The whole graduation table of one school, with the stops of finishing() told with the school's name."""
    try:
        return finishing(lines)
    except (StopIteration, ValueError, IndexError) as problem:
        raise ValueError(f"{school}, finishing: {problem or 'not found in the form'}") from problem


def read_school(school: str) -> tuple[Answers, Answers]:
    """Both readings of one school from one pass over its form: the ten measures' numbers, and the finishing table."""
    lines = lines_of(school)
    return read_form(school, lines), read_finishing(school, lines)


def as_table(forms: dict[str, Answers]) -> str:
    with (ROOT / "BigTen_CDS" / "inventory_by_file.csv").open(encoding="utf-8-sig") as file:
        pages = {row["School"]: row["Source URL"] for row in csv.DictReader(file) if row["CDS year"] == FORM}
    rows = ["school,item,value,source,place,url"]
    for school, found in forms.items():
        for item, it in found.items():
            value, place = "" if it.value is None else f"{it.value:.10g}", it.place.replace(",", ";")
            cells = (school, item, value, f"Common Data Set {FORM}", place, pages[school])
            if any("," in cell for cell in cells):
                raise ValueError(f"a comma would start a new cell: {cells}")
            rows.append(",".join(cells))
    return "\n".join(rows) + "\n"


def same_number(one: str, other: str) -> bool:
    """76.0 and 76 are the same number. Two empty fields are the same too, and so is the same text."""
    try:
        return Decimal(one) == Decimal(other)
    except InvalidOperation:
        return one == other


def differences(written: str, fresh: str) -> list[str]:
    """How a reading in a file differs from the table that the forms give now, one text for each number.

    It compares numbers, not texts: 76.0 and 76 are the same number, and a file may say either.
    """

    def rows(text: str) -> dict[tuple[str, str], dict[str, str]]:
        return {(row["school"], row["item"]): row for row in csv.DictReader(io.StringIO(text))}

    then, now = rows(written), rows(fresh)
    wrong = []
    for key in sorted(then.keys() | now.keys()):
        name, before, after = " ".join(key), then.get(key), now.get(key)
        if before is None or after is None:
            wrong.append(f"{name}: " + ("the file has no such number" if before is None else "the forms have none"))
        elif not same_number(before["value"], after["value"]):
            wrong.append(
                f"{name}: the file says {before['value'] or 'nothing'}, the form says {after['value'] or 'nothing'}"
            )
        elif (before["place"], before["source"], before["url"]) != (after["place"], after["source"], after["url"]):
            wrong.append(f"{name}: the file says it stands in {before['place']}, the form has it in {after['place']}")
    return wrong


def main(arguments: list[str]) -> int:
    with ProcessPoolExecutor() as workers:
        both = dict(zip(SCHOOLS, workers.map(read_school, SCHOOLS), strict=True))
    table = as_table({school: forms for school, (forms, _) in both.items()})
    finishing_table = as_table({school: aid for school, (_, aid) in both.items()})
    for school, (_, aid) in both.items():  # What the program decided by the form's own sums, not by what it read.
        for note in dict.fromkeys(answer.note for answer in aid.values() if answer.note):
            items = [item for item, answer in aid.items() if answer.note == note]
            print(f"{school}, {len(items)} numbers ({', '.join(items)}): {note}")
    if arguments == ["--check"]:
        same = OUT.exists() and OUT.read_text(encoding="utf-8") == table
        print(f"{OUT.name} {'says what the forms say' if same else 'differs from the forms: run this again'}")
        wrong = differences(
            FINISHING_OUT.read_text(encoding="utf-8") if FINISHING_OUT.exists() else "", finishing_table
        )
        said = f"says what the forms say ({finishing_table.count(chr(10)) - 1} numbers)"
        print(f"{FINISHING_OUT.name} {said if not wrong else 'differs from the forms:'}")
        for what in wrong[:10]:
            print(f"  {what}")
        if len(wrong) > 10:
            print(f"  and {len(wrong) - 10} more")
        return 0 if same and not wrong else 1
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(table, encoding="utf-8")
    FINISHING_OUT.write_text(finishing_table, encoding="utf-8")
    print(f"{OUT.name}: {table.count(chr(10)) - 1} numbers from {len(SCHOOLS)} forms")
    print(f"{FINISHING_OUT.name}: {finishing_table.count(chr(10)) - 1} numbers from {len(SCHOOLS)} forms")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
