"""Tests for scripts/check_docs.py: every kind of mistake it promises to find is really found.

Version:          1.6.0 (6 edits)
Created by:       Marek Babala
Created:          2026-12-24 02:54 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 12:03 CST by Marek Babala (more ways to write a link or somebody's folder)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  a checker that silently passes everything looks just like a clean project. So each test
          here hands it one mistake and expects a complaint, and one good case and expects none.
Inputs:   small made-up documents, held in this file, and two real files of the repository.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import check_docs  # noqa: E402
from files import ROOT  # noqa: E402

STAMPED = """# A document

> **Document Created:** 2026-12-24 02:00 CST
>
> **Document Edited:** 2026-12-24 02:30 CST (added a line)

Text.
"""


class CheckDocs(unittest.TestCase):
    def test_a_heading_gets_the_address_github_gives_it(self) -> None:
        self.assertEqual(check_docs.anchor("In the visitor's browser"), "in-the-visitors-browser")
        self.assertEqual(check_docs.anchor("[Rules](x.md), and why"), "rules-and-why")

    def test_dead_links_and_missing_files_are_found(self) -> None:
        good = "See [the guide](AGENTS.md#rules), `scripts/files.py` and [a site](https://example.org/x)."
        self.assertEqual(check_docs.links("README.md", good), [])
        self.assertEqual(len(check_docs.links("README.md", "[gone](docs/NO-SUCH-FILE.md)")), 1)
        self.assertEqual(len(check_docs.links("README.md", "[gone](AGENTS.md#no-such-part)")), 1)
        self.assertEqual(len(check_docs.links("README.md", "Run `scripts/no_such_script.py`.")), 1)

    def test_every_way_to_write_a_link_is_understood(self) -> None:
        good = '[a line](scripts/files.py#L10), [a folder](scripts/#top), [a title](AGENTS.md "Read me")'
        good += '\n[1]: AGENTS.md\n[2]: https://example.org/x\n<a href="LICENSE">the licence</a>'
        self.assertEqual(check_docs.links("README.md", good), [])
        for bad in (
            '[a title](docs/NO-SUCH-FILE.md "Read me")',
            "![a picture](docs/no-such-picture.png)",
            "See [the file][1].\n\n[1]: docs/NO-SUCH-FILE.md",
            '<a href="docs/NO-SUCH-FILE.md">the file</a>',
            '<img src="docs/no-such-picture.png" alt="">',
        ):
            with self.subTest(bad):
                self.assertEqual(len(check_docs.links("README.md", bad)), 1)

    def test_a_built_file_may_be_missing(self) -> None:
        self.assertEqual(check_docs.links("README.md", "It lands in `apps/web/src/wasm/no-such-crate/`."), [])

    def test_a_link_to_something_that_git_leaves_out_is_found(self) -> None:
        for kept_back in ("private/DECISIONS.md", "BigTen_CDS/Iowa/a form.pdf"):
            self.assertTrue(check_docs.left_out(kept_back), kept_back)
        self.assertFalse(check_docs.left_out("README.md"))
        with patch.object(check_docs, "left_out", lambda path: path.endswith("LICENSE")):
            (found,) = check_docs.links("README.md", "See [the licence](LICENSE) and [the guide](AGENTS.md).")
        self.assertIn("LICENSE leads to something that Git leaves out", found)

    def test_addresses_and_folders_of_people_are_found_and_not_repeated(self) -> None:
        at, top = "@", "/"  # Written apart, or this very file would be reported.
        for secret in (
            f"some.body{at}northwestern.edu",
            f"a+b{at}mail.example.co.uk",
            f"{top}home/somebody/notes",
            f"{top}mnt/c/Users/somebody/notes",
            f"{top}var/home/somebody/notes",
            f"{top}root/notes",
        ):
            with self.subTest(secret):
                (found,) = check_docs.personal("a.md", f"one line\nsee {secret}, please")
                self.assertTrue(found.startswith("a.md:2: holds "))
                self.assertNotIn("some.body", found)
        good = (
            f"noreply{at}github.com, actions/checkout{at}3d3c42e5aac5, astro{at}7.5.3, {at}media, src/home/x, ~/.cargo"
        )
        self.assertEqual(check_docs.personal("a.md", good), [])

    def test_links_inside_a_code_example_are_left_alone(self) -> None:
        self.assertEqual(check_docs.links("README.md", "```\n[x](nowhere.md)\n```\n"), [])

    def test_stamps_must_be_there_and_make_sense(self) -> None:
        self.assertEqual(check_docs.stamps("a.md", STAMPED, None), [])
        self.assertEqual(len(check_docs.stamps("a.md", "# No stamps\n", None)), 1)
        self.assertEqual(len(check_docs.stamps("a.md", STAMPED.replace(" (added a line)", ""), None)), 1)
        self.assertEqual(len(check_docs.stamps("a.md", STAMPED.replace("02:30", "01:30"), None)), 1)
        self.assertEqual(len(check_docs.stamps("a.md", STAMPED.replace("2026", "2999"), None)), 1)

    def test_a_stale_stamp_is_found(self) -> None:
        self.assertEqual(check_docs.stamps("a.md", STAMPED, STAMPED), [])
        self.assertEqual(len(check_docs.stamps("a.md", STAMPED + "More.\n", STAMPED)), 1)

    def test_a_second_instruction_file_is_found(self) -> None:
        self.assertEqual(check_docs.guide("- **OWN-1 MUST** x", ["AGENTS.md", "README.md"]), [])
        for name in ("CLAUDE.md", "apps/web/CLAUDE.md", "GEMINI.md", "apps/web/AGENTS.md"):
            with self.subTest(name):
                self.assertEqual(len(check_docs.guide("", ["AGENTS.md", name])), 1)

    def test_a_guide_that_is_too_long_or_repeats_a_rule_is_found(self) -> None:
        self.assertEqual(len(check_docs.guide("x" * (check_docs.LIMIT + 1), ["AGENTS.md"])), 1)
        self.assertEqual(len(check_docs.guide("- **OWN-1 MUST** x\n- **OWN-1 MAY** y\n", ["AGENTS.md"])), 1)

    def test_a_rule_that_does_not_exist_is_found(self) -> None:
        self.assertEqual(check_docs.cited("a.py", "see rule OWN-1", {"OWN-1"}), [])
        self.assertEqual(len(check_docs.cited("a.py", "see rule OWN-99", {"OWN-1"})), 1)

    def test_an_old_version_of_a_language_is_found(self) -> None:
        ours = {"Python": "3.15.3", "Rust": "1.100.1"}
        self.assertEqual(check_docs.versions("README.md", "Python 3.15.3, Rust 1.100.1 and Rust itself", ours), [])
        self.assertEqual(len(check_docs.versions("README.md", "Python 3.14.0 and Rust 1.100.1", ours)), 1)
        self.assertEqual(set(check_docs.pins()), {"Python", "Rust"})

    def test_letters_that_nobody_can_see_are_found(self) -> None:
        for letter in "\u00ad\u061c\u200b\u2028\u202e\u3164\ufe0f\ufeff\U000e0041\U000e0100":
            with self.subTest(hex(ord(letter))):
                (found,) = check_docs.unseen("a.md", f"one line\nab{letter}c")
                self.assertTrue(found.startswith(f"a.md:2: holds a letter that nobody can see, U+{ord(letter):04X}"))
        self.assertEqual(check_docs.unseen("a.md", "Plain words, a dash – and “quotes”, naïve, done \u2714\ufe0f"), [])
        self.assertEqual(len(check_docs.unseen("a.md", "done \u2714\ufe0f\ufe0f")), 1)

    def test_code_and_tables_are_read_too_and_pictures_are_left_alone(self) -> None:
        files = {
            "AGENTS.md": STAMPED.encode(),
            "a.py": b"# plain words",
            "b.py": "# a hidden \u200b letter".encode(),
            "c.csv": "a hidden \u200b letter in another way of writing".encode("utf-16"),
            "d.webp": b"\xff\xfe is how a picture may begin",
        }
        with TemporaryDirectory() as folder, patch.multiple(check_docs, ROOT=Path(folder), all_files=lambda: [*files]):
            for name, content in files.items():
                Path(folder, name).write_bytes(content)
            for pin in ("rust-toolchain.toml", ".python-version"):
                Path(folder, pin).write_text((ROOT / pin).read_text())
            found = check_docs.problems()
        self.assertEqual([line.split(" ")[0] for line in found], ["b.py:1:", "c.csv:"])


if __name__ == "__main__":
    unittest.main()
