"""Look at every table in data/: complete, traceable, and fair to both schools.

Version:          1.6.0 (6 edits)
Created by:       Marek Babala
Created:          2026-12-24 04:56 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-26 01:41 CST by Marek Babala (knows what-counts.csv and finishing.csv)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  rules SRC-1, SRC-3 and SRC-4 in AGENTS.md. A number without a source cannot be checked. A
          comma in a cell moves every number behind it one column to the right, where nobody sees it.
          Numbers of two different years look just as good as numbers of the same year. A count of first-years
          that is no whole number, or that is bigger than the one before it, looks fine to the eye. So does a town
          that stands in the sea because a minus sign went missing.
Inputs:   every .csv file in data/ and in data/readings/.
Outputs:  one line per problem, and exit code 1 if there are any. It cannot tell whether a number is
          right: for that it is read twice (rule SRC-2), and the scripts build_*.py compare. It also holds the names of
          the 18 factors of what-counts.csv and of the three groups of finishing.csv, which those scripts use. A table
          that no check knows is a problem too.
Run:      uv run scripts/check_data.py
"""

import re
import sys

from files import ROOT

NUMBER = re.compile(r"-?[0-9]+(\.[0-9]+)?")
HEX = re.compile(r"#[0-9A-F]{6}")
YEAR = re.compile(r"1[89][0-9]{2}|20[0-9]{2}")
# A reading keeps what is printed at the source: a number, maybe with its sign, or the school year of a price.
AS_PRINTED = re.compile(r"\$?[0-9]+(\.[0-9]+)?%?|20[0-9]{2}-20[0-9]{2}")
WHOLE = re.compile(r"[1-9][0-9]*")  # a count of people: a whole number above zero
WAYS = ("more", "less", "either")
FADERS = 10  # and so ten measures
# What question C7 of the form asks: how much each of these 18 things counts when the school decides on an applicant.
# The order is that of the page. The levels are the four boxes of the form, as small letters.
FACTORS = (
    "courses", "class_rank", "grades", "test_scores", "essay", "recommendations", "interview", "activities", "talent",
    "character", "volunteering", "work", "interest", "first_generation", "alumni_family", "residence",
    "state_residency", "religion",
)  # fmt: skip
LEVELS = ("very important", "important", "considered", "not considered")
# The three groups of the graduation table (B4 to B21): Pell Grant; subsidized loan but no Pell Grant; neither.
GROUPS = ("pell", "loan", "neither")
FINISHING = tuple(f"{group}_{part}" for group in GROUPS for part in ("began", "finished"))
COUNT = re.compile(r"0|[1-9][0-9]*")  # a count of people, which may be nobody
# Columns that a table needs besides "source" and "url", which every table needs. The code below reads them by name.
NEEDS = {
    "admissions.csv": ("school", "applied", "admitted", "enrolled"),
    "cities.csv": ("city", "state", "people", "lat", "lon"),
    "what-counts.csv": ("school", *FACTORS),
    "finishing.csv": ("school", *FINISHING),
}
# The mainland of the USA, roughly. A minus sign that went missing puts Evanston into China.
LATITUDE, LONGITUDE = (24, 50), (-125, -66)

type Row = dict[str, str]


def read(name: str, text: str) -> tuple[list[Row], list[str]]:
    """The rows of a table, and what is wrong with its form. The page cuts at every comma, so we do too."""
    head, *lines = text.splitlines() or [""]
    columns = head.split(",")
    found = [f'{name}: has no "{column}" column (rule SRC-1)' for column in ("source", "url") if column not in columns]
    found += [f'{name}: has no "{column}" column' for column in NEEDS.get(name, ()) if column not in columns]
    rows = []
    for number, line in enumerate(lines, start=2):
        cells = line.split(",")
        if len(cells) != len(columns) or '"' in line:
            found.append(f"{name}, line {number}: {len(cells)} cells instead of {len(columns)}, or quotation marks")
            continue
        row = dict(zip(columns, cells, strict=True))
        rows.append(row)
        if not row.get("source", "?") or not row.get("url", "https://?").startswith("https://"):
            found.append(f"{name}, line {number}: names no source, or no https address (rule SRC-1)")
    return rows, found


def twice(rows: list[Row], *columns: str) -> list[str]:
    """What stands in these columns more than once, although it should be there only once."""
    keys = [" and ".join(row[column] for column in columns) for row in rows]
    return sorted({key for key in keys if keys.count(key) > 1})


def inside_usa(row: Row, name: str) -> list[str]:
    """A place with a latitude and a longitude has to lie on the mainland."""
    found = []
    for column, (least, most) in (("lat", LATITUDE), ("lon", LONGITUDE)):
        if not NUMBER.fullmatch(row[column]) or not least < float(row[column]) < most:
            found.append(f'{name} has the {column} "{row[column]}", which is not in the USA')
    return found


def schools(rows: list[Row]) -> list[str]:
    found = [f"{school} is there twice" for school in twice(rows, "school")]
    for row in rows:
        found += inside_usa(row, row["school"])
    return found


def cities(rows: list[Row]) -> list[str]:
    """The big cities on the map: each one once, with the people who live there, and a place on the mainland."""
    found = [f"{city} is there twice" for city in twice(rows, "city", "state")]
    for row in rows:
        name = f"{row['city']} {row['state']}"
        if not WHOLE.fullmatch(row["people"]):
            found.append(f'{name}: people should be a whole number above zero, not "{row["people"]}"')
        found += inside_usa(row, name)
    return found


def admissions(rows: list[Row], known: set[str]) -> list[str]:
    """One row for each school: first-years who applied, were admitted, enrolled. Each count is part of the last."""
    found = [f"{school} is there twice" for school in twice(rows, "school")]
    here = {row["school"] for row in rows}
    found += [f"{school} has no row" for school in sorted(known - here)]
    found += [f"{school} is not in schools.csv" for school in sorted(here - known)]
    for row in rows:
        counts = {what: row[what] for what in ("applied", "admitted", "enrolled")}
        if wrong := [what for what, count in counts.items() if not WHOLE.fullmatch(count)]:
            found += [
                f'{row["school"]}: {what} should be a whole number above zero, not "{counts[what]}"' for what in wrong
            ]
            continue
        if int(counts["admitted"]) > int(counts["applied"]):
            found.append(
                f"{row['school']}: more were admitted ({counts['admitted']}) than applied ({counts['applied']})"
            )
        if int(counts["enrolled"]) > int(counts["admitted"]):
            found.append(
                f"{row['school']}: more enrolled ({counts['enrolled']}) than were admitted ({counts['admitted']})"
            )
    return found


def one_row_each(rows: list[Row], known: set[str]) -> list[str]:
    """Each school once, and every school of schools.csv, and no other."""
    here = {row["school"] for row in rows}
    found = [f"{school} is there twice" for school in twice(rows, "school")]
    found += [f"{school} has no row" for school in sorted(known - here)]
    return found + [f"{school} is not in schools.csv" for school in sorted(here - known)]


def what_counts(rows: list[Row], known: set[str]) -> list[str]:
    """One row for each school: one of the four levels of the form for each of the 18 factors."""
    found = one_row_each(rows, known)
    for row in rows:
        found += [
            f'{row["school"]}: {factor} should be one of {LEVELS}, not "{row[factor]}"'
            for factor in FACTORS
            if row[factor] not in LEVELS
        ]
    return found


def finishing(rows: list[Row], known: set[str]) -> list[str]:
    """One row for each school: how many began in fall 2019 and how many finished, for each of three groups."""
    found = one_row_each(rows, known)
    for row in rows:
        for group in GROUPS:
            began, finished = row[f"{group}_began"], row[f"{group}_finished"]
            if not WHOLE.fullmatch(began) or not COUNT.fullmatch(finished):
                found.append(f'{row["school"]}: {group} should be whole numbers, not "{began}" and "{finished}"')
            elif int(finished) > int(began):
                found.append(f"{row['school']}: more of the {group} group finished ({finished}) than began ({began})")
    return found


def rivalries(rows: list[Row], known: set[str]) -> list[str]:
    found = [f"{game} is there twice" for game in twice(rows, "school_a", "school_b", "name", "sport")]
    for row in rows:
        pair = f"{row['school_a']} and {row['school_b']}"
        if not {row["school_a"], row["school_b"]} <= known or row["school_a"] >= row["school_b"]:
            found.append(f"{pair}: both should be in schools.csv, and in the order of the alphabet")
        for column in ("trophy_since", "first_met"):
            if row[column] and not YEAR.fullmatch(row[column]):
                found.append(f'{pair}: {column} should be a year or empty, not "{row[column]}"')
    return found


def colors(rows: list[Row], known: set[str]) -> list[str]:
    """Two colors for each school, written as the web wants them."""
    found = [f"{school} is there twice" for school in twice(rows, "school")]
    if {row["school"] for row in rows} != known:
        found.append("it should have the same schools as schools.csv")
    for row in rows:
        for column in ("primary", "secondary"):
            if not HEX.fullmatch(row[column]):
                found.append(f'{row["school"]}: {column} should look like #4E2A84, not "{row[column]}"')
    return found


def measures(rows: list[Row], known: set[str]) -> list[str]:
    """A table with one row for each measure and school, which the page compares."""
    found = [f"{key} is there twice" for key in twice(rows, "band", "school")]
    # The rows may stand in any order: measure by measure, or school by school.
    bands: dict[str, list[Row]] = {}
    for row in rows:
        bands.setdefault(row["band"], []).append(row)
    if len(bands) != FADERS:
        found.append(f"has {len(bands)} measures, but there are {FADERS} faders")
    for band, group in bands.items():
        if len(group) < len(known):
            missing = known - {row["school"] for row in group}
            found.append(f"{band}: has no row for {', '.join(sorted(missing))}")
        for column in ("label", "better", "unit", "as_of"):
            said = sorted({row[column] for row in group})
            if len(said) > 1:
                found.append(f'{band}: "{column}" should be the same for all schools, not {said} (rule SRC-4)')
            elif column == "better" and said[0] not in WAYS:
                found.append(f'{band}: "{said[0]}" does not say which way is better. Use one of {WAYS}')
        for row in group:
            if row["school"] not in known:
                found.append(f"{band}: {row['school']} is not in schools.csv")
            if row["value"] and not NUMBER.fullmatch(row["value"]):
                found.append(f'{band}: "{row["value"]}" is not a number. Unknown means empty (rule SRC-3)')
            elif row["value"] and not 0 <= float(row["value"]) <= (100 if row["unit"].startswith("%") else 1e9):
                found.append(f"{band}: {row['value']} of {row['school']} cannot be")
            if not row["value"] and not row["note"]:
                found.append(f"{band}: {row['school']} has no number, and no note that says why (rule SRC-3)")
    return found


def readings(rows: list[Row], known: set[str]) -> list[str]:
    """What was read at the source, before anything is compared. Two readers may read the same number."""
    who = ("school", "item", "source", *(column for column in ("reader",) if rows and column in rows[0]))
    found = [f"{key} is there twice" for key in twice(rows, *who)]
    for row in rows:
        what = f"{row['item']} of {row['school']}"
        if row["school"] not in known:
            found.append(f"{what}: this school is not in schools.csv")
        if row["value"] and not AS_PRINTED.fullmatch(row["value"]):
            found.append(f'{what}: "{row["value"]}" is not a number as a school prints it')
        if not row["place"]:
            found.append(f"{what}: does not say where it stands at the source (rule SRC-1)")
    return found


def what_counts_readings(rows: list[Row], known: set[str]) -> list[str]:
    """What was read in question C7: one of the four levels, for one of the 18 factors, with its place."""
    found = [f"{key} is there twice" for key in twice(rows, "school", "item", "source")]
    for row in rows:
        what = f"{row['item']} of {row['school']}"
        if row["school"] not in known:
            found.append(f"{what}: this school is not in schools.csv")
        if row["item"] not in {f"c7.{factor}" for factor in FACTORS}:
            found.append(f"{what}: this is none of the 18 factors")
        if row["value"] not in LEVELS:
            found.append(f'{what}: "{row["value"]}" is none of the four levels {LEVELS}')
        if not row["place"]:
            found.append(f"{what}: does not say where it stands at the source (rule SRC-1)")
    return found


def problems(tables: dict[str, str]) -> list[str]:
    """Everything that is wrong with these tables, given as name and text."""
    rows, found = {}, []
    for name, text in tables.items():
        rows[name], wrong = read(name, text)
        found += wrong
    if found:
        return found  # Columns that moved would only lead to more, and stranger, complaints.
    known = {row["school"] for row in rows["schools.csv"]}
    for name, table in rows.items():
        if name == "schools.csv":
            wrong = schools(table)
        elif name == "rivalries.csv":
            wrong = rivalries(table, known)
        elif name == "school-colors.csv":
            wrong = colors(table, known)
        elif name == "admissions.csv":
            wrong = admissions(table, known)
        elif name == "cities.csv":
            wrong = cities(table)
        elif name == "what-counts.csv":
            wrong = what_counts(table, known)
        elif name == "finishing.csv":
            wrong = finishing(table, known)
        elif name.startswith("readings/what-counts"):
            wrong = what_counts_readings(table, known)
        elif name.startswith("readings/"):
            wrong = readings(table, known)
        elif name == "ten-measures.csv":
            wrong = measures(table, known)
        else:
            wrong = ["no check knows this table. Teach scripts/check_data.py what a good one looks like"]
        found += [f"{name}: {what}" for what in wrong]
    return found


if __name__ == "__main__":
    data = ROOT / "data"
    found_here = {str(path.relative_to(data)): path.read_text(encoding="utf-8") for path in sorted(data.rglob("*.csv"))}
    bad = problems(found_here)
    print("\n".join(bad) or f"The {len(found_here)} tables are complete, and every row names its source.")
    sys.exit(bool(bad))
