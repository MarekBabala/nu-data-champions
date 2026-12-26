/**
 * Tries “Who reaches the finish line?”, the second thing that the map can show.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:48 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:48 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: each crowd has two groups, and how far the color reaches in each of them says how many of the group finished.
 * That is a statement about people with little money, so it has to be right. The table is read here a second time, and the
 * outlines, the sentences and the people on a photo are held against it. And whoever goes back to the applications has to
 * find everything as it was. Rules SRC-1, VIZ-2, VIZ-5, VIZ-6, A11Y-1 and A11Y-2.
 *
 * Inputs: data/finishing.csv, data/school-colors.csv, src/crowds/, tools/place-crowds.js, and the built site in dist/
 * through tests/browser.js, with Google Chrome.
 *
 * Outputs: passed or failed, and pictures in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test finishing`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { GRAY, PAPER, pale, parts } from '../src/crowds/colors.js';
import places from '../src/crowds/places-finishing.json';
import { TOPICS } from '../src/crowds/topics.js';
import { fromFile, landmarks, problems as lyingOnSomething, readSchools } from '../tools/place-crowds.js';
import { inPhoto, LIMIT, openBrowser, ownClock, shot, turn, undrawn } from './browser.js';

const table = (name) => {
  const [head, ...lines] = readFileSync(`${import.meta.dir}/../../../data/${name}.csv`, 'utf8')
    .trim()
    .split('\n');
  const names = head.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((cell, i) => [names[i], cell])));
};
const COLORS = Object.fromEntries(table('school-colors').map(({ school, primary }) => [school, primary]));
/** The second color of each school: the cap of everybody who finished. */
const CAPS = Object.fromEntries(table('school-colors').map(({ school, secondary }) => [school, secondary]));
/** The 18 schools: [finished, began] for those with a Pell grant and for the others. Read here and not by the page. */
const SCHOOLS = table('finishing').map((row) => {
  const [pell, loan, neither] = ['pell', 'loan', 'neither'].map((group) => [
    Number(row[`${group}_finished`]),
    Number(row[`${group}_began`]),
  ]);
  const other = [loan[0] + neither[0], loan[1] + neither[1]];
  return { name: row.school, pell, loan, neither, other, all: [pell[0] + other[0], pell[1] + other[1]] };
});
const total = (group) => [0, 1].map((i) => SCHOOLS.reduce((sum, school) => sum + school[group][i], 0));
const ALL = { all: total('all'), pell: total('pell'), other: total('other') };
/** So many of every hundred, worked out with whole numbers only. Halves go up. */
const hundred = ([part, whole]) => Math.floor((200 * part + whole) / (2 * whole));
const commas = (number) => String(number).replace(/\B(?=(\d{3})+$)/g, ',');
/** One school, or all of them, as the page keeps it. */
const kept = ({ name, all, pell }) => ({ name, applied: all[1], selected: all[0], came: pell[0], parted: pell[1] });

const { open } = await openBrowser();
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
const choose = async (page, topic) => {
  await page.locator('#topic').selectOption(topic);
  await frames(page);
};
const act = async (page, i) => {
  await page.locator('.field .legend button').nth(i).click();
  await frames(page);
};
/** Everything that the first part of the page says and shows now, but not where a pointer is. */
const everything = (page) =>
  page.evaluate(() => {
    const box = document.querySelector('#crowds');
    const texts = (selector) => [...box.querySelectorAll(selector)].map((one) => one.textContent.trim());
    const seen = (one) => getComputedStyle(one).display !== 'none';
    return {
      title: texts('h1, #headline, #told, #under, #whose, #watch, #other-topic, .below .fine'),
      menu: box.querySelector('#topic').value,
      key: texts('.legend .label, .legend b'),
      model: box.querySelector('.sample').innerHTML,
      cities: texts('.cities text'),
      names: texts('.signs .name, .signs .town-name'),
      numbers: [...box.querySelectorAll('.signs .count')].filter(seen).map((one) => one.textContent),
      crowds: [...box.querySelectorAll('.list li')].map((one) => [{ ...one.dataset }, one.getAttribute('style')]),
      others: texts('.tags span, #fly-to option, .others button'),
      small: [...box.querySelectorAll('.others svg')].map((one) => one.innerHTML),
      shape: [box.dataset.act, box.dataset.shape],
    };
  });

describe('who finishes, without a browser', () => {
  test('113,116 students began and 95,702 finished, and every sentence about them is right', () => {
    const { finishing } = TOPICS;
    expect(SCHOOLS).toHaveLength(18);
    expect(ALL).toEqual({ all: [95_702, 113_116], pell: [17_388, 22_347], other: [78_314, 90_769] });
    expect(finishing.headline(kept(ALL)).join(' ').trim()).toBe(
      'Of every 100 students who began at the 18 Big Ten universities in fall 2019, 85 had finished there six years later. With a Pell grant, federal money for students with financial need, it was 78. Without one, 86.',
    );
    for (const school of SCHOOLS) {
      const { name, all, pell, other } = school;
      expect(finishing.told(kept(school), 0)).toBe(
        `${commas(all[1])} students began their first year at ${name} in fall 2019.`,
      );
      expect(finishing.told(kept(school), 1)).toBe(
        `${commas(all[0])} of these ${commas(all[1])} students had finished at ${name} by the end of August 2025. The other ${commas(all[1] - all[0])} had not.`,
      );
      expect(finishing.told(kept(school), 2)).toBe(
        `At ${name}, ${hundred(pell)} of every 100 students with a Pell grant finished (${commas(pell[0])} of ${commas(pell[1])}), and ${hundred(other)} of every 100 without one (${commas(other[0])} of ${commas(other[1])}).`,
      );
    }
    // No sentence claims to know why, and nobody has failed.
    const words = SCHOOLS.flatMap((school) => [0, 1, 2].map((i) => finishing.told(kept(school), i))).join(' ');
    expect(words).not.toMatch(/because|fail|drop|only|worst/i);
  });

  test('no crowd lies on another one, on a town, a line or a name', () => {
    const cities = table('cities');
    expect(lyingOnSomething(readSchools('finishing'), landmarks(cities), fromFile(places))).toEqual([]);
  });
});

describe('who finishes, in the browser', () => {
  test.concurrent(
    'the title is a menu: it changes the words, the numbers and the crowds, and everything comes back as it was',
    async () => {
      const { context, page, problems } = await visit({ prepare: [undrawn] });
      await live(page);
      await page.getByRole('button', { name: 'Pies', exact: true }).click();
      await frames(page);
      const before = await everything(page);
      expect([before.menu, before.shape]).toEqual(['applications', ['2', 'pies']]);

      await page.getByRole('combobox', { name: 'What the map shows' }).selectOption('Who reaches the finish line?');
      await frames(page);
      const now = await everything(page);
      expect(await page.locator('h1').innerText()).toBe('Who reaches the finish line?');
      expect(now.shape).toEqual(['2', 'groups']);
      expect(await page.locator('#slices').innerText()).toBe(
        'Dark slice: with a Pell grant. Pale: without. Gray rim: not finished.',
      );
      expect(now.key).toEqual([
        'Began in fall 2019',
        '113,116',
        'Finished by 2025',
        '85 of 100',
        'With a Pell grant',
        '78 of 100',
      ]);
      expect(now.numbers).toEqual(SCHOOLS.map(({ pell, other }) => `Pell ${hundred(pell)}, others ${hundred(other)}`));
      expect(now.others.join(' ')).not.toContain('*');
      expect(await page.locator('.shapes').isVisible()).toBe(false);
      expect(
        now.crowds.map(([{ school, applied, selected, came, parted }]) => [school, applied, selected, came, parted]),
      ).toEqual(SCHOOLS.map(({ name, all, pell }) => [name, ...[all[1], all[0], pell[0], pell[1]].map(String)]));
      await act(page, 1);
      // Only the last moment has slices, and only there the key says what they are.
      expect(await page.locator('#slices').innerText()).toBe('');
      const second = await everything(page);
      expect(second.shape).toEqual(['1', 'rings']);
      expect(second.numbers).toEqual(SCHOOLS.map(({ all }) => `${hundred(all)} of 100`));
      await act(page, 0);
      expect((await everything(page)).numbers).toEqual(SCHOOLS.map(({ all }) => commas(all[1])));
      await page.evaluate(axe.source);
      expect(await page.evaluate(() => globalThis.axe.run('#crowds'))).toMatchObject({ violations: [] });

      // Back with the key below the map. The pies are still pies, and nothing of the students is left.
      await page.getByRole('button', { name: 'Who says no to whom?' }).click();
      await frames(page);
      await page.mouse.move(5, 400);
      expect(await everything(page)).toEqual(before);
      expect(await page.evaluate(() => scrollY)).toBeLessThan(60);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'in both groups the outline reaches so far that its area is the part that finished',
    async () => {
      const { context, page } = await visit({ prepare: [undrawn] });
      await live(page);
      await choose(page, 'finishing');
      const drawn = await page.evaluate(() =>
        [...document.querySelectorAll('.signs [data-crowd]')].map((sign) => ({
          name: sign.dataset.crowd,
          size: Number(sign.querySelector('.disc.applied').getAttribute('r')),
          ring: Number(sign.querySelector('.disc.selected').getAttribute('r')),
          fills: ['selected', 'came'].map((kind) => sign.querySelector(`.slice.${kind}`).getAttribute('fill')),
          // Points along the arc of a slice: how far from the middle, and at which part of a full turn.
          arcs: ['selected', 'came'].map((kind) => {
            const path = sign.querySelector(`.slice.${kind}`);
            const far = Number(path.getAttribute('d').match(/A([\d.]+)/)[1]);
            const long = path.getTotalLength() - 2 * far;
            return Array.from({ length: 9 }, (_, i) => {
              const { x, y } = path.getPointAtLength(far + 0.01 + ((long - 0.02) * i) / 8);
              return [Math.hypot(x, y), (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1];
            });
          }),
        })),
      );
      expect(drawn).toHaveLength(18);
      const persons = drawn.map(({ name, size }) => (size * size) / SCHOOLS.find((one) => one.name === name).all[1]);
      expect(Math.max(...persons) / Math.min(...persons)).toBeLessThan(1.01);
      for (const { name, size, ring, fills, arcs } of drawn) {
        const { all, pell, other } = SCHOOLS.find((one) => one.name === name);
        const near = (value, wanted, by) => expect([name, Math.abs(value - wanted) < by]).toEqual([name, true]);
        expect(fills).toEqual([pale(COLORS[name]), COLORS[name]]);
        near((ring / size) ** 2, all[0] / all[1], 0.006);
        const border = pell[1] / all[1];
        for (const [i, [group, from, to]] of [
          [other, border, 1],
          [pell, 0, border],
        ].entries()) {
          for (const [far] of arcs[i]) near((far / size) ** 2, group[0] / group[1], 0.006);
          near(arcs[i][0][1], from, 0.002);
          near(arcs[i].at(-1)[1], to, 0.002);
        }
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the people really stand in the two groups: on a photo, colored as far as they finished, and gray around them',
    async () => {
      const { context, page, problems } = await visit({
        dots: 1,
        size: [1920, 1100],
        prepare: [
          (page) =>
            page.addInitScript(() => {
              const { drawArrays, getUniformLocation, uniform3fv } = WebGL2RenderingContext.prototype;
              // How many people each draw call makes, and with which colors: what the page has told the graphics card.
              const [named, told] = [new WeakMap(), {}];
              globalThis.drawn = [];
              globalThis.dressed = [];
              WebGL2RenderingContext.prototype.getUniformLocation = function (...what) {
                const place = getUniformLocation.apply(this, what);
                if (place) named.set(place, what[1]);
                return place;
              };
              WebGL2RenderingContext.prototype.uniform3fv = function (place, color, ...more) {
                told[named.get(place)] = [...color];
                return uniform3fv.call(this, place, color, ...more);
              };
              WebGL2RenderingContext.prototype.drawArrays = function (...what) {
                globalThis.drawn.push(what[2]);
                globalThis.dressed.push({ coat: told.full, cap: told.head });
                return drawArrays.apply(this, what);
              };
            }),
        ],
      });
      await live(page);
      await choose(page, 'finishing');
      await page.waitForTimeout(500);
      // One point for every student.
      expect(await page.evaluate(() => globalThis.drawn.slice(-18))).toEqual(SCHOOLS.map(({ all }) => all[1]));
      // Each crowd wears the first color of its school, and everybody who finished puts on a cap in its second.
      expect(await page.evaluate(() => globalThis.dressed.slice(-18))).toEqual(
        SCHOOLS.map(({ name }) => ({ coat: parts(COLORS[name]), cap: parts(CAPS[name]) })),
      );
      const crowds = await page.evaluate(() =>
        [...document.querySelectorAll('.signs [data-crowd]')].map((sign) => {
          const { x, y, width } = sign.querySelector('.disc').getBoundingClientRect();
          return { name: sign.dataset.crowd, x: x + width / 2, y: y + width / 2, size: width / 2 };
        }),
      );
      // For each group and each distance from the middle the average color along the arc, away from the lines.
      const seen = await inPhoto(
        page,
        (photo, list) =>
          list.map(({ x, y, size, arcs }) =>
            arcs.map(({ from, to, far }) => {
              const sum = [0, 0, 0];
              const steps = 160;
              for (let i = 0; i < steps; i += 1) {
                const angle = 2 * Math.PI * (from + ((to - from) * i) / (steps - 1));
                const at = [x + far * size * Math.sin(angle), y - far * size * Math.cos(angle)].map(Math.floor);
                const { data } = photo.getImageData(...at, 1, 1);
                for (const k of [0, 1, 2]) sum[k] += data[k] / steps;
              }
              return sum;
            }),
          ),
        crowds.map((crowd) => {
          const { all, pell, other } = SCHOOLS.find((one) => one.name === crowd.name);
          const border = pell[1] / all[1];
          const away = 5 / crowd.size; // so many pixels from every line
          const rows = [
            [pell, away / 3, border - away / 3],
            [other, border + away / 3, 1 - away / 3],
          ].flatMap(([group, from, to]) => {
            const edge = Math.sqrt(group[0] / group[1]);
            const rim = (1 + edge) / 2;
            return [
              { from, to, far: edge - away },
              // Where almost everybody finished the rim is too thin to be measured.
              { from, to, far: (1 - edge) * crowd.size > 6 ? rim : null },
            ];
          });
          return { ...crowd, arcs: rows.map((row) => (row.far === null ? { ...row, far: 0.5 } : row)), rows };
        }),
      );
      const rgb = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
      const paper = rgb(PAPER);
      // Between the people there is paper, so a color lies on the way from the paper to that of the people.
      const along = (color, shade) => {
        const way = shade.map((value, i) => value - paper[i]);
        const part = color.reduce((sum, value, i) => sum + (value - paper[i]) * way[i], 0) / Math.hypot(...way) ** 2;
        return { part, away: Math.hypot(...color.map((value, i) => value - paper[i] - part * way[i])) };
      };
      let rims = 0;
      for (const [i, { name, size }] of crowds.entries()) {
        const { pell, other } = SCHOOLS.find((one) => one.name === name);
        const [main, gray] = [rgb(COLORS[name]), rgb(GRAY)];
        const colored = (color) => along(color, main).away < along(color, gray).away;
        const [pellIn, pellRim, otherIn, otherRim] = seen[i];
        expect([name, colored(pellIn), colored(otherIn)]).toEqual([name, true, true]);
        // The pale color is the full one mixed with paper: 45 parts of 100. So the full one is about twice as strong.
        const stronger = along(pellIn, main).part / along(otherIn, main).part;
        expect([name, stronger > 1.7 && stronger < 2.8]).toEqual([name, true]);
        for (const [group, color] of [
          [pell, pellRim],
          [other, otherRim],
        ])
          if ((1 - Math.sqrt(group[0] / group[1])) * size > 6) {
            rims += 1;
            expect([name, colored(color)]).toEqual([name, false]);
          }
      }
      expect(rims).toBeGreaterThan(15);
      await shot(page, 'finishing-laptop');
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the new crowd comes gray, hears who finished and parts, and in it the way to another school works as before',
    async () => {
      const { context, page, problems } = await visit({ calm: false, prepare: [ownClock, undrawn] });
      await turn(page, 5);
      await live(page);
      await turn(page, 10);
      const mixed = () => page.evaluate(() => document.querySelector('#crowds').hasAttribute('data-mixed'));
      expect(await mixed()).toBe(false);
      await page.locator('#topic').selectOption('finishing');
      await turn(page, 1);
      expect(await mixed()).toBe(true);
      await turn(page, 12);
      expect(await mixed()).toBe(false);

      await page.locator('.list li[data-school="Nebraska"] button').click();
      await turn(page, 8);
      await page.waitForSelector('#down[data-there]');
      const says = () => page.locator('#down-told').innerText();
      expect(await says()).toBe(TOPICS.finishing.told(kept(SCHOOLS.find(({ name }) => name === 'Nebraska')), 2));
      await page.locator('[data-to="Northwestern"]').click();
      await turn(page, 8);
      expect(await says()).toBe(TOPICS.finishing.told(kept(SCHOOLS.find(({ name }) => name === 'Northwestern')), 2));
      expect(await page.locator('#down .legend b').allInnerTexts()).toEqual(['2,006', '96 of 100', '96 of 100']);
      await page.keyboard.press('Escape');
      await turn(page, 6);
      await page.waitForFunction(() => !document.querySelector('#down').open);
      expect(await page.evaluate(() => document.activeElement.closest('li')?.dataset.school)).toBe('Northwestern');
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without a script the title is a title, and the table has all 108 numbers',
    async () => {
      const { context, page } = await visit({ script: false });
      expect(await page.locator('h1').isVisible()).toBe(true);
      expect(await page.locator('#topic').isVisible()).toBe(false);
      expect(await page.locator('.also').isVisible()).toBe(false);
      const rows = await page
        .locator('.of-finishing tbody tr')
        .evaluateAll((all) =>
          all.map((row) => [...row.children].slice(0, 5).map((cell) => cell.textContent.trim().replace(/\s+/g, ' '))),
        );
      const cell = (group) => `${commas(group[0])} of ${commas(group[1])} ${hundred(group)} of 100`;
      expect(rows).toEqual(
        SCHOOLS.map(({ name, all, pell, loan, neither }) => [name, ...[all, pell, loan, neither].map(cell)]),
      );
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the title and its arrow stay in one line in every window, and the key does not move between the moments',
    async () => {
      for (const [size, phone] of [
        [[320, 640], true],
        [[390, 844], true],
        [[820, 1100], true],
        [[1366, 650], false],
        [[1440, 900], false],
      ]) {
        const { context, page } = await visit({ size, phone, prepare: [undrawn] });
        await live(page);
        for (const topic of ['applications', 'finishing']) {
          await choose(page, topic);
          // The title is what one sees, with the arrow in its padding. The menu lies over it, exactly as large.
          const { wide, title, menu, lines } = await page.evaluate(() => {
            const [seen, pressed] = ['#crowds h1', '#topic'].map((one) => document.querySelector(one));
            const edges = (one) => {
              const { left, right, top, bottom } = one.getBoundingClientRect();
              return [left, right, top, bottom].map(Math.round);
            };
            return {
              wide: document.documentElement.scrollWidth,
              title: edges(seen),
              menu: edges(pressed),
              lines: seen.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(seen).fontSize),
            };
          });
          expect([size, topic, wide]).toEqual([size, topic, size[0]]);
          expect([size, topic, menu.every((edge, i) => Math.abs(edge - title[i]) <= 1)]).toEqual([size, topic, true]);
          expect([size, topic, title[0] >= 0, title[1] <= size[0], lines < 1.6]).toEqual([
            size,
            topic,
            true,
            true,
            true,
          ]);
        }
        const watch = async () => (await page.locator('#watch').boundingBox()).y;
        const tops = [];
        for (const i of [0, 1, 2]) {
          await act(page, i);
          tops.push((await watch()) + (await page.evaluate(() => scrollY)));
        }
        // The distance itself, not rounded heights: 476.4 and 476.5 are one place, and round to two.
        expect([size, Math.max(...tops) - Math.min(...tops) < 1]).toEqual([size, true]);
        if (size[0] === 390) await shot(page, 'finishing-phone');
        await context.close();
      }
    },
    LIMIT,
  );
});
