/**
 * Tries the crowds as pies: every slice is as large as its number, and the people really stand in it.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:31 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:31 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: a pie is read by its angles. The outlines come from Astro and the people from the graphics card, so the two
 * could disagree, and a visitor would see a wrong share. Here both are held against data/admissions.csv: the outlines as
 * numbers, the people on a photo. Rules SRC-1, VIZ-2, VIZ-4, A11Y-1 and A11Y-3.
 *
 * Inputs: data/admissions.csv, src/crowds/, and the built site in dist/ through tests/browser.js, with Google Chrome.
 *
 * Outputs: passed or failed, and pictures in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test pies`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { GRAY, PAPER, pale } from '../src/crowds/colors.js';
import { SAMPLE, sample } from '../src/crowds/sample.js';
import { inPhoto, LIMIT, openBrowser, ownClock, shot, turn, undrawn } from './browser.js';

const table = (name) => {
  const [head, ...lines] = readFileSync(`${import.meta.dir}/../../../data/${name}.csv`, 'utf8')
    .trim()
    .split('\n');
  const names = head.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((cell, i) => [names[i], cell])));
};
/** The 18 schools, read here and not by the page. */
const SCHOOLS = table('admissions').map(({ school, applied, admitted, enrolled }) => ({
  name: school,
  applied: Number(applied),
  selected: Number(admitted),
  came: Number(enrolled),
}));

const { open } = await openBrowser();
/** The page from its top. It may take this tab's clock for that of a fast computer. */
const visit = ({ prepare = [], ...more } = {}) =>
  open({
    from: 'top',
    prepare: async (page) => {
      await page.addInitScript(() => {
        let now = 0;
        performance.now = () => {
          now += 1;
          return now;
        };
      });
      for (const one of prepare) await one(page);
    },
    ...more,
  });
const live = (page) => page.waitForSelector('#crowds[data-people="on"]');
const frames = (page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
/** The clock that the graphics card gets: 0 for rings, 1 for pies. The last picture counts. */
const watched = (page) =>
  page.addInitScript(() => {
    const card = WebGL2RenderingContext.prototype;
    const { getUniformLocation, uniform1f } = card;
    let place = null;
    card.getUniformLocation = function (program, name) {
      const found = getUniformLocation.call(this, program, name);
      if (name === 'sliced') place = found;
      return found;
    };
    card.uniform1f = function (at, value) {
      if (at && at === place) globalThis.sliced = value;
      return uniform1f.call(this, at, value);
    };
  });
const sliced = (page) => page.evaluate(() => globalThis.sliced);

/** What can be seen of one crowd: its circles, and its slices. */
const seen = (page, name) =>
  page.evaluate((school) => {
    const shown = (kind) =>
      [...document.querySelectorAll(`.signs [data-crowd="${school}"] ${kind}`)].map((one) =>
        Number(getComputedStyle(one).opacity),
      );
    return { discs: shown('.disc'), slices: shown('.slice') };
  }, name);

describe('the crowds as pies', () => {
  test('in the key three equal circles lie beside their words, because a pie has no rings', () => {
    for (const school of SCHOOLS) {
      const { sizes, middles, lines } = sample(school, true);
      expect(new Set(sizes).size).toBe(1);
      expect(middles.map(([, y]) => y)).toEqual([1, 3, 5].map((part) => (SAMPLE.height * part) / 6));
      for (const [i, { from, path }] of lines.entries()) {
        expect(from).toEqual([middles[i][0] + sizes[i], middles[i][1]]);
        expect(path.endsWith(`H${SAMPLE.width}`)).toBe(true);
      }
      // As rings they are what they were: the areas have the ratio of the counts.
      const rings = sample(school).sizes;
      expect((rings[1] / rings[0]) ** 2).toBeCloseTo(school.selected / school.applied, 1);
    }
  });

  test.concurrent(
    'the angle of each slice is its share of all who applied, on the map and in the rows',
    async () => {
      const { context, page } = await visit({ script: false });
      const drawn = await page.evaluate(() =>
        [...document.querySelectorAll('.signs [data-crowd]')].map((sign) => {
          const read = (box) => [...box.querySelectorAll('.slice')].map((slice) => slice.getAttribute('d'));
          const disc = sign.querySelector('.disc');
          return {
            name: sign.dataset.crowd,
            size: Number(disc.getAttribute('r')),
            middle: `translate(${disc.getAttribute('cx')} ${disc.getAttribute('cy')})`,
            // How far the rim of each slice is from the middle of its circle, measured where the browser draws it.
            far: [...sign.querySelectorAll('.slice')].map((slice) => {
              const long = slice.getTotalLength();
              const up = Number(disc.getAttribute('r'));
              return Array.from({ length: 9 }, (_, i) => {
                const { x, y } = slice.getPointAtLength(up + ((long - 2 * up) * i) / 8);
                return Math.hypot(x, y);
              });
            }),
            moved: [...sign.querySelectorAll('.slice')].map((slice) => slice.getAttribute('transform')),
            map: read(sign),
            rows: read(document.querySelector(`.list li[data-school="${sign.dataset.crowd}"]`)),
          };
        }),
      );
      expect(drawn).toHaveLength(18);
      for (const { name, size, middle, far, moved, map, rows } of drawn) {
        const school = SCHOOLS.find((one) => one.name === name);
        expect(moved).toEqual([middle, middle]);
        expect(rows).toEqual(map);
        // The rim of the pie is the rim of the circle. Ohio State's slice is almost half a circle, and once bulged out.
        expect([name, far.flat().filter((one) => Math.abs(one - size) > 0.05)]).toEqual([name, []]);
        for (const [i, count] of [school.selected, school.came].entries()) {
          // Up from the middle, along the rim with the clock, and back.
          const [, up, , , large, clockwise, x, y] = map[i]
            .match(/^M0 0V(-[\d.]+)A([\d.]+) ([\d.]+) 0 ([01]) ([01]) (-?[\d.]+) (-?[\d.]+)Z$/)
            .map(Number);
          expect([-up, clockwise]).toEqual([size, 1]);
          expect(Math.abs(Math.hypot(x, y) - size)).toBeLessThan(0.1);
          const angle = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
          expect([name, Math.abs(angle - count / school.applied) < 0.002]).toEqual([name, true]);
          expect(large).toBe(angle > 0.5 ? 1 : 0);
        }
      }
      // Without a script nobody could press the two keys, so they are not there, and the rings are.
      expect(await page.locator('.shapes').isVisible()).toBe(false);
      expect(await seen(page, 'Illinois')).toEqual({ discs: [1, 1, 1], slices: [0, 0] });
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'two keys change the shape, by hand or from the keyboard, and each moment shows its own slices',
    async () => {
      const { context, page, problems } = await visit({ prepare: [undrawn, watched] });
      await live(page);
      const keys = () =>
        page.locator('.shapes button').evaluateAll((all) => all.map((key) => key.getAttribute('aria-pressed')));
      const numbers = () => page.locator('.legend b').allInnerTexts();
      const before = await numbers();
      expect(await keys()).toEqual(['true', 'false']);
      expect(await seen(page, 'Illinois')).toEqual({ discs: [1, 1, 1], slices: [0, 0] });

      await page.getByRole('button', { name: 'Pies', exact: true }).focus();
      await page.keyboard.press('Enter');
      await frames(page);
      expect(await keys()).toEqual(['false', 'true']);
      expect(await sliced(page)).toBe(1);
      // The rim of everybody who applied stays. The numbers are the same people in another order.
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.signs .slice')).opacity === '1');
      expect(await seen(page, 'Illinois')).toEqual({ discs: [1, 0, 0], slices: [1, 1] });
      expect(await numbers()).toEqual(before);
      const circles = await page
        .locator('.sample .ring')
        .evaluateAll((all) => all.map((ring) => ring.getAttribute('r')));
      expect(new Set(circles).size).toBe(1);

      for (const [act, slices] of [
        [0, [0, 0]],
        [1, [1, 0]],
        [2, [1, 1]],
      ]) {
        await page.locator('.field .legend button').nth(act).click();
        await frames(page);
        await page.waitForTimeout(500);
        expect([act, await seen(page, 'Illinois')]).toEqual([act, { discs: [1, 0, 0], slices }]);
      }
      expect(
        await page.evaluate(axe.source).then(() => page.evaluate(() => globalThis.axe.run('#crowds'))),
      ).toMatchObject({
        violations: [],
      });

      await press(page, 'Rings');
      await frames(page);
      expect([await keys(), await sliced(page)]).toEqual([['true', 'false'], 0]);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the people really stand in the slices: on a photo, all around all 18 crowds',
    async () => {
      const { context, page, problems } = await visit({ dots: 1, size: [1920, 1100] });
      await live(page);
      await press(page, 'Pies');
      await frames(page);
      await page.waitForTimeout(500);
      const crowds = await page.evaluate(() =>
        [...document.querySelectorAll('.signs [data-crowd]')].map((sign) => {
          const { x, y, width } = sign.querySelector('.disc').getBoundingClientRect();
          return { name: sign.dataset.crowd, x: x + width / 2, y: y + width / 2, size: width / 2 };
        }),
      );
      const STEPS = 60;
      const wheels = await inPhoto(
        page,
        (photo, [list, steps]) =>
          list.map(({ x, y, size }) =>
            Array.from({ length: steps }, (_, step) => {
              const angle = (2 * Math.PI * (step + 0.5)) / steps;
              const sum = [0, 0, 0];
              const places = [0.55, 0.65, 0.75, 0.85];
              for (const far of places) {
                const at = [x + far * size * Math.sin(angle) - 1, y - far * size * Math.cos(angle) - 1].map(Math.round);
                const { data } = photo.getImageData(...at, 2, 2);
                for (let i = 0; i < data.length; i += 4)
                  for (const k of [0, 1, 2]) sum[k] += data[i + k] / 4 / places.length;
              }
              return sum;
            }),
          ),
        [crowds, STEPS],
      );
      const mains = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('.list li')].map((li) => [li.dataset.school, li.dataset.main]),
        ),
      );
      const rgb = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
      const paper = rgb(PAPER);
      // Between the people there is paper, so a slice has a color on the way from the paper to its own.
      const away = (color, shade) => {
        const way = shade.map((value, i) => value - paper[i]);
        const part = color.reduce((sum, value, i) => sum + (value - paper[i]) * way[i], 0) / Math.hypot(...way) ** 2;
        const dense = Math.min(1, Math.max(0.5, part));
        return Math.hypot(...color.map((value, i) => value - paper[i] - dense * way[i]));
      };
      const wrong = [];
      let looked = 0;
      for (const [i, { name }] of crowds.entries()) {
        const { applied, selected, came } = SCHOOLS.find((one) => one.name === name);
        const shades = [rgb(mains[name]), rgb(pale(mains[name])), rgb(GRAY)];
        const ends = [0, came / applied, selected / applied, 1];
        for (const [step, color] of wheels[i].entries()) {
          const at = (step + 0.5) / STEPS;
          // A photo has whole dots. Right at the edge between two slices both colors are in one.
          if (ends.some((end) => Math.abs(end - at) < 0.02)) continue;
          looked += 1;
          const wanted = ends.findIndex((end) => at < end) - 1;
          const nearest = shades
            .map((shade) => away(color, shade))
            .reduce((best, far, k, all) => (far < all[best] ? k : best), 0);
          if (nearest !== wanted)
            wrong.push(`${name} at ${at.toFixed(3)}: ${nearest}, not ${wanted} (${color.map(Math.round)})`);
        }
      }
      expect(wrong).toEqual([]);
      expect(looked).toBeGreaterThan(900);
      await shot(page, 'pies-laptop');
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'they walk into the slices, and down among the people they stand in their rings',
    async () => {
      const { context, page, problems } = await visit({ calm: false, prepare: [ownClock, undrawn, watched] });
      await turn(page, 30);
      await live(page);
      await turn(page, 30);
      expect(await sliced(page)).toBe(0);
      await press(page, 'Pies');
      const way = [];
      for (let i = 0; i < 12; i += 1) {
        await turn(page, 0.25);
        way.push(await sliced(page));
      }
      expect(way).toEqual([...way].sort((one, other) => one - other));
      expect(way.some((part) => part > 0.05 && part < 0.95)).toBe(true);
      expect(way.at(-1)).toBe(1);

      // The flight begins above the middle of a crowd, and what the dialog says of rings is true there.
      await page.locator('.list li[data-school="Northwestern"] button').click();
      await turn(page, 8);
      await page.waitForSelector('#down[data-there]');
      expect(await sliced(page)).toBe(0);
      await page.keyboard.press('Escape');
      await turn(page, 8);
      expect(await sliced(page)).toBe(1);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on a phone the pies stand in rows, and the two keys fit a finger',
    async () => {
      const { context, page, problems } = await visit({ size: [390, 844], phone: true });
      await live(page);
      await page.getByRole('button', { name: 'Pies', exact: true }).tap();
      await frames(page);
      await page.waitForTimeout(500);
      const { keys, wide, slices } = await page.evaluate(() => ({
        keys: [...document.querySelectorAll('.shapes button')].map((key) => {
          const { width, height } = key.getBoundingClientRect();
          return Math.min(width, height);
        }),
        wide: document.documentElement.scrollWidth,
        slices: [...document.querySelectorAll('.list .slice')].filter((one) => getComputedStyle(one).opacity === '1')
          .length,
      }));
      expect(Math.min(...keys)).toBeGreaterThanOrEqual(24);
      expect([wide, slices]).toEqual([390, 36]);
      await shot(page, 'pies-phone');
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );
});
