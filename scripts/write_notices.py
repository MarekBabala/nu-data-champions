"""Collect the licences of the open software that travels to visitors inside our site.

Version:          1.1.0 (2 edits)
Created by:       Marek Babala
Created:          2026-12-24 04:56 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 11:38 CST by Marek Babala (names the licences of Rust's own library too)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  the authors of these libraries let everybody use them, on one condition: their licence has to
          come along. Some forty of them are inside our two Rust programs alone, so nobody should have to
          copy that by hand. Tools that only help to build the site do not travel, and are not listed.
Inputs:   the Rust libraries as Cargo has downloaded them; three.js and the typeface from
          apps/web/node_modules. So run "bun install" and scripts/build-wasm.sh first.
Outputs:  apps/web/public/third-party-notices.txt, which the page links to. Run it again whenever a library
          comes, goes or changes. tests/test_write_notices.py notices a forgotten upgrade and a library
          that is gone. It cannot notice a new one.
Run:      uv run scripts/write_notices.py
"""

import json
import re
import subprocess
import tomllib
from pathlib import Path

from files import ROOT

NOTICES = ROOT / "apps/web/public/third-party-notices.txt"
APACHE = "Apache-2.0"
ON_THE_PAGE = ("three", "@fontsource-variable/archivo")
# One line of "cargo tree", for example: slab v0.4.12|MIT|https://github.com/tokio-rs/slab
CRATE = re.compile(r"^(\S+) v([^\s|]+)[^|]*\|([^|]*)\|(\S*)", re.M)
RULER = "=" * 80
INTRODUCTION = f"""{RULER}
The open software inside this site, and its licences
{RULER}

Written by scripts/write_notices.py. Do not edit by hand.

These libraries came to your browser together with the page. Their authors let everybody use them,
on the condition that these lines come along. Thank you!
"""


def cargo(*words: str) -> str:
    return subprocess.run(["cargo", *words], capture_output=True, text=True, check=True, cwd=ROOT).stdout


def texts_in(folder: Path) -> str:
    """The licence texts, as the authors ship them. Some ship none and only name the licence."""
    found = sorted(path for path in folder.iterdir() if re.match(r"licen[cs]e|copying|unlicense", path.name, re.I))
    return "\n\n".join(path.read_text(encoding="utf-8").strip() for path in found)


def line(name: str, version: str, licence: str, address: str) -> str:
    address = re.sub(r"^git\+|\.git$", "", address)
    return f"* {name} {version}, {licence}, {address}"


def rust_itself() -> str:
    """Parts of Rust's own library are compiled into both programs, and Cargo does not list it."""
    version = tomllib.loads((ROOT / "rust-toolchain.toml").read_text())["toolchain"]["channel"]
    address = f"https://github.com/rust-lang/rust/tree/{version}/library"
    return f"* Rust's standard library {version}, with dlmalloc inside it, MIT OR Apache-2.0, {address}"


def main() -> None:
    folders = {
        (package["name"], package["version"]): Path(package["manifest_path"]).parent
        for package in json.loads(cargo("metadata", "--format-version", "1"))["packages"]
    }
    # Everything that ends up in the browser: no tools for building, no macros, no tests.
    edges = ("--target", "wasm32-unknown-unknown", "--edges", "normal,no-proc-macro")
    tree = cargo("tree", "--workspace", *edges, "--prefix", "none", "--format", "{p}|{l}|{r}")
    under_apache: list[tuple[str, Path]] = []
    others: list[tuple[str, Path]] = []
    for name, version, licence, address in sorted(set(CRATE.findall(tree))):
        folder = folders[name, version]
        if ROOT in folder.parents:
            continue  # our own
        title = line(name, version, licence, address)
        # Where authors offer a choice we take Apache 2.0, because one copy of its text serves for all.
        (under_apache if APACHE in licence and " AND " not in licence else others).append((title, folder))
    for name in ON_THE_PAGE:
        folder = ROOT / "apps/web/node_modules" / name
        package = json.loads((folder / "package.json").read_text())
        others.append((line(name, package["version"], package["license"], package["repository"]["url"]), folder))

    parts = [INTRODUCTION]
    for title, folder in sorted(others):
        text = texts_in(folder)
        if not text:
            raise SystemExit(f"{title}: comes without the text of its licence. Look for it at the source")
        parts.append(f"{RULER}\n{title}\n\n{text}\n")
    parts.append(f"{RULER}\n" + "\n".join([*(title for title, _ in under_apache), rust_itself()]))
    parts += [note.read_text(encoding="utf-8").strip() for _, folder in under_apache for note in folder.glob("NOTICE*")]
    apache_only = (texts_in(folder) for title, folder in under_apache if f", {APACHE}," in title)
    parts.append(f"\nAll of these under the Apache License 2.0:\n\n{next(text for text in apache_only if text)}\n")
    NOTICES.write_text("\n".join(parts), encoding="utf-8")
    print(f"{NOTICES.relative_to(ROOT)}: {len(others) + len(under_apache) + 1} libraries")


if __name__ == "__main__":
    main()
