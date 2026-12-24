#!/usr/bin/env bash
# Build the Rust programs for the browser.
#
# Version:          1.2.1 (3 edits)
# Created by:       Marek Babala
# Created:          2026-12-24 02:22 CST
# Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
# Last edited:      2026-12-24 07:33 CST by Marek Babala (the mark covers every Rust file, in any folder)
# Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
#
# Purpose:  turns the two Rust programs into WebAssembly, the form a browser can run.
# Inputs:   the code in crates/. Optional: the name of just one of them, referee or tumbler. Needs Rust
#           (https://rustup.rs) and, once: cargo install wasm-bindgen-cli --version 0.2.130 --locked
# Outputs:  apps/web/src/wasm/<name>/, which is built and so not in Git, and the size of each on the screen.
#           With --check it builds nothing, needs no Rust, and only says whether both still fit the code:
#           exit code 1 if the code has changed since.
# Run:      scripts/build-wasm.sh, or scripts/build-wasm.sh referee, or scripts/build-wasm.sh --check
set -euo pipefail
cd "$(dirname "$0")/.."

# The code a program is built from, boiled down to one number. Comments and empty lines do not count: they
# change nothing that the program does.
code_of() {
  {
    find "crates/$1" -name '*.rs' ! -path '*/examples/*' -print0 | sort -z | xargs -0 sed '/^ *\/\//d; /^ *$/d'
    sed '/^ *#/d; /^ *$/d' "crates/$1/Cargo.toml" Cargo.toml Cargo.lock rust-toolchain.toml scripts/build-wasm.sh
  } | sha256sum
}

if [ "${1:-}" = "--check" ]; then
  for crate in referee tumbler; do
    now=$(code_of "$crate") # On a line of its own, so that the script stops here if this goes wrong.
    if [ "$(cat "apps/web/src/wasm/$crate/built-from.txt" 2>/dev/null)" != "$now" ]; then
      echo "The browser does not have the $crate as it is in the code now. Run scripts/build-wasm.sh first."
      exit 1
    fi
  done
  exit 0
fi

crates=("${@:-referee}")
[ $# -eq 0 ] && crates=(referee tumbler)
built="${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/release"

# Works on four numbers at once (128-bit SIMD), and keeps the folder names of this computer out of a file
# that everyone can download.
library="${CARGO_HOME:-$HOME/.cargo}/registry/src"
export RUSTFLAGS="-C target-feature=+simd128 --remap-path-prefix=$library=crates.io"

for crate in "${crates[@]}"; do
  cargo build --release --target wasm32-unknown-unknown -p "$crate"
  out="apps/web/src/wasm/$crate"
  mkdir -p "$out"
  wasm-bindgen --target web --out-dir "$out" "$built/$crate.wasm"
  if grep -aqF "$HOME" "$out/${crate}_bg.wasm"; then
    echo "$crate: the built file names folders of this computer" >&2
    exit 1
  fi
  code_of "$crate" >"$out/built-from.txt"
  printf '%-9s %6s KB, %s KB once compressed\n' "$crate" \
    "$(($(stat -c %s "$out/${crate}_bg.wasm") / 1024))" \
    "$(($(gzip -9 -c "$out/${crate}_bg.wasm" | wc -c) / 1024))"
done
