"""Tests that the licences we hand out belong to the libraries we use.

Version:          1.1.0 (2 edits)
Created by:       Marek Babala
Created:          2026-12-24 04:56 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 11:38 CST by Marek Babala (Rust's own library is in the list)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  after an upgrade it is easy to forget scripts/write_notices.py, and nobody would see it. A new
          library goes unnoticed here: which ones travel to visitors only Rust can say, and these tests
          run without it.
Inputs:   apps/web/public/third-party-notices.txt and the lockfiles.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
from check_versions import libraries  # noqa: E402
from write_notices import NOTICES, line, rust_itself  # noqa: E402


class WriteNotices(unittest.TestCase):
    def test_every_listed_library_has_the_version_we_use(self) -> None:
        listed = set(re.findall(r"^\* (\S+) (\d\S*), ", NOTICES.read_text(encoding="utf-8"), re.M))
        used = {(library.name, library.version) for library in libraries()}
        self.assertEqual(listed - used, set(), "run scripts/write_notices.py again")
        self.assertLessEqual({"three", "@fontsource-variable/archivo", "rapier3d"}, {name for name, _ in listed})

    def test_rust_itself_is_listed_in_the_version_we_use(self) -> None:
        self.assertIn(f"\n{rust_itself()}\n", NOTICES.read_text(encoding="utf-8"))

    def test_an_address_is_one_that_a_browser_can_open(self) -> None:
        self.assertEqual(
            line("three", "0.188.0", "MIT", "git+https://github.com/mrdoob/three.js.git"),
            "* three 0.188.0, MIT, https://github.com/mrdoob/three.js",
        )


if __name__ == "__main__":
    unittest.main()
