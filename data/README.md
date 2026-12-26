# The numbers, and where they come from

> **Document Created:** 2026-12-24 02:55 CST
>
> **Document Edited:** 2026-12-25 18:46 CST (the counts for the crowds, the big cities, and what a yes means)

This folder holds the checked tables that the site reads. **To see the ten numbers behind the faders, open [The numbers](../docs/THE-NUMBERS.md). The counts of the crowds are in [admissions.csv](admissions.csv).** The files the universities published are not ours to give away. Northwestern IT Research Computing and Data Services shows [all of them](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS), and `uv run scripts/get_forms.py` fetches them into the folder `BigTen_CDS/`.

## How a number gets here

1. **Read it once, by a program.** [read_forms.py](../scripts/read_forms.py) reads six questions in the 18 forms for 2025-26. [get_federal_numbers.py](../scripts/get_federal_numbers.py) gets what the forms cannot tell us from the US government.
2. **Read it a second time, in another way.** An AI agent [reads the same pages by eye](../docs/READ-BY-EYE.md) without knowing what the program found. A government number is held against a second official source.
3. **Compare.** [build_measures.py](../scripts/build_measures.py) stops at every difference that nobody has looked at, and at every missing number without a reason. If all is well it writes `ten-measures.csv`. [build_admissions.py](../scripts/build_admissions.py) does the same for `admissions.csv`.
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

## admissions.csv

How many first-year students applied to each of the 18 schools for fall 2025, how many of them were offered a place, and how many then enrolled. 18 rows, in the order of `schools.csv`. The crowds on the map at the top of the page are drawn from these three counts: one figure for each application. Built by [build_admissions.py](../scripts/build_admissions.py) from the [readings](readings/).

**One real example.** Northwestern: 52,676 applied, 3,933 were admitted, and 2,139 enrolled.

| Column | Meaning |
|---|---|
| `school` | whose numbers |
| `applied` | first-time first-year students who applied |
| `admitted` | those of them who were offered a place |
| `enrolled` | first-time first-year students who then enrolled, full-time and part-time together |
| `as_of` | the time it describes: fall 2025 |
| `source`, `where`, `url` | the document, the place inside it, and the web address |
| `checked` | how the three counts were read a second time |
| `note` | what else a visitor should know about this school's counts. Usually empty |

No cell holds a comma, and long numbers in a `note` are written `52_676`, as in `ten-measures.csv`.

### What the three counts mean

- **First-time, first-year** means people who start college for the first time. Transfer students are not in it. All three counts come from the same question, C1 of the form.
- **An application is not a person.** One person sends applications to several schools, and counts once at each of them. So the 1,313,075 applications in all are not 1,313,075 different people. Each count says how many applied at that one school.
- **Not admitted is not always a no.** The form counts those too who stayed on a waiting list, and those whose application was withdrawn. So the page says how many got a yes, and only that the others "were not selected".
- **Admitted but did not enroll** is what remains when you take the enrolled from the admitted. At Northwestern that is 1,794 students. The forms do not say why they did not enroll, and we do not guess (rule VIZ-5).
- Each count is at most as big as the one before it, because those who enrolled are a part of those who were admitted, and those are a part of those who applied. `check_data.py` refuses a row where it is not.

### How it was read twice

- Each count is the sum of three lines of the form: men, women, and unknown sex. Several forms leave the line of unknown sex blank, and we count it as nobody. We can tell that this is right, because every total that such a form prints in its other table, by home state, is the same.
- **Applied and admitted** were read as the ten measures are. The program read the three lines of each. An AI agent read them again by eye without seeing the program's numbers.
- **Enrolled** was read in two different ways, because the form counts the same students in two tables. The program read the three lines by sex. The AI agent read the other table, "Enrollees by Status", with six numbers (full-time and part-time, men and women and unknown), and added them up. At UCLA that table is empty, so both read the lines by sex. The two sums are the same for all 18 schools. Sixteen forms also print a total of those who enrolled in their table by home state, and it says the same. Northwestern leaves that table empty. UCLA prints 0 in it, although the lines by sex are complete.
- Those who enrolled were counted by two AI agents at four schools (Michigan, Ohio State, Rutgers and UCLA), and by one at the other 14. [How the agents read](../docs/READ-BY-EYE.md#what-to-read)
- Illinois prints the six numbers of its table by status beside the wrong labels. They add up all the same, and a note says so. USC's two tables put one student in different places and add up to the same 3,759. Michigan and Rutgers both have 8,178 enrolled. That is a coincidence: each comes from its own numbers.
- **Purdue has an asterisk.** Its form has a price list for West Lafayette, one for Indianapolis and one for the smaller Polytechnic sites. So its three counts very likely hold all of these places, while the other schools count one campus. It is not proven, because the question itself does not say so. What speaks for it: question B2 of the same form counts the same 9,656 first-years among its 43,356 undergraduates, and that number holds these places too, say the [notes on the forms](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS/README.md).

## cities.csv

The 40 biggest metropolitan areas of the 48 states that lie together, each with the city that its name begins with: the Chicago of "Chicago-Naperville-Elgin, IL-IN". 40 rows, the biggest first. The map at the top of the page names those that have room, so that somebody who does not know where Evanston lies can find the way. Made by [get_cities.py](../scripts/get_cities.py) from three files of the US Census Bureau. A city here is a signpost. No result and no count depends on it. It decides only where the map keeps room for a name.

**One real example.** Chicago: 9,434,123 people lived in its metro area on 1 July 2025 (the estimate of the Census Bureau), and the Census puts the city at 41.8370 north and 87.6849 west.

| Column | Meaning |
|---|---|
| `city` | the name as people say it: "Nashville", not "Nashville-Davidson metropolitan government (balance)" |
| `state` | its state, with two letters |
| `people` | people in the whole metro area, not in the city alone |
| `lat`, `lon` | the position of the city, in degrees with four decimals, which is about ten metres. West of Greenwich is below zero |
| `source`, `where`, `url` | the two Census files. `where` names the metro area with its CBSA number, and the place with its GEOID. `url` holds two addresses, with a space between them |

No cell holds a comma, as in the other tables.

### What we chose, and why

- **A rule picked the cities, so that nobody picked them by taste.** The 40 metro areas with the most people, and the first-named city of each. Alaska, Hawaii and Puerto Rico are left out, because the map shows the 48 states. Metro divisions and the smaller micropolitan areas do not count. If the 40th and the 41st area had the same number of people, no rule could pick one, and the script stops.
- **The state in the title says which city.** Several states have a city named Washington, and Oregon and Maine each have a Portland. The title "Portland-Vancouver-Hillsboro, OR-WA" names Oregon first, so it is that Portland. The script stops where it finds no city or two.
- **The position is the Census Bureau's own point for the place**, from its Gazetteer. It is no city hall and no street. It is a point that the Census works out from the shape of the place.
- **San Francisco is in the table, but the map leaves it out.** The Census puts the middle of San Francisco into the Pacific, because the far Farallon Islands belong to the city. A name in the sea would be wrong, and we do not move a number to make a picture look better (rule SRC-1). So the row stays as the Census gives it, and `AT_SEA` in [place-crowds.js](../apps/web/tools/place-crowds.js) keeps the city off the map.
- **The map names 12 cities at most.** The crowds make room for New York, Boston and Atlanta, because people look for them first. The other names go where they touch nothing else, the biggest city first. [place-crowds.js](../apps/web/tools/place-crowds.js) finds the places.

### How it was read

- **The estimate is read twice.** Each metro area has its estimate in one Census file, and the estimates of its counties are in another. The script adds the counties up, and stops where the sum is not the same.
- **The position is read once**, as the Gazetteer prints it. It decides nothing. `check_data.py` refuses a position outside the 48 states, which is what a lost minus sign would cause.
- **`uv run scripts/get_cities.py --check`** reads the Census again, and says whether the table is out of date and whether a newer Gazetteer is out. It needs the internet, so `scripts/check.sh` leaves it out.

## schools.csv

The 18 schools: official name, town and state, public or private, and the position of the campus. Written by [get_schools.py](../scripts/get_schools.py) from the government's directory of all US colleges (IPEDS, 2025 edition). The 18 white dots and the two poles on the globe stand on these positions, and so do the town dots on the map at the top of the page. USC and UCLA share one dot there, Los Angeles.

## school-colors.csv

The two official colors of each of the 18 schools, as hex values for the web and with the Pantone number where the guide names one. They come from the brand guides of the universities themselves. **Read twice**, on 25 December 2026, by two AI agents who did not see each other's answer. They agreed on every value for 17 schools. Penn State's guide names two blues, and we take the one in the university's mark.

The 18 crowds at the top of the page wear them. Colors never stand alone (rule A11Y-2): Indiana and USC use the very same red, `#990000`, and seven of the 18 schools are red. We use the colors and no logos (rule WORDS-2).

## rivalries.csv

22 real rivalries between Big Ten schools: the name, the sport, what kind of trophy there is and since when, the year of the first meeting where we found it, and who says so on which web page. **Read once so far**, on 24 December 2026, by an AI agent, mostly from the schools' own athletics pages. Each line is read a second time before the site shows it (rule SRC-2).

## Sources

| Source | What we take | Terms | How we get it |
|---|---|---|---|
| Common Data Set, from each of the 18 universities | admissions, number of students, housing, loans, class sizes, graduation | published by each university for the public; facts, quoted with their source | [collected by Colby Witherup Wood](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS). Fetched by `scripts/get_forms.py`, read by `scripts/read_forms.py` |
| [IPEDS](https://nces.ed.gov/ipeds/), National Center for Education Statistics, US Department of Education | name, town and position of each campus; prices of 2024-25; home states of first-years in fall 2024 | US government work | `scripts/get_schools.py`, `scripts/get_federal_numbers.py` |
| [US Census Bureau](https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/), population estimates | people in each metro area, July 2025, and the same added up from its counties, as a second reading. For `cities.csv` the 40 biggest areas of the 48 states | US government work; the Census Bureau asks to be [named as the source](https://www.census.gov/about/policies/citation.html) | `scripts/get_federal_numbers.py`, `scripts/get_cities.py` |
| [US Census Bureau](https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html), Gazetteer of places, 2026 | the name and the position of the first-named city of each of those 40 areas, in `cities.csv` | US government work; named as the source, as above | `scripts/get_cities.py` |
| [NASA POWER](https://power.larc.nasa.gov/) | winter sunshine at each campus, 2001 to 2025 | NASA content is generally [not subject to copyright](https://www.nasa.gov/nasa-brand-center/images-and-media/); credit asked for | `scripts/get_federal_numbers.py` |
| [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/), layer `BlueMarble_ShadedRelief_Bathymetry` | the Earth by day and without clouds, put together from satellite pictures of August 2004, in `apps/web/public/earth/`. It is [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) by NASA Earth Observatory. We made it brighter | as above | `scripts/get_earth.py` |
| [US Census Bureau](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html), boundary file of the states, 2025, for maps of 1 : 20,000,000 | the lines between the 48 states, `state-lines.json` in the same folder | US government work; the Census Bureau asks to be [named as the source](https://www.census.gov/about/policies/citation.html). The lines are simplified on purpose. They help to find a place and are no exact borders | `scripts/get_earth.py` |

NASA asks for these sentences, so they are on the site too:

- **The globe:** "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)."
- **Sunshine** ([how to refer to it](https://power.larc.nasa.gov/docs/referencing/)): "The data was obtained from National Aeronautics and Space Administration (NASA) Langley Research Center's Prediction Of Worldwide Energy Resources (POWER) project funded through the NASA Earth Science Division." We read POWER Climatology, version 2.10.2, on 24 December 2026.

NASA also has [rules for AI](https://www.nasa.gov/nasa-brand-center/images-and-media/), which it calls "super intelligence": what such a program says must not be passed off as NASA's own words, and NASA's emblem must not stand beside a picture that such a program made. Here a script takes the numbers and the pictures straight from NASA, with no AI in between. The site shows no emblem, and says that an AI agent wrote most of its text and code.

The software inside the site has authors too. Their licences are in [third-party-notices.txt](../apps/web/public/third-party-notices.txt), collected by [write_notices.py](../scripts/write_notices.py).

Still to come: rivers and lakes, mountains (USGS) and national parks (National Park Service).
