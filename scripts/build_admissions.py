"""Builds the table of first-years who applied, were admitted and enrolled in fall 2025: three counts for each school.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-25 17:12 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
Last edited:      2026-12-25 17:12 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  the crowds at the top of the page need three counts for each school: how many first-years applied, how many
          were admitted, and how many enrolled. Each count is read twice (rule SRC-2 in AGENTS.md), and this script is
          where the two readings meet. Applied and admitted are compared as in build_measures.py. Those who enrolled
          are counted twice in different ways: the program read the three lines by sex, and the reader by eye added up
          the six parts by status (full-time and part-time). Where a form prints a total, it has to say the same.
Inputs:   data/readings/: what the program read in question C1 of the forms for 2025-26, and what was read there
          by eye.
Outputs:  data/admissions.csv, one row for each school in the order of schools.csv, and a line that says how many
          there are in all. With --check it writes nothing, and exits with 1 if that file does not say what the
          readings say. Stops at a difference between two readings that nobody has looked at, at a count that
          nobody read twice, at a total that does not fit, at more admitted than applied, at more enrolled than
          admitted, and at a note that was written for another number.
Run:      uv run scripts/build_admissions.py, or uv run scripts/build_admissions.py --check
"""

import re
import sys
from decimal import Decimal

from build_measures import FORM, SETTLED, Readings, Remark, Row, read_tables
from files import ROOT
from get_schools import SCHOOLS
from read_forms import SEXES

TABLE = ROOT / "data" / "admissions.csv"
COLUMNS = ("school", "applied", "admitted", "enrolled", "as_of", "source", "where", "url", "checked", "note")
COUNTS = ("applied", "admitted", "enrolled")
AS_OF, SOURCE = "fall 2025", "Common Data Set 2025-26"
PARTS = ("full-time", "part-time")  # a form counts those who enrolled by status too
READERS = {1: "one AI agent", 2: "two AI agents", 3: "three AI agents"}

# A table of the form that the school left unfilled, although it prints 0 as the total of each count. The lines by sex
# are complete. The total of such a school is not held against them, but it has to be 0 (rule SRC-2).
UNFILLED = ("UCLA",)

# What else a visitor should know about the three counts of one school. The text counts only as long as the number of
# those who enrolled is the one that was looked at. A comma would start a new cell, so long numbers are written 1_234.
COINCIDENCE = (
    "Michigan and Rutgers both have 8_178 enrolled. That is a coincidence: Michigan counts 3_499 men and 4_679 women "
    "and Rutgers counts 4_005 men and 4_173 women."
)
NOTES: dict[str, Remark] = {
    "Illinois": Remark(
        "9207",
        "The form prints the six numbers of its table by status beside the wrong labels. For example 2 stands at "
        "full-time women. Added up they give 9_207 like the lines by sex and the total.",
    ),
    "Michigan": Remark("8178", COINCIDENCE),
    "Northwestern": Remark("2139", "The form leaves its table by home state empty. The lines by sex are complete."),
    "Purdue": Remark(
        "9656",
        "* Purdue's form also covers Indianapolis and the smaller Polytechnic sites. So these counts very likely hold "
        "them too. The question itself does not say so. The other schools count one campus.",
    ),
    "Rutgers": Remark("8178", COINCIDENCE),
    "UCLA": Remark(
        "6553",
        "The form leaves its tables by status and by home state empty. The one by home state prints 0 as the total "
        "of all three counts. The lines by sex are complete.",
    ),
    "USC": Remark(
        "3759",
        "The form's table by status and its lines by sex differ by one student between men and unknown sex (1_746 "
        "men against 1_745). Both add up to 3_759.",
    ),
}


def whole(text: str, what: str) -> Decimal:
    """A count as it stands in a reading. Stops at anything but digits: a sum of other things looks just as good."""
    if not re.fullmatch("[0-9]+", text):
        raise ValueError(f"{what}: {text!r} is no whole number")
    return Decimal(text)


def agents(count: int) -> str:
    return READERS.get(count, f"{count} AI agents")


def by_sex(readings: Readings, school: str, what: str) -> Decimal:
    """What the program read in the three lines by sex, added up. A blank line counts nobody: the totals say so."""
    values = [readings.form[school, f"c1.{what}.{sex}"]["value"] for sex in SEXES]
    if not any(values):
        raise ValueError(f"{school}: the program found no number of those who {what}")
    return sum((whole(value or "0", f"{school}, {what}") for value in values), Decimal(0))


def settled(readings: Readings, school: str, item: str) -> bool:
    """Somebody looked at the source and wrote down which reading counts. That is the program's, as long as it is the
    number that was looked at."""
    remark = SETTLED.get((school, item))
    return remark is not None and remark.value == readings.form[school, item]["value"]


def disagreements(readings: Readings, school: str, what: str) -> list[str]:
    """The numbers of one count that the program and the reader by eye did not read the same way."""
    items = [f"c1.{what}.{sex}" for sex in (*SEXES, "total")]
    return [
        f"{school}: the two readings of {item} differ. Look at the source and settle it (rule SRC-2)"
        for item in items
        if (school, item) in readings.differ and not settled(readings, school, item)
    ]


def by_eye(readings: Readings, school: str, problems: list[str]) -> dict[str, tuple[Decimal, str]]:
    """What each reader counted of those who enrolled, and how: the six parts by status, or where a form leaves that
    table empty, the three lines by sex. A blank field counts nobody."""
    seen: dict[str, dict[str, str]] = {}
    for (name, source, item), rows in readings.eye.items():
        if name == school and source == FORM and item.startswith("c1.enrolled."):
            for row in rows:
                seen.setdefault(row["reader"], {})[item] = row["value"]
    status = [f"c1.enrolled.{part}.{sex}" for part in PARTS for sex in SEXES]
    lines = [f"c1.enrolled.{sex}" for sex in SEXES]
    found: dict[str, tuple[Decimal, str]] = {}
    for reader, values in sorted(seen.items()):
        items, how = (status, "by status") if any(values.get(item) for item in status) else (lines, "by sex")
        if gone := [item for item in items if item not in values]:
            problems.append(f"{school}: {reader} has not read {', '.join(gone)}")
        else:
            found[reader] = (sum((whole(values[item] or "0", f"{school}, {item}") for item in items), Decimal(0)), how)
    return found


def total_problems(readings: Readings, school: str, what: str, counted: Decimal) -> list[str]:
    """The total that the form prints in its table by home state has to be the sum of the lines by sex."""
    row = readings.form.get((school, f"c1.{what}.total"))
    if not row or not row["value"]:
        return []  # The school prints no total.
    total = whole(row["value"], f"{school}, the total of those who {what}")
    if school in UNFILLED:
        return [] if total == 0 else [f"{school}: UNFILLED says the total of {what} is 0, but it is {total}"]
    if total != counted:
        return [f"{school}: the lines by sex give {counted} who {what}, the total in the form says {total}"]
    return []


def places(readings: Readings, school: str) -> str:
    """Where the nine lines by sex stand in the form, such as "on pages 13 to 14" or "in sheet CDS-C rows 11 to 23"."""
    found = [readings.form[school, f"c1.{what}.{sex}"]["place"] for what in COUNTS for sex in SEXES]
    (name,) = {re.sub(r"\s*\d+$", "", place).replace(";", "") for place in found}  # One kind of place in one form.
    numbers = sorted({int(place.rpartition(" ")[2]) for place in found})
    where = f"{name} {numbers[0]}" if len(numbers) == 1 else f"{name}s {numbers[0]} to {numbers[-1]}"
    return f"{'on' if name == 'page' else 'in'} {where}"


def counted(readings: Readings, school: str, problems: list[str]) -> dict[str, Decimal]:
    """The three counts of one school, as the program read them. Each is checked against the form's total."""
    counts: dict[str, Decimal] = {}
    for what in COUNTS:
        problems += disagreements(readings, school, what)
        if what == "enrolled":
            counts[what] = by_sex(readings, school, what)
        else:
            both = readings.add(school, [f"c1.{what}.{sex}" for sex in SEXES])  # Stops if nobody read it twice.
            if both is None:
                raise ValueError(f"{school}: the program found no number of those who {what}")
            counts[what] = both
        problems += total_problems(readings, school, what, counts[what])
    if counts["admitted"] > counts["applied"]:
        problems.append(f"{school}: more were admitted ({counts['admitted']}) than applied ({counts['applied']})")
    if counts["enrolled"] > counts["admitted"]:
        problems.append(f"{school}: more enrolled ({counts['enrolled']}) than were admitted ({counts['admitted']})")
    return counts


def how_checked(readings: Readings, school: str, readers: dict[str, tuple[Decimal, str]]) -> str:
    """The second reading in words, for people."""
    both_ways = min(
        len({row["reader"] for row in readings.eye[school, FORM, f"c1.{what}.{sex}"]})
        for what in ("applied", "admitted")
        for sex in SEXES
    )
    who, ways = agents(len(readers)), {how for _, how in readers.values()}
    printed = readings.form.get((school, "c1.enrolled.total"))
    total = " and to the total in the form" if printed and printed["value"] and school not in UNFILLED else ""
    if ways == {"by status"}:
        enrolled = f"the parts by status that {who} counted by eye add up to the lines by sex that the program read"
        enrolled += total
    elif ways == {"by sex"}:
        enrolled = f"the lines by sex that the program read were read again by eye by {who}"
    else:
        enrolled = f"counted again by eye by {who}, by status or by sex"
    return f"applied and admitted were read again by eye by {agents(both_ways)}; enrolled: {enrolled}"


def row_of(readings: Readings, school: str, problems: list[str]) -> Row:
    counts = counted(readings, school, problems)
    readers = by_eye(readings, school, problems)
    if not readers:
        problems.append(f"{school}: nobody has read those who enrolled by eye (rule SRC-2)")
    for reader, (eyes, how) in readers.items():
        if eyes != counts["enrolled"]:
            problems.append(f"{school}: {reader} counted {eyes} who enrolled {how}, the program {counts['enrolled']}")
    note = ""
    if remark := NOTES.get(school):
        note = remark.text
        if remark.value != str(counts["enrolled"]):
            problems.append(f"{school}: {counts['enrolled']} enrolled, but the note was written for {remark.value}")
    where = f"question C1 {places(readings, school)}: each count adds up the three lines by sex"
    cells = (school, *(str(counts[what]) for what in COUNTS), AS_OF, SOURCE, where)
    url, checked = readings.form[school, "c1.applied.men"]["url"], how_checked(readings, school, readers)
    return dict(zip(COLUMNS, (*cells, url, checked, note), strict=True))


def build(readings: Readings) -> list[Row]:
    """One row for each school. Stops at whatever nobody has looked at yet."""
    problems: list[str] = []
    rows = [row_of(readings, school, problems) for school in SCHOOLS]
    problems += [
        f"{school}: NOTES has a note for a school that is not in the table" for school in NOTES.keys() - set(SCHOOLS)
    ]
    if problems:
        raise ValueError("\n".join(problems))
    return rows


def as_table(rows: list[Row]) -> str:
    lines = [",".join(COLUMNS)]
    for row in rows:
        if wrong := [cell for cell in row.values() if re.search('[,"\n]', cell)]:
            raise ValueError(f"{row['school']}: a comma would start a new cell: {wrong}")
        lines.append(",".join(row.values()))
    return "\n".join(lines) + "\n"


def main(arguments: list[str]) -> int:
    if arguments not in ([], ["--check"]):
        print(f"I know only --check, not {' '.join(arguments)}")
        return 2
    rows = build(Readings(read_tables()))
    table = as_table(rows)
    if arguments == ["--check"]:
        fresh = TABLE.is_file() and TABLE.read_text(encoding="utf-8") == table
        print("The admissions say what the readings say" if fresh else "Out of date: run scripts/build_admissions.py")
        return 0 if fresh else 1
    TABLE.write_text(table, encoding="utf-8")
    totals = {what: sum(int(row[what]) for row in rows) for what in COUNTS}
    print(
        f"{TABLE.name}: {len(rows)} schools, {', '.join(f'{count:,} {what}' for what, count in totals.items())} in all"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
