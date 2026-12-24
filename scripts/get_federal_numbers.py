"""Gets what the forms cannot tell us from the US government: home states, prices, city sizes, winter sun.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 08:22 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 10:00 CST by Marek Babala (counts first-years whose home state is unknown)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  four of our ten questions need one answer for the same year from all 18 schools, and the schools' own forms
          do not give it. In the same form one school prints this year's price, the next one last year's or next
          year's, and Northwestern leaves the question about home states empty. The government asks all of them the
          same thing about the same year. The size of a city and the winter sun stand in no form at all.
Inputs:   three tables of the government's college survey (IPEDS, National Center for Education Statistics), two of the
          US Census Bureau, and 36 answers of NASA's weather service POWER. All downloaded on each run, about 5 MB.
          The positions of the schools: data/schools.csv.
Outputs:  data/readings/federal-numbers.csv, one row for each number: school, item, value, source, place, url. City
          sizes and winter sun are worked out twice in two ways, and both results are there. Stops if a download
          fails, a school is missing, a school did not answer, or NASA has changed the years it averages.
Run:      uv run scripts/get_federal_numbers.py
"""

import csv
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor

from files import ROOT
from get_schools import DIRECTORY, SCHOOLS, download, ipeds_address, ipeds_rows

OUT = ROOT / "data" / "readings" / "federal-numbers.csv"

HOMES_TABLE = "EF2024C"  # first-year students of fall 2024, by the state they came from
PRICES_TABLE = "COST1_2024"  # prices of the school year 2024-25
# The columns with this price: for students from another state, and food and housing on campus.
PRICES = {"tuition": "CHG3AT3", "fees": "CHG3AF3", "food-and-housing": "CHG5AY3"}

SURVEY = (DIRECTORY, HOMES_TABLE, PRICES_TABLE)

CENSUS = "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/"
METROS = CENSUS + "metro/totals/cbsa-est2025-alldata.csv"
COUNTIES = CENSUS + "counties/totals/co-est2025-alldata.csv"
PEOPLE = "POPESTIMATE2025"  # on 1 July 2025

SUN = "ALLSKY_SFC_SW_DWN"  # sunlight that reaches level ground, with clouds as they were, in kWh per square metre a day
YEARS = range(2001, 2026)
POWER = "https://power.larc.nasa.gov/api/temporal/"
QUESTION = f"point?parameters={SUN}&community=RE&format=JSON"

type Row = dict[str, str]
type Reading = tuple[str, str, str, str, str]  # item, value, source, place, address


def people(text: str) -> list[Row]:
    return list(csv.DictReader(io.StringIO(text)))


def home_states(rows: list[Row], state: str) -> list[Reading]:
    """First-year students of fall 2024: all, those from the school's own state, from abroad, and from nobody knows."""
    lines = {"all": "99", "from-this-state": str(int(state)), "from-abroad": "90"}
    unknown = {"home-unknown": "57", "home-not-reported": "98"}
    found: list[Reading] = []
    for item, line in (lines | unknown).items():
        row = next((row for row in rows if row["LINE"] == line), None)
        if not row and item not in unknown:
            raise ValueError(f"no line {line}")
        value = count(row, "EFRES01") if row else "0"  # The table leaves out a line that would hold a zero.
        place = f"line {line}; column EFRES01" if row else f"no line {line}; so there are none"
        found.append((f"first-years.{item}", value, f"IPEDS {HOMES_TABLE}", place, ipeds_address(HOMES_TABLE)))
    return found


def prices(row: Row) -> list[Reading]:
    """What a first-year student from another state pays in 2024-25."""
    source, address = f"IPEDS {PRICES_TABLE}", ipeds_address(PRICES_TABLE)
    return [
        (f"price.{item}", count(row, column), source, f"column {column}", address) for item, column in PRICES.items()
    ]


def count(row: Row, column: str) -> str:
    """A number of the college survey. The letter beside it says how it came about: R means reported by the school."""
    if row[f"X{column}"].strip() != "R":
        raise ValueError(f"{column} was not reported by the school, but marked {row[f'X{column}']}")
    return str(int(row[column]))


def metro(code: str, metros: list[Row], counties: list[Row]) -> list[Reading]:
    """How many people live in the metro area: as printed, and once more county by county from another table."""
    area = [row for row in metros if row["CBSA"] == code and not row["MDIV"]]
    whole = next(row for row in area if row["LSAD"] == "Metropolitan Statistical Area")
    parts = {row["STCOU"] for row in metros if row["CBSA"] == code and row["LSAD"] == "County or equivalent"}
    by_county = [int(row[PEOPLE]) for row in counties if row["STATE"] + row["COUNTY"] in parts]
    if len(by_county) != len(parts):
        raise ValueError(f"{whole['NAME']} has {len(parts)} counties, but the county table knows {len(by_county)}")
    source, name = "US Census Bureau population estimates", whole["NAME"].replace(",", "")
    return [
        ("metro.people", whole[PEOPLE], source, f"metro area {name}", METROS),
        ("metro.people-by-county", str(sum(by_county)), source, f"sum of {len(parts)} counties", COUNTIES),
    ]


def sun_addresses(lat: float, lon: float) -> tuple[str, str]:
    """NASA's own long average for this place, and the single months it is made of."""
    here = f"{QUESTION}&latitude={lat:.2f}&longitude={lon:.2f}"
    return f"{POWER}climatology/{here}", f"{POWER}monthly/{here}&start={YEARS[0]}&end={YEARS[-1]}"


def winter_sun(average: bytes, months: bytes, addresses: tuple[str, str]) -> list[Reading]:
    """Sunlight on a day in December, January or February: NASA's average, and ours from the single months."""
    answer = json.loads(average)
    period = f"January {YEARS[0]} - December {YEARS[-1]}"
    if period not in answer["header"]["range"]:
        raise ValueError(f"NASA now averages other years than {period}: {answer['header']['range']}")
    long = answer["properties"]["parameter"][SUN]
    single = json.loads(months)["properties"]["parameter"][SUN]
    printed = [long[month] for month in ("DEC", "JAN", "FEB")]
    counted = [single[f"{year}{month}"] for year in YEARS for month in ("12", "01", "02")]
    if min(printed + counted) <= 0:  # NASA writes -999 where it knows nothing.
        raise ValueError("NASA has no number for one of the months")
    lon, lat, *_ = answer["geometry"]["coordinates"]
    place = f"{SUN} at {lat} N {-lon} W; mean of December January and February"
    source = f"NASA POWER climatology {answer['header']['api']['version']}"
    return [
        ("sun.winter", mean(printed), source, f"{place}; {YEARS[0]} to {YEARS[-1]}", addresses[0]),
        ("sun.winter-by-month", mean(counted), "NASA POWER monthly", f"{place}; {len(counted)} months", addresses[1]),
    ]


def mean(values: list[float]) -> str:
    return f"{sum(values) / len(values):.3f}"


def table_lines(school: str, found: list[Reading]) -> list[str]:
    for reading in found:
        if any("," in cell for cell in reading):
            raise ValueError(f"{school}: a comma would start a new cell: {reading}")
    return [",".join((school, *reading)) for reading in found]


def main() -> int:
    with (ROOT / "data" / "schools.csv").open(encoding="utf-8") as file:
        places = {row["school"]: (float(row["lat"]), float(row["lon"])) for row in csv.DictReader(file)}
    sun = {school: sun_addresses(*places[school]) for school in SCHOOLS}
    tables = [*map(ipeds_address, SURVEY), METROS, COUNTIES]
    addresses = tables + [address for pair in sun.values() for address in pair]
    with ThreadPoolExecutor(max_workers=5) as workers:  # NASA asks for no more than five questions at a time.
        files = dict(zip(addresses, workers.map(download, addresses), strict=True))

    survey = {table: ipeds_rows(files[ipeds_address(table)], table) for table in SURVEY}

    def answers(table: str, unitid: int) -> list[Row]:
        return [row for row in survey[table] if int(row["UNITID"]) == unitid]

    metros, counties = (people(files[address].decode("latin-1")) for address in (METROS, COUNTIES))
    lines = ["school,item,value,source,place,url"]
    for school, unitid in SCHOOLS.items():
        try:
            (directory,), homes, (price,) = (answers(table, unitid) for table in SURVEY)
            found = home_states(homes, directory["FIPS"]) + prices(price) + metro(directory["CBSA"], metros, counties)
            found += winter_sun(files[sun[school][0]], files[sun[school][1]], sun[school])
        except (ValueError, KeyError, StopIteration) as problem:
            raise ValueError(f"{school}: {problem or 'a row is missing'}") from problem
        lines += table_lines(school, found)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{OUT.name}: {len(lines) - 1} numbers for {len(SCHOOLS)} schools")
    return 0


if __name__ == "__main__":
    sys.exit(main())
