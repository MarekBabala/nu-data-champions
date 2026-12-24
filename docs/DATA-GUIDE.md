# What the data is

> **Document Created:** 2026-12-24 03:34 CST
>
> **Document Edited:** 2026-12-24 11:19 CST (only what was checked, and links that work for everybody)

**In one paragraph.** Every year, American universities fill in the same long questionnaire about themselves, the [Common Data Set](https://commondataset.org/). They do it so that college guides and rankings do not all have to ask separately. It says how many people applied and how many got in, who the students are, what a year costs, who gets help paying, how big the classes are, and how many finish. We have those answers from all 18 Big Ten universities, for up to twenty years: 335 files. 254 of them come from the schools' own websites, and 81 from the Internet Archive, because the school no longer shows them.

## In four paragraphs

**What it is.** The questionnaire has ten sections, A to J. The questions stay nearly the same from year to year and from school to school, and that is the treasure: two schools, one question, two numbers. Each school fills it in by itself, because it wants to, and publishes it on its own website.

**What it tells us.** How hard it is to get in, and what the school says it looks at. How many students there are, and where they come from. The price before any help, and how much help there was. How many classes are small and how many are huge. How many first-years come back, and how many have a degree after six years.

**What it does not tell us.** Whether teaching is good, whether people are happy, or what they earn later. There is nothing about sports. It never says why a number changed. And it counts classes, not seats: at UCLA 46% of the classes in fall 2025 had fewer than 20 students, but those classes held less than a fifth of the seats, because one lecture with 300 people counts as a single class. (Our own sum from question I3. For the seats we took the most that is possible for the small classes, and the least for the rest.)

**What we can do with it.** Compare two schools on the same question in the same year. Follow one school over time. And let visitors say what matters to them, which is what this project is about. Four of our ten questions need another source. The questionnaire does not ask about the city or the weather, so we use the US Census Bureau and NASA. It does ask for prices and home states, but the schools answer for different years or not at all, so we use the US Department of Education. All the results stand in [The numbers](THE-NUMBERS.md).

## One number, from the file to the tower

1. In its form for 2025-26, Northwestern answers question C1: 52,676 people applied, 3,933 were admitted.
2. We divide: 3,933 of 52,676 is 7.466%.
3. The page prints **7.5%**, and compares exactly what it prints. For Illinois it is 36.6%.
4. Out of 100%, that makes a tower one and a half blocks high for Northwestern and a little over seven for Illinois. A full tower has 20 blocks.
5. You push the fader *Getting in* up to +4: "I want a school that is easier to get into, and I care a bit." Illinois takes 4 points. Pull it down to −4, "I want it to be selective", and Northwestern takes them.

The number did not change. What you want did.

## The ten sections

| Section | It asks about | We use | Can two schools be compared? |
|---|---|---|---|
| A | name, address, kind of school | — | nothing to compare |
| B | how many students, how many stay and finish | campus size (B1), finishing (B4 to B21) | Yes. Purdue counts more places from 2024-25 on |
| C | applying, and what counts | getting in (C1) | Yes |
| D | students who come from another college | — | — |
| E | programs on offer | — | yes or no answers only |
| F | life on campus | living on campus (F1). For home states: as a second source only | Yes, with care: some schools repeat an old answer for years |
| G | what a year costs | as a second source only (G1) | Only for the same school year, see below |
| H | help with paying, and debt | borrowing (H5) | Yes. Not "percent of need met" |
| I | teachers and class sizes | small classes (I3) | Yes, as a share. Not as a number of classes |
| J | which subjects degrees are in | — | — |

"—" means that we do not use it, and have not looked into it.

## What is missing

18 schools and 20 years would make 360 files. We have 334 of those, plus one that is already for fall 2026 (UCLA). These 26 are missing:

| School | Missing years (fall) |
|---|---|
| Penn State | 2006 to 2008, 2010 to 2018 |
| USC | 2006 to 2010 |
| Washington | 2006, 2007, 2010, 2018, 2019 |
| Rutgers | 2008, 2010, 2011 |
| Maryland | 2006 |

Some answers are missing inside a file. For the newest forms that matter to us: Michigan State has left class sizes blank since 2023-24, Northwestern left the 2025 out-of-state share blank, and Wisconsin and Minnesota often leave prices blank. On the page such a gap will say "no signal", never a zero.

## Do not compare these

| Tempting | Why not |
|---|---|
| "Percent of need met" | Each school defines need in its own way. Rutgers reported 47% in its form for 2020-21, and 12% in the one for 2022-23 |
| Prices from two forms of the same year | A form can print this year's price or next year's. The label on the page decides |
| Purdue before and after 2024-25 | It now includes Indianapolis and the Polytechnic sites, so everything jumps |
| Numbers of classes | Schools count labs and discussion groups differently. Shares hold up better |
| Class sizes in fall 2020 and 2021 | Teaching moved online, and several schools report almost no large classes |
| Degrees awarded per year | Some schools count a second major as a second degree |

## Read more

- [The numbers](THE-NUMBERS.md): all 18 schools, all ten numbers, on one page
- [data/README.md](../data/README.md): the tables the site uses, and where each number comes from
- [All 335 files](https://github.com/nuitrcs/GenAICoP/tree/110740bfb6b2537848e6d8cdbca3d8c0290d6d23/BigTen_CDS), and how Colby Witherup Wood found them, school by school. `uv run scripts/get_forms.py --all` fetches them
