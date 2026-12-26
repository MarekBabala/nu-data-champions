# The standards we keep, and where we do something else

> **Document Created:** 2026-12-24 11:19 CST
>
> **Document Edited:** 2026-12-26 03:18 CST (what has been tested by now)

This is a personal project, made at Northwestern University Libraries, and it follows [Northwestern's coding standards](https://sdcc.entapp.northwestern.edu/llms.txt) as any project of the university would. Our own rules stand in [AGENTS.md](../AGENTS.md). A rule that is quietly broken is worth nothing, so this page says where we do something else, and why.

Words in capitals, such as MUST and SHOULD, mean what the standards [say they mean](https://sdcc.entapp.northwestern.edu/introduction/requirement-levels/index.md): a MUST has no exceptions, a SHOULD needs a good reason for one.

## Where we depart from Northwestern's standards

We read the [general coding standards](https://sdcc.entapp.northwestern.edu/coding-standards/general/index.md) and the [Python page](https://sdcc.entapp.northwestern.edu/coding-standards/python/index.md) on 24 December 2026. The Python page is a draft and says so. For Rust and for plain JavaScript there is no page yet, so we follow those languages' own style guides.

| The standard says | What we do | Why |
|---|---|---|
| Applications for students, faculty and staff MUST use single sign-on | No sign-in at all | We read this rule as not meant for a public page without accounts. The contest also requires "a link that requires no login" |
| Teams SHOULD use the Northwestern GitHub enterprise instance | A personal GitHub account | It is a personal contest entry, and the page's address belongs to that account |
| Applications SHOULD serve their files from a server or CDN that Northwestern controls | GitHub Pages | It needs no server of ours. The page gets everything from its own address and nothing from a third one |
| Web applications SHOULD have error monitoring | None | It would send visitors' data somewhere. The page checks its own results instead, and says so if something is wrong |
| Websites of the university should link to its form "Report a Digital Accessibility Concern" at the foot of each page ([Digital Accessibility Policy](https://www.northwestern.edu/accessibility/digital-accessibility/policies-standards/digital-accessibility-policy.pdf), section VII) | No such link. The page and the README ask people to tell us on GitHub what does not work for them | The policy speaks of websites made for the business of the university, and its office sends each report to the owner of such a site. This is a personal entry at a GitHub address. We keep the level that the policy asks for, WCAG 2.1 AA, all the same. The link comes in before the page moves to an address of the library |
| Lockfiles SHOULD be watched for security updates | [check_versions.py](../scripts/check_versions.py) asks about every library, also those deep inside other ones. We run it by hand before each release | It also knows which holes cannot reach us (below), and stops at every new one |
| Release notes SHOULD be created for each release | None yet | The page is still growing. The first finished version gets a number and a note |
| Teams SHOULD choose packages that are actively maintained | `openpyxl` (last release June 2024) and its helper `et-xmlfile` | They read Excel files that never change, on our own computer. No security hole is known, and a reader of our own would be worse |
| Changes SHOULD be reviewed by a peer | An AI agent that did not write the change reviews it first, then Marek Babala | A team of one, which the standard allows for |
| New Python tests SHOULD be written in the style of pytest (draft) | Python's own `unittest` | It needs no extra package, and pytest can run these tests too |

## Where we do not keep our own rules yet

| Rule | What is missing | Until when |
|---|---|---|
| A11Y-4 | Nobody has used the page with a screen reader yet, or on a real iPhone. What was tested: axe-core, the keyboard, a narrow phone, 400% zoom, letters twice as large, looser letters (WCAG 1.4.12), less motion and high contrast, all with an automated browser. With looser letters the names of some towns on the map touch each other; the tables below it hold them too | Before the entry is handed in. Until then the page asks search engines to leave it out |
| SRC-2 | [rivalries.csv](../data/rivalries.csv) was read only once | Before the site shows a rivalry. It decides no result |
| SRC-2 | The positions of the big cities in [cities.csv](../data/cities.csv) come from one source, the Census Bureau, and were read once, by a script | It stays so: they only say where a gray name stands on the map, and decide nothing |
| CODE-1 | The second reading of the forms was made by eye, by AI agents, so no script can repeat it. [READ-BY-EYE.md](READ-BY-EYE.md) says how to do it again | It stays so: a second script would repeat the mistakes of the first |

## Security holes we know of and live with

`uv run scripts/check_versions.py` asks a public list about all our libraries. On 24 December 2026 it knew three things about ours. None of them can reach a visitor. A new one stops the script until somebody has looked at it.

| Library | How it gets here | Why we live with it |
|---|---|---|
| Pillow 13.0.0 | Python, for the pictures of the Earth | Only its ImageMath is affected, which we do not use. No repaired version is out yet |
| heapless 0.8.0 | deep inside the physics engine | Nine notes about parts that the engine does not use. It takes one kind of list from it, for a job we never ask for |
| css-what 7.0.0 and domutils 3.2.2 | Astro uses them to tidy up drawings | They run only while the site is built, and only on our own files |
