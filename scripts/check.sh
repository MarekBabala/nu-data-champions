#!/usr/bin/env bash
# Run every check in the project, all at the same time.
#
# Version:          1.8.0 (9 edits)
# Created by:       Marek Babala
# Created:          2026-12-24 02:54 CST
# Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
# Last edited:      2026-12-26 01:41 CST by Marek Babala (checks what-counts.csv and finishing.csv)
# Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
#
# Purpose:  one command that answers "is everything still right?", for people and AI agents alike. The
#           checks do not depend on each other, so running them side by side takes only as long as the
#           slowest one.
# Inputs:   the whole repository. Optional: the names of the checks to run (files, docs, data, python,
#           rust, web); without names, all of them. Needs uv, Bun and Rust. The data check reads the
#           forms again if they are there (scripts/get_forms.py) and tesseract too. The web check also
#           needs scripts/build-wasm.sh to have run since the Rust code last changed. Asks the internet
#           only for packages that are not on this computer yet.
# Outputs:  one line per check; for a failed check also everything it said. Exit code 1 if any failed.
#           The web check also leaves the finished site in apps/web/dist/.
# Run:      scripts/check.sh, or scripts/check.sh docs python
set -uo pipefail
cd "$(dirname "$0")/.."

files() { uv run -q scripts/files.py; }
docs() { uv run -q scripts/check_docs.py; }
# The tables are in good form, they say what the readings say, and the readings say what the schools' forms say.
data() {
  local wrong=0
  uv run -q scripts/check_data.py || wrong=1
  uv run -q scripts/build_measures.py --check || wrong=1
  uv run -q scripts/build_admissions.py --check || wrong=1
  uv run -q scripts/build_what_counts.py --check || wrong=1
  uv run -q scripts/build_finishing.py --check || wrong=1
  if [ ! -d BigTen_CDS ]; then
    echo "SKIPPED: nobody read the forms again, because they are not here. scripts/get_forms.py fetches them"
  elif ! command -v tesseract >/dev/null; then
    echo "SKIPPED: nobody read the forms again, because tesseract is not here"
  else
    uv run -q scripts/read_forms.py --check || wrong=1
  fi
  return $wrong
}
python() {
  uv run -q ruff format --check scripts tests && uv run -q ruff check scripts tests &&
    uv run -q mypy && uv run -q python -m unittest discover -s tests
}
# Stops if the first Rust program can reach the second one: directly or not, on a computer or in a browser, and
# with every feature switched on.
wall() {
  local tree
  tree=$(cargo tree -p "$1" --prefix none --target all --all-features) || return 1
  if grep "^$2 " <<<"$tree"; then
    echo "The $1 uses the $2. Take that out of crates/$1/Cargo.toml."
    return 1
  fi
}
rust() {
  # What falls must never know who wins, and who wins must never depend on what falls (rule VIZ-1).
  wall tumbler referee && wall referee tumbler &&
    cargo fmt --check && cargo clippy -q --all-targets -- -D warnings && cargo test -q
}
web() {
  scripts/build-wasm.sh --check && cd apps/web &&
    bun install --frozen-lockfile && bun run style && bun run place --check && bun run build && bun run test
}

checks=("$@")
[ $# -eq 0 ] && checks=(files docs data python rust web)

# Say what is missing before starting anything.
for check in "${checks[@]}"; do
  case $check in
    files | docs | data | python) needs=uv ;;
    rust) needs=cargo ;;
    web) needs=bun ;;
    *) echo "There is no check called \"$check\". Choose from: files docs data python rust web" >&2 && exit 2 ;;
  esac
  command -v "$needs" >/dev/null || { echo "The $check check needs $needs. README.md says how to install it." >&2; exit 2; }
done

said=$(mktemp -d)
trap 'rm -rf "$said"' EXIT
running=()
for check in "${checks[@]}"; do
  "$check" >"$said/$check" 2>&1 &
  running+=("$!")
done

failed=0
for i in "${!checks[@]}"; do
  if wait "${running[$i]}"; then
    echo "ok      ${checks[$i]}"
    # A check that could not be done is not a check that passed.
    grep -h "SKIPPED" "$said/${checks[$i]}" | sed 's/^/        /'
  else
    failed=1
    echo "FAILED  ${checks[$i]}"
    sed 's/^/        /' "$said/${checks[$i]}"
  fi
done
exit $failed
