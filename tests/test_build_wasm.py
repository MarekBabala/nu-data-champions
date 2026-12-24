"""Tests for scripts/build-wasm.sh: does it notice that the browser has an old program?

Version:          1.1.0 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 06:57 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 07:33 CST by Marek Babala (new files, and a computer that cannot compare)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  the built programs are not in Git and look the same whether they are fresh or not. Whoever changes
          the Rust code and forgets to build would test the old game and see every check pass.
Inputs:   a copy of the Rust code in a folder of its own, and stand-ins for the two tools that build, so that
          neither Rust nor a real build is needed.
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
STAND_INS = {
    "cargo": "#!/bin/sh\n",
    # Called with: --target web --out-dir FOLDER FILE. Leaves a file where the real tool would leave the program.
    "wasm-bindgen": '#!/bin/sh\necho built >"$4/$(basename "$5" .wasm)_bg.wasm"\n',
}


class BuildWasm(unittest.TestCase):
    def setUp(self) -> None:
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        for part in PARTS:
            copy = shutil.copytree if (ROOT / part).is_dir() else shutil.copy
            copy(ROOT / part, self.home / part)
        for name, program in STAND_INS.items():
            tool = self.home / "tools" / name
            tool.parent.mkdir(exist_ok=True)
            tool.write_text(program)
            tool.chmod(0o755)

    def build(self, *words: str) -> tuple[int, str]:
        done = subprocess.run(
            [self.home / "scripts/build-wasm.sh", *words],
            capture_output=True,
            text=True,
            env={**os.environ, "PATH": f"{self.home / 'tools'}:{os.environ['PATH']}"},
        )
        return done.returncode, done.stdout + done.stderr

    def test_an_old_program_is_noticed(self) -> None:
        self.assertIn("does not have the referee", self.build("--check")[1])
        self.assertEqual(self.build()[0], 0)
        self.assertEqual(self.build("--check"), (0, ""))

        code = self.home / "crates/tumbler/src/pile.rs"
        code.write_text(code.read_text() + "\n    // Only a comment: the program does the same as before.\n")
        self.assertEqual(self.build("--check"), (0, ""))
        code.write_text(code.read_text() + "const NEW: u8 = 1;\n")
        status, said = self.build("--check")
        self.assertEqual(status, 1)
        self.assertIn("does not have the tumbler", said)

        # A new library, and a new file in a new folder, count as well.
        for name, more in (
            ("Cargo.lock", '[[package]]\nname = "new"\n'),
            ("crates/tumbler/src/new/mod.rs", "mod new;\n"),
        ):
            with self.subTest(name):
                self.assertEqual(self.build()[0], 0)
                self.assertEqual(self.build("--check"), (0, ""))
                file = self.home / name
                file.parent.mkdir(exist_ok=True)
                file.write_text((file.read_text() if file.exists() else "") + more)
                self.assertEqual(self.build("--check")[0], 1)

    def test_a_computer_that_cannot_compare_does_not_say_all_is_well(self) -> None:
        broken = self.home / "tools/sha256sum"
        broken.write_text("#!/bin/sh\nexit 1\n")
        broken.chmod(0o755)
        self.assertNotEqual(self.build("--check")[0], 0)


if __name__ == "__main__":
    unittest.main()
