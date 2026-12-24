"""Makes the list of the 18 schools: official name, town, and where on Earth each one is.

Version:          1.2.0 (2 edits)
Created by:       Marek Babala
Created:          2026-12-24 03:20 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 10:00 CST by Marek Babala (refuses downloads that are far too large)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  the map needs true positions from one official source, not numbers typed in by hand. The list of schools,
          the download and the way into the college survey are here for the other scripts too.
Inputs:   the directory of all US colleges (IPEDS "Institutional Characteristics", National Center for
          Education Statistics), downloaded on each run, about 1 MB.
Outputs:  data/schools.csv, one row per school. Exits with 1 if a school is missing from the directory.
Run:      uv run scripts/get_schools.py
"""

import csv
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

YEAR = 2025
DIRECTORY = f"HD{YEAR}"
OUT = Path(__file__).resolve().parent.parent / "data" / "schools.csv"

# Our short name: the number the US government knows the school by (UNITID).
SCHOOLS = {
    "Illinois": 145637, "Indiana": 151351, "Iowa": 153658, "Maryland": 163286, "Michigan": 170976,
    "Michigan State": 171100, "Minnesota": 174066, "Nebraska": 181464, "Northwestern": 147767,
    "Ohio State": 204796, "Oregon": 209551, "Penn State": 214777, "Purdue": 243780, "Rutgers": 186380,
    "UCLA": 110662, "USC": 123961, "Washington": 236948, "Wisconsin": 240444,
}  # fmt: skip
CONTROL = {"1": "public", "2": "private"}
LARGEST = 100_000_000  # bytes. The files we need have at most a few million; anything far larger is not one of them.


def ipeds_address(table: str) -> str:
    """Where the government keeps a table of its college survey, such as HD2025, the directory of 2025."""
    return f"https://nces.ed.gov/ipeds/complete-data-files/{table}.zip"


def download(address: str) -> bytes:
    """A file from the internet. The script introduces itself by its job, never by a name (rule SEC-3)."""
    question = urllib.request.Request(address, headers={"User-Agent": "table-reader"})  # noqa: S310 (fixed addresses)
    with urllib.request.urlopen(question, timeout=60) as answer:  # noqa: S310
        content: bytes = answer.read(LARGEST + 1)
    if len(content) > LARGEST:
        raise ValueError(f"{address} sends more than {LARGEST:,} bytes. That cannot be the right file")
    return content


def ipeds_rows(archive: bytes, table: str) -> list[dict[str, str]]:
    """The rows of a table, out of the archive it comes in."""
    with zipfile.ZipFile(io.BytesIO(archive)) as files:
        packed = next(file for file in files.infolist() if file.filename.lower() == f"{table.lower()}.csv")
        if packed.file_size > LARGEST:
            raise ValueError(f"{packed.filename} would unpack to {packed.file_size:,} bytes. That cannot be right")
        text = files.read(packed).decode("utf-8-sig", errors="replace")
    return list(csv.DictReader(io.StringIO(text)))


def main() -> int:
    address = ipeds_address(DIRECTORY)
    directory = {int(row["UNITID"]): row for row in ipeds_rows(download(address), DIRECTORY)}
    missing = [school for school, unitid in SCHOOLS.items() if unitid not in directory]
    if missing:
        raise ValueError(f"not in the {YEAR} directory: {', '.join(missing)}")
    with OUT.open("w", newline="", encoding="utf-8") as file:
        table = csv.writer(file, lineterminator="\n")
        table.writerow(["school", "unitid", "official_name", "town", "state", "control", "lat", "lon", "source", "url"])
        for school, unitid in SCHOOLS.items():
            row = directory[unitid]
            table.writerow(
                [
                    school, unitid, row["INSTNM"], row["CITY"], row["STABBR"], CONTROL[row["CONTROL"]],
                    f"{float(row['LATITUDE']):.4f}", f"{float(row['LONGITUD']):.4f}", f"IPEDS {DIRECTORY}", address,
                ]
            )  # fmt: skip
    print(f"{OUT.name}: {len(SCHOOLS)} schools from the {YEAR} directory")
    return 0


if __name__ == "__main__":
    sys.exit(main())
