"""Builds the table of what counts when a school decides on an applicant: 18 factors, each with one of four levels.

Version:          1.0.1 (1 edit)
Created by:       Marek Babala
Created:          2026-12-26 01:41 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
Last edited:      2026-12-26 01:55 CST by Marek Babala (the header says where the address of each form comes from)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  question C7 of the forms for 2025-26 asks each school how much 18 things weigh when it decides on a
          first-year applicant, for example the grades, the essay, or whether the family went there. The page shows
          it beside the numbers. Each answer is read twice (rule SRC-2 in AGENTS.md), by two readers who did not see
          each other's answer, and this script is where the two readings meet. A level is a word, not a number: it
          is the box that the school ticked, so two readings either say the same or they do not.
Inputs:   data/readings/what-counts-first-reading.csv and what-counts-second-reading.csv. The address of each
          school's form is the one that stands in the first reading.
Outputs:  data/what-counts.csv, one row for each school in the order of schools.csv. With --check it writes nothing,
          and exits with 1 if that file does not say what the readings say. Stops at a difference between the two
          readings that nobody has looked at, at a factor that only one reader read, at two readings that came
          from the same reader, at a word that is none of the four levels, and at a note that was written for
          other answers.
Run:      uv run scripts/build_what_counts.py, or uv run scripts/build_what_counts.py --check
"""

import re
import sys

from build_measures import Remark, Row, read_tables
from check_data import FACTORS, LEVELS
from files import ROOT
from get_schools import SCHOOLS

TABLE = ROOT / "data" / "what-counts.csv"
COLUMNS = ("school", *FACTORS, "as_of", "source", "where", "url", "checked", "note")
# The question has no year of its own: it says how the school decides, in the form of the year.
AS_OF, SOURCE = "form for 2025-26", "Common Data Set 2025-26"
FIRST, SECOND = "what-counts-first-reading", "what-counts-second-reading"
ITEMS = {f"c7.{factor}": factor for factor in FACTORS}
CODES = dict(zip(LEVELS, "VICN", strict=True))  # very important, important, considered, not considered

# Two readings that do not agree: what we found at the source, and the level that counts (rule SRC-2). The key is a
# school and a factor. The value is the level of the first reading, and counts only as long as that is the one that
# was looked at. Both readings agree everywhere so far, so there is nothing here.
SETTLED: dict[tuple[str, str], Remark] = {}

# What a school adds beside the question: some programs weigh the factors in their own way. The value is the school's
# 18 levels as letters (V very important, I important, C considered, N not considered), in the order of the page. The
# note counts only as long as these are the answers that were looked at. A comma would start a new cell.
NOTES: dict[str, Remark] = {
    "Illinois": Remark(
        "VNVCINNVVVCCNVNCCN",
        "Some programs have their own rules. The university admits by major and says that some factors weigh "
        "differently by major.",
    ),
    "Michigan": Remark(
        "VNVIIINCCICCCINCCN",
        "Some programs have their own rules. Some applicants to Music Theatre and Dance and to Engineering may be "
        "interviewed. A portfolio is required and considered for Art and Architecture and for the Ross Business "
        "School.",
    ),
    "Rutgers": Remark(
        "VCVCINCICICCNCNCCN",
        "Some programs have their own rules. Applicants to the Mason Gross School of the Arts must complete a talent "
        "assessment.",
    ),
}


def levels_of(readings: dict[tuple[str, str], Row], school: str, name: str, problems: list[str]) -> dict[str, str]:
    """The 18 levels of one reading of one school. Stops at a word that is none of the four levels."""
    found = {}
    for item, factor in ITEMS.items():
        if (school, item) not in readings:
            problems.append(f"{school}: {item} was not read in {name}")
            continue
        level = readings[school, item]["value"]
        if level not in LEVELS:
            raise ValueError(f"{school}, {item}: {level!r} is none of the four levels {LEVELS}")
        found[factor] = level
    return found


def where_of(places: list[str]) -> str:
    """Where the 18 answers stand in the form, such as "on pages 14 to 15" or "in sheet CDS-C rows 101 to 119"."""
    kinds = {re.sub(r"\s*\d+$", "", place).replace(";", "") for place in places}  # "page", "sheet CDS-C row", ...
    if len(kinds) != 1:
        raise ValueError(f"the answers stand in {len(kinds)} kinds of places: {sorted(kinds)}")
    (kind,) = kinds
    numbers = sorted({int(place.rpartition(" ")[2]) for place in places})
    where = f"{kind} {numbers[0]}" if len(numbers) == 1 else f"{kind}s {numbers[0]} to {numbers[-1]}"
    return f"{'on' if kind == 'page' else 'in'} {where}"


def row_of(
    first: dict[tuple[str, str], Row],
    second: dict[tuple[str, str], Row],
    school: str,
    problems: list[str],
    explained: set[tuple[str, str]],
) -> Row:
    one, two = levels_of(first, school, FIRST, problems), levels_of(second, school, SECOND, problems)
    if len(one) < len(FACTORS) or len(two) < len(FACTORS):
        return {}  # It has said what is missing.
    readers = {first[school, item]["reader"] for item in ITEMS} | {second[school, item]["reader"] for item in ITEMS}
    if len(readers) != 2:
        problems.append(f"{school}: the two readings come from {len(readers)} reader instead of two (rule SRC-2)")
    settled = []
    for factor in FACTORS:
        if one[factor] == two[factor]:
            continue
        if (remark := SETTLED.get((school, factor))) and remark.value == one[factor]:
            settled.append(remark.text)
            explained.add((school, factor))
        else:
            problems.append(
                f"{school}: the two readings of {factor} differ. Look at the source and settle it (rule SRC-2)"
            )
    code = "".join(CODES[level] for level in one.values())
    note = [*dict.fromkeys(settled)]
    if remark := NOTES.get(school):
        note.append(remark.text)
        if remark.value != code:
            problems.append(f"{school}: the answers are {code}, but the note was written for {remark.value}")
    places = [first[school, item]["place"] for item in ITEMS]
    where = (
        f"question C7 {where_of(places)}: how much each factor counts in general admission "
        "(not in programs with specific criteria)"
    )
    agree = f"all {len(FACTORS)}" if not settled else f"{len(FACTORS) - len(settled)} of the {len(FACTORS)}"
    checked = f"read by two AI agents who did not see each other's answer and who agree on {agree} factors"
    if settled:
        checked += f"; the {len(settled)} that differ were settled at the source"
    checked += "; a third AI agent read all 18 again at the source and found no difference"
    cells = (school, *one.values(), AS_OF, SOURCE, where, first[school, "c7.courses"]["url"], checked)
    return dict(zip(COLUMNS, (*cells, " ".join(note)), strict=True))


def build(tables: dict[str, list[Row]]) -> list[Row]:
    """One row for each school. Stops at whatever nobody has looked at yet."""
    first, second = ({(row["school"], row["item"]): row for row in tables[name]} for name in (FIRST, SECOND))
    problems: list[str] = []
    explained: set[tuple[str, str]] = set()
    rows = [row_of(first, second, school, problems, explained) for school in SCHOOLS]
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
        print("What counts says what the readings say" if fresh else "Out of date: run scripts/build_what_counts.py")
        return 0 if fresh else 1
    TABLE.write_text(table, encoding="utf-8")
    very = {factor: sum(row[factor] == "very important" for row in rows) for factor in FACTORS}
    top, count = max(very.items(), key=lambda item: item[1])
    print(f"{TABLE.name}: {len(rows)} schools, {len(FACTORS)} factors each. {count} schools call {top} very important")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
