"""Tests for scripts/files.py: headers are read, checked and counted correctly, and files have a home.

Version:          1.5.1 (6 edits)
Created by:       Marek Babala
Created:          2026-12-24 02:48 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 11:38 CST by Marek Babala (the home of the workflow, and files that came as they are)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  a wrong edit count is worse than none, so every promise that scripts/files.py makes is
          tried here, including the mistakes it has to catch.
Inputs:   made-up files in five comment styles, held in this file.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      python3 -m unittest discover -s tests
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import files  # noqa: E402

OPUS = "Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max"
FIELDS = f"""Version: 1.0.0 (0 edits)
Created by: Marek Babala
Created: 2020-12-24 09:30 CST
Created with: {OPUS}
Last edited: 2020-12-24 09:30 CST by Marek Babala (first version)
Last edited with: {OPUS}

Purpose: shows how a header
looks when it runs on.

Inputs: nothing.

Outputs: nothing.

Run: nothing to run."""


def wrapped(before: str, mark: str, after: str) -> str:
    lines = [f"{mark} {line}".rstrip() for line in FIELDS.splitlines()]
    return "\n".join([*before.splitlines(), *lines, *after.splitlines(), "the code itself"]) + "\n"


STYLES = {
    "Rust": wrapped("//! One line.\n//!", "//!", ""),
    "JavaScript and CSS": wrapped("/**\n * One line.\n *", " *", " */"),
    "shell": wrapped("#!/usr/bin/env bash\n# One line.\n#", "#", ""),
    "Python": wrapped('"""One line.\n', "", '"""'),
    "HTML": wrapped("<!--\nOne line.\n", "", "-->"),
}


class Files(unittest.TestCase):
    def test_every_comment_style_is_read_the_same_way(self) -> None:
        for language, text in STYLES.items():
            with self.subTest(language):
                header = files.read_header(text)
                self.assertEqual(set(header), set(files.FIELDS))
                self.assertEqual(header["Purpose"], "shows how a header looks when it runs on.")
                self.assertEqual(files.problems_in(text), [])

    def test_an_edit_raises_the_right_number_and_keeps_the_rest(self) -> None:
        for language, text in STYLES.items():
            with self.subTest(language):
                fixed = files.raise_version(text, "patch", "fixed a typo", "no LLM", "Ada L", "2020-12-25 08:00 CST")
                self.assertEqual(files.read_header(fixed)["Version"], "1.0.1 (1 edit)")
                self.assertEqual(
                    files.read_header(fixed)["Last edited"], "2020-12-25 08:00 CST by Ada L (fixed a typo)"
                )
                self.assertEqual(files.read_header(fixed)["Created"], "2020-12-24 09:30 CST")
                grown = files.raise_version(fixed, "minor", "added a thing", OPUS, "Ada L", "2020-12-26 08:00 CST")
                self.assertEqual(files.read_header(grown)["Version"], "1.1.0 (2 edits)")
                redone = files.raise_version(grown, "major", "new inputs", OPUS, "Ada L", "2020-12-27 08:00 CST")
                self.assertEqual(files.read_header(redone)["Version"], "2.0.0 (3 edits)")
                self.assertEqual(files.problems_in(redone), [])
                self.assertTrue(redone.endswith("the code itself\n"))

    def test_a_reason_has_to_fit_into_its_line(self) -> None:
        for language, text in STYLES.items():
            with self.subTest(language), self.assertRaisesRegex(ValueError, "fewer: a very"):
                files.raise_version(text, "patch", "a very" + " very" * 20, "no LLM", "Ada L", "2020-12-25 08:00 CST")

    def test_a_file_without_a_header_is_reported(self) -> None:
        self.assertEqual(files.problems_in("fn main() {}\n"), ["has no header"])

    def test_each_missing_line_is_named(self) -> None:
        for name in files.FIELDS:
            with self.subTest(name):
                text = "\n".join(line for line in STYLES["Rust"].splitlines() if not line.startswith(f"//! {name}: "))
                self.assertIn(f'has no "{name}" line', files.problems_in(text))

    def test_mistakes_are_caught(self) -> None:
        good = STYLES["Rust"]
        for wrong, instead in {
            "1.0.0 (0 edits)": "1.0.0",
            "(0 edits)": "(3 edits)",
            "1.0.0 (0": "1.4.0 (2",
            "09:30 CST by Marek": "08:00 CST by Marek",
            "Created: 2020-12-24 09:30 CST": "Created: Christmas Eve",
            " by Marek Babala (first version)": "",
            f"Created with: {OPUS}": "Created with: AI",
            "Last edited: 2020": "Last edited: 2999",
        }.items():
            with self.subTest(instead or "no name"):
                self.assertIn(wrong, good)
                self.assertEqual(len(files.problems_in(good.replace(wrong, instead, 1))), 1)

    def test_a_changed_file_must_count_the_edit(self) -> None:
        committed = STYLES["Rust"]
        changed = committed + "more code\n"
        self.assertEqual(files.problems_in(committed, committed), [])
        self.assertEqual(len(files.problems_in(changed, committed)), 1)
        counted = files.raise_version(changed, "patch", "more code", OPUS, "Ada L", "2020-12-25 08:00 CST")
        self.assertEqual(files.problems_in(counted, committed), [])

    def test_every_file_has_one_home_and_strays_are_found(self) -> None:
        self.assertEqual(files.home_of("README.md"), "README.md")
        self.assertEqual(files.home_of("crates/referee/src/duel.rs"), "crates/referee/")
        self.assertEqual(files.home_of("apps/web/src/stage/sky.js"), "apps/web/src/stage/")
        self.assertEqual(files.home_of("apps/web/src/main.js"), "apps/web/src/")
        for stray in ("notes.txt", "crates/other/src/lib.rs", "docs2/plan.md", "README.md.bak"):
            with self.subTest(stray):
                self.assertIsNone(files.home_of(stray))

    def test_a_file_is_named_the_way_its_language_does(self) -> None:
        for good in (
            *("scripts/check_docs.py", "crates/referee/src/one_match.rs", "apps/web/tests/page.test.js"),
            *("data/first-match.csv", "docs/DATA-GUIDE.md", "Cargo.toml", ".gitignore", "apps/web/bun.lock"),
            *(".claude/skills/nu-standards/a_file as it came.md", "LICENSE", ".github/workflows/site.yml"),
        ):
            with self.subTest(good):
                self.assertIsNone(files.misnamed(good))
        for wrong, style in {
            "scripts/check-docs.py": "snake_case",
            "crates/referee/src/OneMatch.rs": "snake_case",
            "apps/web/src/main_v2.js": "kebab-case",
            "data/First Match.csv": "kebab-case",
            "docs/data-guide.md": "UPPER-CASE",
            ".github/workflows/Site.yml": "kebab-case",
        }.items():
            with self.subTest(wrong):
                self.assertEqual(files.misnamed(wrong), style)

    def test_a_document_is_listed_by_its_title_first_sentence_and_stamps(self) -> None:
        text = """# A title

> **Document Created:** 2020-12-24 09:30 CST
>
> **Document Edited:** 2020-12-25 08:00 CST (added a line)

What [this](x.md) is **about**. And more.
"""
        self.assertEqual(
            files.read_document(text),
            ("A title", "What this is about.", "2020-12-24 09:30 CST", "2020-12-25 08:00 CST (added a line)"),
        )
        self.assertEqual(files.read_document("# Only a title\n")[2:], ("", ""))


if __name__ == "__main__":
    unittest.main()
