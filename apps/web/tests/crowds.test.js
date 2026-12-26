/**
 * Tries "Who says no to whom?", the first part of the page: its numbers, its words, its map and its people.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:53 CST
 * - Created with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort not reported
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (surfing, state lines, and calm rows)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the first thing that a visitor sees says that the universities said yes to 43 of every 100 applications and
 * the students to 23 of every 100 offers. If one count, one circle or one line were wrong, the whole page would start with a
 * wrong story. So the table is read here a second time, by another way than the page reads it, and the page is held
 * against it: its words, its circles, the line from each crowd to its town, the key, the way down into a crowd and back, and
 * the picture of the people themselves. Rules SRC-1, VIZ-2, VIZ-3, A11Y-2, A11Y-3, WEB-3 and WEB-7.
 *
 * Inputs: data/admissions.csv, schools.csv, school-colors.csv and cities.csv, src/crowds/ and tools/place-crowds.js, and the
 * built site in dist/ through tests/browser.js, with Google Chrome.
 *
 * Outputs: passed or failed, and pictures in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test crowds`, in apps/web
 *
 * Chrome draws without a graphics card here. So a picture of 1.3 million people takes it more than 140 milliseconds, and
 * the page rightly decides that this computer is a slow one. Where a test needs the living picture all the same, its tab
 * gets a clock that moves by one millisecond at every look, like that of a fast computer.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { edge, GRAY, PAPER, pale, RIM } from '../src/crowds/colors.js';
import { onMap, pieces, ROOM, radius, simpler, stateLines } from '../src/crowds/map.js';
import places from '../src/crowds/places.json';
import { SAMPLE, sample } from '../src/crowds/sample.js';
import { hardest, headline, inOneLine, ofHundred, told, written } from '../src/crowds/words.js';
import { fromFile, landmarks, problems as lyingOnSomething, readSchools } from '../tools/place-crowds.js';
import { inPhoto, LIMIT, openBrowser, ownClock, shot, turn, undrawn } from './browser.js';

const TOOL = `${import.meta.dir}/../tools/place-crowds.js`;

/** The rows of a table in data/, read here and not by the page. No cell holds a comma. */
function table(name) {
  const [head, ...rows] = readFileSync(`${import.meta.dir}/../../../data/${name}`, 'utf8')
    .trim()
    .split('\n');
  const columns = head.split(',');
  return rows.map((row) => Object.fromEntries(row.split(',').map((cell, i) => [columns[i], cell])));
}

/** 52676 as 52,676, without the help of the program that the page uses. */
const commas = (number) => String(number).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** So many of every hundred, in whole numbers, worked out with whole numbers only. Halves go up. */
const hundred = (part, whole) => Math.floor((200 * part + whole) / (2 * whole));

const COLORS = new Map(table('school-colors.csv').map((row) => [row.school, row.primary]));
const TOWNS = new Map(table('schools.csv').map((row) => [row.school, row]));
/** The 18 schools with their three counts and their towns, from the tables. The table calls selected "admitted". */
const SCHOOLS = table('admissions.csv').map(({ school, applied, admitted, enrolled }) => ({
  name: school,
  applied: Number(applied),
  selected: Number(admitted),
  came: Number(enrolled),
  main: COLORS.get(school),
  ...TOWNS.get(school),
  place: `${TOWNS.get(school).town}, ${TOWNS.get(school).state}`,
}));
const COUNTS = ['applied', 'selected', 'came'];
const LABELS = ['Applied', 'Selected', 'Decided to attend'];
const sum = (what) => SCHOOLS.reduce((all, school) => all + school[what], 0);
const ALL = { applied: sum('applied'), selected: sum('selected'), came: sum('came') };
const NORTHWESTERN = SCHOOLS.find(({ name }) => name === 'Northwestern');
/** Where the dot of a school's town lies on the Earth. Two schools in one city share one dot: that of the first. */
const townOf = ({ place }) => SCHOOLS.find((school) => school.place === place);

/** The three sentences of the page, for one school or for all of them. The sentences are written here a second time. */
const sentences = ({ name, applied, selected, came }) => [
  name
    ? `${commas(applied)} first-year students applied to ${name} for fall 2025.`
    : `${commas(applied)} first-year applications went to the 18 universities for fall 2025.`,
  `${name ?? 'The universities'} said yes to ${commas(selected)} of ${commas(applied)} applications. The other ${commas(applied - selected)} were not selected.`,
  name
    ? `${commas(came)} of the ${commas(selected)} students that ${name} selected decided to attend. The other ${commas(selected - came)} did not enroll.`
    : `The students said yes to ${commas(came)} of ${commas(selected)} offers. The other ${commas(selected - came)} were not taken up.`,
];
const HEADLINE = [
  'Together, the 18 Big Ten universities said yes to 43 of every 100 first-year applications for fall 2025.',
  'Then the students said yes to 23 of every 100 offers.',
  // Without this sentence the 23 looks like a verdict on the schools. It has to be low, because offers outnumber students.
  'Nobody can take two.',
];

/** The five numbers in a row of the table at the end of the part. */
const tableRow = ({ applied, selected, came }) => [
  commas(applied),
  commas(selected),
  commas(came),
  String(hundred(selected, applied)),
  String(hundred(came, selected)),
];

describe('the numbers and the words, without a browser', () => {
  test('43 of every 100 applications and 23 of every 100 offers got a yes, as the table says', () => {
    expect(SCHOOLS).toHaveLength(18);
    expect([hundred(ALL.selected, ALL.applied), hundred(ALL.came, ALL.selected)]).toEqual([43, 23]);
    expect(headline(ALL)).toEqual(HEADLINE);
  });

  test('the forms count waiting lists and withdrawn applications too, so no sentence says that anybody was turned down', () => {
    const everything = [
      ...headline(ALL),
      hardest(SCHOOLS),
      ...[ALL, ...SCHOOLS].flatMap((one) => [0, 1, 2].map((act) => told(one, act))),
    ];
    expect(everything.filter((sentence) => /turned down|said no|reject|refus/i.test(sentence))).toEqual([]);
  });

  test('the school that heard yes most often is named, and it did not hear it from everybody', () => {
    const share = ({ came, selected }) => came / selected;
    const [best] = [...SCHOOLS].sort((one, other) => share(other) - share(one));
    expect([best.name, hundred(best.came, best.selected)]).toEqual(['Northwestern', 54]);
    expect(hardest(SCHOOLS)).toBe('Northwestern heard yes most often: from 54 of every 100 students it had selected.');
  });

  test('a number of every hundred is rounded to the nearest whole one, and a half goes up', () => {
    const cases = [
      [1, 2, 50],
      [1, 3, 33],
      [2, 3, 67],
      [1, 8, 13],
      [3, 8, 38],
      [0, 9, 0],
      [9, 9, 100],
      [569_675, 1_313_075, 43],
    ];
    for (const [part, whole, expected] of cases) expect(ofHundred(part, whole)).toBe(expected);
    for (const { applied, selected, came } of SCHOOLS) {
      expect(ofHundred(selected, applied)).toBe(hundred(selected, applied));
      expect(ofHundred(came, selected)).toBe(hundred(came, selected));
    }
  });

  test('numbers are written with commas, and the sentences say what the table says', () => {
    expect([written(0), written(999), written(1000), written(1_313_075)]).toEqual(['0', '999', '1,000', '1,313,075']);
    expect(written(NORTHWESTERN.applied)).toBe('52,676');
    for (const [act, sentence] of sentences(ALL).entries()) expect(told(ALL, act)).toBe(sentence);
    for (const school of SCHOOLS)
      for (const [act, sentence] of sentences(school).entries()) expect(told(school, act)).toBe(sentence);
    expect(told(NORTHWESTERN, 1)).toBe(
      'Northwestern said yes to 3,933 of 52,676 applications. The other 48,743 were not selected.',
    );
    expect(told(NORTHWESTERN, 2)).toBe(
      '2,139 of the 3,933 students that Northwestern selected decided to attend. The other 1,794 did not enroll.',
    );
  });

  test('a crowd that is only heard is told in one line, with its town', () => {
    for (const school of SCHOOLS) {
      const line = `${school.name}, ${school.place}: ${commas(school.applied)} applied, ${commas(school.selected)} selected, ${commas(school.came)} decided to attend.`;
      expect(inOneLine({ ...school, town: school.place })).toBe(line);
    }
    expect(inOneLine({ ...NORTHWESTERN, town: 'Evanston, IL' })).toBe(
      'Northwestern, Evanston, IL: 52,676 applied, 3,933 selected, 2,139 decided to attend.',
    );
  });

  test('a crowd has the area of its applications: one scale for all schools and for all three counts', () => {
    const everyCount = SCHOOLS.flatMap((school) => COUNTS.map((count) => school[count]));
    expect(everyCount).toHaveLength(54);
    expect(ROOM.application).toBeGreaterThan(0);
    for (const people of everyCount) expect((Math.PI * radius(people) ** 2) / people).toBeCloseTo(ROOM.application, 9);
    // Twice as many people take twice the area, so the width grows only by the square root of two.
    expect(radius(2000) / radius(1000)).toBeCloseTo(Math.SQRT2, 12);
    expect(radius(4000) / radius(1000)).toBeCloseTo(2, 12);
    expect(radius(0)).toBe(0);
    const bySize = [...SCHOOLS].sort((one, other) => one.applied - other.applied).map(({ applied }) => radius(applied));
    expect([...bySize].sort((one, other) => one - other)).toEqual(bySize);
  });

  test('the sample in the key is a true crowd: its areas have the ratio of the counts, each line begins in its own ring', () => {
    for (const one of [ALL, ...SCHOOLS]) {
      const { sizes, lines } = sample(one);
      expect(sizes[0]).toBe(SAMPLE.size);
      for (const [i, count] of COUNTS.entries()) {
        expect(Math.abs((sizes[i] / sizes[0]) ** 2 - one[count] / one.applied)).toBeLessThan(0.003);
        const from = Math.hypot(lines[i].from[0] - SAMPLE.x, lines[i].from[1] - SAMPLE.y);
        expect([one.name, count, from < sizes[i], from > (sizes[i + 1] ?? 0)]).toEqual([one.name, count, true, true]);
        // It ends at the right, at the height of its word.
        expect(lines[i].path).toEndWith(` ${20 + 40 * i}H${SAMPLE.width}`);
      }
    }
  });

  test('every ring can be told from what is inside and outside of it: a contrast of at least 3', () => {
    const light = (hex) =>
      [1, 3, 5]
        .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((all, v, i) => all + v * [0.2126, 0.7152, 0.0722][i], 0.05);
    const contrast = (one, other) => Math.max(light(one), light(other)) / Math.min(light(one), light(other));
    expect(contrast(RIM, PAPER)).toBeGreaterThan(3);
    for (const { name, main } of SCHOOLS)
      for (const ground of [GRAY, pale(main)]) expect([name, contrast(edge(main), ground) >= 3]).toEqual([name, true]);
  });
});

describe('the places of the crowds, without a browser', () => {
  const cities = table('cities.csv');
  const schools = readSchools();
  const fixed = landmarks(cities);
  const near = (one, other, much) => Math.abs(one - other) <= much;
  /** The shortest way over the Earth, in kilometres. */
  const kilometres = ([longitude, latitude], [otherLongitude, otherLatitude]) => {
    const radians = (degrees) => (degrees * Math.PI) / 180;
    const [from, to, across] = [radians(latitude), radians(otherLatitude), radians(otherLongitude - longitude)];
    const half = Math.sin((to - from) / 2) ** 2 + Math.cos(from) * Math.cos(to) * Math.sin(across / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(half));
  };

  test('nothing lies on anything else, and the check notices when something does', () => {
    expect(places.schools).toHaveLength(18);
    expect(lyingOnSomething(schools, fixed, fromFile(places))).toEqual([]);

    // A crowd that lies on its own town is what it must find.
    const i = places.schools.findIndex(({ name }) => name === 'Northwestern');
    const moved = fromFile(places);
    moved[i] = { ...moved[i], x: places.schools[i].town.x, y: places.schools[i].town.y };
    expect(lyingOnSomething(schools, fixed, moved).some((line) => line.startsWith('Northwestern'))).toBe(true);
  });

  test('the file is as fresh as the tables: the tool that wrote it agrees with it', () => {
    const answer = Bun.spawnSync([process.execPath, TOOL, '--check'], { stderr: 'pipe', stdout: 'pipe' });
    expect([answer.exitCode, answer.stderr.toString()]).toEqual([0, '']);
    expect(answer.stdout.toString()).toContain('18 crowds');
  });

  test('the three big cities that the crowds go around are named, and every named city is where it lies', () => {
    const named = places.cities.map(({ name }) => name);
    for (const city of ['New York', 'Boston', 'Atlanta']) expect(named).toContain(city);
    expect(fixed).toHaveLength(3);
    for (const { name, x, y } of places.cities) {
      const { lat, lon } = cities.find(({ city }) => city === name);
      const [at, down] = onMap(Number(lon), Number(lat));
      expect([name, near(x, at, 0.06), near(y, down, 0.06)]).toEqual([name, true, true]);
    }
  });

  test('each line ends at the town of its own school: Northwestern at Evanston, IL', () => {
    const northwestern = places.schools.find(({ name }) => name === 'Northwestern');
    expect(northwestern.town.name).toBe('Evanston, IL');
    for (const school of SCHOOLS) {
      const placed = places.schools.find(({ name }) => name === school.name);
      const [at, down] = onMap(Number(townOf(school).lon), Number(townOf(school).lat));
      expect(placed.town.name).toBe(school.place);
      expect([school.name, near(placed.town.x, at, 0.06), near(placed.town.y, down, 0.06)]).toEqual([
        school.name,
        true,
        true,
      ]);
    }
    // Two schools in one city share its dot and its name, and no other two do.
    const shared = places.schools.filter(({ town }) => town.shared).map(({ name }) => name);
    expect(shared).toEqual(['USC']);
    expect(new Set(SCHOOLS.map(({ place }) => place)).size).toBe(17);
    expect(places.schools.find(({ name }) => name === 'UCLA').town.name).toBe('Los Angeles, CA');
  });

  test('the map is true to the Earth: north is up, and a kilometre is about as long everywhere', () => {
    const at = (name) => {
      const { lon, lat } = SCHOOLS.find((school) => school.name === name);
      return [Number(lon), Number(lat)];
    };
    const [evanston, champaign, seattle, miami] = [at('Northwestern'), at('Illinois'), at('Washington'), [-80.2, 25.8]];
    expect(onMap(...evanston)[1]).toBeLessThan(onMap(...champaign)[1]); // Evanston is north of Champaign.
    expect(onMap(...evanston)[0]).toBeGreaterThan(onMap(...champaign)[0]); // and a little east.
    expect(onMap(...seattle)[1]).toBeLessThan(onMap(...miami)[1]);
    expect(onMap(...seattle)[0]).toBeLessThan(onMap(...miami)[0]);
    // Three long ways: how many dots does a kilometre have on the map? Mapmakers keep areas true, so the lengths are
    // true to a few of a hundred.
    const ways = [
      [evanston, [-73.94, 40.66]],
      [seattle, evanston],
      [at('UCLA'), evanston],
    ].map(
      ([from, to]) => Math.hypot(...onMap(...from).map((value, i) => value - onMap(...to)[i])) / kilometres(from, to),
    );
    for (const dots of ways) expect(near(dots, 0.25, 0.25 * 0.04)).toBe(true);
  });

  test('the lines of the states lose only points that nobody would miss, and their pieces hold together', () => {
    const lines = stateLines(JSON.parse(readFileSync(`${import.meta.dir}/../public/earth/state-lines.json`, 'utf8')));
    const beside = ([x, y], [[a, b], [c, d]]) => {
      const long = (c - a) ** 2 + (d - b) ** 2;
      const along = long === 0 ? 0 : Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / long));
      return Math.hypot(x - a - along * (c - a), y - b - along * (d - b));
    };
    let [before, after, farthest] = [0, 0, 0];
    for (const line of lines) {
      const kept = simpler(line, 0.3);
      expect([kept[0], kept.at(-1)]).toEqual([line[0], line.at(-1)]);
      const ways = kept.slice(1).map((point, i) => [kept[i], point]);
      for (const point of line) farthest = Math.max(farthest, Math.min(...ways.map((way) => beside(point, way))));
      const cut = pieces(kept, 40);
      expect(cut.every((piece) => piece.length >= 2 && piece.length <= 40)).toBe(true);
      expect(cut.slice(1).map((piece) => piece[0])).toEqual(cut.slice(0, -1).map((piece) => piece.at(-1)));
      expect([cut[0], ...cut.slice(1).map((piece) => piece.slice(1))].flat()).toEqual(kept);
      before += line.length;
      after += kept.length;
    }
    expect(farthest).toBeLessThanOrEqual(0.3);
    expect(after).toBeLessThan(before / 2);
  });
});

const { chrome, site, open } = await openBrowser();
const NO_STAGE = '**/stage*';

/** Notes for each picture how many crowds are in it, how many people the last one has, and where its middle is: so many
 * steps to the right of the spot that the eye looks at, and ahead of it. */
const whereTheEyeIs = (page) =>
  page.addInitScript(() => {
    const card = WebGL2RenderingContext.prototype;
    const { clear, uniform2f, uniform3ui } = card;
    let now = {};
    card.clear = function (...what) {
      now = { crowds: 0 };
      globalThis.eyeOver = now;
      return clear.apply(this, what);
    };
    card.uniform2f = function (at, right, ahead) {
      Object.assign(now, { crowds: now.crowds + 1, right, ahead });
      return uniform2f.call(this, at, right, ahead);
    };
    card.uniform3ui = function (at, applied, ...others) {
      now.people = applied;
      return uniform3ui.call(this, at, applied, ...others);
    };
  });

/** The page may take this tab's clock for that of a fast computer. */
const quick = (page) =>
  page.addInitScript(() => {
    let now = 0;
    performance.now = () => {
      now += 1;
      return now;
    };
  });

/**
 * The tab plays a computer that needs so many milliseconds to draw one point for every application, and less for fewer.
 * `pause` is what holds it up once, at the first try.
 */
const needing =
  (milliseconds, pause = 0) =>
  (page) =>
    page.addInitScript(
      ([whole, once, everybody]) => {
        let now = once;
        let points = 0;
        globalThis.tried = () => points / everybody;
        performance.now = () => now;
        const card = WebGL2RenderingContext.prototype;
        const draw = card.drawArrays;
        let first = true;
        card.drawArrays = function (mode, from, count) {
          points += count;
          now += (whole * count) / everybody + (first ? once : 0);
          first = false;
          return draw.call(this, mode, from, count);
        };
      },
      [milliseconds, pause, ALL.applied],
    );

/**
 * Writes down every order that the graphics card gets to draw something: what, from where, and how many. `unseen` says how
 * many of them went to a canvas that nobody can see, which is so while the page tries out how quick the computer is.
 */
const recording = (page) =>
  page.addInitScript(() => {
    globalThis.drawn = [];
    globalThis.unseen = 0;
    const card = WebGL2RenderingContext.prototype;
    const draw = card.drawArrays;
    card.drawArrays = function (mode, first, count) {
      globalThis.drawn.push([mode, first, count]);
      if (getComputedStyle(this.canvas).display === 'none') globalThis.unseen += 1;
      return draw.call(this, mode, first, count);
    };
  });

/** A browser without WebGL 2: the tab is told that there is none. */
const withoutWebgl2 = (page) =>
  page.addInitScript(() => {
    const ask = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...more) {
      return kind === 'webgl2' ? null : ask.call(this, kind, ...more);
    };
  });

const prepared =
  (...steps) =>
  async (page) => {
    for (const step of steps) await step(page);
  };

/**
 * Opens the top of the page, as a visitor sees it first, with a stage that never comes, and waits until the crowds know
 * whether they can be drawn. The address is that of the page itself, so the page does not scroll to the match.
 */
async function visit(wishes = {}) {
  const opened = await open({ address: site.url.href, from: 'top', without: NO_STAGE, ...wishes });
  if (wishes.script !== false) await opened.page.waitForSelector('#crowds[data-people]');
  return opened;
}

/** What went wrong in a tab, except that the stage was kept away on purpose. */
const trouble = (problems) => problems.filter((one) => !/ERR_FAILED .*\/stage[^/]*$/.test(one));

/** The picture is drawn: a few moments pass, and the one that the page asked for has come. */
const frames = (page, count = 2) =>
  page.evaluate(
    (times) =>
      new Promise((resolve) => {
        const wait = (left) => (left === 0 ? resolve() : requestAnimationFrame(() => wait(left - 1)));
        wait(times);
      }),
    count,
  );

const crowd = (page, name) => page.locator(`.list li[data-school="${name}"] .spot`);
const row = (page, act) => page.locator('.legend .row').nth(act);

/** The key: whose numbers it says, and for each moment its words, its sum, whether it is pressed, and its colors. */
const readKey = (page) =>
  page.evaluate(() => ({
    whose: document.querySelector('#whose').textContent,
    rows: [...document.querySelectorAll('.legend li')].map((item) => ({
      label: item.querySelector('.label').textContent,
      count: item.querySelector('b').textContent,
      pressed: item.querySelector('.row').getAttribute('aria-pressed'),
    })),
    // The sample crowd: the colors of its rings from the outside to the inside, and their sizes.
    colors: [...document.querySelectorAll('.sample [data-part]')].map((part) => part.getAttribute('fill')),
    sizes: [...document.querySelectorAll('.sample .ring')].map((ring) => Number(ring.getAttribute('r'))),
    under: document.querySelector('#under').textContent,
  }));

/** The moment on the page, the sentence below the map, and the numbers that stand under the names right now. */
const readMap = (page) =>
  page.evaluate(() => ({
    act: document.querySelector('#crowds').dataset.act,
    told: document.querySelector('#told').textContent,
    numbers: [...document.querySelectorAll('.signs g')].map((sign) => [
      sign.dataset.crowd,
      ...[...sign.querySelectorAll('.count')]
        .filter((count) => getComputedStyle(count).display !== 'none')
        .map((count) => count.textContent),
    ]),
  }));

/** The three circles of every crowd, as the page draws them, and the line to the town. */
const readSigns = (page) =>
  page.evaluate(() => {
    const numbers = (element, names) => names.map((name) => Number(element.getAttribute(name)));
    return [...document.querySelectorAll('.signs g')].map((sign) => {
      const circles = [...sign.querySelectorAll('.disc')];
      const rows = document.querySelectorAll(`.list li[data-school="${sign.dataset.crowd}"] svg circle`);
      return {
        name: sign.dataset.crowd,
        label: sign.querySelector('.name').textContent,
        classes: circles.map((circle) => circle.getAttribute('class')),
        middles: circles.map((circle) => numbers(circle, ['cx', 'cy'])),
        radii: circles.map((circle) => numbers(circle, ['r'])[0]),
        boxes: circles.map((circle) => {
          const { width, height } = circle.getBoundingClientRect();
          return [width, height];
        }),
        inRows: [...rows].map((circle) => numbers(circle, ['r'])[0]),
        line: numbers(sign.querySelector('line'), ['x1', 'y1', 'x2', 'y2']),
        town: numbers(sign.querySelector('.dot'), ['cx', 'cy']),
        townName: sign.querySelector('.town-name')?.textContent ?? null,
      };
    });
  });

/** Which of the three circles of a crowd can be seen right now: 1 for yes, 0 for no. */
const seenCircles = (page, name) =>
  page.evaluate(
    (school) =>
      [...document.querySelectorAll(`.signs g[data-crowd="${school}"] .disc`)].map((circle) =>
        Number(getComputedStyle(circle).opacity),
      ),
    name,
  );

/** The sentences of the page, and the wanted numbers under every name, for each moment. */
const wantedMap = (act) => ({
  act: String(act),
  told: sentences(ALL)[act],
  numbers: SCHOOLS.map((school) => [school.name, commas(school[COUNTS[act]])]),
});

/** Everything that axe-core finds, with the places where it found it. */
async function findings(page) {
  if (!(await page.evaluate(() => 'axe' in globalThis))) await page.evaluate(axe.source);
  const rules = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
  const { violations } = await page.evaluate((tags) => globalThis.axe.run({ runOnly: tags }), rules);
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`);
}

/** A color such as #4E2A84 as three numbers from 0 to 255. */
const rgb = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const away = (one, other) => Math.hypot(...one.map((value, i) => value - other[i]));
/** The colors of a crowd: gray for all who applied, a pale one for the selected, the full one for those who came. */
const SHADES = { gray: rgb(GRAY), pale: rgb(pale(NORTHWESTERN.main)), full: rgb(NORTHWESTERN.main), paper: rgb(PAPER) };
/** Which of the four colors of a crowd, or the paper, a color on a photo is nearest to. */
const shadeOf = (color) =>
  Object.entries(SHADES).sort(([, one], [, other]) => away(color, one) - away(color, other))[0][0];

/** Where the middle of Northwestern's crowd is in the window, in real pixels, and how far its rim is. */
const middleOfNorthwestern = (page) =>
  page.evaluate(() => {
    const { x, y, width } = document.querySelector('.signs g[data-crowd="Northwestern"] .disc').getBoundingClientRect();
    return { x: x + width / 2, y: y + width / 2, radius: width / 2 };
  });

/** A photo of the window: the colors at the middle of a crowd, and in two rings of sixteen places inside its rim. Each is
 * the average of a few dots. */
const photoOf = (page, crowd) =>
  inPhoto(
    page,
    (photo, { x, y, radius }) => {
      const around = (at, down) => {
        const { data } = photo.getImageData(Math.round(at - 1), Math.round(down - 1), 3, 3);
        const sums = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4) for (const k of [0, 1, 2]) sums[k] += data[i + k] / 9;
        return sums;
      };
      const ring = (share) =>
        Array.from({ length: 16 }, (_, i) =>
          around(x + share * radius * Math.cos((i * Math.PI) / 8), y + share * radius * Math.sin((i * Math.PI) / 8)),
        );
      return { middle: around(x, y), rim: [0.85, 0.95].flatMap(ring) };
    },
    crowd,
  );

/** Presses each moment in turn, and says which circles of Northwestern can be seen and what color its middle has then. */
async function circlesOfEachMoment(page) {
  const crowdAt = await middleOfNorthwestern(page);
  const seen = { circles: [], middle: [] };
  for (const act of [0, 1, 2]) {
    await row(page, act).click();
    await frames(page);
    seen.circles.push(await seenCircles(page, 'Northwestern'));
    seen.middle.push(shadeOf((await photoOf(page, crowdAt)).middle));
  }
  return seen;
}
/** What a visitor must see: one circle, two, three, and the middle in the color of the last of them. */
const CIRCLES_OF_EACH_MOMENT = {
  circles: [
    [1, 0, 0],
    [1, 1, 0],
    [1, 1, 1],
  ],
  middle: ['gray', 'pale', 'full'],
};

/** Turns the clock of the page, half a second at a time, until `done` is true. */
async function turnUntil(page, done, limit = 40) {
  for (let i = 0; i < limit; i += 1) {
    if (await page.evaluate(done)) return;
    await turn(page, 0.5);
  }
  throw new Error(`Nothing came of it after ${limit / 2} seconds: ${done}`);
}

describe.skipIf(!chrome)('the first part of the page', () => {
  test.concurrent(
    'laptop: the legend, the three moments, the numbers under the names and a key that follows the pointer',
    async () => {
      const { context, page, problems } = await visit({ prepare: prepared(quick, undrawn) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('on');
      expect(await page.locator('h1').allInnerTexts()).toEqual(['Who says no to whom?']);

      // The key says all three sums, and the page opens with the end of the story.
      const usual = await readKey(page);
      expect(usual.whose).toBe('All 18 universities');
      expect(usual.rows.map(({ label }) => label)).toEqual(LABELS);
      expect(usual.rows.map(({ count }) => count)).toEqual(COUNTS.map((count) => commas(ALL[count])));
      expect(usual.rows.map(({ pressed }) => pressed)).toEqual(['false', 'false', 'true']);
      expect(await readMap(page)).toEqual(wantedMap(2));

      // Pressing a row changes the moment: what is pressed, the sentence below, and the number under every name.
      for (const act of [0, 1, 2, 0]) {
        await row(page, act).click();
        expect(await readMap(page)).toEqual(wantedMap(act));
        const key = await readKey(page);
        expect(key.rows.map(({ pressed }) => pressed)).toEqual([0, 1, 2].map((i) => String(i === act)));
        // The key says in words what the numbers under the names count.
        expect(key.under).toBe(LABELS[act].toLowerCase());
      }
      // The keyboard does it too.
      await row(page, 1).focus();
      await page.keyboard.press('Enter');
      expect(await readMap(page)).toEqual(wantedMap(1));
      await row(page, 2).focus();
      await page.keyboard.press('Space');
      expect(await readMap(page)).toEqual(wantedMap(2));

      // Pointing at a crowd: the key says its numbers, in its colors. Leaving puts back the sums.
      await crowd(page, 'Northwestern').hover();
      const mine = await readKey(page);
      expect(mine.whose).toBe('Northwestern');
      expect(mine.rows.map(({ count }) => count)).toEqual(COUNTS.map((count) => commas(NORTHWESTERN[count])));
      expect(mine.colors).toEqual([
        GRAY,
        ...Array(3).fill(pale(NORTHWESTERN.main)),
        ...Array(3).fill(NORTHWESTERN.main),
      ]);
      expect(mine.sizes).toEqual(sample(NORTHWESTERN).sizes);
      expect(usual.sizes).toEqual(sample(ALL).sizes);
      expect(mine.rows.map(({ pressed }) => pressed)).toEqual(['false', 'false', 'true']);
      await crowd(page, 'Illinois').hover();
      expect((await readKey(page)).whose).toBe('Illinois');
      await page.mouse.move(2, 2);
      expect(await readKey(page)).toEqual(usual);

      // Focusing one does the same.
      await crowd(page, 'Northwestern').focus();
      expect(await readKey(page)).toEqual(mine);
      await crowd(page, 'Northwestern').blur();
      expect(await readKey(page)).toEqual(usual);

      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'laptop: three circles for each school, with the areas of its three counts, and one scale for all 18',
    async () => {
      const { context, page } = await visit({ prepare: prepared(quick, undrawn) });
      const signs = await readSigns(page);
      expect(signs.map(({ name }) => name)).toEqual(SCHOOLS.map(({ name }) => name));
      const perPerson = [];
      for (const [i, sign] of signs.entries()) {
        const school = SCHOOLS[i];
        expect(sign.classes).toEqual(['disc applied', 'disc selected', 'disc came']);
        // Applied holds selected, and selected holds came, around one middle.
        expect(sign.radii[0]).toBeGreaterThan(sign.radii[1]);
        expect(sign.radii[1]).toBeGreaterThan(sign.radii[2]);
        expect(new Set(sign.middles.map((middle) => middle.join())).size).toBe(1);
        for (const [k, count] of COUNTS.entries()) {
          // The page prints a radius with one decimal, so a circle may be wrong by up to 0.05 of a dot.
          const share = 0.05 / sign.radii[k];
          const wanted = school[count] / school.applied;
          const seen = (sign.radii[k] / sign.radii[0]) ** 2;
          const rounding = 2 * (share + 0.05 / sign.radii[0]) + 5e-4;
          expect([school.name, count, Math.abs(seen / wanted - 1) <= rounding]).toEqual([school.name, count, true]);
          // The same, in the real pixels of this window: a circle is round, and has the share of the first.
          const [width, height] = sign.boxes[k];
          expect(Math.abs(width - height)).toBeLessThan(0.5);
          expect(Math.abs((width / sign.boxes[0][0]) ** 2 / wanted - 1)).toBeLessThanOrEqual(rounding + 1e-3);
          perPerson.push({ pixels: (Math.PI * (width / 2) ** 2) / school[count], rounding });
        }
        // The rows of a narrow window show the same circles on the same scale.
        expect(sign.inRows).toEqual(sign.radii);
      }
      // All 54 circles have the same area for each application, one scale for all (rule VIZ-2).
      const [smallest, largest] = [
        Math.min(...perPerson.map(({ pixels }) => pixels)),
        Math.max(...perPerson.map(({ pixels }) => pixels)),
      ];
      const spread = 1 + 4 * Math.max(...perPerson.map(({ rounding }) => rounding));
      expect(largest / smallest).toBeLessThan(spread);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'laptop: each line starts at the edge of its crowd and ends at its own town, and the towns are named once',
    async () => {
      const { context, page } = await visit({ script: false });
      const signs = await readSigns(page);
      for (const [i, sign] of signs.entries()) {
        const school = SCHOOLS[i];
        const [[x, y]] = sign.middles;
        const [startX, startY, endX, endY] = sign.line;
        const [townX, townY] = onMap(Number(townOf(school).lon), Number(townOf(school).lat));
        // The line ends on the dot of its town, and the dot lies where the town lies on the Earth.
        expect([school.name, endX, endY]).toEqual([school.name, sign.town[0], sign.town[1]]);
        expect(Math.abs(sign.town[0] - townX)).toBeLessThanOrEqual(0.06);
        expect(Math.abs(sign.town[1] - townY)).toBeLessThanOrEqual(0.06);
        // It starts on the rim of the first circle, and points at the town from the middle of the crowd.
        expect(Math.abs(Math.hypot(startX - x, startY - y) - sign.radii[0])).toBeLessThan(0.15);
        const [toStart, toTown] = [
          [startX - x, startY - y],
          [endX - x, endY - y],
        ];
        const across = toStart[0] * toTown[1] - toStart[1] * toTown[0];
        expect(Math.abs(across) / (Math.hypot(...toStart) * Math.hypot(...toTown))).toBeLessThan(0.002);
        // A crowd does not cover its own town, and no two crowds touch.
        expect(Math.hypot(townX - x, townY - y)).toBeGreaterThan(sign.radii[0] + 8);
        for (const other of signs.slice(0, i)) {
          const [[otherX, otherY]] = other.middles;
          expect(Math.hypot(x - otherX, y - otherY)).toBeGreaterThan(sign.radii[0] + other.radii[0] + 4);
        }
      }
      // Each town has its name once. Two schools in Los Angeles share one.
      const named = signs.map(({ townName }) => townName).filter(Boolean);
      expect([...named].sort()).toEqual([...new Set(SCHOOLS.map(({ place }) => place))].sort());
      expect(signs.find(({ name }) => name === 'Northwestern').townName).toBe('Evanston, IL');
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the legend and the key that starts the story are in sight without scrolling, for both questions',
    async () => {
      for (const [size, phone] of [
        [[1440, 900], false],
        [[1366, 650], false],
        [[1280, 650], false],
        [[390, 844], true],
      ]) {
        const { context, page } = await visit({ size, phone, prepare: prepared(quick, undrawn) });
        const look = () =>
          page.evaluate(() => ({
            scrolled: scrollY,
            high: innerHeight,
            // The title of the key, its three rows, and the button.
            parts: ['#whose', '#watch', ...[1, 2, 3].map((i) => `.legend li:nth-child(${i}) .row`)].map((selector) => {
              const { top, bottom } = document.querySelector(selector).getBoundingClientRect();
              return { selector, top, bottom };
            }),
            labels: [...document.querySelectorAll('.legend .label')].map((label) => label.textContent),
            sums: [...document.querySelectorAll('.legend b')].map((sum) => sum.textContent),
          }));
        const where = await look();
        expect(where.scrolled).toBe(0);
        expect(where.labels).toEqual(LABELS);
        expect(where.sums).toEqual(COUNTS.map((count) => commas(ALL[count])));
        await page.locator('#topic').selectOption('finishing');
        await frames(page);
        for (const { parts, high } of [where, await look()]) {
          // Half a dot is the width of a line: the last row may touch the bottom of the window, not go below it.
          const out = parts.filter(({ top, bottom }) => top < 0 || bottom > high + 0.5);
          expect([size, out]).toEqual([size, []]);
        }
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'the names of the schools, the towns and the big cities on the map never lie on each other',
    async () => {
      const { context, page } = await visit({ prepare: prepared(quick, undrawn) });
      for (const [topic, width] of [
        ['applications', 1200],
        ['applications', 1440],
        ['finishing', 1200],
        ['finishing', 1440],
      ]) {
        await page.setViewportSize({ width, height: 900 });
        await page.locator('#topic').selectOption(topic);
        await frames(page);
        for (const act of [0, 1, 2]) {
          await row(page, act).click();
          const found = await page.evaluate(() => {
            const words = [...document.querySelectorAll('.signs text, .land text')]
              .filter((one) => getComputedStyle(one).display !== 'none')
              .map((one) => ({ words: one.textContent, box: one.getBoundingClientRect() }));
            const lying = [];
            for (const [i, one] of words.entries())
              for (const other of words.slice(i + 1)) {
                const across = Math.min(one.box.right, other.box.right) - Math.max(one.box.left, other.box.left);
                const down = Math.min(one.box.bottom, other.box.bottom) - Math.max(one.box.top, other.box.top);
                // The box of a line is a little taller than its letters, so two lines one above the other, such as a
                // school and its number, may touch by a hair. That is not a name that lies on another.
                if (across > 1 && down > 1) lying.push(`${one.words} and ${other.words}`);
              }
            return { count: words.length, lying };
          });
          // 18 names and their numbers, a name for each town but one, and the big cities.
          const wanted = 2 * 18 + places.schools.filter(({ town }) => !town.shared).length + places.cities.length;
          expect([width, act, found]).toEqual([width, act, { count: wanted, lying: [] }]);
        }
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no sideways scrolling at 320, 390, 768, 1199, 1200 and 1920 wide, and the map comes at 1200',
    async () => {
      const { context, page } = await visit({ size: [1920, 1000], prepare: prepared(quick, undrawn) });
      // The table is open: it is the widest thing there, and it has to scroll inside its own frame.
      await page.locator('.of-applications summary').click();
      const wide = [];
      for (const width of [320, 390, 768, 1199, 1200, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await frames(page);
        wide.push(
          await page.evaluate(() => ({
            window: innerWidth,
            page: document.documentElement.scrollWidth,
            part: document.querySelector('#crowds').scrollWidth,
            map: getComputedStyle(document.querySelector('.signs')).display !== 'none',
            rows: getComputedStyle(document.querySelector('.list')).display === 'grid',
          })),
        );
      }
      for (const { window, page: pageWidth, part } of wide)
        expect([window, pageWidth, part]).toEqual([window, window, window]);
      expect(wide.map(({ map }) => map)).toEqual([false, false, false, false, true, true]);
      expect(wide.map(({ rows }) => rows)).toEqual([true, true, true, true, false, false]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'axe-core finds nothing at the top, on a laptop and on a phone, nor inside a crowd',
    async () => {
      const found = [];
      for (const [name, size, phone] of [
        ['laptop', [1440, 900], false],
        ['phone', [390, 844], true],
      ]) {
        const { context, page } = await visit({ size, phone, prepare: prepared(quick, undrawn) });
        found.push(...(await findings(page)).map((one) => `${name}: ${one}`));
        if (!phone) {
          await crowd(page, 'Northwestern').click();
          await page.waitForSelector('#down[data-there]');
          found.push(...(await findings(page)).map((one) => `inside a crowd: ${one}`));
        }
        await context.close();
      }
      expect(found).toEqual([]);
    },
    LIMIT,
  );

  test.concurrent(
    'the way into a crowd and back, with the keyboard alone: focus returns to the crowd, and the dialog has a name',
    async () => {
      const { context, page, problems } = await visit({ prepare: prepared(quick, undrawn) });
      const where = () =>
        page.evaluate(() => document.activeElement.closest('li')?.dataset.school ?? document.activeElement.id);
      const closed = () => page.waitForFunction(() => !document.querySelector('#down').open);
      for (let tries = 0; tries < 30 && (await where()) !== 'Northwestern'; tries += 1)
        await page.keyboard.press('Tab');
      expect(await where()).toBe('Northwestern');
      expect((await readKey(page)).whose).toBe('Northwestern');

      for (const [leave, name] of [
        ['Escape', 'with Escape'],
        ['Enter', 'with the key "Back to the map"'],
      ]) {
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Northwestern' });
        await dialog.waitFor();
        expect([name, await where()]).toEqual([name, 'up']);
        expect(await page.locator('#up').innerText()).toBe('Back to the map');
        expect(await page.locator('#down-title').innerText()).toBe('Northwestern');
        expect(await page.locator('#down-told').innerText()).toBe(sentences(NORTHWESTERN)[2]);
        // The rest of the page is out of reach: Tab goes round inside the dialog, or out to the browser, which is the body.
        const reached = new Set();
        for (let i = 0; i < 8; i += 1) {
          await page.keyboard.press('Tab');
          reached.add(
            await page.evaluate(() =>
              document.activeElement.closest('#down') ? 'dialog' : document.activeElement.tagName,
            ),
          );
        }
        expect(reached.has('dialog')).toBe(true);
        expect([...reached].filter((one) => one !== 'dialog' && one !== 'BODY')).toEqual([]);
        await page.locator('#up').focus();
        await page.keyboard.press(leave);
        await closed();
        expect([name, await where()]).toEqual([name, 'Northwestern']);
        expect(await page.locator('#down').getAttribute('data-there')).toBeNull();
      }

      // The next crowd in the order of the keys works the same.
      await page.keyboard.press('Tab');
      expect(await where()).toBe('Ohio State');
      await page.keyboard.press('Enter');
      await page.getByRole('dialog', { name: 'Ohio State' }).waitFor();
      await page.keyboard.press('Escape');
      await closed();
      expect(await where()).toBe('Ohio State');
      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a phone: the crowds stand in rows with their towns, and a finger takes the way into a crowd and back',
    async () => {
      // This one draws its people, for the picture of the phone.
      const { context, page } = await visit({ size: [390, 844], phone: true, prepare: quick });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('on');
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.signs')).display)).toBe('none');
      await frames(page);
      const who = await page.locator('.list .who').allInnerTexts();
      expect(who).toHaveLength(18);
      for (const [i, school] of SCHOOLS.entries()) {
        const words = who[i].replaceAll('\n', ' ');
        expect([school.name, words.includes(school.place), words.includes(commas(school.came))]).toEqual([
          school.name,
          true,
          true,
        ]);
      }
      await shot(page, 'crowds-phone');
      await row(page, 0).tap();
      expect((await readMap(page)).act).toBe('0');
      expect(await page.locator('.list .who .count.applied').allInnerTexts()).toEqual(
        SCHOOLS.map(({ applied }) => commas(applied)),
      );

      await crowd(page, 'Northwestern').tap();
      await page.getByRole('dialog', { name: 'Northwestern' }).waitFor();
      await page.waitForSelector('#down[data-there]');
      expect(await page.locator('#down-told').innerText()).toBe(sentences(NORTHWESTERN)[0]);
      // The way back and the key are in sight in the window.
      const outside = await page.evaluate(() =>
        ['#up', '#down .key', '#down-title'].filter((selector) => {
          const { top, bottom, left, right } = document.querySelector(selector).getBoundingClientRect();
          return top < 0 || left < 0 || bottom > innerHeight || right > innerWidth;
        }),
      );
      expect(outside).toEqual([]);
      await shot(page, 'crowds-phone-inside');
      await page.locator('#up').tap();
      await page.waitForFunction(() => !document.querySelector('#down').open);
      expect(await page.evaluate(() => document.activeElement.closest('li')?.dataset.school)).toBe('Northwestern');
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without JavaScript the question, the headline, the key, all 18 crowds with their towns and every number are there',
    async () => {
      const { context, page } = await visit({ script: false });
      await shot(page, 'crowds-nojs');
      expect(await page.locator('h1').allInnerTexts()).toEqual(['Who says no to whom?']);
      expect(await page.locator('.asked p').innerText()).toBe(HEADLINE.join(' '));
      expect(await page.locator('#told').innerText()).toBe(sentences(ALL)[2]);
      expect(await page.locator('#crowds .below .fine').innerText()).toContain(
        '* Purdue’s form also covers Indianapolis',
      );

      const key = await readKey(page);
      expect(key.rows.map(({ label, count }) => [label, count])).toEqual(
        LABELS.map((label, i) => [label, commas(ALL[COUNTS[i]])]),
      );
      expect(await page.locator('#watch').isVisible()).toBe(false);
      expect(await page.locator('#crowds').getAttribute('data-people')).toBeNull();

      // All 18 crowds: heard in one line, seen with name and number, and counted in the table.
      const read = await page.evaluate(() => ({
        lines: [...document.querySelectorAll('.list .unseen')].map((one) => one.textContent),
        data: [...document.querySelectorAll('.list li')].map((one) => ({ ...one.dataset })),
        names: [...document.querySelectorAll('.signs .name')].map((one) => one.textContent),
        counts: [...document.querySelectorAll('.signs g')].map((sign) =>
          ['applied', 'selected', 'came'].map((id) => sign.querySelector(`.count.${id}`).textContent),
        ),
        inRows: [...document.querySelectorAll('.list .who')].map((one) => one.textContent),
        table: [...document.querySelectorAll('.of-applications tbody tr')].map((one) => ({
          school: one.querySelector('th').textContent,
          cells: [...one.querySelectorAll('td')].slice(0, 5).map((cell) => cell.textContent),
          link: one.querySelector('a').href,
        })),
        head: [...document.querySelectorAll('.of-applications thead th')].map((one) => one.textContent),
        summary: document.querySelector('.of-applications summary').textContent,
      }));
      expect(read.lines).toEqual(
        SCHOOLS.map(
          (school) =>
            `${school.name}, ${school.place}: ${commas(school.applied)} applied, ${commas(school.selected)} selected, ${commas(school.came)} decided to attend.`,
        ),
      );
      expect(read.names.map((name) => name.replace(/\*$/, ''))).toEqual(SCHOOLS.map(({ name }) => name));
      expect(read.names.filter((name) => name.endsWith('*'))).toEqual(['Purdue*']);
      expect(read.counts).toEqual(SCHOOLS.map((school) => COUNTS.map((count) => commas(school[count]))));
      expect(
        read.data.map(({ applied, selected, came, title }) => [Number(applied), Number(selected), Number(came), title]),
      ).toEqual(
        SCHOOLS.map(({ name, applied, selected, came }) => [
          applied,
          selected,
          came,
          name === 'Purdue' ? 'Purdue*' : name,
        ]),
      );
      for (const [i, school] of SCHOOLS.entries()) {
        const rowWords = read.inRows[i];
        for (const count of COUNTS) expect(rowWords).toContain(commas(school[count]));
        expect(rowWords).toContain(school.place);
        // Every row of the table has the three counts of the table in data/, and the two shares of every hundred.
        expect(read.table[i].school).toStartWith(school.name);
        expect(read.table[i].school).toContain(school.town);
        expect([school.name, ...read.table[i].cells]).toEqual([school.name, ...tableRow(school)]);
        expect(read.table[i].link).toStartWith('https://');
      }
      expect(read.head.slice(0, 4).map((words) => words.trim().split(/\s{2,}|\n/)[0])).toEqual([
        'University',
        ...LABELS.map((label, i) => `${label} ${['applied', 'admitted', 'enrolled'][i]} in the form`),
      ]);
      expect(read.summary).toBe('All 54 numbers of the applications as a table, with their sources');
      // And everything stands there plainly: the circles are all seen, and nothing is hidden for a crowd that stands still.
      expect(await seenCircles(page, 'Northwestern')).toEqual([1, 1, 1]);
      expect(await page.locator('#crowds[data-mixed]').count()).toBe(0);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the picture: as many people as applications, the middle of a crowd in the colors of the school, its rim gray',
    async () => {
      const { context, page, problems } = await visit({ prepare: prepared(quick, recording) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('on');
      expect(await page.locator('#crowds[data-live]').count()).toBe(1);
      await frames(page);
      await shot(page, 'crowds-laptop');

      // Each picture that a visitor can see asks for one point of the graphics card for every application, school after school.
      const order = await page.evaluate(() =>
        [...document.querySelectorAll('.list li')].map((one) => one.dataset.school),
      );
      expect(order).toEqual(SCHOOLS.map(({ name }) => name));
      const pictures = async () => {
        const all = await page.evaluate(() => globalThis.drawn.slice(globalThis.unseen));
        expect(all.length % 18).toBe(0);
        expect(all.length).toBeGreaterThan(0);
        return Array.from({ length: all.length / 18 }, (_, i) => all.slice(18 * i, 18 * i + 18));
      };
      const points = 0; // gl.POINTS
      const wanted = SCHOOLS.map(({ applied }) => [points, 0, applied]);
      for (const one of await pictures()) expect(one).toEqual(wanted);

      // Where the middle of Northwestern's crowd is on the screen, in real pixels.
      const crowdAt = await middleOfNorthwestern(page);
      const paper = await page.evaluate(() =>
        getComputedStyle(document.querySelector('#crowds')).backgroundColor.match(/\d+/g).map(Number),
      );
      expect(paper).toEqual(SHADES.paper);
      expect(GRAY.toLowerCase()).toBe('#c9c9c2');
      expect(NORTHWESTERN.main.toLowerCase()).toBe('#4e2a84');
      const bluish = ([, green, blue]) => blue - green;
      const grayRim = (rims) => {
        for (const rim of rims) {
          expect(away(rim, SHADES.gray)).toBeLessThan(away(rim, SHADES.paper));
          expect(Math.max(...rim) - Math.min(...rim)).toBeLessThan(14);
        }
      };

      // At the end of the story, the page's own beginning: gray all around, and the ones who came in the color of the school.
      const end = await photoOf(page, crowdAt);
      // Painted by people one by one, so it is paler than the full color. But it is nearer to it than to gray.
      expect(away(end.middle, SHADES.full)).toBeLessThan(away(end.middle, SHADES.gray));
      expect(bluish(end.middle)).toBeGreaterThan(40);
      grayRim(end.rim);

      // With reduced motion, everything comes at once: two pictures after pressing a row the moment is complete. First
      // everybody applied and nobody is selected: gray to the middle. Then the ones selected, and then those who came.
      const seen = [];
      for (const act of [0, 1, 2]) {
        await row(page, act).click();
        await frames(page);
        const now = await photoOf(page, crowdAt);
        seen.push(bluish(now.middle));
        grayRim(now.rim);
        expect(await page.locator('#crowds[data-mixed]').count()).toBe(act === 0 ? 1 : 0);
        // Whatever the moment, the rim of everybody who applied is there.
        expect((await seenCircles(page, 'Northwestern'))[0]).toBe(1);
      }
      expect(seen[0]).toBeLessThan(10);
      expect(seen[0]).toBeLessThan(seen[1]);
      expect(seen[1]).toBeLessThan(seen[2]);
      expect(seen[2]).toBeGreaterThan(40);
      expect(seen[2]).toBeCloseTo(bluish(end.middle), 0);

      // With reduced motion the way down is made at once too, and complete: the people, the title, the words and the key.
      await crowd(page, 'Northwestern').click();
      await frames(page);
      const down = await page.evaluate(() => {
        const opacity = (selector) => Number(getComputedStyle(document.querySelector(selector)).opacity);
        const { open } = document.querySelector('#down');
        return {
          open,
          there: document.querySelector('#down').hasAttribute('data-there'),
          visible: ['#down header', '#up', '#down .key'].map(opacity),
          covers: document.querySelector('#down').hasAttribute('data-covers'),
          canvas: document.querySelector('#down > canvas.people') !== null,
          told: document.querySelector('#down-told').textContent,
          key: document.querySelector('#down #whose').textContent,
        };
      });
      expect(down).toEqual({
        open: true,
        there: true,
        visible: [1, 1, 1],
        covers: true,
        canvas: true,
        told: sentences(NORTHWESTERN)[2],
        key: 'Northwestern',
      });
      await shot(page, 'crowds-inside');
      // Down among the people only their own crowd is drawn. The others would be a line at the horizon without a name.
      expect(await page.evaluate(() => globalThis.drawn.at(-1))).toEqual([points, 0, NORTHWESTERN.applied]);
      expect(await page.evaluate(() => globalThis.drawn.at(-2)[2])).not.toBe(SCHOOLS[7].applied);
      await page.keyboard.press('Escape');
      await frames(page);
      expect(
        await page.evaluate(() => [
          document.querySelector('#down').open,
          document.querySelector('.field > canvas.people') !== null,
        ]),
      ).toEqual([false, true]);
      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the story plays by itself and the way down is flown, with the clock in our hands, and all of it is also told in words',
    async () => {
      const { context, page, problems } = await visit({ calm: false, prepare: prepared(quick, ownClock) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('on');
      const state = () =>
        page.evaluate(() => ({
          act: document.querySelector('#crowds').dataset.act,
          mixed: document.querySelector('#crowds').hasAttribute('data-mixed'),
          told: document.querySelector('#told').textContent,
          pressed: [...document.querySelectorAll('.legend .row')].map((one) => one.getAttribute('aria-pressed')),
        }));
      const wantedState = (act, mixed) => ({
        act: String(act),
        mixed,
        told: sentences(ALL)[act],
        pressed: [0, 1, 2].map((i) => String(i === act)),
      });
      expect(await state()).toEqual(wantedState(2, false));

      // "Watch them decide": first all stand mixed and gray, then the universities say who is selected, then the people walk
      // to the others with the same answer, and at last the students decide. Only then does the next moment come.
      await page.locator('#watch').click();
      expect(await state()).toEqual(wantedState(0, false));
      await turn(page, 1);
      expect(await state()).toEqual(wantedState(0, true));
      await turnUntil(page, () => document.querySelector('#crowds').dataset.act === '1');
      expect(await state()).toEqual(wantedState(1, true));
      await turnUntil(page, () => !document.querySelector('#crowds').hasAttribute('data-mixed'));
      expect(await state()).toEqual(wantedState(1, false));
      await turnUntil(page, () => document.querySelector('#crowds').dataset.act === '2');
      await turn(page, 3); // The students decide.
      expect(await state()).toEqual(wantedState(2, false));

      // The way down takes its time. The dialog is there at once, with its name, and its words come when the people have.
      await crowd(page, 'Northwestern').focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Northwestern' });
      await dialog.waitFor();
      const flight = () =>
        page.evaluate(() => ({
          open: document.querySelector('#down').open,
          there: document.querySelector('#down').hasAttribute('data-there'),
          focus: document.activeElement.id,
        }));
      expect(await flight()).toEqual({ open: true, there: false, focus: 'up' });
      await turnUntil(page, () => document.querySelector('#down').hasAttribute('data-there'));
      expect(await flight()).toEqual({ open: true, there: true, focus: 'up' });
      // The words fade in by the clock of the browser, which is not ours. The page does not poll by the clock of the picture.
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#up')).opacity === '1', null, {
        polling: 50,
      });

      // Back up: the words go at once, the dialog stays until the people are home, and then focus returns to the crowd.
      await page.keyboard.press('Escape');
      expect(await flight()).toEqual({ open: true, there: false, focus: 'up' });
      await turnUntil(page, () => !document.querySelector('#down').open);
      expect(await flight()).toEqual({ open: false, there: false, focus: '' });
      expect(await page.evaluate(() => document.activeElement.closest('li')?.dataset.school)).toBe('Northwestern');
      expect(await page.evaluate(() => document.querySelector('.field > canvas.people') !== null)).toBe(true);
      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a slow computer draws no people and says so, and the plain circles tell the story in the same words',
    async () => {
      const { context, page, problems } = await visit({ calm: false, prepare: prepared(needing(1000), recording) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('slow');
      expect(await page.locator('#crowds[data-live]').count()).toBe(0);
      await shot(page, 'crowds-slow');
      // The circles are filled, because nobody draws the people into them.
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.signs .disc')).fill)).not.toBe('none');

      // "Watch them decide" walks through the three moments one after the other, and ends with the last.
      await page.evaluate(() => {
        const box = document.querySelector('#crowds');
        globalThis.acts = [];
        new MutationObserver(() => globalThis.acts.push(box.dataset.act)).observe(box, {
          attributes: true,
          attributeFilter: ['data-act'],
        });
      });
      expect(await page.locator('#watch').isEnabled()).toBe(true);
      await page.locator('#watch').click();
      await page.waitForFunction(() => globalThis.acts.at(-1) === '2' && globalThis.acts.length > 1);
      expect(await page.evaluate(() => globalThis.acts)).toEqual(['0', '1', '2']);
      expect(await readMap(page)).toEqual(wantedMap(2));

      // A crowd can still be entered, at once. Only the people of this one crowd are drawn, one for each application.
      const before = await page.evaluate(() => globalThis.drawn.length);
      await crowd(page, 'Northwestern').click();
      await page.getByRole('dialog', { name: 'Northwestern' }).waitFor();
      await frames(page);
      expect(await page.locator('#down[data-there]').count()).toBe(1);
      expect(await page.locator('#down-told').innerText()).toBe(sentences(NORTHWESTERN)[2]);
      const drawn = (await page.evaluate(() => globalThis.drawn)).slice(before);
      expect(drawn.length).toBeGreaterThan(0);
      for (const order of drawn) expect(order).toEqual([0, 0, NORTHWESTERN.applied]);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#down').open);
      expect(await page.evaluate(() => document.activeElement.closest('li')?.dataset.school)).toBe('Northwestern');
      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a slow computer shows the circles of the moment, in every moment, and a middle in the color of the moment',
    async () => {
      const { context, page } = await visit({ prepare: needing(1000) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('slow');
      expect(await circlesOfEachMoment(page)).toEqual(CIRCLES_OF_EACH_MOMENT);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without WebGL 2 no people are drawn, pressing a crowd says its numbers, and the story still plays',
    async () => {
      const { context, page, problems } = await visit({ prepare: prepared(withoutWebgl2), calm: false });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('off');
      expect(await page.locator('#crowds[data-live]').count()).toBe(0);
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.signs .disc')).fill)).not.toBe('none');

      // Pressing a crowd says what it says in each moment, in the line below the map. Nothing opens.
      for (const act of [2, 0, 1]) {
        await row(page, act).click();
        await crowd(page, 'Northwestern').click();
        expect(await page.locator('#told').innerText()).toBe(sentences(NORTHWESTERN)[act]);
        expect(await page.locator('#down').evaluate((dialog) => dialog.open)).toBe(false);
      }
      await row(page, 2).click();
      await crowd(page, 'Michigan').click();
      expect(await page.locator('#told').innerText()).toBe(
        sentences(SCHOOLS.find(({ name }) => name === 'Michigan'))[2],
      );

      await page.evaluate(() => {
        const box = document.querySelector('#crowds');
        globalThis.acts = [];
        new MutationObserver(() => globalThis.acts.push(box.dataset.act)).observe(box, {
          attributes: true,
          attributeFilter: ['data-act'],
        });
      });
      await page.locator('#watch').click();
      await page.waitForFunction(() => globalThis.acts.at(-1) === '2' && globalThis.acts.length > 1);
      expect(await page.evaluate(() => globalThis.acts)).toEqual(['0', '1', '2']);
      expect(trouble(problems.filter((one) => !one.includes('WebGL')))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without WebGL 2 the circles of the moment are seen in every moment, and a middle in the color of the moment',
    async () => {
      const { context, page } = await visit({ prepare: prepared(withoutWebgl2) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('off');
      expect(await circlesOfEachMoment(page)).toEqual(CIRCLES_OF_EACH_MOMENT);
      await context.close();
    },
    LIMIT,
  );
});

/** Without the people, and with the clock of the page in our hands. For what happens on the way down and up. */
const flown = (more = {}) => visit({ calm: false, prepare: prepared(quick, undrawn, ownClock), ...more });
/** Where the canvas and the key are, and whether somebody is still inside a crowd. */
const whereabouts = (page) =>
  page.evaluate(() => {
    const seen = (selector) => Number(getComputedStyle(document.querySelector(selector)).opacity);
    return {
      open: document.querySelector('#down').open,
      home: ['.field > .people', '.field > .key'].every((selector) => document.querySelector(selector)),
      words: ['#down header', '#up', '.key'].map(seen),
    };
  });
const AT_HOME = { open: false, home: true };
const INSIDE = { open: true, home: false, words: [1, 1, 1] };
/**
 * Asks for less motion, or for motion again, and waits until the browser has told the page. It does so with its next real
 * picture, and by then the clock of these tests may have run far ahead.
 */
async function wish(page, motion) {
  await page.evaluate(() => {
    const news = matchMedia('(prefers-reduced-motion: reduce)');
    globalThis.heard = new Promise((tell) => news.addEventListener('change', tell, { once: true }));
  });
  await page.emulateMedia({ reducedMotion: motion });
  await page.evaluate(async () => {
    await globalThis.heard;
  });
}

describe.skipIf(!chrome)('what went wrong once', () => {
  test.concurrent(
    'whoever switches off motion on the way down or up arrives at once, and never stands in a window without a way out',
    async () => {
      const { context, page } = await flown();
      await crowd(page, 'Northwestern').click();
      await turn(page, 1.2);
      // The way back is there from the first moment, because it has the focus. The other words wait until the eye arrives.
      expect((await whereabouts(page)).words).toEqual([0, 1, 0]);
      await wish(page, 'reduce');
      await turn(page, 0.2);
      expect(await whereabouts(page)).toEqual(INSIDE);

      await wish(page, 'no-preference');
      await turn(page, 0.2);
      await page.locator('#up').click();
      await turn(page, 1);
      expect((await whereabouts(page)).open).toBe(true);
      await wish(page, 'reduce');
      await turn(page, 0.2);
      expect(await whereabouts(page)).toMatchObject(AT_HOME);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'inside a crowd the list, and in a narrow window the menu, lead straight into another crowd, and back from there',
    async () => {
      for (const [size, other] of [
        [[1440, 900], (page) => page.locator('[data-to="Michigan"]').click()],
        [[390, 844], (page) => page.getByLabel('Fly to', { exact: true }).selectOption('Michigan')],
      ]) {
        const { context, page, problems } = await visit({ size, prepare: prepared(quick, undrawn) });
        await crowd(page, 'Northwestern').click();
        await page.waitForSelector('#down[data-there]');
        const chosen = () =>
          page.evaluate(() => ({
            title: document.querySelector('#down-title').textContent,
            told: document.querySelector('#down-told').textContent,
            menu: document.querySelector('#fly-to').value,
            marked: [...document.querySelectorAll('[data-to][aria-current="true"]')].map((one) => one.dataset.to),
            count: document.querySelector('.key [data-count="applied"]').textContent,
          }));
        const wanted = (school) => ({
          title: school.name,
          told: sentences(school)[2],
          menu: school.name,
          marked: [school.name],
          count: commas(school.applied),
        });
        const michigan = SCHOOLS.find(({ name }) => name === 'Michigan');
        expect(await chosen()).toEqual(wanted(NORTHWESTERN));
        // One of the two is there, and never both.
        const both = [page.locator('#fly-to'), page.locator('[data-to="Michigan"]')];
        expect((await Promise.all(both.map((one) => one.isVisible()))).filter(Boolean)).toHaveLength(1);
        await other(page);
        expect(await chosen()).toEqual(wanted(michigan));
        expect(await page.locator('#down').getAttribute('data-there')).not.toBeNull();
        expect(await findings(page)).toEqual([]);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('#down').open);
        expect(await page.evaluate(() => document.activeElement.closest('li')?.dataset.school)).toBe('Michigan');
        expect(trouble(problems)).toEqual([]);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'surfing: a hand, a wheel, a press on a spot, the arrows and the two keys move the eye, and near the ground it stays over its crowd',
    async () => {
      const { context, page, problems } = await visit({ prepare: prepared(quick, undrawn, whereTheEyeIs) });
      await crowd(page, 'Northwestern').click();
      await page.waitForSelector('#down[data-there]');
      const eye = () => frames(page).then(() => page.evaluate(() => globalThis.eyeOver));
      const start = await eye();
      expect(start.crowds).toBe(1);
      // The hand pulls the ground along: to the left, so the middle of the crowd goes to the left as well.
      await page.mouse.move(800, 500);
      await page.mouse.down();
      await page.mouse.move(700, 500, { steps: 5 });
      await page.mouse.up();
      const pulled = await eye();
      expect(pulled.right).toBeLessThan(start.right - 0.5);
      expect(Math.abs(pulled.ahead - start.ahead)).toBeLessThan(0.01);
      // The spot that somebody presses comes to the middle. It lies ahead and to the right.
      await page.mouse.click(1000, 400);
      const pressed = await eye();
      expect(pressed.right).toBeLessThan(pulled.right - 0.5);
      expect(pressed.ahead).toBeLessThan(pulled.ahead - 0.5);
      await page.locator('#up').focus();
      await page.keyboard.press('ArrowLeft');
      const walked = await eye();
      expect(walked.right).toBeGreaterThan(pressed.right + 0.5);
      // From higher up one step with the same key goes further. Page Up rises, and Page Down comes down again.
      const step = walked.right - pressed.right;
      for (const key of ['PageUp', 'ArrowRight']) await page.keyboard.press(key);
      const above = await eye();
      expect(walked.right - above.right).toBeWithin(1.4 * step, 1.8 * step);
      for (const key of ['PageDown', 'ArrowLeft']) await page.keyboard.press(key);
      expect((await eye()).right - above.right).toBeWithin(0.9 * step, 1.1 * step);

      // Nobody walks out of the crowd: a circle of 52,676 people has a radius of so many steps.
      const radius = Math.sqrt((2 * NORTHWESTERN.applied) / Math.PI);
      for (let i = 0; i < 40; i += 1) await page.keyboard.press('ArrowRight');
      await page.mouse.move(700, 600);
      await page.locator('#higher').click();
      await page.locator('#higher').click();
      for (let i = 0; i < 40; i += 1) await page.keyboard.press('ArrowRight');
      const edge = await eye();
      expect(Math.hypot(edge.right, edge.ahead)).toBeWithin(0.9 * radius, radius);
      expect(await page.locator('#down-title').innerText()).toBe('Northwestern');

      // Higher up all crowds are in sight, each with its name. Over another one the window says whose it is.
      for (let i = 0; i < 12; i += 1) {
        await page.mouse.wheel(0, 240);
        await frames(page);
      }
      expect((await eye()).crowds).toBe(18);
      expect(await page.locator('.tags').evaluate((tags) => tags.style.opacity)).toBe('1');
      const names = page.locator('.tags span');
      const michigan = await names.nth(SCHOOLS.findIndex(({ name }) => name === 'Michigan')).boundingBox();
      await page.mouse.click(michigan.x + michigan.width / 2, michigan.y + michigan.height + 30);
      await frames(page);
      expect(await page.locator('#down-title').innerText()).toBe('Michigan');
      expect(await page.locator('#down-told').innerText()).toBe(
        sentences(SCHOOLS.find(({ name }) => name === 'Michigan'))[2],
      );
      for (let i = 0; i < 20; i += 1) await page.locator('#lower').click();
      expect((await eye()).crowds).toBe(1);
      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the way from one crowd to another is flown, and whoever changes their mind in the air flies on from there',
    async () => {
      const { context, page } = await visit({
        calm: false,
        prepare: prepared(quick, ownClock, whereTheEyeIs),
      });
      const eye = () => page.evaluate(() => globalThis.eyeOver);
      await crowd(page, 'Northwestern').click();
      await turnUntil(page, () => document.querySelector('#down').hasAttribute('data-there'));
      await page.locator('[data-to="UCLA"]').click();
      expect(await page.locator('#down-title').innerText()).toBe('UCLA');
      const seen = [];
      for (let i = 0; i < 4; i += 1) {
        await turn(page, 0.6);
        seen.push((await eye()).crowds);
      }
      expect(seen).toContain(18); // It rises until the map is in sight.
      await page.locator('[data-to="Iowa"]').click();
      expect(await page.locator('#down-title').innerText()).toBe('Iowa');
      await turn(page, 0.1);
      expect((await eye()).crowds).toBe(18); // No jump: it is still in the air.
      await turn(page, 7);
      expect((await eye()).crowds).toBe(1);
      expect((await eye()).people).toBe(SCHOOLS.find(({ name }) => name === 'Iowa').applied);
      // The eye glides on when the hand lets go, and comes to rest.
      await page.keyboard.press('ArrowLeft');
      await turn(page, 0.1);
      const soon = await eye();
      await turn(page, 0.3);
      const later = await eye();
      expect(later.right).toBeGreaterThan(soon.right);
      await turn(page, 6);
      const rest = await eye();
      await turn(page, 1);
      expect(await eye()).toEqual(rest);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a second Escape closes the window at once: people and key are back on the map, and the next crowd opens',
    async () => {
      const { context, page, problems } = await flown();
      await crowd(page, 'Northwestern').click();
      await turnUntil(page, () => document.querySelector('#down').hasAttribute('data-there'));
      // Nothing may happen in between: a look at the page would count as a wish of the visitor, and then the browser asks
      // the page again whether it may close the window.
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('.field > .key'), null, { polling: 50 });
      expect(await whereabouts(page)).toMatchObject(AT_HOME);
      await crowd(page, 'Illinois').click();
      await turn(page, 0.3);
      expect((await whereabouts(page)).open).toBe(true);
      expect(trouble(problems)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'while the graphics card is away the plain circles are filled, and when it is back the people are too',
    async () => {
      const { context, page } = await visit({ prepare: prepared(quick, recording) });
      const fill = () => page.evaluate(() => getComputedStyle(document.querySelector('.signs .came')).fill);
      expect(await fill()).toBe('none');
      await page.evaluate(() => {
        globalThis.card = document.querySelector('.people').getContext('webgl2').getExtension('WEBGL_lose_context');
        globalThis.card.loseContext();
      });
      await page.waitForFunction(() => !document.querySelector('#crowds').hasAttribute('data-live'));
      expect(await fill()).not.toBe('none');
      const before = await page.evaluate(() => globalThis.drawn.length);
      await page.evaluate(() => globalThis.card.restoreContext());
      await page.waitForFunction((count) => globalThis.drawn.length >= count + 18, before);
      expect(await fill()).toBe('none');
      await frames(page);
      const [, green, blue] = (await photoOf(page, await middleOfNorthwestern(page))).middle;
      expect(blue - green).toBeGreaterThan(40);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the page behind a crowd stays where it is, and the picture follows a window that only gets lower',
    async () => {
      const { context, page } = await visit({ size: [390, 844], phone: true, prepare: prepared(quick, undrawn) });
      await crowd(page, 'Northwestern').click();
      await page.waitForSelector('#down[data-there]');
      const before = await page.evaluate(() => scrollY);
      await page.mouse.move(200, 300);
      await page.mouse.wheel(0, 700);
      await page.locator('#up').focus();
      await page.keyboard.press('PageDown');
      await frames(page, 10);
      expect(await page.evaluate(() => scrollY)).toBe(before);

      await page.setViewportSize({ width: 390, height: 700 });
      await frames(page, 4);
      const shape = await page.evaluate(() => {
        const { width, height, clientWidth, clientHeight } = document.querySelector('.people');
        return [width / clientWidth, height / clientHeight];
      });
      expect(shape[0]).toBeCloseTo(shape[1], 1);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on a slow computer no first try stays on the map, not even after a visit in a crowd',
    async () => {
      const { context, page } = await visit({ prepare: needing(1000) });
      const shown = () => page.evaluate(() => getComputedStyle(document.querySelector('.people')).display);
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('slow');
      expect(await shown()).toBe('none');
      await crowd(page, 'Northwestern').click();
      await page.waitForSelector('#down[data-there]');
      expect(await shown()).not.toBe('none');
      await page.locator('#up').click();
      await page.waitForFunction(() => !document.querySelector('#down').open);
      expect(await shown()).toBe('none');
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'with everything four times as large the way back can be pressed and all of the key can be reached',
    async () => {
      const { context, page } = await visit({ size: [360, 225], prepare: prepared(quick, undrawn) });
      await crowd(page, 'Purdue').click();
      await page.waitForSelector('#down[data-there]');
      for (const selector of ['#up', '#down .legend li:nth-child(3) .row', '#down #watch']) {
        const free = await page.evaluate((name) => {
          const part = document.querySelector(name);
          part.scrollIntoView({ block: 'center' });
          const { x, y, width, height } = part.getBoundingClientRect();
          return part.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        }, selector);
        expect([selector, free]).toEqual([selector, true]);
      }
      // Purdue counts in another way than the rest. It says so here too.
      expect(await page.locator('#down-title').innerText()).toBe('Purdue*');
      expect(await page.locator('#down-note').innerText()).toStartWith('* Purdue’s form');
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'letters and lines set wider do not push the key over the words below the map',
    async () => {
      for (const size of [
        [1280, 720],
        [1440, 900],
      ]) {
        const { context, page } = await visit({ size, prepare: prepared(quick, undrawn) });
        // The page allows no style of others, so this one comes in as a sheet of its own (WCAG 1.4.12).
        await page.evaluate(() => {
          const wide = new CSSStyleSheet();
          wide.replaceSync(
            '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important } p { margin-bottom: 2em !important }',
          );
          document.adoptedStyleSheets = [wide];
        });
        await frames(page);
        const [key, below] = await page.evaluate(() => [
          document.querySelector('.ways').getBoundingClientRect().bottom,
          document.querySelector('#told').getBoundingClientRect().top,
        ]);
        expect([size, key <= below]).toEqual([size, true]);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'the crowds need no referee: without the program that decides matches, everything here still works',
    async () => {
      const { context, page } = await visit({ without: '**/*.wasm', prepare: prepared(quick, undrawn) });
      await page.waitForSelector('html[data-faders="off"]');
      expect(await page.locator('#watch').isVisible()).toBe(true);
      expect(await page.locator('#watch').isEnabled()).toBe(true);
      await row(page, 0).click();
      expect(await readMap(page)).toEqual(wantedMap(0));
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on paper stand the plain circles, not a picture of the people that was made for another window',
    async () => {
      const { context, page } = await visit({ prepare: prepared(quick, undrawn) });
      await page.emulateMedia({ media: 'print' });
      const paper = await page.evaluate(() => [
        getComputedStyle(document.querySelector('.people')).display,
        getComputedStyle(document.querySelector('.disc')).fill === 'none',
      ]);
      expect(paper).toEqual(['none', false]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on a narrow window the keys of the keyboard go through the page as it is read: the key first, then the crowds',
    async () => {
      const { context, page } = await visit({ size: [390, 844], prepare: prepared(quick, undrawn) });
      const heights = await page.evaluate(() =>
        // "Higher" and "Lower" are for inside a crowd. On the map nobody sees them, and no key reaches them.
        [...document.querySelectorAll('#crowds .field button')]
          .filter((one) => one.checkVisibility())
          .map((one) => one.getBoundingClientRect().top),
      );
      expect(heights).toHaveLength(22);
      expect([...heights.slice(0, 5)].sort((one, other) => one - other)).toEqual(heights.slice(0, 5));
      expect(Math.max(...heights.slice(0, 4))).toBeLessThan(Math.min(...heights.slice(4)));
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a slow computer is found out with a few people, and not by drawing them all, which would stop the page',
    async () => {
      // How long the computer needs for everybody, what the page says of it, and how much of one picture it drew until then.
      for (const [whole, says, atMost] of [
        [30, 'on', Number.POSITIVE_INFINITY],
        [130, 'on', Number.POSITIVE_INFINITY],
        [300, 'slow', 0.7],
        [1000, 'slow', 0.15],
        [5000, 'slow', 0.04],
      ]) {
        const { context, page } = await visit({ prepare: prepared(undrawn, needing(whole)) });
        const people = await page.locator('#crowds').getAttribute('data-people');
        expect([whole, people]).toEqual([whole, says]);
        expect(await page.evaluate(() => globalThis.tried())).toBeLessThan(atMost);
        await context.close();
      }
      // Whoever is held up only once is not slow.
      const { context, page } = await visit({ prepare: prepared(undrawn, needing(30, 400)) });
      expect(await page.locator('#crowds').getAttribute('data-people')).toBe('on');
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'whoever has chosen their own colors can read the map, on black paper and on white',
    async () => {
      for (const colorScheme of ['dark', 'light']) {
        const own = (page) => page.emulateMedia({ forcedColors: 'active', colorScheme });
        const { context, page } = await visit({ prepare: prepared(quick, undrawn, own) });
        const found = await page.evaluate(() => {
          const light = (color) => {
            const [red, green, blue] = color
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map((part) => Number(part) / 255)
              .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
          };
          const paper = light(getComputedStyle(document.querySelector('#crowds')).backgroundColor);
          const look = (selector, what) =>
            [...document.querySelectorAll(selector)].map((part) => {
              const ink = light(getComputedStyle(part)[what]);
              return Math.max(ink, paper) / Math.min(ink, paper);
            });
          return {
            paper,
            words: document.querySelectorAll('.signs text, .land text').length,
            faintest: Math.min(...look('.signs text, .land text', 'fill'), ...look('.signs line', 'stroke')),
          };
        });
        expect(found.paper > 0.5).toBe(colorScheme === 'light');
        expect(found.words).toBeGreaterThan(60);
        expect(found.faintest).toBeGreaterThan(7);
        await shot(page, `crowds-own-colors-${colorScheme}`);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'the rows are as high before our typeface comes as after it, and the map is not one long line',
    async () => {
      // "University Park, PA" took one line in the typeface that stands in for ours, and two in ours. So everything below
      // moved when ours arrived, also for somebody who was at the match already. And one line around the whole country was
      // painted again for every tile of the picture, which kept the words away for a third of a second.
      for (const width of [320, 360, 390, 412]) {
        const high = [];
        for (const without of [undefined, '**/*.woff2']) {
          const { context, page } = await visit({ size: [width, 844], phone: true, script: false, without });
          high.push(await page.locator('#crowds .list').evaluate((list) => list.getBoundingClientRect().height));
          if (width === 320 && without) {
            const lines = await page
              .locator('.land > path')
              .evaluateAll((all) => all.map((one) => one.getAttribute('d')));
            expect(lines.length).toBeGreaterThan(100);
            expect(Math.max(...lines.map((line) => line.split('L').length))).toBeLessThanOrEqual(40);
          }
          await context.close();
        }
        expect([width, Math.abs(high[0] - high[1]) < 1]).toEqual([width, true]);
      }
    },
    LIMIT,
  );
});
