"""Tests for scripts/check_versions.py: the part that decides, without asking anybody on the internet.

Version:          1.2.1 (4 edits)
Created by:       Marek Babala
Created:          2026-12-24 04:56 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-25 18:53 CST by Marek Babala (a release that names only its day, at any hour)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh

Purpose:  the script says which version is the newest one we should use and which security holes are
          new. Both answers would look fine if they were wrong.
Inputs:   made-up lists of releases, held in this file, and the three real lockfiles.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import sys
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import check_versions  # noqa: E402
from check_versions import ACCEPTED, Library  # noqa: E402


def ago(hours: int) -> str:
    return (datetime.now(UTC) - timedelta(hours=hours)).isoformat()


class CheckVersions(unittest.TestCase):
    def test_the_newest_is_the_highest_finished_one_that_is_a_day_old(self) -> None:
        released = {"1.9.0": ago(900), "1.10.0": ago(48), "1.11.0": ago(5), "2.0.0-beta.1": ago(300), "1.2.3": ago(30)}
        self.assertEqual(check_versions.newest_settled(released), "1.10.0")

    def test_a_rust_that_came_out_today_has_to_wait_like_everything_else(self) -> None:
        notes = f"Version 1.101.0 ({ago(1)[:10]})\n===\n- New things\n\nVersion 1.100.1 (2026-11-27)\n===\n"
        self.assertEqual(check_versions.newest_settled(check_versions.rust_releases(notes)), "1.100.1")

    def test_a_release_that_names_only_its_day_waits_a_full_day_after_it_at_any_hour(self) -> None:
        released = {"1.101.0": "2026-12-25", "1.100.1": "2026-11-27"}
        # GitHub's computer asked at nine minutes to one at night, world time, and thought that the day was over.
        for hour, newest in (("26T00:51", "1.100.1"), ("26T23:59", "1.100.1"), ("27T00:00", "1.101.0")):
            with self.subTest(hour):
                now = datetime.fromisoformat(f"2026-12-{hour}+00:00")
                self.assertEqual(check_versions.newest_settled(released, now), newest)

    def test_only_an_exact_version_counts_as_a_pin(self) -> None:
        for pin, sign in (("=0.2.130", "="), ("==0.2.130", "=="), ("0.2.130", ""), ("bun@0.2.130", "bun@")):
            with self.subTest(pin):
                self.assertEqual(check_versions.exact(pin, sign), "0.2.130")
        # Descriptions of types carry the day they were made as a fourth number.
        self.assertEqual(check_versions.exact("==3.1.5.20261223", "=="), "3.1.5.20261223")
        # For Cargo a version without a sign means "this one or a newer one".
        loose = (("0.2.130", "="), (">=0.2.130", "="), ("==0.2", "=="), ("^0.2.130", ""), ("~0.2.130", ""), ("*", ""))
        for pin, sign in loose:
            with self.subTest(pin), self.assertRaises(SystemExit):
                check_versions.exact(pin, sign)
        self.assertIn("three", {part.name for part in check_versions.parts()})

    def test_all_three_lockfiles_are_read(self) -> None:
        used = {(library.registry, library.name) for library in check_versions.libraries()}
        # Two that we chose ourselves, and one that only another library asked for.
        for library in (("PyPI", "pillow"), ("crates.io", "rapier3d"), ("crates.io", "heapless"), ("npm", "astro")):
            with self.subTest(library):
                self.assertIn(library, used)
        self.assertNotIn("tumbler", {name for _, name in used})

    def test_a_new_hole_is_reported_and_an_accepted_one_is_not(self) -> None:
        known = next(iter(next(iter(ACCEPTED.values()))))
        used = [Library("npm", "safe", "1.0.0"), Library("PyPI", "pillow", "13.0.0"), Library("npm", "bad", "2.0.0")]
        answers = [{}, {"vulns": [{"id": known}]}, {"vulns": [{"id": known}, {"id": "GHSA-new"}]}]
        found = check_versions.unseen_holes(used, answers)
        self.assertEqual(len(found), 1)
        self.assertIn("bad 2.0.0", found[0])


if __name__ == "__main__":
    unittest.main()
