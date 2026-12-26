"""Keep every file purposeful: in the right place, with a true header at the top.

Version:          1.9.1 (16 edits)
Created by:       Marek Babala
Created:          2026-12-24 02:46 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-26 02:37 CST by Marek Babala (a line of the HOMES list was two letters too long)
Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh

Purpose:  rules FILE-1, FILE-2, HDR-1 and HDR-2 in AGENTS.md. Every code file says why it exists, how
          many edits it has had, who made it, who edited it last, which AI agent helped, and what goes
          in and comes out. Every file has a name of the right kind, in a folder with a stated job.
          Counting and checking by hand goes wrong, so this script does both.
Inputs:   the files that Git lists; the last commit, to see what changed since; the HOMES list
          below; for "edit" also the environment variable CLAUDE_EFFORT.
Outputs:  check prints one line per problem and exits 1 if there are any; edit rewrites the version
          and "last edited" lines of one file; table writes docs/FILES.md, all files on one page.
          For other scripts: ROOT, and write_document() for a document that a script builds.
Run:      uv run scripts/files.py
          uv run scripts/files.py edit FILE --raise patch --why "what changed" --with "MODEL (LLM version ID)"
          uv run scripts/files.py table
"""

import argparse
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
OWNER = "Marek Babala"
CODE = {".py", ".rs", ".js", ".mjs", ".jsx", ".ts", ".tsx", ".astro", ".html", ".css", ".sh", ".yml"}
# These came from somewhere else and keep their names and their form.
AS_THEY_CAME = (".claude/skills/",)
TABLE = "docs/FILES.md"

# Where everything lives, and why. A name that ends in "/" is a folder. The first match counts, so a
# file that fits nowhere has no home, and the check says so: give it one here, or move it.
HOMES = {
    "README.md": "Start here: what this is, how to run it, how we work.",
    "AGENTS.md": "The one file that tells every AI agent how to work here.",
    "LICENSE": "What anybody may do with this project: nearly everything (MIT).",
    ".github/workflows/": "What GitHub does by itself: check every change, and put the page online.",
    "data/readings/": "What was read at the source, each number at least twice and in different ways. "
    "The scripts build_*.py compare the readings and make the tables for the site.",
    "data/": "The checked tables that the site reads, and where each number came from.",
    "scripts/": "Everything we do, as code: gather, build, check. Nothing is done by hand.",
    "tests/": "Tests for the scripts. The Rust tests sit inside the Rust files, as Rust expects.",
    "crates/referee/": "Rust. Decides every winner from the data, and nothing else does.",
    "crates/tumbler/": "Rust. Makes things fall over. Never sees a school or a number.",
    "apps/web/public/": "Pictures, 3D pieces and licence texts that the browser loads as they are.",
    "apps/web/src/pages/": "One file for each page of the site.",
    "apps/web/src/engines/": "The two doors from the page to the Rust programs.",
    "apps/web/src/stage/": "The picture: cameras, light, the globe and the signs on it, the shelf and its towers.",
    "apps/web/src/crowds/": "The 18 crowds on their map: who says no to whom, who finishes, and the way down.",
    "apps/web/src/desks/": "What counts here: 18 mixing desks, one for each university, and their words.",
    "apps/web/src/styles/": "How the page looks.",
    "apps/web/src/": "What the page does: faders, scores and the match itself.",
    "apps/web/tools/": "Programs that prepare something for the page and are run by hand, not by the build.",
    "apps/web/tests/": "Tests for the page: its words, its numbers, its towers, and a visit with a real browser.",
    "apps/web/": "The site's own settings: its packages, their exact versions, its build.",
    "docs/": "Why things are the way they are: the data, the engine, the standards.",
    ".claude/skills/": "Northwestern's own coding standards, as a skill an agent can load.",
    ".gitignore": "What Git leaves out: built files, installed packages, the universities' forms, private notes.",
    "Cargo.toml": "The Rust half: which programs, which libraries.",
    "Cargo.lock": "The exact version of every Rust library, so every build is the same.",
    "rust-toolchain.toml": "The exact version of Rust itself. Rust reads it without being asked.",
    "pyproject.toml": "The Python half: version, libraries, and the code style we chose.",
    ".python-version": "The exact version of Python. uv reads it without being asked.",
    "uv.lock": "The exact version of every Python library.",
}

# How a file is named, by its ending (rule FILE-2). Endings that are not here belong to files whose names their
# tools prescribe, such as Cargo.toml.
SNAKE, KEBAB, UPPER = r"[a-z0-9_]+", r"[a-z0-9]+([.-][a-z0-9]+)*", r"[A-Z0-9]+(-[A-Z0-9]+)*"
NAMES = {
    SNAKE: ("snake_case", {".py", ".rs"}),
    KEBAB: ("kebab-case", CODE - {".py", ".rs"} | {".avif", ".csv", ".glb", ".json", ".txt"}),
    UPPER: ("UPPER-CASE", {".md"}),
}

FIELDS = (
    "Version", "Created by", "Created", "Created with", "Last edited", "Last edited with",
    "Purpose", "Inputs", "Outputs", "Run",
)  # fmt: skip
# A header line in any language: comment marks, the field's name, a colon, the value.
LINE = re.compile(
    r"^(?P<lead>[\s/*#!-]*)(?P<name>"
    + "|".join(sorted(FIELDS, key=len, reverse=True))
    + r"):(?P<gap>\s+)(?P<value>.*)$"
)
COMMENT_MARK = re.compile(r"^\s*(//!|//|\*|#)?\s*")
HEADER_ENDS = ("*/", "-->", '"""')
LONGEST_HEADER = 60  # lines
WIDTH = 120  # letters in a line, like the rest of our Python

VERSION = re.compile(r"^(\d+)\.(\d+)\.(\d+) \((\d+) edits?\)$")
STAMP = re.compile(r"^(\d{4}-\d\d-\d\d \d\d:\d\d) C[SD]T$")
STAMP_BY = re.compile(r"^(\d{4}-\d\d-\d\d \d\d:\d\d) C[SD]T by ([^()]+) \((.+)\)$")
HELPER = re.compile(
    r"^(no LLM|not recorded|.+ \(LLM version [^)]+\), thinking effort (low|medium|high|xhigh|max|not reported))$"
)


def read_header(text: str) -> dict[str, str]:
    """The header's fields. A field may run on over several lines; an empty comment line ends it."""
    found: dict[str, str] = {}
    current = ""
    for line in text.splitlines()[:LONGEST_HEADER]:
        match = LINE.match(line)
        if match and match["name"] not in found:
            current = match["name"]
            found[current] = match["value"].strip()
            continue
        words = COMMENT_MARK.sub("", line).strip()
        if not words or any(end in line for end in HEADER_ENDS):
            current = ""
        elif current:
            found[current] += " " + words
    return found


def version_of(header: dict[str, str]) -> tuple[int, int, int, int] | None:
    match = VERSION.match(header.get("Version", ""))
    return (int(match[1]), int(match[2]), int(match[3]), int(match[4])) if match else None


def problems_in(text: str, committed: str | None = None, now: str | None = None) -> list[str]:
    """What is wrong with this file's header. `committed` is the file as it was at the last commit."""
    header = read_header(text)
    missing = [name for name in FIELDS if not header.get(name)]
    if len(missing) == len(FIELDS):
        return ["has no header"]
    problems = [f'has no "{name}" line' for name in missing]

    version = version_of(header)
    if "Version" in header and version is None:
        problems.append(f'version "{header["Version"]}" should look like "1.2.0 (3 edits)"')
    if version:
        major, minor, patch, edits = version
        fewest = major - 1 + minor + patch
        if edits < fewest or (edits > 0) != ((major, minor, patch) != (1, 0, 0)):
            problems.append(f"version {major}.{minor}.{patch} does not fit {edits} edits")

    created, edited = STAMP.match(header.get("Created", "")), STAMP_BY.match(header.get("Last edited", ""))
    if header.get("Created") and not created:
        problems.append('"Created" should look like "2026-12-24 09:30 CST"')
    if header.get("Last edited") and not edited:
        problems.append('"Last edited" should look like "2026-12-24 09:30 CST by Full Name (what changed)"')
    if created and edited and edited[1] < created[1]:
        problems.append("was last edited before it was created")
    if any(stamp and stamp[1] > (now or clock())[:16] for stamp in (created, edited)):
        problems.append("carries a time that has not happened yet; take it from the clock")
    for name in ("Created with", "Last edited with"):
        if header.get(name) and not HELPER.match(header[name]):
            problems.append(f'"{name}" should be "no LLM" or "Model (LLM version id), thinking effort level"')

    if committed is not None and committed != text and version:
        before = version_of(read_header(committed))
        if before and version[3] <= before[3]:
            problems.append(
                f"changed since the last commit, but still says {before[3]} edits: run scripts/files.py edit"
            )
    return problems


def raise_version(text: str, part: str, why: str, helper: str, person: str, now: str) -> str:
    """The same file with one more edit in its header."""
    version = version_of(read_header(text))
    if version is None:
        raise ValueError("this file has no readable version line; add a header first (HDR-1)")
    major, minor, patch, edits = version
    if part == "major":
        major, minor, patch = major + 1, 0, 0
    elif part == "minor":
        minor, patch = minor + 1, 0
    else:
        patch += 1
    edits += 1
    new = {
        "Version": f"{major}.{minor}.{patch} ({edits} edit{'' if edits == 1 else 's'})",
        "Last edited": f"{now} by {person} ({why})",
        "Last edited with": helper,
    }
    lines = text.splitlines(keepends=True)
    for i, line in enumerate(lines[:LONGEST_HEADER]):
        match = LINE.match(line.rstrip("\n"))
        if match and match["name"] in new:
            lines[i] = f"{match['lead']}{match['name']}:{match['gap']}{new.pop(match['name'])}\n"
            too_long = len(lines[i].rstrip("\n")) - WIDTH
            if too_long > 0:
                raise ValueError(f"does not fit into one line of {WIDTH} letters. Say it in {too_long} fewer: {why}")
    if new:
        raise ValueError(f"no line to update for: {', '.join(new)}")
    return "".join(lines)


def git(*words: str) -> str | None:
    run = subprocess.run(["git", "-C", str(ROOT), *words], capture_output=True, text=True, check=False)
    return run.stdout if run.returncode == 0 else None


def all_files() -> list[str]:
    """Every file, tracked or new. Git leaves out what .gitignore names, such as built files."""
    listed = git("ls-files", "-z", "--cached", "--others", "--exclude-standard") or ""
    return sorted(name for name in set(listed.split("\0")) if name and (ROOT / name).is_file())


def code_files() -> list[str]:
    return [name for name in all_files() if Path(name).suffix in CODE and not name.startswith(AS_THEY_CAME)]


def home_of(name: str) -> str | None:
    """The line of HOMES that this file belongs to."""
    return next((home for home in HOMES if name == home or (home.endswith("/") and name.startswith(home))), None)


def misnamed(name: str) -> str | None:
    """What this file's name should look like, if it does not."""
    path = Path(name)
    for pattern, (style, endings) in NAMES.items():
        if path.suffix in endings and not name.startswith(AS_THEY_CAME) and not re.fullmatch(pattern, path.stem):
            return style
    return None


def clock() -> str:
    return datetime.now(ZoneInfo("America/Chicago")).strftime("%Y-%m-%d %H:%M %Z")


def document_body(name: str) -> str | None:
    """What stands below the title and the stamps of a document that a script builds. None if it does not exist."""
    path = ROOT / name
    return path.read_text(encoding="utf-8").split("\n\n", 2)[-1] if path.is_file() else None


def write_document(name: str, title: str, script: str, body: str) -> str:
    """Writes a document that a script builds, with its title and stamps. Leaves it alone if nothing in it changed."""
    if document_body(name) == body:
        return "is up to date"
    path, now = ROOT / name, clock()
    created = re.search(r"\*\*Document Created:\*\* (.+)", path.read_text(encoding="utf-8")) if path.is_file() else None
    path.write_text(
        f"# {title}\n\n"
        f"> **Document Created:** {created[1] if created else now}\n>\n"
        f"> **Document Edited:** {now} (built by {script}; do not edit by hand)\n\n" + body,
        encoding="utf-8",
    )
    return "written"


def table_body() -> str:
    """The layout, then every code file, folder by folder."""
    folders: dict[str, list[str]] = {}
    for name in code_files():
        folders.setdefault(str(Path(name).parent), []).append(name)

    def cell(words: str) -> str:
        return words.replace("|", "\\|").replace("<", "&lt;")

    def helper(words: str) -> str:
        return re.sub(r" \(LLM version.*", "", words)

    used = {home_of(name) for name in all_files()}
    out = [
        "This page is built from the code. The layout comes from the HOMES list in",
        "[scripts/files.py](../scripts/files.py), and each file's row comes from the header inside that file.",
        "To change a line here, change it there and run `uv run scripts/files.py table`. The part",
        "[Files and headers](../AGENTS.md#files-and-headers) of AGENTS.md says what each line of a header means.",
        "\n## Where everything lives\n",
        "| Place | Why it exists |",
        "|---|---|",
    ]
    out += [f"| [{home}](../{home}) | {why} |" for home, why in HOMES.items() if home in used]
    for folder, names in folders.items():
        out += [f"\n## {folder}\n", "| File | Why it exists | Goes in | Comes out | Version | Created | Last edited |"]
        out.append("|---|---|---|---|---|---|---|")
        for name in names:
            found = read_header((ROOT / name).read_text(encoding="utf-8"))
            h = {field: cell(found.get(field, "(missing)")) for field in FIELDS}
            out.append(
                f"| [{Path(name).name}](../{name}) | {h['Purpose']} | {h['Inputs']} | {h['Outputs']} "
                f"| {h['Version']} | {h['Created']} by {h['Created by']} with {helper(h['Created with'])} "
                f"| {h['Last edited']} with {helper(h['Last edited with'])} |"
            )
    out += ["\n## Documents\n", "| Document | It begins | Created | Last edited |", "|---|---|---|---|"]
    for name in all_files():
        if name.endswith(".md") and name != TABLE:
            title, begins, created, edited = read_document((ROOT / name).read_text(encoding="utf-8"))
            if created:
                out.append(f"| [{cell(title)}](../{name}) | {cell(begins)} | {created} | {cell(edited)} |")
    return "\n".join(out) + "\n"


def read_document(text: str) -> tuple[str, str, str, str]:
    """A document's title, its first sentence, and its two time stamps (empty if it has none)."""
    title = re.search(r"^# (.+)$", text, re.M)
    stamps = dict(re.findall(r"^> \*\*Document (Created|Edited):\*\* (.+)$", text, re.M))
    body = re.search(r"^(?![#>|\s`-])(.+)$", text, re.M)
    words = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", body[1] if body else "").replace("**", "")
    first = re.match(r".*?[.?!](?=\s|$)", words)
    return title[1] if title else "", first[0] if first else words, stamps.get("Created", ""), stamps.get("Edited", "")


def write_table() -> str:
    """Writes docs/FILES.md, and leaves it alone if nothing in it changed."""
    return write_document(TABLE, "Where everything lives, and why it exists", "scripts/files.py", table_body())


def check() -> int:
    problems = [
        f"{name}: has no home in the HOMES list of scripts/files.py" for name in all_files() if not home_of(name)
    ]
    problems += [f"{name}: should be named in {misnamed(name)} (rule FILE-2)" for name in all_files() if misnamed(name)]
    uncounted = 0
    for name in code_files():
        text, committed = (ROOT / name).read_text(encoding="utf-8"), git("show", f"HEAD:{name}")
        uncounted += committed is None
        problems += [f"{name}: {problem}" for problem in problems_in(text, committed)]
    if document_body(TABLE) != table_body():
        problems.append(f"{TABLE}: out of date, run uv run scripts/files.py table")
    for problem in problems:
        print(problem, file=sys.stderr)
    if not problems:
        print(f"files-ok ({len(all_files())} files in place, {len(code_files())} headers)")
        if uncounted:
            print(f"SKIPPED: {uncounted} files are not in any commit yet, so nobody compared their edit counts")
    return 1 if problems else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    jobs = parser.add_subparsers(dest="job")
    jobs.add_parser("check", help="look at every header (the default)")
    jobs.add_parser("table", help=f"write {TABLE}")
    edit = jobs.add_parser("edit", help="count one more edit to a file")
    edit.add_argument("file")
    edit.add_argument("--raise", dest="part", choices=("patch", "minor", "major"), required=True)
    edit.add_argument("--why", required=True, help="what changed, in a few words")
    edit.add_argument("--with", dest="helper", required=True, help='"Model (LLM version id)", or "no LLM"')
    edit.add_argument("--by", default=OWNER, help=f"who directed the work (default {OWNER})")
    args = parser.parse_args()

    if args.job == "table":
        print(f"{TABLE} {write_table()}")
        return 0
    if args.job != "edit":
        return check()

    helper = args.helper
    if helper != "no LLM" and "thinking effort" not in helper:
        helper += f", thinking effort {os.environ.get('CLAUDE_EFFORT') or 'not reported'}"
    path = Path(args.file).resolve()
    try:
        text = raise_version(path.read_text(encoding="utf-8"), args.part, args.why, helper, args.by, clock())
    except (OSError, ValueError) as problem:
        print(f"{args.file}: {problem}", file=sys.stderr)
        return 1
    wrong = problems_in(text)
    if wrong:
        print(f"{args.file}: {'; '.join(wrong)}", file=sys.stderr)
        return 1
    path.write_text(text, encoding="utf-8")
    write_table()
    print(f"{args.file}: {read_header(text)['Version']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
