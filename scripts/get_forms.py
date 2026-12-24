"""Fetches the forms of the 18 universities, so that anybody can read our numbers again at their source.

Version:          1.0.1 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 11:12 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 12:03 CST by Marek Babala (a full disk leaves no half form behind)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  the forms belong to the universities, and their first page names people who work there. So they are not in
          this repository. Colby Witherup Wood gathered them in a public one, that of Northwestern IT Research
          Computing and Data Services. This script gets them there, always in the same state, so that a check today
          and a check next year read the same files.
Inputs:   one fixed commit of github.com/nuitrcs/GenAICoP. With --all, all 335 forms (177 MB). Without it, only what
          our checks need: the 18 forms for 2025-26, and the list that says where each one was found (24 MB).
Outputs:  the folder BigTen_CDS/, which Git leaves out. A file that is there already stays as it is. Exits with 1 if
          a file is not the one that belongs to that commit, whether it was there before or has just arrived.
Run:      uv run scripts/get_forms.py, or uv run scripts/get_forms.py --all
"""

import hashlib
import json
import sys
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import quote

from files import ROOT
from get_schools import download

SOURCE = "nuitrcs/GenAICoP"
COMMIT = "110740bfb6b2537848e6d8cdbca3d8c0290d6d23"  # of 8 December 2026
FOLDER = "BigTen_CDS/"
# What read_forms.py needs. The endings differ, because some schools publish a PDF and others an Excel file.
NEEDED = ("_CDS_2025-2026.", "/inventory_by_file.csv", "/README.md")


@dataclass(frozen=True)
class File:
    path: str
    mark: str  # the number that Git works out from the content of a file

    @property
    def address(self) -> str:
        return f"https://raw.githubusercontent.com/{SOURCE}/{COMMIT}/{quote(self.path)}"


def mark_of(content: bytes) -> str:
    """The same number as Git's, so a file can be compared with its commit without Git."""
    return hashlib.sha1(b"blob %d\0" % len(content) + content, usedforsecurity=False).hexdigest()


def wanted(listing: dict[str, Any], everything: bool) -> list[File]:
    """The files to fetch, out of GitHub's list of all files in the commit."""
    if listing["truncated"]:
        raise ValueError("GitHub sent only a part of its list of files")
    files = [File(entry["path"], entry["sha"]) for entry in listing["tree"] if entry["type"] == "blob"]
    found = [f for f in files if f.path.startswith(FOLDER) and (everything or any(part in f.path for part in NEEDED))]
    forms = sum("_CDS_" in f.path for f in found)
    if forms != (335 if everything else 18):
        raise ValueError(f"found {forms} forms in the list. That cannot be right")
    return found


def get(file: File, root: Path = ROOT, fetch: Callable[[str], bytes] = download) -> bool:
    """Puts one file in its place. True if it had to be fetched. Never writes over a file that is there."""
    place = root / file.path
    if place.exists():
        if mark_of(place.read_bytes()) != file.mark:
            raise ValueError(f"{file.path} is not the file of the source. Move it away, and run this again")
        return False
    content = fetch(file.address)
    if mark_of(content) != file.mark:
        raise ValueError(f"{file.path} arrived damaged, or is another file")
    place.parent.mkdir(parents=True, exist_ok=True)
    # Under another name first. If the disk is full or somebody stops us, no half form lies in the place of a whole one.
    part = place.with_name(f"{place.name}.part")
    part.write_bytes(content)
    part.replace(place)
    return True


def main(arguments: list[str]) -> int:
    if arguments not in ([], ["--all"]):
        print("Say nothing, or --all", file=sys.stderr)
        return 2
    listing = json.loads(download(f"https://api.github.com/repos/{SOURCE}/git/trees/{COMMIT}?recursive=1"))
    files = wanted(listing, everything=bool(arguments))
    with ThreadPoolExecutor(8) as hands:
        fetched = sum(hands.map(get, files))
    print(f"{FOLDER} has the {len(files)} files we need: {fetched} fetched, {len(files) - fetched} were here already")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
