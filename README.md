# Big Ten Data Viz 2027

> **Document Created:** 2026-12-24 02:55 CST
>
> **Document Edited:** 2026-12-26 02:10 CST (the second question on the map, and what counts at each university)

**The best Big Ten school depends on who’s asking.**

**See it here: <https://marekbabala.github.io/nu-data-champions/>**

Every year, universities answer the same long questionnaire about themselves, the Common Data Set: who applied, who got in, what it costs, how big the classes are, who finishes. This project takes the newest answers of the 18 Big Ten universities. It opens with two decisions that they show. For fall 2025 the universities together said yes to 43 of every 100 first-year applications, and then the students said yes to 23 of every 100 offers. 18 round crowds on a map tell it, with one figure for every application. (An application is not a person: one student applies to several schools.) The same map answers a second question, who reaches the finish line, for the 113,116 students who began in fall 2019. And 18 mixing desks show what each university says counts when it chooses. Then it hands you ten faders, like the ones on a 1990s stereo. Say what matters to you, and the schools play it out.

It is an entry for the [Northwestern Data Viz Championship](https://www.northwestern.edu/provost/about/ir/love-data/nu-data-viz-champ.html), due 15 January 2027, and it is still growing. Below the crowds, any two of the 18 universities can play a match, with ten faders, falling towers and a globe that shows where the two schools are. And all 18 play a knockout with the same faders: draw the lots anew, and see whether that changes the champion. The [ten numbers behind the faders](docs/THE-NUMBERS.md) stand on one page, and the counts behind the crowds and the desks in three tables: [who applied](data/admissions.csv), [who finished](data/finishing.csv) and [what counts](data/what-counts.csv).

## Run it yourself

You need four tools. Each link shows how to install one.

| Tool | What it does here |
|---|---|
| [uv](https://docs.astral.sh/uv/getting-started/installation/) | runs the Python scripts, and fetches the right Python |
| [Rust](https://rustup.rs) | builds the two programs that do the heavy work |
| wasm-bindgen | connects those programs to the web page: `cargo install wasm-bindgen-cli --version 0.2.131 --locked` |
| [Bun](https://bun.com/docs/installation) | installs and runs the web side |

Not sure what you have? `uv run scripts/check_versions.py` compares your computer with the versions we use.

Only to read the schools' forms again you also need the forms (`uv run scripts/get_forms.py`, 24 MB) and [Tesseract](https://tesseract-ocr.github.io/tessdoc/Installation.html), a program that reads text in pictures: one school publishes its numbers as drawings. Without them that one check is skipped, and says so.

Then, from this folder:

```bash
scripts/build-wasm.sh
cd apps/web
bun install --frozen-lockfile
bun run dev
```

Open the address it prints, usually http://localhost:4321.

## A first experiment

No browser needed. Play the match in the terminal:

```bash
cargo run -p referee --example one_match
```

Now open [one_match.rs](crates/referee/examples/one_match.rs) and find the line under "Money matters". Those ten numbers are the ten faders. Change `11.0` to `7.0`, run it again, and see who wins now.

Then read the referee: [lib.rs](crates/referee/src/lib.rs) explains the game in five steps, [league.rs](crates/referee/src/league.rs) compares the schools, [duel.rs](crates/referee/src/duel.rs) plays one match. [The engine](docs/ENGINE.md#how-to-read-the-rust) has the whole tour, file by file.

## How it works

| Part | Job |
|---|---|
| **Python** in `scripts/` | gathers and checks the numbers, before anyone visits |
| **Astro** in `apps/web/` | turns them into plain web pages |
| **JavaScript and WebGL 2** in `apps/web/src/crowds/` | draws the crowds at the top of the page: one figure for every application, 1.3 million in all, or for every student who began |
| **Rust** in `crates/referee/` | decides every winner, live, on the visitor's own computer |
| **Rust** in `crates/tumbler/` | makes the losing tower fall, and never learns whose tower it is |

There is no server. The page brings all the numbers along, and Rust, built as WebAssembly, does the rest in the browser. Why these tools and not a game engine, how the crowds are drawn, and why that is not done with three.js: [docs/ENGINE.md](docs/ENGINE.md).

## Where things are

| Look here | For |
|---|---|
| [docs/THE-NUMBERS.md](docs/THE-NUMBERS.md) | the ten numbers of all 18 schools, on one page |
| [docs/FILES.md](docs/FILES.md) | every file: why it exists, what goes in, what comes out, who made it |
| [docs/DATA-GUIDE.md](docs/DATA-GUIDE.md) | what the Common Data Set is, and what may be compared |
| [docs/ENGINE.md](docs/ENGINE.md) | why we built our own small engine, and how to read the Rust |
| [data/README.md](data/README.md) | where every number comes from |
| [docs/STANDARDS.md](docs/STANDARDS.md) | Northwestern's standards and our own rules: where we do something else, and why |
| [AGENTS.md](AGENTS.md) | how AI agents work here |

## How we work

1. `main` always works.
2. A change starts on its own short branch, named after what it does.
3. `scripts/check.sh` runs every check that needs no internet: files and headers, documents, tables, Python, Rust and the website. If Google Chrome is installed, it also visits the page the way a person would: by keyboard, on a phone, on a slow line, without a network, without JavaScript. The same goes for Firefox and the engine of Safari, if [Playwright's copies of them](apps/web/tests/other-browsers.test.js) are there. `uv run scripts/check_versions.py` asks the internet whether anything we use is out of date or has a known security hole.
4. GitHub runs these checks again, on a computer of its own. Two things it cannot see: the forms are not there to be read again, and whether somebody forgot to count an edit shows only before a commit.
5. Marek reviews the change and merges it into `main`. If all checks pass there too, GitHub [puts the page online](.github/workflows/site.yml).
6. A finished version gets a number (`v1.0.0`) and a note that says what is new, in words a visitor understands.

Every code file starts with the same short header: why it exists, how often it was changed, who made it with which help, and what goes in and out. `scripts/files.py` counts the edits and checks the headers.

Our style guides, each kept by a tool: [PEP 8](https://peps.python.org/pep-0008/) with Ruff and mypy, the [Rust Style Guide](https://doc.rust-lang.org/style-guide/) with rustfmt and Clippy, and [Biome](https://biomejs.dev/) for JavaScript and CSS, with the few settings in [biome.json](apps/web/biome.json).

## Use it, and tell us what is wrong

The code and the words are open under the [MIT licence](LICENSE). The tables in `data/` hold facts, each with its source; please name that source if you use them. The libraries and the typeface inside the site keep [their own licences](apps/web/public/third-party-notices.txt), and the skill in `.claude/skills/` is [Northwestern's](https://sdcc.entapp.northwestern.edu/introduction/for-agents/index.md).

The universities' forms are not in this repository, because they are not ours to give away. Northwestern IT Research Computing and Data Services shows [all 335 of them](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS), and our script fetches them from there.

Did you find a wrong number, or something that does not work for you? Please [open an issue](https://github.com/MarekBabala/nu-data-champions/issues).

## Credits

- **Marek Babala**, Northwestern University Libraries: idea, direction and decisions.
- **Colby Witherup Wood**: found and collected the 335 Common Data Set files, in [nuitrcs/GenAICoP](https://github.com/nuitrcs/GenAICoP).
- **The 18 universities**, which publish these answers every year, and the **[Internet Archive](https://web.archive.org)**, which kept 81 files that the schools no longer show.
- **NASA**: "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)." The picture on the globe is [Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) by NASA Earth Observatory, made by Reto Stöckli. The numbers for winter sunshine come from NASA POWER.
- **Two more US agencies**: the Census Bureau for city sizes, for the big cities that the map names, and for the lines of the states, and the Department of Education (IPEDS) for prices and home states.
- **Open-source software**: [Astro](https://astro.build), [three.js](https://threejs.org), [Rapier](https://rapier.rs) and [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen), and the typeface [Archivo](https://github.com/Omnibus-Type/Archivo). The licences of everything inside the site are in [third-party-notices.txt](apps/web/public/third-party-notices.txt). For reading the forms: PDFium through [pypdfium2](https://github.com/pypdfium2-team/pypdfium2), [openpyxl](https://openpyxl.readthedocs.io) and [Tesseract](https://github.com/tesseract-ocr/tesseract). For the pictures of the Earth: [Pillow](https://python-pillow.github.io). For testing: [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core).
- **AI help**: Claude, an AI agent by Anthropic, wrote most of the code and text under Marek's direction. The header of each file says which model.

This is a personal contest entry. It is not affiliated with or endorsed by the Big Ten Conference, the NCAA or the Big Ten Academic Alliance.
