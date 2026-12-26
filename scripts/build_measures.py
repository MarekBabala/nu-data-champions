"""Builds the table that the site reads: ten numbers for each of the 18 schools, every one of them read twice.

Version:          1.4.0 (5 edits)
Created by:       Marek Babala
Created:          2026-12-24 08:37 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-25 17:14 CST by Marek Babala (reads the readings in one place, for build_admissions)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the tables in data/readings/ are raw. This script is the only place where two readings of the same number
          meet. It lets a number through if both agree, or if SETTLED says why they do not and which one counts (rule
          SRC-2 in AGENTS.md). Then it works out the ten numbers behind the ten faders.
Inputs:   data/readings/: what a program read in the schools' forms, what was read there by eye, what the US
          government says, and which prices the schools print on their own pages.
Outputs:  data/ten-measures.csv for the site, and docs/THE-NUMBERS.md for people. With --check it writes nothing, and
          exits with 1 if those two do not say what the readings say. Stops at a difference that nobody has looked at,
          at a number that has changed since somebody wrote a note about it, at a share outside 0 to 100, and at a
          missing number without a reason.
Run:      uv run scripts/build_measures.py, or uv run scripts/build_measures.py --check
"""

import csv
import re
import sys
from collections.abc import Callable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from files import ROOT, document_body, write_document
from get_schools import SCHOOLS
from read_forms import SEXES, SIZES

READINGS = ROOT / "data" / "readings"
TABLE = ROOT / "data" / "ten-measures.csv"
DOCUMENT = "docs/THE-NUMBERS.md"
COLUMNS = ("band", "label", "better", "unit", "school", "value", "as_of", "source", "where", "url", "checked", "note")

FORM, FORM_BEFORE = "Common Data Set 2025-2026", "Common Data Set 2024-2025"
FORMS_WITH_PRICES = ("Common Data Set 2023-2024", FORM_BEFORE)  # Many schools print the price of the next year.
SHARES = ("b4.six-year-rate", "f1.", "h5.percent")  # Some schools print these as 0.37 instead of 37%.

# How far two honest answers may lie apart before somebody has to look.
DOLLARS = 2  # Some schools drop the cents, others round them.
POINTS = Decimal("1.5")  # Percent from another state: schools round, and count a few students differently.
SUNSHINE = Decimal("0.05")  # Half of the last digit that we print.

type Row = dict[str, str]
type Key = tuple[str, str]  # a school, and an item such as c1.applied.men or a measure such as price


@dataclass(frozen=True)
class Remark:
    """What somebody found out about one number. It counts only as long as the number is the one that was looked at."""

    value: str
    text: str


# The texts end up in the table, where a comma would start a new cell. So they do without commas, and long numbers are
# written 1_234. The page and the document show 1,234.

# Two readings that do not agree: what we found at the source, and which one counts (rule SRC-2). The key is a school
# with one of our measures, or with an item of the form.
SETTLED: dict[Key, Remark] = {
    ("Indiana", "b4.final-cohort"): Remark(
        "8260",
        "The AI agent that read the form by eye took 1_530 from the wrong column. The right count is 8_260: 6_612 of "
        "8_260 is the 80.04% that the form prints.",
    ),
    ("Maryland", "from-afar"): Remark(
        "28",
        "The school's own form says 30% for the same fall. We do not know why. We use the federal number as for every "
        "school. With 30% Maryland would draw with Ohio State and be ahead of Minnesota.",
    ),
    ("Minnesota", "price"): Remark(
        "52218",
        "The university's own page says $156 more. Each of its colleges adds a fee of its own and the page estimates "
        "it differently. We use the federal number as for every school.",
    ),
    ("Oregon", "from-afar"): Remark(
        "52",
        "The school's own form says 48.9% for the same fall. We do not know why. We use the federal number as for "
        "every school. With 49% Oregon would be behind Wisconsin instead of ahead.",
    ),
    ("UCLA", "price"): Remark(
        "67772",
        "Three official papers give three amounts for the fees. They lie at most $109 apart. We use the federal number "
        "as for every school.",
    ),
    ("USC", "from-afar"): Remark(
        "48",
        "The school's own form says 46% for the same fall. We do not know why. We use the federal number as for every "
        "school. With 46% no match would end differently.",
    ),
    ("USC", "price"): Remark(
        "92028",
        "The federal number includes $450 that new students pay once. The university's own page leaves it out.",
    ),
}

# What else a visitor should know about one number. A missing number has to stand here with its reason (rule SRC-3).
# A text that begins with an asterisk belongs to a number that is not counted like the others (rule SRC-4). Then the
# number gets an asterisk too, wherever it is shown.
NOTES: dict[Key, Remark] = {
    ("Michigan State", "small-classes"): Remark(
        "", "The school has left this question empty since its form for 2023-24."
    ),
    ("Michigan State", "borrowing"): Remark(
        "45", "By the form's own counts it would be 45.5%. We show what the form prints as for every school."
    ),
    ("Nebraska", "borrowing"): Remark(
        "46",
        "By the form's own counts (1_885 of 3_206) it would be 59%. One of them must be wrong. We show what the form "
        "prints as for every school.",
    ),
    ("Penn State", "campus-size"): Remark("42479", "Only the campus at University Park."),
    ("Purdue", "campus-size"): Remark(
        "43356",
        "* Besides West Lafayette this number counts Indianapolis and the smaller Polytechnic sites. The other schools "
        "count one campus. We know it from the notes that came with the collected forms. Purdue's own form does not "
        "say it.",
    ),
    ("Rutgers", "campus-size"): Remark("39272", "Only the campus in New Brunswick."),
    ("UCLA", "campus-size"): Remark(
        "33534", "Another table of the same form says 26_983 because it leaves out the first-years."
    ),
    ("USC", "borrowing"): Remark(
        "34",
        "The form counts 1_334 graduates with any loan but 1_386 with a federal loan. One of the two must be wrong. "
        "The printed share follows from the first.",
    ),
    ("Washington", "campus-size"): Remark(
        "32140",
        "Another 8_856 undergraduates take classes without working toward a degree. No school's number includes such "
        "students.",
    ),
}


@dataclass(frozen=True)
class Answer:
    value: Decimal | None  # None: the school left the question empty.
    source: str
    where: str
    url: str
    checked: str  # how the number was read a second time, and what came out
    agrees: bool = True


class Readings:
    """All that was read. A number of a form can only be used if a second reader has seen it."""

    def __init__(self, tables: dict[str, list[Row]]) -> None:
        def by_item(name: str) -> dict[Key, Row]:
            return {(row["school"], row["item"]): row for row in tables[name]}

        self.form = by_item("forms-by-program")
        self.federal = by_item("federal-numbers")
        self.pages = by_item("prices-on-school-pages")
        self.eye: dict[tuple[str, str, str], list[Row]] = {}
        for row in tables["forms-by-eye"]:
            self.eye.setdefault((row["school"], row["source"], row["item"]), []).append(row)
        twice = {key: seen for key in self.form if (seen := self.eye.get((key[0], FORM, key[1])))}
        self.compared = len(twice)
        self.differ = {
            key
            for key, seen in twice.items()
            if not all(agree(key[1], self.form[key]["value"], other["value"]) for other in seen)
        }

    def add(self, school: str, items: list[str]) -> Decimal | None:
        """One number of the form for 2025-26, or several added up. None if the school left all of them empty."""
        for item in items:
            if (school, FORM, item) not in self.eye:
                raise ValueError(f"{school}: nobody has read {item} a second time (rule SRC-2)")
        values = [self.form[school, item]["value"] for item in items]
        return sum((Decimal(value or 0) for value in values), Decimal(0)) if any(values) else None

    def official(self, school: str, item: str) -> Decimal:
        return Decimal(self.federal[school, item]["value"])

    def in_form(self, school: str, question: str, items: list[str], value: Decimal | None, words: str) -> Answer:
        """An answer out of the form for 2025-26, with the place of the first of its numbers."""
        row = self.form[school, items[0]]
        readers = min(len({seen["reader"] for seen in self.eye[school, FORM, item]}) for item in items)
        place = row["place"].replace(";", "")
        questions = "questions" if " to " in question else "question"
        where = f"{questions} {question} {'on' if place.startswith('page') else 'in'} {place}: {words}"
        checked = f"read again by eye by {'two AI agents' if readers > 1 else 'one AI agent'}"
        if any((school, item) in self.differ for item in items):
            checked += "; one difference settled at the source"
        return Answer(value, "Common Data Set 2025-26", where, row["url"], checked)

    def other_prices(self, school: str) -> list[tuple[str, Decimal, Decimal]]:
        """Where else this price stands: tuition with fees, then food and housing. Incomplete prices are left out."""
        papers = {
            "on its own website": {i[6:]: row["value"] for (name, i), row in self.pages.items() if name == school}
        }
        for form in FORMS_WITH_PRICES:
            items = {
                item: self.eye.get((school, form, f"g1.{item}")) for item in ("tuition", "fees", "food-and-housing")
            }
            papers[f"in its form for {form[-9:-5]}-{form[-2:]}"] = {
                item: rows[0]["value"].replace("$", "") for item, rows in items.items() if rows
            }
        found = []
        for where, price in papers.items():
            study = (
                [price.get("tuition-and-fees")]
                if price.get("tuition-and-fees")
                else [price.get("tuition"), price.get("fees")]
            )
            living = price.get("food-and-housing")
            if living and all(study):
                found.append((where, sum((Decimal(part) for part in study if part), Decimal(0)), Decimal(living)))
        return found


def agree(item: str, exact: str, seen: str) -> bool:
    """Is this the same number? A person sees it as it is printed: rounded, with a sign, or as 0.37 instead of 37%.

    An empty field and a zero mean the same here: the form has no such students.
    """
    printed = re.sub("[$%]", "", seen)
    if not exact or not printed:
        return float(exact or 0) == float(printed or 0)
    last_digit = 10.0 ** -len(printed.partition(".")[2])
    a_part_of_one = item.startswith(SHARES) and "%" not in seen and "." in printed and float(printed) <= 1
    out_of = 100 if a_part_of_one else 1
    return abs(float(exact) / out_of - float(printed)) <= last_digit / 2 + 1e-9


def rounded(value: Decimal, digits: int) -> str:
    """The number as it is printed, and as the referee compares it (rule SRC-4). Halves go up, as at school."""
    return str(value.quantize(Decimal(1).scaleb(-digits), ROUND_HALF_UP))


def part_of(part: Decimal | None, whole: Decimal | None, who: str) -> tuple[Decimal | None, str]:
    """A share in percent, and the two counts it comes from in words."""
    if part is None or not whole:
        return None, "left empty"
    return 100 * part / whole, f"{int(part):_} of {int(whole):_} {who}"


# The ten measures: how each number comes about for one school.


def getting_in(readings: Readings, school: str) -> Answer:
    applied, admitted = ([f"c1.{what}.{sex}" for sex in SEXES] for what in ("applied", "admitted"))
    value, words = part_of(readings.add(school, admitted), readings.add(school, applied), "applicants")
    return readings.in_form(school, "C1", applied + admitted, value, words)


def campus_size(readings: Readings, school: str) -> Answer:
    items = [f"b1.{part}.{sex}" for part in ("full-time", "part-time") for sex in SEXES]
    return readings.in_form(school, "B1", items, readings.add(school, items), "all who work toward a degree")


def city_size(readings: Readings, school: str) -> Answer:
    row, again = (readings.federal[school, item] for item in ("metro.people", "metro.people-by-county"))
    checked = f"added up again from {again['place'].removeprefix('sum of ')} in another Census table"
    same = row["value"] == again["value"]
    return Answer(Decimal(row["value"]), row["source"], row["place"], row["url"], checked, same)


def winter_sun(readings: Readings, school: str) -> Answer:
    row, again = (readings.federal[school, item] for item in ("sun.winter", "sun.winter-by-month"))
    value, by_month = Decimal(row["value"]), Decimal(again["value"])
    where = f"sunlight on level ground {row['place'].partition(';')[0].partition(' ')[2]}"
    checked = f"{rounded(by_month, 2)} when worked out again from{again['place'].rpartition(';')[2]}"
    return Answer(value, row["source"], where, row["url"], checked, abs(value - by_month) <= SUNSHINE)


def from_afar(readings: Readings, school: str) -> Answer:
    groups = ("all", "from-this-state", "from-abroad", "home-unknown", "home-not-reported")
    everyone, own, *others = (readings.official(school, f"first-years.{who}") for who in groups)
    known = everyone - sum(others)  # An unknown home is neither near nor far (rule SRC-3).
    value, words = part_of(known - own, known, "first-years whose home state is known; without those from abroad")
    row = readings.federal[school, "first-years.all"]
    seen = readings.eye[school, FORM_BEFORE, "f1.out-of-state.first-years"]
    theirs = [Decimal(reading["value"].replace("%", "")) for reading in seen]
    checked = f"its own form for 2024-25 says {rounded(theirs[0], 1).removesuffix('.0')}%"
    same = value is not None and all(abs(value - share) <= POINTS for share in theirs)
    return Answer(
        value, f"US Department of Education: {row['source']}", f"column EFRES01: {words}", row["url"], checked, same
    )


def on_campus(readings: Readings, school: str) -> Answer:
    items = ["f1.housing.undergraduates"]
    return readings.in_form(school, "F1", items, readings.add(school, items), "in the school's own or partner housing")


def price(readings: Readings, school: str) -> Answer:
    tuition, fees, living = (
        readings.official(school, f"price.{item}") for item in ("tuition", "fees", "food-and-housing")
    )
    same = [
        where
        for where, study, food in readings.other_prices(school)
        if abs(study - tuition - fees) <= DOLLARS and abs(food - living) <= DOLLARS
    ]
    row = readings.federal[school, "price.tuition"]
    words = f"tuition ${int(tuition):_} + fees ${int(fees):_} + food and housing ${int(living):_}"
    checked = f"the same {' and '.join(same)}" if same else "looked up again: see the note"
    return Answer(
        tuition + fees + living, f"US Department of Education: {row['source']}", words, row["url"], checked, bool(same)
    )


def borrowing(readings: Readings, school: str) -> Answer:
    """The share that the form prints. The counts beside it are the check: if they say something else, a note tells."""
    percent, borrowers, graduates = items = ["h5.percent", "h5.borrowers", "h4.graduates"]
    counts, words = part_of(readings.add(school, [borrowers]), readings.add(school, [graduates]), "graduates")
    printed = readings.add(school, [percent])
    if counts is None or printed is None:
        return readings.in_form(school, "H5", items, None, "left empty")
    if rounded(counts, 0) != rounded(printed, 0) and (school, "borrowing") not in NOTES:
        raise ValueError(
            f"{school}: the counts give {counts:.1f}% with loans, the form says {printed}%. Look, and add a note"
        )
    return readings.in_form(school, "H5", items, printed, f"{printed.normalize():f}% as printed beside {words}")


def small_classes(readings: Readings, school: str) -> Answer:
    items = [f"i3.{size}" for size in SIZES]
    value, words = part_of(readings.add(school, items[:2]), readings.add(school, items), "classes")
    return readings.in_form(school, "I3", items, value, words)


def finishing(readings: Readings, school: str) -> Answer:
    graduated, started = items = ["b4.graduated-in-six-years", "b4.final-cohort"]
    value, words = part_of(readings.add(school, [graduated]), readings.add(school, [started]), "first-years")
    return readings.in_form(school, "B4 to B21", items, value, words)


@dataclass(frozen=True)
class Measure:
    band: str
    label: str
    better: str  # more, less, or either: then the visitor decides
    unit: str
    digits: int  # how many are printed behind the point
    as_of: str
    work_out: Callable[[Readings, str], Answer]
    counts: str  # what the number counts, for people
    second: str  # the second way it was read


BY_EYE = "An AI agent read the page again by eye, without knowing what the program had read."

MEASURES = (
    Measure(
        "getting-in", "Getting in", "either", "% of applicants admitted", 1, "fall 2025", getting_in,
        "Of all who applied for the first year, how many were offered a place. A low number means that it is hard to "
        "get in.",
        BY_EYE,
    ),
    Measure(
        "campus-size", "Campus size", "either", "undergraduates", 0, "fall 2025", campus_size,
        "Undergraduates who work toward a degree, full-time and part-time. Graduate students are not in it.",
        BY_EYE,
    ),
    Measure(
        "city-size", "City size", "either", "people in the metro area", 0, "July 2025", city_size,
        "Everybody who lives in the metro area around the campus: the city, its suburbs, and the counties that are "
        "tied to it.",
        "Added up again, county by county, from another table of the Census Bureau. No difference is allowed.",
    ),
    Measure(
        "winter-sun", "Winter sun", "either", "kWh per m² a day (Dec to Feb)", 1, "2001 to 2025 average", winter_sun,
        "How much sunlight reaches level ground on an average day in December, January or February, clouds included.",
        "Worked out again from the single months. At most 0.05 apart.",
    ),
    Measure(
        "from-afar", "Classmates from afar", "either", "% of US first-years from another state", 0, "fall 2024",
        from_afar,
        "Of the first-year students from inside the US, how many came from another state or a US territory. Students "
        "from abroad and those whose home state is unknown are left out.",
        "Compared with the school's own form for 2024-25. Below stands where they are more than 1.5 points apart.",
    ),
    Measure(
        "on-campus", "Living on campus", "either", "% of undergraduates", 0, "fall 2025", on_campus,
        "Undergraduates who live in housing that the university owns, runs or is a partner of.",
        BY_EYE,
    ),
    Measure(
        "price", "Price", "less", "$ a year before aid (out of state)", 0, "prices of 2024-25", price,
        "Tuition, fees, food and housing for a first-year student from another state, before any aid. It is the basic "
        "price: some programs cost more, and health insurance that students can decline is not in it.",
        "Compared with the school's own form or website. Below stands where they are more than $2 apart.",
    ),
    Measure(
        "borrowing", "Borrowing", "less", "% of graduates who took out loans", 0, "class of 2025", borrowing,
        "Of the graduates who had started there as first-years, how many had ever taken out a loan for it. Loans that "
        "their parents took out do not count. It is the share that the form prints, in whole percents.",
        BY_EYE,
    ),
    Measure(
        "small-classes", "Small classes", "more", "% of classes with under 20 students", 1, "fall 2025", small_classes,
        "Classes for undergraduates with 2 to 19 students, out of all classes with 2 or more. Labs and discussion "
        "groups that belong to a bigger class are not counted.",
        BY_EYE,
    ),
    Measure(
        "finishing", "Finishing", "more", "% who graduate within six years", 1, "students who started in fall 2019",
        finishing,
        "Of the full-time first-year students who started on a bachelor's degree there in fall 2019, how many had "
        "finished it there within six years. Those who finished at another school count as not finished.",
        BY_EYE,
    ),
)  # fmt: skip


def build(readings: Readings) -> list[Row]:
    """One row for each measure and school. Stops at whatever nobody has looked at yet."""
    rows: list[Row] = []
    differ, unexplained = set(readings.differ), []
    for it in MEASURES:
        for school in SCHOOLS:
            key, answer = (school, it.band), it.work_out(readings, school)
            if not answer.agrees:
                differ.add(key)
            if answer.value is None and key not in NOTES:
                unexplained.append(f"{school} has no number for {it.band}. Say why in NOTES (rule SRC-3)")
            value = "" if answer.value is None else rounded(answer.value, it.digits)
            if value and it.unit.startswith("%") and not 0 <= Decimal(value) <= 100:
                unexplained.append(f"{school}: {value}% for {it.band} cannot be")
            remarks = [text[key] for text in (SETTLED, NOTES) if key in text]
            unexplained += [
                f"{key} is now {value or 'missing'}, but the remark about it was written for {remark.value or 'a gap'}"
                for remark in remarks
                if remark.value != value
            ]
            note = " ".join(remark.text for remark in remarks)
            cells = (it.band, it.label, it.better, it.unit, school, value, it.as_of, answer.source, answer.where)
            rows.append(dict(zip(COLUMNS, (*cells, answer.url, answer.checked, note), strict=True)))
    known = {(row["school"], row["band"]) for row in rows}
    unexplained += [
        f"{key} is now {readings.form[key]['value']}, but the remark about it was written for {remark.value}"
        for key, remark in SETTLED.items()
        if key in readings.form and readings.form[key]["value"] != remark.value
    ]
    unexplained += [
        f"{key}: two readings differ. Look at the source and settle it (rule SRC-2)"
        for key in sorted(differ - SETTLED.keys())
    ]
    unexplained += [
        f"{key}: SETTLED explains a difference that is not there" for key in sorted(SETTLED.keys() - differ)
    ]
    unexplained += [f"{key}: NOTES has a note that belongs to no number" for key in sorted(NOTES.keys() - known)]
    if unexplained:
        raise ValueError("\n".join(unexplained))
    return rows


def as_table(rows: list[Row]) -> str:
    lines = [",".join(COLUMNS)]
    for row in rows:
        if wrong := [cell for cell in row.values() if re.search('[,"\n]', cell)]:
            raise ValueError(f"{row['school']}, {row['band']}: a comma would start a new cell: {wrong}")
        lines.append(",".join(row.values()))
    return "\n".join(lines) + "\n"


def with_commas(text: str) -> str:
    """1_234 becomes 1,234."""
    return re.sub(r"(?<=\d)_(?=\d{3}(?!\d))", ",", text)


def as_page(rows: list[Row], readings: Readings) -> str:
    """The same numbers for people: all on one page, with what they mean and what is odd about them."""
    cells = {(row["school"], row["band"]): row for row in rows}
    labels = {it.band: it.label for it in MEASURES}

    def shown(row: Row) -> str:
        star = "\\*" if row["note"].startswith("*") else ""
        return f"{Decimal(row['value']):,}{star}" if row["value"] else "no signal"

    def head(it: Measure) -> str:
        sign = next((sign for sign in ("%", "$", "kWh") if it.unit.startswith(sign)), "")
        return f"{it.label}, {sign}{' per m² a day' * (sign == 'kWh')}" if sign else it.label

    example = cells["Illinois", "getting-in"]
    counts = with_commas(example["where"]).rpartition(": ")[2]
    better = {"either": "you decide", "more": "more", "less": "less"}
    out = [
        f"Ten numbers for each of the {len(SCHOOLS)} Big Ten universities, one for each fader. The site reads the same "
        "numbers from [data/ten-measures.csv](../data/ten-measures.csv), which also says for each one where it stands "
        "at the source. A script builds both from the [readings](../data/readings/); nobody types a number in.",
        "",
        f'**One real example.** Illinois has {shown(example)} for "Getting in". That means: in {example["as_of"]}, '
        f"{shown(example)}% of the people who applied were offered a place, {counts}. The university says so itself, "
        "in the form that every university fills in once a year, the Common Data Set. A program read the two counts "
        "there. Then an AI agent read them again on the page, without knowing what the program had read. Both read "
        "the same.",
        "",
        "## All 18 schools",
        "",
        f"| School | {' | '.join(map(head, MEASURES))} |",
        f"|---|{'---:|' * len(MEASURES)}",
        *(f"| {school} | {' | '.join(shown(cells[school, it.band]) for it in MEASURES)} |" for school in SCHOOLS),
        "",
        "The numbers stand here exactly as the site prints and compares them. If two schools print the same number, "
        'neither gets the points. "No signal" means that the school has not published this number: then nobody gets '
        "points either.",
        "",
        "## What each number counts",
        "",
        "| Number | What it counts | What is better | For | How it was read a second time |",
        "|---|---|---|---|---|",
        *(f"| {it.label} | {it.counts} | {better[it.better]} | {it.as_of} | {it.second} |" for it in MEASURES),
        "",
        "Six of the ten come from the schools' own forms for 2025-26. City size comes from the US Census Bureau and "
        "winter sun from NASA. Price and home states come from the US Department of Education, although the forms ask "
        "for them too: in the same form one school prints the price of this year and the next one that of last year, "
        "and Northwestern leaves home states empty. The government asks all 18 for the same year.",
        "",
        "## What to know about single numbers",
        "",
        f"The program and the reader by eye both read {readings.compared} numbers in the forms, and disagreed about "
        f"{len(readings.differ)}. Every difference, here and between two official sources, was looked up at the "
        "source. Reading twice finds our mistakes. It does not find those that a school or an agency made itself.",
        "",
        "| School | Number | What to know |",
        "|---|---|---|",
    ]
    for school in SCHOOLS:
        for (name, item), remark in (*SETTLED.items(), *NOTES.items()):
            if name == school:
                what = labels.get(item, f"question {item.partition('.')[0].upper()} of the form")
                out.append(f"| {school} | {what} | {with_commas(remark.text)} |")
    return "\n".join(out) + "\n"


def read_tables() -> dict[str, list[Row]]:
    """Everything in data/readings/, by the name of the file without its ending. build_admissions.py reads it too."""
    tables = {}
    for path in READINGS.glob("*.csv"):
        with path.open(encoding="utf-8") as file:
            tables[path.stem] = list(csv.DictReader(file))
    return tables


def main(arguments: list[str]) -> int:
    if arguments not in ([], ["--check"]):
        print(f"I know only --check, not {' '.join(arguments)}")
        return 2
    readings = Readings(read_tables())
    rows = build(readings)
    table, page = as_table(rows), as_page(rows, readings)
    if arguments == ["--check"]:
        fresh = TABLE.is_file() and TABLE.read_text(encoding="utf-8") == table and document_body(DOCUMENT) == page
        print("The ten measures say what the readings say" if fresh else "Out of date: run scripts/build_measures.py")
        return 0 if fresh else 1
    TABLE.write_text(table, encoding="utf-8")
    found = sum(bool(row["value"]) for row in rows)
    said = write_document(DOCUMENT, "The numbers", "scripts/build_measures.py", page)
    print(f"{TABLE.name}: {found} of {len(rows)} numbers. {DOCUMENT} {said}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
