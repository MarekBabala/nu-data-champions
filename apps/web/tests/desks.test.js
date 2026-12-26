/**
 * Tries “What counts here?”: every fader of all 18 desks, every sentence, and that the desks can be read on every screen.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:38 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:38 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: a fader that stands one stop too high says something wrong about a university. So the table is read here a second
 * time, by another way than the page reads it, and the heights that the browser really draws are measured against it. Rules
 * SRC-1, VIZ-2, VIZ-6, A11Y-1, A11Y-2 and A11Y-3.
 *
 * Inputs: data/what-counts.csv, data/school-colors.csv, src/desks/, and the built site in dist/ through tests/browser.js,
 * with Google Chrome.
 *
 * Outputs: passed or failed, and pictures in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test desks`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { across, fill, GROUPS, LEFT, ROOM, THINGS } from '../src/desks/things.js';
import { agreed, deskInWords, deskSays, thingSays, together } from '../src/desks/words.js';
import { LIMIT, openBrowser, shot } from './browser.js';

const table = (name) => {
  const [head, ...lines] = readFileSync(`${import.meta.dir}/../../../data/${name}.csv`, 'utf8')
    .trim()
    .split('\n');
  const names = head.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((cell, i) => [names[i], cell])));
};
/** The columns of the table, in the order of the faders. Written here a second time, not taken from the page. */
const COLUMNS =
  'courses class_rank grades test_scores essay recommendations interview activities talent character volunteering work interest first_generation alumni_family residence state_residency religion'.split(
    ' ',
  );
const HEIGHT = { 'not considered': 0, considered: 1, important: 2, 'very important': 3 };
const COLORS = Object.fromEntries(table('school-colors').map(({ school, primary }) => [school, primary]));
const SCHOOLS = table('what-counts').map((row) => ({
  name: row.school,
  levels: COLUMNS.map((column) => HEIGHT[row[column]]),
}));
const school = (name) => SCHOOLS.find((one) => one.name === name);

const { open } = await openBrowser();
const visit = (more = {}) => open({ from: 'top', crowds: false, ...more });
const ready = (page) => page.waitForSelector('#desks button.small');
/** How high the faders of a large desk stand, in steps, measured on the screen: the fill, and the middle of the knob. */
const measured = (page, desk) =>
  page
    .locator('.mixer')
    .nth(desk)
    .locator('.fader-of')
    .evaluateAll((faders) =>
      faders.map((fader) => {
        const box = (kind) => fader.querySelector(kind).getBoundingClientRect();
        const rail = box('.rail');
        const knob = box('.mark-of-knob');
        return [
          Math.round((3000 * fader.querySelector('.fill').getBBox().height) / rail.height) / 1000,
          Math.round((30 * (rail.bottom - (knob.top + knob.bottom) / 2)) / rail.height) / 10,
          fader.querySelector('.fill').getAttribute('fill'),
        ];
      }),
    );
const findings = async (page) => {
  await page.evaluate(axe.source);
  const { violations } = await page.evaluate(() => globalThis.axe.run('#desks'));
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`);
};

describe('what counts, without a browser', () => {
  test('all 18 things have a fader, in the order of the table, and the faders fill the desk', () => {
    expect(THINGS.map(({ id }) => id)).toEqual(COLUMNS);
    expect(GROUPS.map(({ things }) => things.length)).toEqual([4, 9, 5]);
    expect(SCHOOLS).toHaveLength(18);
    for (const { name, levels } of SCHOOLS)
      expect([name, levels.every((level) => [0, 1, 2, 3].includes(level))]).toEqual([name, true]);
    // Nothing lies on its neighbor, and the last one ends where the desk ends.
    for (const [i, left] of LEFT.entries()) if (i > 0) expect(left - LEFT[i - 1]).toBeGreaterThanOrEqual(1);
    expect(LEFT.at(-1) + 1).toBeCloseTo(ROOM, 6);
    expect([0, 1, 2, 3].map((level) => Number.parseFloat(fill(level).height))).toEqual([0, 33.333, 66.667, 100]);
    expect(across(ROOM)).toBe('100%');
  });

  test('each sentence counts right', () => {
    for (const one of SCHOOLS) {
      const [looks, very] = [one.levels.filter(Boolean).length, one.levels.filter((level) => level === 3).length];
      expect(deskSays(one)).toBe(
        very > 0
          ? `${one.name} looks at ${looks} of the 18 things and calls ${very} of them very important.`
          : `${one.name} looks at ${looks} of the 18 things and calls all of them important.`,
      );
      // In words, every thing has its place once.
      const words = deskInWords(one).toLowerCase();
      for (const { full } of THINGS) expect(words.includes(full.toLowerCase())).toBe(true);
    }
    expect(deskSays(school('Northwestern'))).toContain('looks at 15 of the 18 things and calls 8');
    expect(thingSays(COLUMNS.indexOf('essay'), SCHOOLS)).toBe(
      'The essay: very important at Northwestern, Purdue, UCLA, USC and Washington; important at 9 schools; considered at Minnesota; not considered at Iowa, Nebraska and Penn State.',
    );
    expect(thingSays(COLUMNS.indexOf('religion'), SCHOOLS)).toBe('Religion: not considered at all 18.');
    expect(together([school('Northwestern'), school('Nebraska')])).toBe(
      'Northwestern and Nebraska have set 3 of the 18 faders alike.',
    );
    expect(together([school('Iowa'), school('Iowa')])).toBe('Both desks are set like that of Iowa.');
  });

  test('what the page says about all 18 is true, and it stops when it is not', () => {
    expect(agreed(SCHOOLS)).toBe(
      'All 18 call hard courses and grades important or very important, and none considers religion. In between, no two desks are alike.',
    );
    const changed = (change) => SCHOOLS.map((one, i) => ({ ...one, levels: change(one.levels, i) }));
    const at = (thing, value) => (levels, i) => (i === 0 ? levels.with(COLUMNS.indexOf(thing), value) : levels);
    expect(agreed(changed(at('courses', 1)))).toStartWith('All 18 call grades important');
    expect(() => agreed(changed(at('religion', 1)))).toThrow('no school considers');
    expect(() => agreed(changed((levels) => levels.with(0, 1).with(2, 1)))).toThrow('important or very important');
    expect(() => agreed([...SCHOOLS.slice(1), SCHOOLS[1]])).toThrow('alike');
  });
});

describe('what counts, in the browser', () => {
  test.concurrent(
    'the faders of all 18 schools stand where the table says, on the large desk and on the small ones',
    async () => {
      const { context, page, problems } = await visit();
      await ready(page);
      // The words at the edge name the steps, and each stands at the height of its step: how high a fader is set to it.
      const stops = await page
        .locator('#desks .mixer')
        .first()
        .evaluate((desk) => {
          const rail = desk.querySelector('.rail').getBoundingClientRect();
          return [...desk.querySelectorAll('.stop-name')]
            .filter((word) => word.getClientRects().length > 0)
            .map((word) => {
              const { top, bottom } = word.getBoundingClientRect();
              return [word.textContent, Math.round((30 * (rail.bottom - (top + bottom) / 2)) / rail.height) / 10];
            });
        });
      expect(stops).toEqual(Object.entries(HEIGHT));
      for (const [i, { name, levels }] of SCHOOLS.entries()) {
        await page.locator('#desk-0').selectOption(name);
        const wanted = levels.map((level) => [level, level, COLORS[name]]);
        const got = await measured(page, 0);
        expect([name, got.map(([high, knob, color]) => [Math.round(high * 100) / 100, knob, color])]).toEqual([
          name,
          wanted,
        ]);
        expect(await page.locator('.mixer .says').first().innerText()).toBe(deskSays({ name, levels }));
        // A small desk has one block for each step, and all blocks are equally high.
        const small = await page
          .locator('#desks li')
          .nth(i)
          .evaluate((item) => ({
            name: item.querySelector('b').textContent,
            things: [...item.querySelectorAll('[data-thing]')].map((path) => path.dataset.thing),
            blocks: [...item.querySelectorAll('[data-thing]')].map(
              (path) => path.getAttribute('d').match(/M/g).length * (path.classList.contains('nothing') ? 0 : 1),
            ),
            high: [...item.querySelectorAll('[data-thing]')].map((path) => path.getBBox().height),
            fills: [...new Set([...item.querySelectorAll('[data-thing]')].map((path) => path.getAttribute('fill')))],
          }));
        expect(small.name).toBe(name);
        expect(small.things).toEqual(COLUMNS);
        expect(small.blocks).toEqual(levels);
        expect(small.fills).toEqual([COLORS[name]]);
        for (const [k, high] of small.high.entries())
          expect(Math.abs(high - (levels[k] && 14 * levels[k] - 1.6))).toBeLessThan(0.01);
      }
      // The other desk has not moved.
      expect((await measured(page, 1)).map(([, knob]) => knob)).toEqual(school('Nebraska').levels);

      // The second desk is as good as the first: its own menu, its own color and sentence, and the key that is pressed is
      // that of its school. The first desk stays where it is.
      const last = SCHOOLS.at(-1);
      for (const { name, levels } of SCHOOLS) {
        await page.locator('#desk-1').selectOption(name);
        const got = await measured(page, 1);
        expect([name, got.map(([high, knob, color]) => [Math.round(high * 100) / 100, knob, color])]).toEqual([
          name,
          levels.map((level) => [level, level, COLORS[name]]),
        ]);
        expect(await page.locator('.mixer .says').nth(1).innerText()).toBe(deskSays({ name, levels }));
        expect(await page.locator('.alike').innerText()).toBe(together([last, { name, levels }]));
        expect([name, await page.locator('#desks button[aria-pressed="true"] b').allInnerTexts()]).toEqual([
          name,
          [name],
        ]);
        expect((await measured(page, 0)).map(([, knob, color]) => [knob, color])).toEqual(
          last.levels.map((level) => [level, COLORS[last.name]]),
        );
      }
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a desk that is pressed comes to the second place, and one thing can be followed through all of them',
    async () => {
      const { context, page, problems } = await visit();
      await ready(page);
      await page.locator('#desks').scrollIntoViewIfNeeded();
      expect(await findings(page)).toEqual([]);
      await page.locator('#desks').getByRole('button', { name: 'Washington' }).focus();
      await page.keyboard.press('Enter');
      expect(await page.locator('#desk-1').inputValue()).toBe('Washington');
      expect((await measured(page, 1)).map(([, knob]) => knob)).toEqual(school('Washington').levels);
      expect(await page.locator('.alike').innerText()).toBe(together([school('Northwestern'), school('Washington')]));
      expect(await page.locator('#desks button[aria-pressed="true"]').count()).toBe(1);

      const followed = () =>
        page.evaluate(() => ({
          signs: [
            ...new Set([...document.querySelectorAll('#desks [data-followed]')].map((sign) => sign.dataset.thing)),
          ],
          count: document.querySelectorAll('#desks [data-followed]').length,
          levels: [...document.querySelectorAll('#desks .level')].map((level) => level.textContent),
          says: document.querySelector('#thing-says').textContent,
        }));
      const usual = await followed();
      expect([usual.count, new Set(usual.levels)]).toEqual([0, new Set([''])]);
      await page.locator('#thing').selectOption('essay');
      const names = Object.keys(HEIGHT);
      const essay = {
        signs: ['essay'],
        count: 20,
        levels: SCHOOLS.map(({ levels }) => names[levels[COLUMNS.indexOf('essay')]]),
        says: thingSays(COLUMNS.indexOf('essay'), SCHOOLS),
      };
      expect(await followed()).toEqual(essay);
      expect(await findings(page)).toEqual([]);
      await shot(page, 'what-counts-followed');

      // A mouse only points. When it leaves, the menu holds again.
      const religion = page.locator('.mixer').first().locator('[data-thing="religion"] .touch');
      await religion.hover();
      expect((await followed()).signs).toEqual(['religion']);
      await page.mouse.move(5, 300);
      expect(await followed()).toEqual(essay);
      // Pressed, it stays. Pressed again, nothing is followed any more.
      await religion.click();
      await page.mouse.move(5, 300);
      expect([(await followed()).signs, await page.locator('#thing').inputValue()]).toEqual([['religion'], 'religion']);
      await religion.click();
      await page.mouse.move(5, 300);
      expect(await followed()).toEqual(usual);

      // Every one of the 18 things can be followed, the first and the last too. Its sentence is that of the table, and on
      // every desk, large and small, all the others step back and nothing else does.
      const stepped = () =>
        page.evaluate(() => [
          ...new Set(
            [...document.querySelectorAll('#desks [data-thing]')]
              .filter(
                (sign) => getComputedStyle(sign.matches('.small *') ? sign : sign.querySelector('.rail')).opacity < 1,
              )
              .map((sign) => sign.dataset.thing),
          ),
        ]);
      expect(await stepped()).toEqual([]);
      for (const [place, id] of COLUMNS.entries()) {
        await page.locator('#thing').selectOption(id);
        expect([id, await stepped()]).toEqual([id, COLUMNS.filter((other) => other !== id)]);
        expect([id, await page.locator('#thing-says').innerText()]).toEqual([id, thingSays(place, SCHOOLS)]);
      }
      await page.locator('#thing').selectOption('');
      expect(await stepped()).toEqual([]);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without a script both large desks, all small ones and all 324 answers are there, and nothing pretends to work',
    async () => {
      const { context, page } = await visit({ script: false });
      expect((await measured(page, 0)).map(([, knob]) => knob)).toEqual(school('Northwestern').levels);
      expect(await page.locator('#desks button').count()).toBe(0);
      // A menu could still be turned with the keyboard, and then the name would no longer fit the desk below it.
      expect(await page.locator('#desks select:visible').count()).toBe(0);
      expect(await page.locator('#desks .whose-desk:visible').allInnerTexts()).toEqual(['Northwestern', 'Nebraska']);
      const rows = await page
        .locator('#desks tbody tr')
        .evaluateAll((all) => all.map((row) => [...row.children].map((cell) => cell.textContent.trim())));
      expect(rows.map(([name]) => name)).toEqual(SCHOOLS.map(({ name }) => name));
      for (const [i, [, ...cells]] of rows.entries())
        for (const [k, { full }] of THINGS.entries()) {
          const here = cells.slice(0, 4).map((cell) => cell.split(/, | and (?!home)/).includes(full.toLowerCase()));
          expect([SCHOOLS[i].name, full, here.indexOf(true), here.filter(Boolean).length]).toEqual([
            SCHOOLS[i].name,
            full,
            3 - SCHOOLS[i].levels[k],
            1,
          ]);
        }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no word leaves the window or lies on another one, from a small phone to a wide screen',
    async () => {
      for (const [size, phone, letters = 100] of [
        [[320, 640], true],
        [[390, 844], true],
        [[390, 844], true, 200],
        [[820, 1100], true],
        [[1024, 768], false, 200],
        [[1250, 700], false],
        [[1440, 900], false],
        [[2200, 1200], false],
      ]) {
        const { context, page } = await visit({ size, phone });
        await ready(page);
        await page.evaluate((large) => {
          document.documentElement.style.fontSize = `${large}%`;
        }, letters);
        await page.locator('#thing').selectOption('interview');
        const { wide, out, touching } = await page.evaluate(() => {
          const shown = [...document.querySelectorAll('#desks :is(.group, .stop-name, .small b, .small .level)')]
            .filter((sign) => sign.getClientRects().length > 0 && sign.textContent)
            .map((sign) => ({ words: sign.textContent, box: sign.getBoundingClientRect() }));
          const names = [...document.querySelectorAll('#desks .thing')].map((sign) => sign.getBoundingClientRect());
          return {
            wide: document.documentElement.scrollWidth,
            out: [...shown.map(({ box }) => box), ...names].filter(({ left, right }) => left < 0 || right > innerWidth)
              .length,
            touching: shown.flatMap(({ words, box }, i) =>
              shown
                .slice(i + 1)
                .filter(
                  ({ box: other }) =>
                    box.left < other.right &&
                    other.left < box.right &&
                    box.top < other.bottom - 4 &&
                    other.top < box.bottom - 4,
                )
                .map((other) => `${words} | ${other.words}`),
            ),
          };
        });
        expect([size, letters, wide, out, touching]).toEqual([size, letters, size[0], 0, []]);
        if (size[0] === 390 && letters === 100) {
          // On a phone the second desk is far above the small ones. Whoever presses one is taken there.
          await page.locator('#desks').getByRole('button', { name: 'Rutgers' }).tap();
          const { top, bottom } = await page
            .locator('.mixer')
            .nth(1)
            .evaluate((desk) => {
              const box = desk.getBoundingClientRect();
              return { top: box.top, bottom: box.bottom };
            });
          expect(top).toBeGreaterThanOrEqual(44);
          expect(bottom).toBeLessThanOrEqual(size[1]);
          await shot(page, 'what-counts-phone');
        }
        await context.close();
      }
    },
    LIMIT,
  );
});
