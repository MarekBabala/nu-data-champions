"""Is everything we use still the newest, free of known security holes, and installed here?

Version:          1.1.4 (5 edits)
Created by:       Marek Babala
Created:          2026-12-24 03:02 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-25 18:53 CST by Marek Babala (a release that names only its day waits until it is over)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  rule CODE-4 in AGENTS.md: the newest stable version of everything, pinned to the exact
          number. Nobody remembers to look at a dozen websites, so this script asks them all at once.
          It also asks whether any library, however deep inside another one, has a known security hole,
          and tells a newcomer which tools are missing on their own computer.
Inputs:   the files that pin our versions (.python-version, pyproject.toml, rust-toolchain.toml,
          Cargo.toml, crates/tumbler/Cargo.toml, apps/web/package.json) and the three lockfiles; the
          public registries of Python, Rust, crates.io, PyPI and npm; the public list of security holes
          at osv.dev; the tools installed on this computer.
Outputs:  one line for each tool and library: what we use, what is newest, what is installed. Then one
          line for each security hole that nobody here has looked at yet. Exit code 1 if there is one, if
          something newer has been out for at least a day, or if a tool here does not fit. Nothing is
          changed or installed.
Run:      uv run scripts/check_versions.py
"""

import json
import re
import subprocess
import sys
import tomllib
import urllib.request
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from files import ROOT

# Northwestern's advice: let others find a bad release first.
SETTLED = timedelta(days=1)
NUMBER = re.compile(r"\d+\.\d+\.\d+(\.\d+)?")  # Descriptions of types carry their date as a fourth number.
DAY = re.compile(r"\d{4}-\d\d-\d\d")
# Security holes that we have looked at and can live with, and why. A new one has to be looked at again.
ACCEPTED = {
    "Pillow: only its ImageMath, which we do not use; no repaired version is out yet": {"GHSA-rr9w-vmjp-9cg9"},
    "heapless: only parts that the physics engine does not use": {f"RUSTSEC-2026-{n:04}" for n in range(574, 583)},
    "css-what and domutils: they run only while the site is built, and only on our own files": {
        *("GHSA-2xp8-p559-r942", "GHSA-4x64-245j-54h4", "GHSA-9j36-46c5-8qff"),
        *("GHSA-42h4-gpjh-8xhf", "GHSA-5pwf-qwq7-cwxj", "GHSA-67qx-9g9r-35qr"),
        *("GHSA-f3vc-4w2g-4762", "GHSA-pvqx-4ghw-x6gp", "GHSA-qx47-vpjg-465w"),
    },
}


@dataclass
class Library:
    registry: str
    name: str
    version: str


@dataclass
class Part:
    name: str
    ours: str
    newest: Callable[[str], str]
    installed: tuple[str, ...] = ()  # the command that prints the installed version
    update: str = ""  # how to bring this computer up to date
    or_newer: bool = False  # ours is the oldest that will do, not the only one


def fetch(url: str, question: bytes | None = None) -> bytes:
    # A plain name, so that nobody learns which project is asking (rule SEC-3).
    request = urllib.request.Request(url, question, headers={"User-Agent": "version-check"})  # noqa: S310
    with urllib.request.urlopen(request, timeout=20) as answer:  # noqa: S310
        body: bytes = answer.read()
    return body


def fetch_json(url: str, question: Any = None) -> Any:
    return json.loads(fetch(url, json.dumps(question).encode() if question else None))


def order(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split("."))


def came_out(when: str) -> datetime:
    """The moment of a release. Rust names only the day. Then it may have been the last minute of it, in world time."""
    moment = datetime.fromisoformat(when)
    if DAY.fullmatch(when):
        moment = moment.replace(tzinfo=UTC) + timedelta(days=1)
    return moment.astimezone(UTC)


def newest_settled(released: dict[str, str], now: datetime | None = None) -> str:
    """The highest finished version that has been out for at least a day."""
    limit = (now or datetime.now(UTC)) - SETTLED
    ready = [version for version, when in released.items() if NUMBER.fullmatch(version) and came_out(when) <= limit]
    return max(ready, key=order)


def on_npm(name: str) -> str:
    package = fetch_json(f"https://registry.npmjs.org/{name}")
    # Old packages carry stray high numbers from years ago. "latest" is what the authors stand behind.
    top = order(package["dist-tags"]["latest"])
    real = [v for v in package["versions"] if NUMBER.fullmatch(v) and order(v) <= top]
    return newest_settled({v: package["time"][v] for v in real})


def on_pypi(name: str) -> str:
    files = fetch_json(f"https://pypi.org/pypi/{name}/json")["releases"]
    return newest_settled({v: f[0]["upload_time_iso_8601"] for v, f in files.items() if f and not f[0]["yanked"]})


def on_crates(name: str) -> str:
    versions = fetch_json(f"https://crates.io/api/v1/crates/{name}")["versions"]
    return newest_settled({v["num"]: v["created_at"] for v in versions if not v["yanked"]})


def rust(_: str) -> str:
    return newest_settled(
        rust_releases(fetch("https://raw.githubusercontent.com/rust-lang/rust/stable/RELEASES.md").decode())
    )


def rust_releases(notes: str) -> dict[str, str]:
    """Every version and its day, from the headings of the release notes, such as "Version 1.101.0 (2026-12-24)"."""
    return dict(re.findall(r"^Version (\d+\.\d+\.\d+) \((\d{4}-\d\d-\d\d)\)", notes, re.M))


def python(_: str) -> str:
    releases = fetch_json("https://www.python.org/api/v2/downloads/release/?pre_release=false&is_published=true")
    return newest_settled({r["name"].removeprefix("Python "): r["release_date"] for r in releases})


def exact(pin: str, sign: str = "") -> str:
    """The version in a pin. Each tool writes "exactly this one" with its own sign: Cargo =, Python ==, npm none."""
    version = pin.removeprefix(sign)
    if not pin.startswith(sign) or not NUMBER.fullmatch(version):
        raise SystemExit(f'the version "{pin}" should look like "{sign}1.2.3" (rule CODE-4)')
    return version


def parts() -> list[Part]:
    """Everything we pin, read from the files that pin it."""

    def toml(name: str) -> dict[str, Any]:
        return tomllib.loads((ROOT / name).read_text())

    def python_library(line: str) -> Part:
        name = re.split(r"[=<>~! ]", line)[0]
        return Part(name, exact(line.removeprefix(name), "=="), on_pypi)

    project, web = toml("pyproject.toml"), json.loads((ROOT / "apps/web/package.json").read_text())
    bindgen = exact(toml("Cargo.toml")["workspace"]["dependencies"]["wasm-bindgen"], "=")
    rapier = toml("crates/tumbler/Cargo.toml")["dependencies"]["rapier3d"]
    python_libraries = project["project"]["dependencies"] + project["dependency-groups"]["dev"]
    our_python = exact((ROOT / ".python-version").read_text().strip())
    our_uv = exact(project["tool"]["uv"]["required-version"], ">=")  # The one minimum; pyproject.toml says why.
    our_rust = exact(toml("rust-toolchain.toml")["toolchain"]["channel"])
    our_rapier = exact(rapier if isinstance(rapier, str) else rapier["version"], "=")
    get_bindgen = f"cargo install wasm-bindgen-cli --version {bindgen} --locked --force"
    return [
        Part("Python", our_python, python, (sys.executable, "--version"), "uv sync"),
        Part("uv", our_uv, on_pypi, ("uv", "--version"), "uv self update", or_newer=True),
        Part("Rust", our_rust, rust, ("rustc", "--version"), "rustup toolchain install"),
        Part("wasm-bindgen", bindgen, on_crates, ("wasm-bindgen", "--version"), get_bindgen),
        Part("rapier3d", our_rapier, on_crates),
        Part("bun", exact(web["packageManager"], "bun@"), on_npm, ("bun", "--version"), "bun upgrade"),
        *(python_library(line) for line in python_libraries),
        *(Part(name, exact(v), on_npm) for name, v in (web["dependencies"] | web["devDependencies"]).items()),
    ]


def libraries() -> list[Library]:
    """Every library we use, also those that only another library asked for, from the three lockfiles."""
    found = []
    for file, registry in (("uv.lock", "PyPI"), ("Cargo.lock", "crates.io")):
        for package in tomllib.loads((ROOT / file).read_text())["package"]:
            if "registry" in str(package.get("source")):  # otherwise it is our own
                found.append(Library(registry, package["name"], package["version"]))
    # Bun's lockfile is JSON with commas that JSON forbids. Its lines look like: "three": ["three@0.188.0", ...
    line = re.compile(r'^ +"[^"]+": \["(@?[^@"]+)@([^"]+)"', re.M)
    found += [Library("npm", *names) for names in line.findall((ROOT / "apps/web/bun.lock").read_text())]
    return found


def unseen_holes(used: list[Library], answers: list[dict[str, Any]]) -> list[str]:
    """The holes that are not in ACCEPTED. There is one answer for each library, in the same order."""
    accepted = set[str]().union(*ACCEPTED.values())
    return [
        f"{library.name} {library.version} has a known security hole: https://osv.dev/vulnerability/{hole['id']}"
        for library, answer in zip(used, answers, strict=True)
        for hole in answer.get("vulns", [])
        if hole["id"] not in accepted
    ]


def holes(used: list[Library]) -> list[str]:
    questions = [{"package": {"ecosystem": u.registry, "name": u.name}, "version": u.version} for u in used]
    answers = fetch_json("https://api.osv.dev/v1/querybatch", {"queries": questions})["results"]
    return unseen_holes(used, answers)


def here(part: Part) -> str:
    """The version installed on this computer, or an empty string."""
    try:
        said = subprocess.run(part.installed, capture_output=True, text=True, check=True, cwd=ROOT).stdout
    except OSError, subprocess.CalledProcessError:
        return ""
    found = NUMBER.search(said)
    return found[0] if found else ""


def main() -> int:
    everything, used = parts(), libraries()
    with ThreadPoolExecutor(8) as crew:
        asked = crew.submit(holes, used)
        newest = list(crew.map(lambda part: part.newest(part.name), everything))
        unseen = asked.result()
    print(f"{'':<29}{'we use':<11}{'newest':<11}on this computer")
    fine = True
    for part, new in zip(everything, newest, strict=True):
        notes = []
        if order(new) > order(part.ours):
            notes.append("newer version is out")
        mine = here(part) if part.installed else ""
        fits = mine == part.ours or (part.or_newer and mine and order(mine) > order(part.ours))
        if part.installed and not fits:
            notes.append(f"run: {part.update}" if mine else "not installed here; README.md says how")
        fine = fine and not notes
        print(f"{part.name:<29}{part.ours:<11}{new:<11}{mine:<11}{'; '.join(notes)}".rstrip())
    print("\n".join(unseen) or f"No new security hole is known in the {len(used)} libraries.")
    fine = fine and not unseen
    print("Everything is the newest there is." if fine else "Something above needs a look.")
    return 0 if fine else 1


if __name__ == "__main__":
    sys.exit(main())
