# The numbers

> **Document Created:** 2026-12-24 08:45 CST
>
> **Document Edited:** 2026-12-25 17:05 CST (built by scripts/build_measures.py; do not edit by hand)

Ten numbers for each of the 18 Big Ten universities, one for each fader. The site reads the same numbers from [data/ten-measures.csv](../data/ten-measures.csv), which also says for each one where it stands at the source. A script builds both from the [readings](../data/readings/); nobody types a number in.

**One real example.** Illinois has 36.6 for "Getting in". That means: in fall 2025, 36.6% of the people who applied were offered a place, 30,384 of 83,045 applicants. The university says so itself, in the form that every university fills in once a year, the Common Data Set. A program read the two counts there. Then an AI agent read them again on the page, without knowing what the program had read. Both read the same.

## All 18 schools

| School | Getting in, % | Campus size | City size | Winter sun, kWh per m² a day | Classmates from afar, % | Living on campus, % | Price, $ | Borrowing, % | Small classes, % | Finishing, % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Illinois | 36.6 | 37,562 | 239,979 | 2.0 | 16 | 37 | 49,646 | 38 | 37.5 | 86.3 |
| Indiana | 75.9 | 38,177 | 165,231 | 2.0 | 43 | 33 | 55,875 | 40 | 34.9 | 80.0 |
| Iowa | 79.9 | 22,965 | 182,711 | 2.1 | 45 | 28 | 46,291 | 51 | 48.5 | 75.8 |
| Maryland | 45.0 | 31,482 | 6,465,724 | 2.4 | 28 | 39 | 57,144 | 31 | 45.0 | 88.3 |
| Michigan | 16.4 | 35,078 | 370,214 | 1.8 | 45 | 26 | 76,274 | 31 | 51.2 | 93.2 |
| Michigan State | 83.2 | 41,197 | 479,722 | 1.7 | 20 | 40 | 56,406 | 45 | no signal | 81.0 |
| Minnesota | 78.9 | 32,632 | 3,790,295 | 2.0 | 29 | 20 | 52,218 | 48 | 36.1 | 85.2 |
| Nebraska | 87.8 | 19,230 | 352,081 | 2.4 | 23 | 52 | 42,704 | 46 | 30.3 | 69.0 |
| Northwestern | 7.5 | 9,018 | 9,434,123 | 1.6 | 78 | 55 | 89,448 | 24 | 76.8 | 96.1 |
| Ohio State | 49.2 | 45,433 | 2,242,028 | 1.9 | 30 | 33 | 54,760 | 42 | 39.4 | 86.6 |
| Oregon | 87.4 | 20,605 | 381,584 | 1.5 | 52 | 27 | 61,209 | 40 | 30.3 | 70.8 |
| Penn State | 55.3 | 42,479 | 157,393 | 1.9 | 43 | 35 | 56,264 | 53 | 32.0 | 85.4 |
| Purdue | 43.4 | 43,356\* | 228,468 | 2.0 | 53 | 40 | 41,614 | 34 | 39.7 | 83.9 |
| Rutgers | 58.6 | 39,272 | 20,112,448 | 2.1 | 15 | 38 | 53,155 | 47 | 34.7 | 84.0 |
| UCLA | 9.4 | 33,534 | 12,844,441 | 3.4 | 13 | 42 | 67,772 | 27 | 46.2 | 92.8 |
| USC | 11.2 | 20,609 | 12,844,441 | 3.4 | 48 | 36 | 92,028 | 34 | 60.4 | 90.3 |
| Washington | 41.7 | 32,140 | 4,161,883 | 1.3 | 27 | 24 | 61,614 | 26 | 28.5 | 85.3 |
| Wisconsin | 40.8 | 37,198 | 709,685 | 2.0 | 51 | 25 | 56,227 | 33 | 44.6 | 89.7 |

The numbers stand here exactly as the site prints and compares them. If two schools print the same number, neither gets the points. "No signal" means that the school has not published this number: then nobody gets points either.

## What each number counts

| Number | What it counts | What is better | For | How it was read a second time |
|---|---|---|---|---|
| Getting in | Of all who applied for the first year, how many were offered a place. A low number means that it is hard to get in. | you decide | fall 2025 | An AI agent read the page again by eye, without knowing what the program had read. |
| Campus size | Undergraduates who work toward a degree, full-time and part-time. Graduate students are not in it. | you decide | fall 2025 | An AI agent read the page again by eye, without knowing what the program had read. |
| City size | Everybody who lives in the metro area around the campus: the city, its suburbs, and the counties that are tied to it. | you decide | July 2025 | Added up again, county by county, from another table of the Census Bureau. No difference is allowed. |
| Winter sun | How much sunlight reaches level ground on an average day in December, January or February, clouds included. | you decide | 2001 to 2025 average | Worked out again from the single months. At most 0.05 apart. |
| Classmates from afar | Of the first-year students from inside the US, how many came from another state or a US territory. Students from abroad and those whose home state is unknown are left out. | you decide | fall 2024 | Compared with the school's own form for 2024-25. Below stands where they are more than 1.5 points apart. |
| Living on campus | Undergraduates who live in housing that the university owns, runs or is a partner of. | you decide | fall 2025 | An AI agent read the page again by eye, without knowing what the program had read. |
| Price | Tuition, fees, food and housing for a first-year student from another state, before any aid. It is the basic price: some programs cost more, and health insurance that students can decline is not in it. | less | prices of 2024-25 | Compared with the school's own form or website. Below stands where they are more than $2 apart. |
| Borrowing | Of the graduates who had started there as first-years, how many had ever taken out a loan for it. Loans that their parents took out do not count. It is the share that the form prints, in whole percents. | less | class of 2025 | An AI agent read the page again by eye, without knowing what the program had read. |
| Small classes | Classes for undergraduates with 2 to 19 students, out of all classes with 2 or more. Labs and discussion groups that belong to a bigger class are not counted. | more | fall 2025 | An AI agent read the page again by eye, without knowing what the program had read. |
| Finishing | Of the full-time first-year students who started on a bachelor's degree there in fall 2019, how many had finished it there within six years. Those who finished at another school count as not finished. | more | students who started in fall 2019 | An AI agent read the page again by eye, without knowing what the program had read. |

Six of the ten come from the schools' own forms for 2025-26. City size comes from the US Census Bureau and winter sun from NASA. Price and home states come from the US Department of Education, although the forms ask for them too: in the same form one school prints the price of this year and the next one that of last year, and Northwestern leaves home states empty. The government asks all 18 for the same year.

## What to know about single numbers

The program and the reader by eye both read 543 numbers in the forms, and disagreed about 1. Every difference, here and between two official sources, was looked up at the source. Reading twice finds our mistakes. It does not find those that a school or an agency made itself.

| School | Number | What to know |
|---|---|---|
| Indiana | question B4 of the form | The AI agent that read the form by eye took 1,530 from the wrong column. The right count is 8,260: 6,612 of 8,260 is the 80.04% that the form prints. |
| Maryland | Classmates from afar | The school's own form says 30% for the same fall. We do not know why. We use the federal number as for every school. With 30% Maryland would draw with Ohio State and be ahead of Minnesota. |
| Michigan State | Small classes | The school has left this question empty since its form for 2023-24. |
| Michigan State | Borrowing | By the form's own counts it would be 45.5%. We show what the form prints as for every school. |
| Minnesota | Price | The university's own page says $156 more. Each of its colleges adds a fee of its own and the page estimates it differently. We use the federal number as for every school. |
| Nebraska | Borrowing | By the form's own counts (1,885 of 3,206) it would be 59%. One of them must be wrong. We show what the form prints as for every school. |
| Oregon | Classmates from afar | The school's own form says 48.9% for the same fall. We do not know why. We use the federal number as for every school. With 49% Oregon would be behind Wisconsin instead of ahead. |
| Penn State | Campus size | Only the campus at University Park. |
| Purdue | Campus size | * Besides West Lafayette this number counts Indianapolis and the smaller Polytechnic sites. The other schools count one campus. We know it from the notes that came with the collected forms. Purdue's own form does not say it. |
| Rutgers | Campus size | Only the campus in New Brunswick. |
| UCLA | Price | Three official papers give three amounts for the fees. They lie at most $109 apart. We use the federal number as for every school. |
| UCLA | Campus size | Another table of the same form says 26,983 because it leaves out the first-years. |
| USC | Classmates from afar | The school's own form says 46% for the same fall. We do not know why. We use the federal number as for every school. With 46% no match would end differently. |
| USC | Price | The federal number includes $450 that new students pay once. The university's own page leaves it out. |
| USC | Borrowing | The form counts 1,334 graduates with any loan but 1,386 with a federal loan. One of the two must be wrong. The printed share follows from the first. |
| Washington | Campus size | Another 8,856 undergraduates take classes without working toward a degree. No school's number includes such students. |
