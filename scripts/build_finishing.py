"""Builds the table of how many began in fall 2019 and finished within six years, by kind of aid, at each school.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-26 01:41 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
Last edited:      2026-12-26 01:41 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  questions B4 to B21 of the forms for 2025-26 count the full-time first-year students who began a bachelor's
          degree in fall 2019 and finished it at the same school by 31 August 2025. The form splits them into three
          groups by aid: those with a Pell Grant, those with a subsidized loan and no Pell Grant, and those with
          neither. The page shows the three rates side by side. Each count is read twice (rule SRC-2 in AGENTS.md):
          by a program and by eye by an AI agent who did not see the program's numbers. This script is where the two
          readings meet. It also holds every number to the form's own sums, and the totals to the measure Finishing.
Inputs:   data/readings/finishing-by-program.csv and finishing-by-eye.csv, and the forms read for the ten measures,
          in data/readings/forms-by-program.csv, for the totals.
Outputs:  data/finishing.csv, one row for each school in the order of schools.csv: for each group the number who
          began (line C of the form, after the exclusions) and the number who finished (lines D, E and F added up).
          Rates are not stored: the page works them out. With --check it writes nothing, and exits with 1 if that
          file does not say what the readings say. Stops at a difference between the two readings that nobody has
          looked at, at a count that only one reader read, at a sum that does not fit, at a total that is not the
          one of the measure Finishing, at a printed rate that does not fit the counts and has no note, and at a
          note that was written for other numbers.
Run:      uv run scripts/build_finishing.py, or uv run scripts/build_finishing.py --check
"""

import re
import sys
from decimal import Decimal

from build_measures import Remark, Row, read_tables
from check_data import FINISHING, GROUPS
from files import ROOT
from get_schools import SCHOOLS

TABLE = ROOT / "data" / "finishing.csv"
COLUMNS = ("school", *FINISHING, "as_of", "source", "where", "url", "checked", "note")
AS_OF, SOURCE = "began in fall 2019 and finished by 31 August 2025", "Common Data Set 2025-26"
PROGRAM, EYE = "finishing-by-program", "finishing-by-eye"
WHO = (*GROUPS, "total")  # the form adds a fourth column: all students, whatever their aid
# Lines A to G of the form: began, left out, final cohort, finished within four, five and six years, finished in all.
LINES = ("initial", "excluded", "final", "four", "five", "six", "finished")
COUNTS = [f"{who}.{line}" for who in WHO for line in LINES]
READERS = {1: "one AI agent", 2: "two AI agents"}

# Two readings that do not agree: what we found at the source, and which one counts (rule SRC-2). The key is a school
# and an item of the reading. The value is the program's, and counts only as long as that is the one that was looked
# at. The texts end up in the table, where a comma would start a new cell, so they do without commas, and long
# numbers are written 1_234.
DASHES = Remark(
    "0",
    "The form prints dashes where it counts those who may be left out of the group (death or military service for "
    "example) and 0 in the total. One reading has nothing there and the other has 0. Dashes mean none: each group has "
    "the same number at the start and after the exclusions.",
)
SETTLED: dict[tuple[str, str], Remark] = {("Iowa", f"{group}.excluded"): DASHES for group in GROUPS}

# What else a visitor should know about one school's numbers. A school whose printed rates do not fit its own counts
# has to have a note. The value is the number who finished in all, and the note counts only as long as that is the
# number that was looked at.
NOTES: dict[str, Remark] = {
    "Indiana": Remark(
        "6612",
        "The form prints rates that do not fit its own counts: 83.71% for students with neither aid where 4_687 of "
        "5_598 is 83.73% and 80.04% for all students where 6_612 of 8_260 is 80.05%. We use the counts. The "
        "introduction of the form says Fall 2016 cohort by mistake: its table says Fall 2019.",
    ),
    "Nebraska": Remark(
        "2915",
        "The form prints rates that do not fit its own counts: 59% for students with a Pell Grant where 582 of 1_003 "
        "is 58.0%; 62% for students with a loan where 445 of 663 is 67.1%; and 75% for students with neither where "
        "1_888 of 2_556 is 73.9%. We use the counts.",
    ),
    "USC": Remark(
        "2852",
        "Every page of the form says Common Data Set 2024-2025 at the top. The table itself is the one for the 2019 "
        "cohort and runs to August 2025 as in the other forms.",
    ),
}


def count(text: str, what: str) -> Decimal | None:
    """A count as a reading has it. Empty means that the form prints no number there. Penn State prints 1,119.0."""
    if not text:
        return None
    if not re.fullmatch(r"[0-9]+(\.0+)?", text):
        raise ValueError(f"{what}: {text!r} is no whole number")
    return Decimal(text)


def percent(text: str) -> Decimal:
    """A printed rate in percent. Some forms print 0.81 for 81%, and others 81% or 81.00."""
    number = Decimal(text.removesuffix("%"))
    return number * 100 if number <= 1 and "%" not in text else number


def digits(rates: list[Decimal]) -> int:
    """How many digits behind the point the printed rates really have: all four of 79.00 and 84.00 are whole."""
    return next(
        places for places in range(30) if all(rate == rate.quantize(Decimal(1).scaleb(-places)) for rate in rates)
    )


def misfits(rates: dict[str, str], counted: dict[str, Decimal]) -> list[str]:
    """The groups whose printed rate is not G divided by C. A form rounds as it likes, so a rate that is whole in all
    four columns is held to whole percents, and one with two digits to two."""
    printed = {who: percent(text) for who, text in rates.items() if text}
    if not printed:
        return []
    half = Decimal(5) / Decimal(10) ** (digits(list(printed.values())) + 1) + Decimal("1e-9")
    return [
        who
        for who, rate in printed.items()
        if abs(100 * counted[f"{who}.finished"] / counted[f"{who}.final"] - rate) > half
    ]


def where_of(places: list[str]) -> str:
    """Where the numbers stand in the form, such as "on pages 8 to 9" or "in sheet CDS-B rows 107 to 110"."""
    kinds = {re.sub(r"\s*\d+$", "", place).replace(";", "") for place in places}  # "page", "sheet CDS-B row", ...
    if len(kinds) != 1:
        raise ValueError(f"the numbers stand in {len(kinds)} kinds of places: {sorted(kinds)}")
    (kind,) = kinds
    numbers = sorted({int(place.rpartition(" ")[2]) for place in places})
    where = f"{kind} {numbers[0]}" if len(numbers) == 1 else f"{kind}s {numbers[0]} to {numbers[-1]}"
    return f"{'on' if kind == 'page' else 'in'} {where}"


def agreed(
    program: dict[tuple[str, str], Row], eye: dict[tuple[str, str], Row], school: str, problems: list[str]
) -> tuple[dict[str, Decimal], list[tuple[str, str]]]:
    """The 28 counts of one school that both readings have, and the differences that somebody settled at the source."""
    found: dict[str, Decimal] = {}
    settled = []
    for item in COUNTS:
        key = (school, item)
        if key not in program or key not in eye:
            problems.append(f"{school}: nobody has read {item} a second time (rule SRC-2)")
            continue
        one, two = (count(reading[key]["value"], f"{school}, {item}") for reading in (program, eye))
        if one != two:
            remark = SETTLED.get(key)
            if not remark or remark.value != program[key]["value"]:
                problems.append(
                    f"{school}: the two readings of {item} differ. Look at the source and settle it (rule SRC-2)"
                )
                continue
            settled.append(key)
        if one is None:
            problems.append(f"{school}: nobody found a number for {item}")
        else:
            found[item] = one
    return found, settled


def sums_problems(school: str, n: dict[str, Decimal]) -> list[str]:
    """The sums that the form itself promises: the exclusions, the three years, the three groups, and nobody extra."""
    problems = []
    for who in WHO:
        if n[f"{who}.initial"] - n[f"{who}.excluded"] != n[f"{who}.final"]:
            problems.append(f"{school}, {who}: the start minus those left out is not the final cohort")
        if n[f"{who}.four"] + n[f"{who}.five"] + n[f"{who}.six"] != n[f"{who}.finished"]:
            problems.append(f"{school}, {who}: the three years do not add up to the finished that the form prints")
        if n[f"{who}.finished"] > n[f"{who}.final"]:
            problems.append(f"{school}, {who}: more finished than began")
    problems += [
        f"{school}: the three groups do not add up to the total in line {line}"
        for line in LINES
        if sum(n[f"{group}.{line}"] for group in GROUPS) != n[f"total.{line}"]
    ]
    return problems


def row_of(
    program: dict[tuple[str, str], Row],
    eye: dict[tuple[str, str], Row],
    form: dict[tuple[str, str], Row],
    school: str,
    problems: list[str],
) -> tuple[Row, list[tuple[str, str]]]:
    n, settled = agreed(program, eye, school, problems)
    if len(n) < len(COUNTS):
        return {}, settled  # Said what is missing already.
    if empty := [who for who in WHO if n[f"{who}.final"] == 0]:
        problems.append(f"{school}: nobody began in {', '.join(empty)}, so there is no rate to work out")
        return {}, settled
    problems += sums_problems(school, n)
    # The measure Finishing was read before, with the totals of two other lines of the same table (rule SRC-2).
    for item, ours in (("b4.final-cohort", n["total.final"]), ("b4.graduated-in-six-years", n["total.finished"])):
        if count(form[school, item]["value"], f"{school}, {item}") != ours:
            problems.append(f"{school}: the total of {item} was read as {form[school, item]['value']}, here as {ours}")
    rates = [
        {who: reading.get((school, f"{who}.rate"), {"value": ""})["value"] for who in WHO} for reading in (program, eye)
    ]
    wrong = [misfits(shown, n) for shown in rates]
    if wrong[0] != wrong[1]:
        problems.append(f"{school}: the two readings of the printed rates say different things. Look at the source")
    note = [*dict.fromkeys(SETTLED[key].text for key in settled)]
    if remark := NOTES.get(school):
        note.append(remark.text)
        if remark.value != str(int(n["total.finished"])):
            problems.append(
                f"{school}: {int(n['total.finished'])} finished, but the note was written for {remark.value}"
            )
    if wrong[1] and school not in NOTES:
        problems.append(
            f"{school}: the form prints rates for {', '.join(wrong[1])} that do not fit its counts. Add a note"
        )
    readers = {eye[school, item]["reader"] for item in COUNTS}
    agents = READERS.get(len(readers), f"{len(readers)} AI agents")
    agree = f"all {len(COUNTS)}" if not settled else f"{len(COUNTS) - len(settled)} of the {len(COUNTS)}"
    checked = (
        f"read by a program and again by eye by {agents} who did not see what the program had read. "
        f"They agree on {agree} counts"
    )
    if settled:
        checked += f"; the {len(settled)} that differ were settled at the source"
    checked += "; D+E+F is the G that the form prints in every column and the three groups add up to the total"
    checked += "; the totals are those of the measure Finishing"
    places = [eye[school, f"{who}.{line}"]["place"] for who in GROUPS for line in ("final", "four", "five", "six")]
    where = (
        f"questions B4 to B21 (the fall 2019 cohort) {where_of(places)}: "
        "began is line C and finished is lines D+E+F added up"
    )
    cells = (
        school,
        *(
            str(int(value))
            for who in GROUPS
            for value in (n[f"{who}.final"], sum(n[f"{who}.{y}"] for y in ("four", "five", "six")))
        ),
        AS_OF,
        SOURCE,
        where,
        program[school, "pell.initial"]["url"],
        checked,
    )
    return dict(zip(COLUMNS, (*cells, " ".join(note)), strict=True)), settled


def build(tables: dict[str, list[Row]]) -> list[Row]:
    """One row for each school. Stops at whatever nobody has looked at yet."""
    program, eye = ({(row["school"], row["item"]): row for row in tables[name]} for name in (PROGRAM, EYE))
    form = {(row["school"], row["item"]): row for row in tables["forms-by-program"]}
    problems: list[str] = []
    rows, explained = [], set()
    for school in SCHOOLS:
        row, settled = row_of(program, eye, form, school, problems)
        rows.append(row)
        explained |= set(settled)
    problems += [
        f"{school}: NOTES has a note for a school that is not in the table" for school in NOTES.keys() - set(SCHOOLS)
    ]
    problems += [
        f"{key}: SETTLED explains a difference that is not there" for key in sorted(SETTLED.keys() - explained)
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
    rows = build(read_tables())
    table = as_table(rows)
    if arguments == ["--check"]:
        fresh = TABLE.is_file() and TABLE.read_text(encoding="utf-8") == table
        print("Finishing says what the readings say" if fresh else "Out of date: run scripts/build_finishing.py")
        return 0 if fresh else 1
    TABLE.write_text(table, encoding="utf-8")
    began = sum(int(row[f"{group}_began"]) for row in rows for group in GROUPS)
    finished = sum(int(row[f"{group}_finished"]) for row in rows for group in GROUPS)
    print(f"{TABLE.name}: {len(rows)} schools, {began:,} began and {finished:,} finished in all")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
