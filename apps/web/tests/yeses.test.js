/**
 * Tries “Two times yes”: every dot, every rectangle, every sentence, and that no name lies on another one.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:27 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:27 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the graph makes a promise: the area of the rectangle is the part of all applications that ended with a new
 * student. So the table is read here a second time, by another way than the page reads it, and what the browser really
 * draws is measured against it. Rules SRC-1, VIZ-2, VIZ-5, A11Y-1 and A11Y-2.
 *
 * Inputs: data/admissions.csv, data/school-colors.csv, src/crowds/, and the built site in dist/ through tests/browser.js,
 * with Google Chrome.
 *
 * Outputs: passed or failed, and pictures in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test yeses`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { edge, pale } from '../src/crowds/colors.js';
import { bothYes, together } from '../src/crowds/words.js';
import { CURVES, covered, curve, spot, TOP } from '../src/crowds/yeses-scale.js';
import { LIMIT, openBrowser } from './browser.js';

const [head, ...lines] = readFileSync(`${import.meta.dir}/../../../data/admissions.csv`, 'utf8')
  .trim()
  .split('\n');
const column = (name) => head.split(',').indexOf(name);
/** The 18 schools, read here and not by the page. No cell holds a comma. */
const SCHOOLS = lines
  .map((line) => line.split(','))
  .map((cells) => ({
    name: cells[column('school')],
    applied: Number(cells[column('applied')]),
    selected: Number(cells[column('admitted')]),
    came: Number(cells[column('enrolled')]),
  }));
/** The color of each school, read here from its own table. */
const COLORS = Object.fromEntries(
  readFileSync(`${import.meta.dir}/../../../data/school-colors.csv`, 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .map((cells) => [cells[0], cells[2]]),
);
const rgb = (hex) => `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
/** So many of every hundred, worked out with whole numbers only. Halves go up. */
const hundred = (part, whole) => Math.floor((200 * part + whole) / (2 * whole));
const sentence = ({ name, applied, selected, came }) =>
  `${name} said yes to ${hundred(selected, applied)} of every 100 applications, and ${hundred(came, selected)} of every 100 students it selected said yes back. So ${hundred(came, applied)} of every 100 applications ended with a new student.`;

describe('two times yes, without a browser', () => {
  test('all 18 schools have a place on the graph, and it is that of the two shares', () => {
    expect(SCHOOLS).toHaveLength(18);
    for (const school of SCHOOLS) {
      const at = spot(school);
      expect(Number.parseFloat(at.left)).toBeCloseTo((100 * school.selected) / school.applied, 2);
      expect(Number.parseFloat(at.high)).toBeCloseTo((100 * 100 * school.came) / school.selected / TOP, 2);
      expect(Number.parseFloat(at.top) + Number.parseFloat(at.high)).toBeCloseTo(100, 2);
      // Nobody stands outside, and the scale is not longer than it has to be.
      expect((100 * school.came) / school.selected).toBeLessThan(TOP);
      expect(bothYes(school)).toBe(sentence(school));
    }
    expect(Math.max(...SCHOOLS.map(({ came, selected }) => (100 * came) / selected))).toBeGreaterThan(TOP - 10);
  });

  test('on a dotted line across times upwards is the same everywhere', () => {
    for (const share of CURVES) {
      const points = [...curve(share).matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => [Number(x), TOP - Number(y)]);
      expect(points.length).toBeGreaterThan(20);
      expect([points[0][1], points.at(-1)[0]]).toEqual([TOP, 100]);
      for (const [x, y] of points) expect(Math.abs((x * y) / 100 - share)).toBeLessThan(0.02);
    }
  });

  test('what the page says about the four that say yes least often is true, and it stops when it is not', () => {
    const by = (share) => [...SCHOOLS].sort((one, other) => share(one) - share(other)).map(({ name }) => name);
    const rare = by(({ applied, selected }) => selected / applied).slice(0, 4);
    const loved = by(({ selected, came }) => came / selected).slice(-4);
    expect([...rare].sort()).toEqual([...loved].sort());
    const most = by(({ applied, came }) => came / applied).at(-1);
    expect([rare, most]).toEqual([['Northwestern', 'UCLA', 'USC', 'Michigan'], 'Nebraska']);
    expect(together(SCHOOLS)).toBe(
      'The four that say yes least often are Northwestern, UCLA, USC and Michigan. They are also the four whose students most often say yes back. At Nebraska the most applications end with a new student: 25 of every 100. The forms do not say why.',
    );
    const other = SCHOOLS.map((school) => (school.name === 'USC' ? { ...school, came: 1 } : school));
    expect(() => together(other)).toThrow('no longer');
  });

  test('a number at the edge gives way to the black sign beside it, and to no other', () => {
    expect([covered(30, 29), covered(30, 34), covered(30, 35), covered(30, 7)]).toEqual(['', '', undefined, undefined]);
  });
});

const { chrome, open } = await openBrowser();
const NO_STAGE = '**/stage*';

/** Where everything is in the window. */
const measured = (page) =>
  page.evaluate(() => {
    const box = (element) => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    };
    const all = (selector) => [...document.querySelectorAll(`#yeses ${selector}`)];
    const share = document.querySelector('#yeses .share');
    return {
      ground: box(document.querySelector('#yeses .ground')),
      share: { ...box(share), fill: getComputedStyle(share).fill, stroke: getComputedStyle(share).stroke },
      dots: all('.school').map((school) => {
        const circle = school.querySelector('circle');
        return { name: school.dataset.school, fill: getComputedStyle(circle).fill, ...box(circle) };
      }),
      // What the two axes are called, and the numbers along them: where each stands, and whether a sign covers it.
      captions: ['.up', '.along'].map((which) => {
        const caption = document.querySelector(`#yeses figcaption${which}`);
        return { words: caption.textContent.replace(/\s+/g, ' ').trim(), ...box(caption) };
      }),
      ticks: all('.tick[data-across], .tick[data-upwards]').map((tick) => {
        const way = tick.dataset.across === undefined ? 'upwards' : 'across';
        const { left, right, top, bottom } = box(tick);
        return {
          way,
          number: Number(tick.dataset[way]),
          hidden: getComputedStyle(tick).visibility === 'hidden',
          x: (left + right) / 2,
          y: (top + bottom) / 2,
        };
      }),
      names: all('.name').flatMap((name) => {
        const place = box(name);
        return place.width > 0 ? [{ name: name.parentNode.dataset.school, ...place }] : [];
      }),
      signs: all('.read text').map(({ textContent }) => textContent),
      told: document.querySelector('#yeses-told').textContent,
      chosen: all('[data-chosen]').map(({ dataset }) => dataset.school),
      wide: document.documentElement.scrollWidth,
    };
  });

describe.skipIf(!chrome)('two times yes', () => {
  test.concurrent(
    'every dot stands where its two shares are, and the area of each rectangle is the part that ended with a new student',
    async () => {
      const { context, page, problems } = await open({ without: NO_STAGE });
      const begin = await measured(page);
      // Each dot has the color of its school, and the axes say what they count.
      expect(Object.fromEntries(begin.dots.map(({ name, fill }) => [name, fill]))).toEqual(
        Object.fromEntries(SCHOOLS.map(({ name }) => [name, rgb(COLORS[name])])),
      );
      const [up, along] = begin.captions;
      expect(up.words).toMatch(/^Students say yes.*offers/);
      expect(along.words).toMatch(/^The university says yes.*applications/);
      expect([up.bottom <= begin.ground.top, along.top >= begin.ground.bottom]).toEqual([true, true]);
      const seen = [];
      for (const school of SCHOOLS) {
        await page.locator('#yeses-school').selectOption(school.name);
        const { ground, share, dots, signs, told, chosen, ticks } = await measured(page);
        const dot = dots.find(({ name }) => name === school.name);
        const across = (100 * ((dot.left + dot.right) / 2 - ground.left)) / ground.width;
        const upwards = (TOP * (ground.bottom - (dot.top + dot.bottom) / 2)) / ground.height;
        expect([school.name, Math.abs(across - (100 * school.selected) / school.applied) < 0.1]).toEqual([
          school.name,
          true,
        ]);
        expect([school.name, Math.abs(upwards - (100 * school.came) / school.selected) < 0.1]).toEqual([
          school.name,
          true,
        ]);
        // The whole ground would be 100 times 60, so it is 60 of every 100.
        const area = (TOP * share.width * share.height) / (ground.width * ground.height);
        expect([school.name, Math.abs(area - (100 * school.came) / school.applied) < 0.2]).toEqual([school.name, true]);
        expect(Math.abs(share.left - ground.left) + Math.abs(share.bottom - ground.bottom)).toBeLessThan(2);
        expect([school.name, share.fill, share.stroke]).toEqual([
          school.name,
          rgb(pale(COLORS[school.name])),
          rgb(edge(COLORS[school.name])),
        ]);
        // The numbers along the axes stand where they say, and the two that lie under a black sign give way to it.
        const read = {
          across: hundred(school.selected, school.applied),
          upwards: hundred(school.came, school.selected),
        };
        expect(ticks.map(({ way, number, hidden }) => [way, number, hidden])).toEqual(
          [
            ...[0, 20, 40, 60, 80, 100].map((number) => ['across', number]),
            ...Array.from({ length: TOP / 10 + 1 }, (_, i) => ['upwards', 10 * i]),
          ].map(([way, number]) => [way, number, covered(number, read[way]) === '']),
        );
        for (const { way, number, x, y } of ticks) {
          const at =
            way === 'across' ? (100 * (x - ground.left)) / ground.width : (TOP * (ground.bottom - y)) / ground.height;
          expect([way, number, Math.abs(at - number) < 0.3]).toEqual([way, number, true]);
        }
        expect(signs).toEqual(
          [hundred(school.selected, school.applied), hundred(school.came, school.selected)].map(String),
        );
        expect([told, chosen]).toEqual([sentence(school), [school.name]]);
        seen.push(school.name);
      }
      expect(seen).toHaveLength(18);
      expect(problems.filter((problem) => !/stage|ERR_FAILED/.test(problem))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no name touches another one or a strange dot, and nothing sticks out, from 320 to 1920 wide',
    async () => {
      const { context, page } = await open({ without: NO_STAGE });
      for (const [width, height] of [
        [320, 640],
        [390, 844],
        [699, 900],
        [700, 900],
        [1024, 700],
        [1247, 800],
        [1248, 700],
        [1440, 900],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height });
        const { names, dots, wide } = await measured(page);
        const touch = (one, other) =>
          one.left < other.right - 2 &&
          other.left < one.right - 2 &&
          one.top + 3 < other.bottom - 3 &&
          other.top + 3 < one.bottom - 3;
        const found = names.flatMap((name, i) => [
          ...names.slice(i + 1).flatMap((other) => (touch(name, other) ? [`${name.name} and ${other.name}`] : [])),
          ...dots.flatMap((dot) => (dot.name !== name.name && touch(name, dot) ? [`${name.name} on ${dot.name}`] : [])),
          ...(name.left < 0 || name.right > width ? [`${name.name} outside`] : []),
        ]);
        expect([width, names.length, found, wide]).toEqual([width, 18, [], width]);
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a pointer chooses the school next to it, a finger too, and far from all of them nothing changes',
    async () => {
      for (const phone of [false, true]) {
        const { context, page } = await open({ size: phone ? [390, 844] : [1440, 900], phone, without: NO_STAGE });
        await page.locator('#yeses .ground').evaluate((ground) => ground.scrollIntoView({ block: 'center' }));
        const point = async (x, y) => (phone ? page.touchscreen.tap(x, y) : page.mouse.move(x, y));
        const { dots, ground, chosen } = await measured(page);
        expect(chosen).toEqual(['Northwestern']);
        for (const name of ['Nebraska', 'Oregon', 'UCLA']) {
          const dot = dots.find((one) => one.name === name);
          await point(dot.left + 12, dot.top + 3);
          const now = await measured(page);
          expect([now.chosen, now.told]).toEqual([[name], sentence(SCHOOLS.find((one) => one.name === name))]);
          expect(await page.locator('#yeses-school').inputValue()).toBe(name);
        }
        await point(ground.right - 8, ground.top + 60);
        expect((await measured(page)).chosen).toEqual(['UCLA']);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'axe-core finds nothing on a laptop and on a phone, the pictures are taken, and the names can be read on every rectangle',
    async () => {
      for (const [name, size] of [
        ['two-times-yes', [1440, 900]],
        ['two-times-yes-phone', [390, 844]],
      ]) {
        const { context, page } = await open({ size, without: NO_STAGE });
        await page.locator('#yeses-school').selectOption('Nebraska');
        await page.evaluate(axe.source);
        const { violations } = await page.evaluate(() => axe.run('#yeses'));
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`)).toEqual([]);
        await page.locator('#yeses').screenshot({ path: `${import.meta.dir}/../screenshots/${name}.png` });
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'without JavaScript the graph is there with one school, and nothing that would need a script',
    async () => {
      const { context, page } = await open({ script: false });
      expect(await page.locator('#yeses .school circle').count()).toBe(18);
      const northwestern = SCHOOLS.find(({ name }) => name === 'Northwestern');
      expect(await page.locator('#yeses-told').innerText()).toBe(sentence(northwestern));
      expect(await page.locator('#yeses').getByText('Look at one school').isVisible()).toBe(false);
      expect(await page.locator('#yeses select').isVisible()).toBe(false);
      await context.close();
    },
    LIMIT,
  );
});
