"""Makes the list of the big US cities that the map names, so that a visitor finds the way on it.

Version:          1.0.0 (0 edits)
Created by:       Marek Babala
Created:          2026-12-25 17:05 CST
Created with:     Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort not reported
Last edited:      2026-12-25 17:05 CST by Marek Babala (created)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort not reported

Purpose:  the map at the top of the page shows 18 campuses. Somebody who does not know where Evanston lies needs a few
          big cities to find the way. Which cities is decided by a rule, so that nobody has picked by taste: the
          first-named principal city of each of the 40 metropolitan areas with the most people, in the 48 states that
          lie together. The people are the Census Bureau's estimate that scripts/get_federal_numbers.py already uses.
          The position is the Census Bureau's own point for the place. Neither number is typed in.
Inputs:   three public files of the US Census Bureau, downloaded on each run, about 3 MB: the population estimates of
          the metropolitan areas and of the counties (the addresses are in scripts/get_federal_numbers.py), and the
          Gazetteer of places, a zip with a text table. Needs no key.
Outputs:  data/cities.csv, one row for each of the 40 cities, the biggest first: city, state, people of its whole metro
          area, lat, lon, source, where and url. Stops if a download fails, a city is not found or found twice, a
          position is outside the 48 states, a cell holds a comma, the metro estimate differs from the sum of its
          counties, or the 40th and 41st metro areas have the same number of people. With --check it writes nothing:
          it reads the sources again, says if data/cities.csv differs, and says if a newer Gazetteer is out.
Run:      uv run scripts/get_cities.py, or uv run scripts/get_cities.py --check
"""

import csv
import difflib
import io
import re
import sys
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import get_federal_numbers as federal
from files import ROOT
from get_earth import TOGETHER
from get_schools import LARGEST, download

OUT = ROOT / "data" / "cities.csv"
COLUMNS = ("city", "state", "people", "lat", "lon", "source", "where", "url")

HOW_MANY = 40
OUTSIDE = {"AK", "HI", "PR"}  # The estimates also have Alaska, Hawaii and Puerto Rico. The map shows the 48 states.

YEAR = 2026  # The newest Gazetteer that is out. --check asks if there is a later one.
GAZETTEER = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/{year}_Gazetteer/{year}_Gaz_place_national.zip"
ESTIMATE = federal.PEOPLE.removeprefix("POPESTIMATE")
SOURCE = f"US Census Bureau: population estimates {ESTIMATE} and Gazetteer of places {YEAR}"

# What the Census adds to the name of a place: the kind of place, and the kind of government.
LEGAL = re.compile(
    r"( (city|town|village|CDP|borough|municipality|urban county|consolidated government|unified government"
    r"|metropolitan government|metro government|\(balance\)))+$"
)

type Row = dict[str, str]


def gazetteer_address(year: int) -> str:
    return GAZETTEER.format(year=year)


def gazetteer_rows(archive: bytes) -> list[Row]:
    """The rows of the national table of places, out of the zip it comes in. The columns are cut at "|"."""
    with zipfile.ZipFile(io.BytesIO(archive)) as files:
        tables = [file for file in files.infolist() if file.filename.endswith(".txt")]
        if len(tables) != 1:
            raise ValueError(f"expected one text table in the Gazetteer, found {len(tables)}")
        if tables[0].file_size > LARGEST:
            raise ValueError(
                f"{tables[0].filename} would unpack to {tables[0].file_size:,} bytes. That cannot be right"
            )
        text = files.read(tables[0]).decode("utf-8")
    reader = csv.DictReader(io.StringIO(text), delimiter="|", quoting=csv.QUOTE_NONE)
    rows = []
    for row in reader:
        if None in row or None in row.values():  # A row with more or fewer columns than the head.
            raise ValueError(f"a row of the Gazetteer has the wrong number of columns: {row}")
        rows.append({key.strip(): value.strip() for key, value in row.items()})
    missing = {"USPS", "GEOID", "NAME", "INTPTLAT", "INTPTLONG"} - set(rows[0] if rows else ())
    if missing:
        raise ValueError(f"the Gazetteer has no column {', '.join(sorted(missing))}")
    return rows


def principal(title: str) -> tuple[list[str], str]:
    """How the first-named principal city may be spelled in the Gazetteer, the longest guess first, and its state.

    A title such as "Los Angeles-Long Beach-Anaheim, CA" names its cities with a hyphen. A city that has a hyphen
    itself makes the Census use two: "Nashville-Davidson--Murfreesboro--Franklin, TN". Where there is no double hyphen,
    "Winston-Salem, NC" may be one city or two, so the whole name comes first, then shorter ones."""
    head, _, states = title.rpartition(", ")
    if not head:
        raise ValueError(f'"{title}" does not end with its states')
    state = states.split("-")[0]
    if "--" in head:
        return [head.split("--")[0]], state
    parts = head.split("-")
    return ["-".join(parts[:count]) for count in range(len(parts), 0, -1)], state


def plain(name: str) -> str:
    """The name of a place without its legal words: "Nashville-Davidson metropolitan government (balance)"
    becomes "Nashville-Davidson"."""
    return LEGAL.sub("", name)


def said(name: str) -> str:
    """The name as people say it. A city and a county that govern together are named for both, and people say the
    first: "Louisville/Jefferson County metro government (balance)" is Louisville."""
    short = plain(name)
    joint = "government" in name or name.endswith("urban county")
    return re.split(r"[-/]", short)[0] if joint else short


def place(candidates: list[str], state: str, places: list[Row]) -> Row:
    """The one place of the Gazetteer in this state that has one of the names. The longest name wins."""
    here = [row for row in places if row["USPS"] == state]
    for candidate in candidates:
        found = [row for row in here if plain(row["NAME"]) == candidate]
        if len(found) > 1:
            raise ValueError(f"{len(found)} places in {state} are called {candidate}")
        if found:
            return found[0]
    raise ValueError(f"the Gazetteer has no place in {state} called {' or '.join(candidates)}")


def biggest(metros: list[Row]) -> list[Row]:
    """The metropolitan areas of the 48 states that lie together with the most people, the biggest first."""
    areas = [row for row in metros if row["LSAD"] == "Metropolitan Statistical Area" and not row["MDIV"]]
    areas = [row for row in areas if principal(row["NAME"])[1] not in OUTSIDE]
    areas.sort(key=lambda row: (-int(row[federal.PEOPLE]), row["CBSA"]))
    if len(areas) <= HOW_MANY:
        raise ValueError(f"expected more than {HOW_MANY} metro areas, found {len(areas)}")
    if areas[HOW_MANY - 1][federal.PEOPLE] == areas[HOW_MANY][federal.PEOPLE]:
        raise ValueError(
            f"{areas[HOW_MANY - 1]['NAME']} and {areas[HOW_MANY]['NAME']} are equally big: no rule picks one"
        )
    return areas[:HOW_MANY]


def position(spot: Row) -> tuple[str, str]:
    """Latitude and longitude with four decimals, which is about ten metres. Stops if it is not in the 48 states."""
    lat, lon = float(spot["INTPTLAT"]), float(spot["INTPTLONG"])
    west, south, east, north = TOGETHER
    if not (west < lon < east and south < lat < north):
        raise ValueError(f"{spot['NAME']} {spot['USPS']} lies at {lat} {lon}, which is not in the 48 states")
    return f"{lat:.4f}", f"{lon:.4f}"


def city(area: Row, metros: list[Row], counties: list[Row], places: list[Row]) -> list[str]:
    """One row of the table: the first-named principal city of a metro area."""
    title = area["NAME"]
    # The estimate as printed, and added up again county by county from the other table. They must be the same.
    printed, added = federal.metro(area["CBSA"], metros, counties)
    if printed[1] != added[1]:
        raise ValueError(f"{title}: {printed[1]} people as printed, but {added[1]} when its counties are added up")
    names, state = principal(title)
    home = place(names, state, places)
    lat, lon = position(home)
    metro = f"metro area {title.replace(',', '')} CBSA {area['CBSA']}"
    where = f"{metro}; place {home['NAME']} {home['USPS']} GEOID {home['GEOID']}"
    return [
        said(home["NAME"]),
        home["USPS"],
        printed[1],
        lat,
        lon,
        SOURCE,
        where,
        f"{federal.METROS} {gazetteer_address(YEAR)}",
    ]


def table(metros: list[Row], counties: list[Row], places: list[Row]) -> str:
    lines = [",".join(COLUMNS)]
    for area in biggest(metros):
        cells = city(area, metros, counties, places)
        if any("," in cell or '"' in cell for cell in cells):
            raise ValueError(f"a comma or a quotation mark would start a new cell: {cells}")
        lines.append(",".join(cells))
    return "\n".join(lines) + "\n"


def newer_gazetteer(year: int) -> bool:
    """Is there a Gazetteer of this year? The Census answers 404 where there is none."""
    address = gazetteer_address(year)
    question = urllib.request.Request(address, method="HEAD", headers={"User-Agent": "table-reader"})  # noqa: S310
    try:
        with urllib.request.urlopen(question, timeout=60):  # noqa: S310 (fixed address)
            return True
    except urllib.error.HTTPError as problem:
        if problem.code == 404:
            return False
        raise


def differences(old: str, new: str) -> list[str]:
    """What is not the same in two versions of the table, as lines of a diff. Nothing if they are the same."""
    return list(
        difflib.unified_diff(old.splitlines(), new.splitlines(), f"{OUT.name} here", "the Census now", n=0, lineterm="")
    )


def census_table() -> str:
    """The table, as the Census says it today. All three files are downloaded side by side."""
    addresses = [federal.METROS, federal.COUNTIES, gazetteer_address(YEAR)]
    with ThreadPoolExecutor(max_workers=len(addresses)) as workers:
        metros_file, counties_file, places_file = workers.map(download, addresses)
    metros, counties = (federal.people(file.decode("latin-1")) for file in (metros_file, counties_file))
    return table(metros, counties, gazetteer_rows(places_file))


def check() -> int:
    """Reads the sources again. Says what differs from data/cities.csv, and whether a newer Gazetteer is out."""
    wrong = differences(OUT.read_text(encoding="utf-8") if OUT.is_file() else "", census_table())
    if wrong:
        print("\n".join(wrong), "Out of date: run scripts/get_cities.py", sep="\n")
    later = newer_gazetteer(YEAR + 1)
    if later:
        print(
            f"The Gazetteer of {YEAR + 1} is out: {gazetteer_address(YEAR + 1)}. Change YEAR in scripts/get_cities.py"
        )
    if not wrong and not later:
        print(f"The {HOW_MANY} cities say what the Census says")
    return 1 if wrong or later else 0


def main(arguments: list[str]) -> int:
    if arguments not in ([], ["--check"]):
        print(f"I know only --check, not {' '.join(arguments)}")
        return 2
    if arguments:
        return check()
    OUT.write_text(census_table(), encoding="utf-8")
    print(f"{OUT.name}: {HOW_MANY} cities, from the estimates of {ESTIMATE} and the Gazetteer of {YEAR}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
