# The engine: why not Unreal?

> **Document Created:** 2026-12-24 02:57 CST
>
> **Document Edited:** 2026-12-26 03:11 CST (the way back up to the map, and who worked out the curve)

**In short: we build our own small engine from open-source parts, and it does what we need.** Unreal is a wonderful tool for the wrong job here. It is not open source, its version for web pages is two weeks old and experimental, and a visitor would download 75 MB or more before seeing one number. Our programs weigh less than 1 MB together.

The feeling of a big engine is still there: a crowd of more than a million tiny people, a globe that turns in the light of the sun, and towers that really fall. Goat Simulator was indeed made with Unreal, but what made it funny was its [physics](https://en.wikipedia.org/wiki/Goat_Simulator): things that fall over. We have real physics too, with a dial for how silly it gets.

## What we compared

All sizes are what a visitor downloads, checked on 24 December 2026.

| Engine | Open source? | First visit | Words a screen reader can read | Runs on GitHub Pages |
|---|---|---|---|---|
| Unreal 5.9, web version | [No](https://www.unrealengine.com/news/whats-changing-in-the-unreal-engine-eula-with-5-9) | about 75 MB for [this sample](https://www.tsiliopoulos.com/TPPWeb590/), by its own list of files. Unpacked it is 196 MB | None found | Only with a [workaround](https://raw.githubusercontent.com/UnrealEngine/UnrealEngine/5.9.0-release/Engine/Platforms/Wasm/Docs/Deploy.md), and not in every browser |
| Unity 6 | No | not measured | Everything is drawn on one canvas | Yes |
| Godot 4.8 | Yes | 9.6 to 12.1 MB | [Not on the web](https://docs.godotengine.org/en/stable/classes/class_accessibilityserver.html) | Yes |
| Bevy 0.20, all in Rust | Yes | 7.7 MB for one cube | Not yet | Yes |
| Babylon.js 9.40 | Yes | 0.6 to 1.0 MB | Yes, the page's own text | Yes |
| **three.js 0.188** | Yes | **0.17 MB** | Yes, the page's own text | Yes |

Three things decided it:

1. **Clarity and accessibility count.** The [guide for the judges](https://btaa.org/docs/default-source/research-data/btaa-ldw-2026-data-viz-scoring.pdf?sfvrsn=ca4bb12f_1) of the Big Ten round scores both. A game engine paints everything, words too, onto one picture. Nobody can select that text, enlarge it or have it read aloud. In our site every word and number is normal text, and the 3D sits behind it.
2. **It has to be open source,** so that everybody can see how it works and use it again. Epic's own answer to "Can I release my fork under MIT, GPL, or another license?" is ["No."](https://www.unrealengine.com/news/whats-changing-in-the-unreal-engine-eula-with-5-9)
3. **Nobody waits long for a page.** Godot, the best of the open game engines here, is over ten times as heavy as our parts together.

If three.js ever lets us down, Babylon.js is the one to switch to. And Unreal or Blender can still serve as a workshop for scenery, as long as we made the scenery ourselves and export it as `.glb` files.

## What we use instead

Several small engines, each with one job:

| Part | Made of | Its one job | Size to download |
|---|---|---|---|
| **Referee** | our Rust | decides every winner, from the data | 24 KB |
| **Stage** | [three.js](https://threejs.org) and our own scene | draws the picture | 140 KB |
| **Tumbler** | our Rust, with [Rapier](https://rapier.rs) for the physics | makes blocks fall | 0.7 MB, fetched once the words and the picture are there |
| **Crowds** | our own JavaScript, raw WebGL 2 | draws the 18 crowds at the top, one figure for every application or for every student | 11 KB |
| **Page** | [Astro](https://astro.build) | words, faders, desks, tables, the numbers of the crowds and the sheet of the knockout | 90 KB |

The sizes of the Crowds and the Page were measured on 26 December 2026 in the built site, packed as GitHub Pages packs it. With the typeface and NASA's two pictures of the Earth, a first visit comes to 1.4 MB, physics included. A test measures it on every check and fails above 3 MB. GitHub Pages packs files like these for the trip, which we checked, so the sizes hold there too.

The most important line in the project is the one between the first and the third: **the data decides who wins, physics only decides how they fall.** This is not a promise but a wall. The two Rust programs do not know about each other, and every check tries to get through from both sides. The tumbler is handed blocks and a push, never a school or a number, so it could not change a result if it wanted to.

## Your computer does the work

There is no server. The page brings the whole table of numbers with it, and from then on everything happens on the visitor's own machine. Move a fader, and the referee has the new result before the next picture is drawn. That is any match between two of the 18 schools, 153 in all, and a knockout of all 18.

Rust makes this possible. It is a language for fast programs, and WebAssembly is the form in which a browser can run them. Measured on 24 December 2026, on a desktop computer from 2020 (Intel i7-10700K): one whole tournament takes about a millionth of a second, and one match with a million different sets of wishes takes 33 thousandths of a second. So the page can answer questions nobody would sit through otherwise: set the faders at random a million times, and count who wins.

The page also checks itself. The same referee works out the examples twice, once when the site is built and once in the visitor's browser. If they differ, the page says so and shows no result. And a test tries 3,000 random settings of the faders against the same rules written a second time, in a few lines of JavaScript, to see that both always agree.

## Does the draw decide who wins?

In the knockout the 18 schools are put on the sheet by lot. That raises a fair question: is the champion the best school for these wishes, or was it lucky?

**Often luck has no part in it.** If one school beats each of the other 17, it wins whatever the draw is. The program [luck.rs](../crates/referee/examples/luck.rs) tried 3,000 random sets of wishes with 1,000 draws each: for 63 of 100 sets, one school won every time. The three examples on the page are like that too.

**Sometimes luck decides.** Then the schools beat each other in a circle: A beats B, B beats C, and C beats A. For the wishes behind "Try a close race" (price, finishing, city size and winter sun) Rutgers wins 47 of 100 draws and UCLA 40.

So the page does not only shuffle. After every change of a fader it plays all 10,000 draws that the key "Randomize" can pick from, and says how many each school wins. That takes about 3 thousandths of a second, measured on 25 December 2026 in Chrome, on the same computer as above. Every draw has a number, and the same number always gives the same draw, so a test can play each of them again.

If a game is tied, the school with the better record goes on: more wins in the matches against all 17 others, or with as many wins more points. If even that is the same, the luck of the draw decides. The page says so where it happens in the final.

## The crowds at the top

The page opens with 18 round crowds on a map of the 48 states. **Each figure in a crowd is one application**: 1,313,075 in all, and all 18 crowds on one scale. A plain circle says "many". Only when you come down to it and find that it is made of people do you feel how many.

**How it is drawn.** For each school the page asks the graphics card for one thing: "draw this many points". It sends no list of places. The card counts the points, 0, 1, 2 and so on, and a small program of ours, a shader in [people.js](../apps/web/src/crowds/people.js), works out from the number alone where that figure stands and how it looks:

- **Where:** like the seeds of a sunflower. Each number is one golden angle further round and a little further out, so a crowd is a full, even circle, however many people are in it.
- **Who:** the first numbers are those who enrolled, then the others whom the university selected, then the rest. At Northwestern, figures 0 to 2,138 are the 2,139 who enrolled, and figures 2,139 to 3,932 are the other 1,794 who were selected.
- **Mixed, then gathered:** before anybody has decided, the figures stand mixed. A second small program shuffles the numbers so that no two figures stand in the same place. Then they walk to the others who gave the same answer.
- **A dot, then a person:** from far away a figure is a dot that covers just its own place. Close up, the same program draws a person: a head, a coat and two legs, and for those who enrolled a cap in the second color of the school, each one worked out as a distance to a shape, with no picture file. The eye tips from straight above down to the horizon as you come near.

The program decides nothing and counts nothing. The page gives it the three counts of each school, taken from [admissions.csv](../data/admissions.csv), and the same number always gives the same figure, so a crowd does not change between two pictures.

**Two questions, one map.** The title of the map is a menu. "Who says no to whom?" shows the applications, and "Who reaches the finish line?" shows the 113,116 students who began in fall 2019, from [finishing.csv](../data/finishing.csv). The program is the same: a crowd still gets three counts, only their meaning changes. For the students each crowd parts into two slices, those with a Pell grant and those without, and everybody who finished gets a cap. There were more than eleven times as many applications as students who began, so a student gets eleven times the room of an application (`ROOM` in [map.js](../apps/web/src/crowds/map.js)). Within one question all 18 crowds have one scale. The words of both questions stand in [topics.js](../apps/web/src/crowds/topics.js).

**Crowd surfing.** From one crowd to the next the eye rises, crosses the map and comes down again, higher when the way is longer, on a curve that Jarke J. van Wijk and Wim A. A. Nuij worked out for just this in 2003 ([flight.js](../apps/web/src/crowds/flight.js)). The way back up takes as long as it is far, so whoever turns back at once is back at once. With "reduce motion" the eye is simply there.

**Pies made of people.** The same figures can stand in slices instead of rings. A slice has the share of its answer, so its people are as many as before, only somewhere else.

**Why not three.js?** It is the right tool for the stage and the wrong one for this:

1. **The list.** three.js wants a list of places for a cloud of points. At 8 bytes a figure that is more than 10 MB to make and to send, before the first crowd stands. Counting needs no list.
2. **The order.** The crowds come first, and words and numbers come before 3D (rule WEB-6). So the page loads the stage, 140 KB, only when the part below the crowds comes near (`near()` in [main.js](../apps/web/src/main.js)). The script of the crowds is 11 KB.
3. **The job.** A crowd is one small shader program and 18 calls to draw. three.js is made for scenes with things, lights and cameras, and here we would use hardly any of that.

**If it does not work,** the crowds are the part that goes first. Without JavaScript or WebGL 2, or on a computer that needs more than 140 milliseconds for one picture, the page keeps the plain circles, three for each school. It does not have to draw all the people to find that out, which would stop such a computer for a second or two: it begins with one of 64, and only a computer that is quick with those gets four times as many. With "reduce motion" nobody walks, and the story jumps from one moment to the next. The words and the tables of all numbers are there in every case, 54 for the applications and 108 for the students. And while nothing moves, nothing is drawn.

**The words come first.** The picture of the people starts only after the browser has painted the first words. And the lines of the states are 150 short pieces, not one line around the whole country: a browser paints a page in tiles, and for each tile it went through the whole line again. In pieces, and without the points that move a line by less than a third of a dot, the first words come a fifth sooner.

## Is WebAssembly ready?

Yes. Every browser that matters has run it for years, and both our programs already work.

| | Chrome | Firefox | Safari |
|---|---|---|---|
| [WebAssembly itself](https://developer.mozilla.org/en-US/docs/WebAssembly) | since version 57 | since 52 | since 11 |
| The faster kind we use, which works on four numbers at once | 91 | 89 | 16.4 |

One newer thing we leave alone for now is **WebGPU**, the next way for a web page to draw in 3D. three.js can use it, but the code is heavier (0.28 instead of 0.17 MB) and it is still missing in Firefox on Mac and Linux. We draw with WebGL 2, which every current browser has. The change can be made later without touching the Rust.

## If something does not work

The page is built in layers. Each one works without the ones above it.

| Layer | If it is missing |
|---|---|
| 4. Falling blocks | the losing tower turns pale instead |
| 3. The 3D picture | the same numbers are in the faders and the table |
| 2. Live results, in Rust | the page keeps the result it was built with, and says that the faders are switched off |
| 1. Words and a table, plain HTML | this layer is always there. It holds the crowds as plain circles, with all their numbers |

So we build from the bottom up, and there is something good to hand in at any time.

The picture itself has steps too. The turning globe is most of the work. When a computer is too slow for it, the page draws what moves with fewer dots, in up to four steps. As soon as nothing moves, the picture is drawn once more, as sharp as the screen allows. If fewer dots are not enough, the globe no longer flies from town to town but jumps there. Only if even the falling towers are too much does the picture stand still. A match that is being played then ends at once, with its result. And while nothing moves, nothing is drawn, so a page that rests leaves the computer in peace.

## How to read the Rust

Start in the terminal. No browser needed:

```bash
cargo run -p referee --example one_match     # one real match, told measure by measure
cargo run -p tumbler --example knock_over    # one tower falling, at six settings of the dial
```

Then read in this order. Every file is short and starts by saying what it is for.

| Read | You will learn |
|---|---|
| [referee/src/lib.rs](../crates/referee/src/lib.rs) | the game in five steps, and how a Rust program is split into files (`mod`) |
| [league.rs](../crates/referee/src/league.rs) | a `struct`, which is a thing with parts, and how a missing number is handled. What a `League` can do is spread over the next six files, one job in each |
| [duel.rs](../crates/referee/src/duel.rs) | functions, `Option` ("maybe there is an answer"), and tests that sit next to the code |
| [season.rs](../crates/referee/src/season.rs) | how 153 results become a table, and how two schools are compared with one `>` |
| [dice.rs](../crates/referee/src/dice.rs), [draw.rs](../crates/referee/src/draw.rs) | how a computer throws dice, why the same seed always gives the same throws, and how to shuffle fairly |
| [bracket.rs](../crates/referee/src/bracket.rs) | how 18 lines on a sheet become one champion, in a loop that halves a list |
| [search.rs](../crates/referee/src/search.rs) | why it is so fast: do the slow comparison once, then only add |
| [web.rs](../crates/referee/src/web.rs) | the door to JavaScript, and why only plain numbers go through |
| [tumbler/src/dial.rs](../crates/tumbler/src/dial.rs) | the shortest file: one knob turned into gravity, bounce and shove |
| [pile.rs](../crates/tumbler/src/pile.rs) | how to let a library do the hard part |

A good first change: in [dial.rs](../crates/tumbler/src/dial.rs), give the calm end more `bounce`, then run `knock_over` again and compare.

## What could go wrong

| Risk | What we do about it |
|---|---|
| It is slow on an ordinary laptop | Not yet tried on one. The page steps down by itself, see above |
| The graphics card is too weak for a million figures | The page times its first pictures. Above 140 milliseconds, or without WebGL 2, it keeps the plain circles. Not tried on a weak computer |
| A browser other than Chrome shows something else | Tried on 25 December in Firefox 162 and in the engine of Safari 27.2, at laptop and phone size: same results, same picture, and the menus, the keyboard, a mouse and a finger work. A match was played to its end in both. [A test](../apps/web/tests/other-browsers.test.js) repeats this wherever these two are installed. GitHub visits the page only in Chrome. A real iPhone is still to be tried |
| 3D pieces made elsewhere are too heavy | None are in the site yet. Each will have a limit, and a script will check it before the piece gets in |
| Somebody has an old browser | The page is made for Chrome 124, Firefox 128, Safari 17.4 and everything newer. All three are from 2024. Older ones lack something that we use: Chrome [faders that stand upright](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/range#browser_compatibility), Firefox [lengths with a name of their own](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@property#browser_compatibility), and Safari [a way to wait until one of two things happens](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/any_static#browser_compatibility). There the page may look untidy, or stay at layer 1. Not tried |
| A new version of a library breaks something | Exact versions are fixed in the project. From 8 January until the contest we upgrade only to close a security hole |
