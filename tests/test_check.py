"""Tests for scripts/check.sh: the wall between the two Rust programs.

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 06:57 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 07:33 CST by Marek Babala (a third way through the wall)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  the one that lets blocks fall must never know who wins, and the one that names the winner must
          never depend on what falls (rule VIZ-1). A wall that lets everything through looks just like one
          that holds, so these tests try to break through it.
Inputs:   a copy of the Rust code in a folder of its own. Needs Rust; without it the test says SKIPPED.
Outputs:  a pass or a fail for each test; exit 1 if any fail.
Run:      uv run python -m unittest discover -s tests
"""

import os
import shutil
import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent
PARTS = ("Cargo.toml", "Cargo.lock", "rust-toolchain.toml", "crates", "scripts")
# Three ways to let one program use another. A careless check would miss the last two: only in the browser, and only
# with a feature that is off.
BROWSER = "target.'cfg(target_arch = \"wasm32\")'.dependencies"
WAYS = (("dependencies", ""), (BROWSER, ""), ("dependencies", ", optional = true"))


class Wall(unittest.TestCase):
    def test_neither_rust_program_can_use_the_other(self) -> None:
        if not shutil.which("cargo"):
            print("SKIPPED: nobody tried to break the wall between the two Rust programs, because Rust is not here")
            self.skipTest("needs Rust")
        for one, other in (("tumbler", "referee"), ("referee", "tumbler")):
            for where, extra in WAYS:
                with self.subTest(f"{one} uses {other}", where=where, extra=extra), TemporaryDirectory() as folder:
                    for part in PARTS:
                        copy = shutil.copytree if (ROOT / part).is_dir() else shutil.copy
                        copy(ROOT / part, Path(folder, part))
                    settings = Path(folder, "crates", one, "Cargo.toml")
                    text = settings.read_text()
                    line = f'{other} = {{ path = "../{other}"{extra} }}\n'
                    at_home = text.replace(f"[{where}]\n", f"[{where}]\n{line}")
                    settings.write_text(at_home if at_home != text else f"{text}\n[{where}]\n{line}")
                    done = subprocess.run(
                        [Path(folder, "scripts/check.sh"), "rust"],
                        capture_output=True,
                        text=True,
                        env={**os.environ, "CARGO_NET_OFFLINE": "true"},
                    )
                    self.assertIn(f"The {one} uses the {other}.", done.stdout)
                    self.assertEqual(done.returncode, 1)


if __name__ == "__main__":
    unittest.main()
