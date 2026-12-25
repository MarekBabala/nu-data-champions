# The numbers, and where they come from

> **Document Created:** 2026-12-24 02:55 CST
>
> **Document Edited:** 2026-12-25 16:36 CST (the colors of the 18 schools)

This folder holds the checked tables that the site reads. **To see the numbers themselves, open [The numbers](../docs/THE-NUMBERS.md).** The files the universities published are not ours to give away. Northwestern IT Research Computing and Data Services shows [all of them](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS), and `uv run scripts/get_forms.py` fetches them into the folder `BigTen_CDS/`.

## How a number gets here

1. **Read it once, by a program.** [read_forms.py](../scripts/read_forms.py) reads six questions in the 18 forms for 2025-26. [get_federal_numbers.py](../scripts/get_federal_numbers.py) gets what the forms cannot tell us from the US government.
2. **Read it a second time, in another way.** An AI agent [reads the same pages by eye](../docs/READ-BY-EYE.md) without knowing what the program found. A government number is held against a second official source.
3. **Compare.** [build_measures.py](../scripts/build_measures.py) stops at every difference that nobody has looked at, and at every missing number without a reason. If all is well it writes `ten-measures.csv`.
4. **Check.** [check_data.py](../scripts/check_data.py) looks at the form of every table, for example whether each row names its source.

Reading twice finds our mistakes, not those of a school or an agency. Everything that was read, before anything was compared, lies in [readings/](readings/).

## ten-measures.csv

Ten measures for each of the 18 schools, 180 rows. 179 have a number. The missing one is Michigan State's class sizes: the school has left that question empty since its form for 2023-24.

| Column | Meaning |
|---|---|
| `band` | short name of the measure, used in code |
| `label` | the name visitors see |
| `better` | `more` or `less` if only one direction makes sense, `either` if it is a matter of taste. No other word is allowed |
| `unit` | what the number counts. If it begins with `%` or `$`, the page puts that sign at the number |
| `school`, `value` | whose number, and the number, rounded exactly as the page prints and compares it. Empty means unknown |
| `as_of` | the time it describes |
| `source`, `where`, `url` | the document, the place inside it with the counts behind the number, and the web address |
| `checked` | how the number was read a second time |
| `note` | what else a visitor should know about this one number. Usually empty. If it begins with an asterisk, the number is not counted like the others, and it gets an asterisk wherever it is shown |

No cell holds a comma, because a comma starts a new cell. In texts a long number is written `52_676`, and the page shows 52,676.

There are always ten measures, because there are ten faders, and the build stops at an eleventh. So a new one takes the place of an old one. Which ten we show is Marek's choice (rule OWN-2).

### What we chose, and why

- **Prices and home states come from the US Department of Education.** The schools' forms ask for both, but one school prints this year's price where the next one prints last year's, and Northwestern leaves home states empty. The government asks all 18 the same thing for the same year (rule SRC-4). Its newest prices are those of 2024-25, and its newest home states those of fall 2024.
- **Price means the basic price** for a student from another state. Some programs cost more, and health insurance that students can decline is not in it.
- **Borrowing is the percentage that the form prints**, for every school, in whole percents, because most forms print it that way. If the counts beside it say something else, as at Nebraska and Michigan State, a note tells.
- **An unknown home state is neither near nor far.** First-year students whose home the school does not know are left out of "Classmates from afar". Purdue has the most, 235 of 11,467.
- **Penn State is University Park, and Rutgers is New Brunswick.** Purdue counts Indianapolis and its smaller Polytechnic sites too since fall 2024, say the [notes on the forms](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS/README.md). Its form itself does not say so.

## schools.csv

The 18 schools: official name, town and state, public or private, and the position of the campus. Written by [get_schools.py](../scripts/get_schools.py) from the government's directory of all US colleges (IPEDS, 2025 edition). The 18 white dots and the two poles on the globe stand on these positions.

## school-colors.csv

The two official colors of each of the 18 schools, as hex values for the web and with the Pantone number where the guide names one. They come from the brand guides of the universities themselves. **Read twice**, on 25 December 2026, by two AI agents who did not see each other's answer. They agreed on every value for 17 schools. Penn State's guide names two blues, and we take the one in the university's mark.

Colors never stand alone (rule A11Y-2): Indiana and USC use the very same red, `#990000`, and seven of the 18 schools are red. We use the colors and no logos (rule WORDS-2).

## rivalries.csv

22 real rivalries between Big Ten schools: the name, the sport, what kind of trophy there is and since when, the year of the first meeting where we found it, and who says so on which web page. **Read once so far**, on 24 December 2026, by an AI agent, mostly from the schools' own athletics pages. Each line is read a second time before the site shows it (rule SRC-2).

## Sources

| Source | What we take | Terms | How we get it |
|---|---|---|---|
| Common Data Set, from each of the 18 universities | admissions, number of students, housing, loans, class sizes, graduation | published by each university for the public; facts, quoted with their source | [collected by Colby Witherup Wood](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS). Fetched by `scripts/get_forms.py`, read by `scripts/read_forms.py` |
| [IPEDS](https://nces.ed.gov/ipeds/), National Center for Education Statistics, US Department of Education | name, town and position of each campus; prices of 2024-25; home states of first-years in fall 2024 | US government work | `scripts/get_schools.py`, `scripts/get_federal_numbers.py` |
| [US Census Bureau](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/), population estimates | people in each metro area, July 2025 | US government work | `scripts/get_federal_numbers.py` |
| [NASA POWER](https://power.larc.nasa.gov/) | winter sunshine at each campus, 2001 to 2025 | NASA content is generally [not subject to copyright](https://www.nasa.gov/nasa-brand-center/images-and-media/); credit asked for | `scripts/get_federal_numbers.py` |
| [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/), layer `BlueMarble_ShadedRelief_Bathymetry` | the Earth by day and without clouds, put together from satellite pictures of August 2004, in `apps/web/public/earth/`. It is [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) by NASA Earth Observatory. We made it brighter | as above | `scripts/get_earth.py` |
| [US Census Bureau](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html), boundary file of the states, 2025, for maps of 1 : 20,000,000 | the lines between the 48 states, `state-lines.json` in the same folder | US government work; the Census Bureau asks to be [named as the source](https://www.census.gov/about/policies/citation.html). The lines are simplified on purpose. They help to find a place and are no exact borders | `scripts/get_earth.py` |

NASA asks for these sentences, so they are on the site too:

- **The globe:** "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)."
- **Sunshine** ([how to refer to it](https://power.larc.nasa.gov/docs/referencing/)): "The data was obtained from National Aeronautics and Space Administration (NASA) Langley Research Center's Prediction Of Worldwide Energy Resources (POWER) project funded through the NASA Earth Science Division." We read POWER Climatology, version 2.10.2, on 24 December 2026.

NASA also has [rules for AI](https://www.nasa.gov/nasa-brand-center/images-and-media/), which it calls "super intelligence": what such a program says must not be passed off as NASA's own words, and NASA's emblem must not stand beside a picture that such a program made. Here a script takes the numbers and the pictures straight from NASA, with no AI in between. The site shows no emblem, and says that an AI agent wrote most of its text and code.

The software inside the site has authors too. Their licences are in [third-party-notices.txt](../apps/web/public/third-party-notices.txt), collected by [write_notices.py](../scripts/write_notices.py).

Still to come: rivers and lakes, mountains (USGS) and national parks (National Park Service).
