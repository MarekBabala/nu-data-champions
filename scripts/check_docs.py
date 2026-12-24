"""Keep the documents honest.

Version:          1.5.0 (7 edits)
Created by:       Marek Babala
Created:          2026-12-24 02:54 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 12:03 CST by Marek Babala (more ways to write a link or somebody's folder)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  a document that is wrong is worse than none, and AGENTS.md steers every AI agent. This
          script finds what a reader would only notice too late: dead links, files that are named but
          do not exist, rules that are cited but do not exist, versions of Python and Rust that are not
          the ones we use, missing or stale time stamps, a second instruction file (rule AGT-1), and
          letters that nobody can see but an AI agent would obey. The repository is public, so it also
          finds what the public should not get: somebody's e-mail address, a folder on somebody's
          computer, and a link to something that Git leaves out (rules SEC-1 and SEC-4).
Inputs:   every Markdown file that Git lists, all our other text files (for the rules they cite, the
          letters nobody can see, addresses and folders), the files that pin Python and Rust, and the
          last commit, to see what changed since.
Outputs:  one line per problem, and exit code 1 if there are any.
Run:      uv run scripts/check_docs.py
"""

import re
import sys
import tomllib
from functools import cache
from pathlib import Path

from files import AS_THEY_CAME, CODE, ROOT, STAMP, all_files, clock, git

GUIDE = "AGENTS.md"
LIMIT = 32 * 1024  # bytes; Codex reads no further

# Other names under which a tool may look for instructions. One of these would split the truth in two.
SECOND_GUIDES = {
    "claude.md", "claude.local.md", "gemini.md", "agents.override.md", "copilot-instructions.md",
    ".cursorrules", ".windsurfrules", ".clinerules",
}  # fmt: skip

# The three ways to write a link: [words](place), "[mark]: place" at the end of a page, and plain HTML.
LINK = re.compile(r'\[[^\]]*\]\(([^)\s]+)(?: "[^"]*")?\)|^ {0,3}\[[^\]]+\]: *(\S+)|\b(?:href|src)="([^"]+)"', re.M)
HEADING = re.compile(r"^#{1,6} (.+)$", re.M)
RULE = re.compile(r"\b((?:OWN|AUTO|FILE|HDR|CODE|TEST|SRC|VIZ|WEB|A11Y|WORLD|WORDS|NU|SEC|GIT|DOC|AGT)-\d+)\b")
NEW_RULE = re.compile(r"^- \*\*([A-Z0-9]+-\d+) ", re.M)
PLACE = re.compile(r"`((?:apps|BigTen_CDS|crates|data|docs|scripts|tests)/[\w./-]*)`")
LANGUAGE = re.compile(r"\b(Python|Rust) (\d+\.\d+\.\d+)")
STAMPS = re.compile(r"^> \*\*Document (Created|Edited):\*\* (\S+ \S+ C[SD]T)( \(.+\))?$", re.M)
# Zero-width letters, letters that turn the reading direction around, invisible "tag" letters, and letters that
# only change the look of the one before them. All of them can carry a hidden message. The last line lets one of
# them pass right after a symbol: that is how a colored check mark is written.
UNSEEN = re.compile(
    "[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164"
    "\ufe00-\ufe0e\ufeff\uffa0\U0001d173-\U0001d17a\U000e0000-\U000e01ef]"
    "|(?<![\u2100-\u2bff\U0001f000-\U0001faff])\ufe0f"
)
FENCE = re.compile(r"^```.*?^```", re.M | re.S)
# What belongs to one person or one computer. An address that nobody reads is no secret.
PERSONAL = {
    "somebody's e-mail address": re.compile(r"\b(?!no-?reply@)[\w.+-]+@(?:[a-z\d-]+\.)+[a-z]{2,}\b", re.I),
    "a folder on somebody's computer": re.compile(
        r"(?:(?<![\w.~-])/(?:(?:mnt/[a-z]/|var/)?(?:home|Users)|root)|\b[a-z]:\\+Users)[/\\]+\w", re.I
    ),
}
# Files without words. Every other file has to be written in UTF-8, or this script could not see what it says.
WORDLESS = {".glb", ".ico", ".jpg", ".pdf", ".png", ".wasm", ".webp", ".woff2", ".xlsx"}


def anchor(heading: str) -> str:
    """The address GitHub gives a heading: small letters, no punctuation, hyphens for spaces."""
    words = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", heading).strip().lower()
    return re.sub(r"[^\w\- ]", "", words).replace(" ", "-")


@cache
def left_out(path: str) -> bool:
    """Whether Git leaves this out. Then it is on one computer at most, and a reader on GitHub finds nothing."""
    return git("check-ignore", "--quiet", path) is not None


def links(name: str, text: str) -> list[str]:
    """Links and file names that lead nowhere."""
    found = []
    here = (ROOT / name).parent
    for target in map("".join, LINK.findall(FENCE.sub("", text))):
        if re.match(r"[a-z]+:", target):
            continue  # a web address; checking those needs the network
        path, _, part = target.partition("#")
        goal = (here / path).resolve() if path else ROOT / name
        if not goal.exists():
            found.append(f"{name}: the link to {target} leads nowhere")
        elif left_out(str(goal)):
            found.append(f"{name}: the link to {target} leads to something that Git leaves out (rule SEC-4)")
        elif (
            part and goal.suffix == ".md" and part not in {anchor(h) for h in HEADING.findall(goal.read_text("utf-8"))}
        ):
            found.append(f"{name}: {path or 'this file'} has no heading #{part}")
    for place in PLACE.findall(text):
        # A built file may be missing. Git knows which ones are built, because it ignores them.
        if not (ROOT / place).exists() and not left_out(place):
            found.append(f"{name}: names {place}, which does not exist")
    return found


def stamps(name: str, text: str, before: str | None) -> list[str]:
    """The two time stamps, and whether they moved along with the text (rule HDR-4)."""
    now = {kind: (time, note) for kind, time, note in STAMPS.findall("\n".join(text.splitlines()[:10]))}
    if set(now) != {"Created", "Edited"}:
        return [f"{name}: needs the two stamps, Document Created and Document Edited, at the top"]
    if not all(STAMP.match(time) for time, _ in now.values()):
        return [f"{name}: a stamp should look like 2026-12-24 02:58 CST"]
    if not now["Edited"][1]:
        return [f"{name}: Document Edited should say in brackets what changed"]
    if now["Edited"][0][:16] < now["Created"][0][:16]:
        return [f"{name}: was edited before it was created"]
    if now["Edited"][0][:16] > clock()[:16]:
        return [f"{name}: carries a time that has not happened yet; take it from the clock"]
    if before and before != text and STAMPS.findall(before) == STAMPS.findall(text):
        return [f"{name}: changed since the last commit, but Document Edited still says the old time"]
    return []


def guide(text: str, names: list[str]) -> list[str]:
    """AGENTS.md itself: short enough, alone, and with every rule defined once."""
    found = []
    size = len(text.encode("utf-8"))
    if size > LIMIT:
        found.append(f"{GUIDE}: {size} bytes, and Codex stops reading at {LIMIT} (rule AGT-2)")
    found += [
        f"{name}: a second instruction file. Put its rules into {GUIDE} (rule AGT-1)"
        for name in names
        if Path(name).name.lower() in SECOND_GUIDES or (Path(name).name == GUIDE and name != GUIDE)
    ]
    rules = NEW_RULE.findall(text)
    found += [f"{GUIDE}: rule {rule} is written twice" for rule in sorted({r for r in rules if rules.count(r) > 1})]
    return found


def cited(name: str, text: str, rules: set[str]) -> list[str]:
    """Rules that are named somewhere but do not exist."""
    return [
        f"{name}: cites rule {rule}, which {GUIDE} does not have" for rule in sorted(set(RULE.findall(text)) - rules)
    ]


def pins() -> dict[str, str]:
    """The versions of our two languages, from the files that the tools themselves read."""
    rust: str = tomllib.loads((ROOT / "rust-toolchain.toml").read_text())["toolchain"]["channel"]
    return {"Python": (ROOT / ".python-version").read_text().strip(), "Rust": rust}


def versions(name: str, text: str, ours: dict[str, str]) -> list[str]:
    """Versions of Python and Rust that are not the ones we use."""
    return [
        f"{name}: says {language} {said}, but we use {ours[language]}"
        for language, said in LANGUAGE.findall(text)
        if said != ours[language]
    ]


def unseen(name: str, text: str) -> list[str]:
    """Letters that nobody can see, with their number and their line, because looking for them is no use."""
    return [
        f"{name}:{text.count('\n', 0, letter.start()) + 1}: holds a letter that nobody can see, "
        f"U+{ord(letter[0]):04X}. Find out why before trusting it"
        for letter in UNSEEN.finditer(text)
    ]


def personal(name: str, text: str) -> list[str]:
    """What nobody should publish. Says only where it stands, because what is printed ends up in a log."""
    return [
        f"{name}:{text.count('\n', 0, found.start()) + 1}: holds {what} (rule SEC-1)"
        for what, pattern in PERSONAL.items()
        for found in pattern.finditer(text)
    ]


def problems() -> list[str]:
    names = all_files()
    if GUIDE not in names:
        return [f"{GUIDE} is missing. It is the one file that tells AI agents how to work here"]
    text = (ROOT / GUIDE).read_text(encoding="utf-8")
    rules = set(NEW_RULE.findall(text))
    found = guide(text, names)
    for name in names:
        ours, document = not name.startswith(AS_THEY_CAME), name.endswith(".md")
        if (not ours and not document) or Path(name).suffix in WORDLESS:
            continue
        try:
            text = (ROOT / name).read_text(encoding="utf-8")
        except UnicodeDecodeError:
            found.append(f"{name}: is not written in UTF-8, so nobody here can check what it says")
            continue
        found += unseen(name, text) + personal(name, text)
        if ours and document:
            found += links(name, text) + stamps(name, text, git("show", f"HEAD:{name}")) + cited(name, text, rules)
        elif Path(name).suffix in CODE and not name.startswith("tests/"):
            found += cited(name, text, rules)
        if name in (GUIDE, "README.md"):
            found += versions(name, text, pins())
    return found


if __name__ == "__main__":
    wrong = problems()
    print("\n".join(wrong) or "The documents are honest: links, files, rules and stamps all hold.")
    sys.exit(bool(wrong))
