"""Tests for scripts/get_forms.py: it takes the right files, and only if they are what they should be.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 11:12 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 12:03 CST by Marek Babala (a full disk leaves no half form behind)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  our numbers are only as good as the forms they are read from. So a damaged or changed form must never slip
          in, and one that is there already must never be written over.
Inputs:   small made-up files and lists, held in this file. Nothing is fetched from the internet.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import get_forms  # noqa: E402

HELLO = get_forms.File("BigTen_CDS/Ohio State/a form.pdf", "ce013625030ba8dba906f756967f9e9ca394464a")


def listing(*paths: str, truncated: bool = False) -> dict[str, Any]:
    return {"truncated": truncated, "tree": [{"path": path, "sha": "0", "type": "blob"} for path in paths]}


class GetForms(unittest.TestCase):
    def test_a_file_gets_the_same_mark_as_in_git(self) -> None:
        self.assertEqual(get_forms.mark_of(b"hello\n"), HELLO.mark)  # what "git hash-object" says

    def test_an_address_can_hold_a_space(self) -> None:
        self.assertTrue(HELLO.address.startswith("https://raw.githubusercontent.com/"))
        self.assertTrue(HELLO.address.endswith("/BigTen_CDS/Ohio%20State/a%20form.pdf"))

    def test_only_the_newest_forms_and_the_list_of_sources_are_fetched(self) -> None:
        new = [f"BigTen_CDS/School {n}/School{n}_CDS_2025-2026.pdf" for n in range(18)]
        others = ["BigTen_CDS/School 1/School1_CDS_2006-2007.pdf", "another/folder_CDS_2025-2026.pdf"]
        found = get_forms.wanted(listing(*new, *others, "BigTen_CDS/inventory_by_file.csv"), everything=False)
        self.assertEqual([file.path for file in found], [*new, "BigTen_CDS/inventory_by_file.csv"])

    def test_a_list_that_is_not_whole_stops_it(self) -> None:
        for wrong in (listing("BigTen_CDS/A/A_CDS_2025-2026.pdf"), listing(truncated=True)):
            with self.subTest(wrong), self.assertRaises(ValueError):
                get_forms.wanted(wrong, everything=False)

    def test_a_file_is_fetched_once_and_never_written_over(self) -> None:
        with TemporaryDirectory() as folder:
            root, asked = Path(folder), []

            def fetch(address: str) -> bytes:
                asked.append(address)
                return b"hello\n"

            self.assertTrue(get_forms.get(HELLO, root, fetch))
            self.assertFalse(get_forms.get(HELLO, root, fetch))
            self.assertEqual((asked, (root / HELLO.path).read_bytes()), ([HELLO.address], b"hello\n"))
            (root / HELLO.path).write_bytes(b"changed by hand")
            with self.assertRaisesRegex(ValueError, "is not the file of the source"):
                get_forms.get(HELLO, root, fetch)
            self.assertEqual((root / HELLO.path).read_bytes(), b"changed by hand")

    def test_a_damaged_file_never_gets_a_place(self) -> None:
        with TemporaryDirectory() as folder:
            with self.assertRaisesRegex(ValueError, "damaged"):
                get_forms.get(HELLO, Path(folder), lambda _: b"half a fi")
            self.assertFalse((Path(folder) / HELLO.path).exists())

    def test_a_full_disk_leaves_no_half_form_in_the_place_of_a_whole_one(self) -> None:
        def full(place: Path, content: bytes) -> int:
            with place.open("wb") as file:
                file.write(content[:3])
            raise OSError("No space left on device")

        with TemporaryDirectory() as folder:
            with patch.object(Path, "write_bytes", full), self.assertRaises(OSError):
                get_forms.get(HELLO, Path(folder), lambda _: b"hello\n")
            self.assertFalse((Path(folder) / HELLO.path).exists())
            self.assertTrue(get_forms.get(HELLO, Path(folder), lambda _: b"hello\n"))
            self.assertEqual([file.name for file in (Path(folder) / HELLO.path).parent.iterdir()], ["a form.pdf"])


if __name__ == "__main__":
    unittest.main()
