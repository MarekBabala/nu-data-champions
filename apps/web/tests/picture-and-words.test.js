/**
 * Measures photos of the 3D picture dot by dot, and compares them with the words of the page, and with a map.
 *
 * - Version: 1.4.2 (6 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 06:50 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (measures from where the match begins)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the words and the picture are made by different parts of the page. If one of them mixed up the two
 * schools, both would still look fine. So this takes a photo of the window and measures it, like a visitor with a
 * ruler (rules VIZ-1, VIZ-2 and VIZ-4). It also looks whether the globe has its lakes and coasts where they belong.
 *
 * Inputs: the built site in dist/, through tests/browser.js, and the 18 campuses in data/schools.csv.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun run build && bun test picture-and-words`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readLeague } from '../src/league.js';
import {
  choose,
  colorsAlong,
  LIMIT,
  openBrowser,
  ownClock,
  picture,
  score,
  steady,
  turn,
  turnToPicture,
  turnToRest,
  undrawn,
} from './browser.js';

const { chrome, open } = await openBrowser();
const { schools: campuses } = readLeague();
const SIDES = ['first', 'second'];

/** Chooses an example, waits until the picture rests, and looks at it. */
async function look(page, example) {
  await page.getByRole('button', { name: example }).click();
  await turnToRest(page);
  return measure(page);
}

/**
 * Says what the page claims now, and which colors the photo has: along the middle of each tower, from the upper edge of
 * their part of the window to the lower one, and from the top of the window down to the foot of each pole.
 */
async function measure(page) {
  const said = await page.evaluate((sides) => {
    // How tall the towers should be, worked out here once more from the numbers that visitors read.
    const read = (band, side) => {
      const text = band.querySelector(`[data-value="${side}"]`).textContent;
      return text === 'no signal' ? null : { share: text.endsWith('%'), value: Number(text.replace(/[$,%]/g, '')) };
    };
    const tall = (band) => {
      const pair = sides.map((side) => read(band, side));
      const full = pair.find(Boolean).share ? 100 : Math.max(...pair.map((one) => one.value));
      return pair.map((one) => one && one.value / full);
    };
    const bands = [...document.querySelectorAll('.band')];
    const boxes = bands.map((band) => band.getBoundingClientRect());
    const view = document.querySelector('#view').getBoundingClientRect();
    // Upright faders stand under their lanes. On a phone they are a list, and the lanes share the window.
    const upright = boxes.at(-1).left - boxes[0].left > innerWidth / 2;
    const lane = upright ? boxes[1].left - boxes[0].left : (0.96 * innerWidth) / boxes.length;
    const middle = ({ left, width }, i) =>
      upright ? left + width / 2 : innerWidth / 2 + (i - (boxes.length - 1) / 2) * lane;
    const signs = sides.map((side) => document.querySelector(`.town.${side}`));
    const colors = (parts) => parts.map((part) => getComputedStyle(part).backgroundColor.match(/\d+/g).map(Number));
    return {
      top: Math.ceil(view.top),
      bottom: Math.floor(view.bottom),
      towers: boxes.map(middle).flatMap((x) => [x - 0.2 * lane, x + 0.2 * lane]), // the first school on the left
      // Measured in the window, like all the rest. The match begins below the bar, and not at the upper edge.
      feet: signs.map(({ style, parentElement }) => {
        const { left, top } = parentElement.getBoundingClientRect();
        return [left + Number.parseFloat(style.left), top + Number.parseFloat(style.top)];
      }),
      points: signs.map((sign) => sign.querySelector('b').textContent),
      winners: bands.map((band) => band.dataset.winner),
      wished: bands.map((band) => band.dataset.wish === 'some'),
      lanes: boxes.map(middle),
      heights: bands.map(tall),
      marks: colors(sides.map((side) => document.querySelector(`.band .mark.${side}`))),
      paint: colors(signs.map((sign) => sign.querySelector('.pole'))),
    };
  }, SIDES);
  const { top, bottom } = said;
  const lines = [
    ...said.towers.map((x) => ({ x, top, bottom, wide: 5 })),
    ...said.lanes.map((x) => ({ x, top: bottom - 4, bottom: bottom - 2, wide: 5 })), // the front of the shelf
    ...said.feet.map(([x, foot]) => ({ x, top: 0, bottom: Math.floor(foot), wide: 2 })),
  ];
  const colors = await colorsAlong(page, lines);
  return {
    ...said,
    towers: said.winners.map((_, lane) => colors.slice(2 * lane, 2 * lane + 2)),
    shelf: colors.slice(said.towers.length, -2).map((dots) => dots.flat().reduce((sum, light) => sum + light / 6, 0)),
    // From the foot upward, as far as the color of the pole goes.
    poles: colors
      .slice(-2)
      .map((dots, side) => dots.length - 1 - dots.findLastIndex((color) => !same(color, said.paint[side]))),
  };
}

/** Is this the color of a mark on the page, as exactly as a photo can say? */
const same = (color, mark) => color.every((part, i) => Math.abs(part - mark[i]) < 8);

/** Where a tower ends, or -1 without one. Its cap has the full color of the school also while the tower is pale. */
const findTop = (colors, mark) => colors.findIndex((color) => same(color, mark));

/** Puts the best straight line through these points, and says how far the farthest of them is away from it. */
function straighten(points) {
  const [x, y] = [0, 1].map((i) => points.reduce((sum, point) => sum + point[i], 0) / points.length);
  const [up, along] = points.reduce(([a, b], [p, q]) => [a + (p - x) * (q - y), b + (p - x) ** 2], [0, 0]);
  const line = (at) => y + (up / along) * (at - x);
  return { line, off: Math.max(...points.map(([p, q]) => Math.abs(line(p) - q))) };
}

/** A tower of only two blocks is almost all cap, and says nothing about its light. */
const LOWEST = 0.12;

/** Which towers of a lane stand there in full color. Both are looked at from the shelf up to the middle of the shorter
 * one, so no cap is in the way. One that lies on the shelf has no color where it stood. `line` says at which dot a
 * height stands. */
function inColor({ towers, heights, marks }, lane, line) {
  const [from, to] = [line(Math.min(...heights[lane]) / 2), line(0)].map(Math.round);
  return SIDES.filter((_, side) => {
    const colors = towers[lane][side].slice(from, to);
    return colors.filter((color) => same(color, marks[side])).length > colors.length / 2;
  });
}

/** Runs in the page. What is wrong with the two names on the globe: nothing may lie on something else, and each has to
 * stand on its own pole. */
function misplaced() {
  const signs = [...document.querySelectorAll('.town')].map((sign) => ({
    name: sign.querySelector('.name').getBoundingClientRect(),
    pole: sign.querySelector('.pole').getBoundingClientRect(),
  }));
  const lines = [...document.querySelectorAll('.headline, .verdict, .proud')].flatMap((words) => {
    const range = document.createRange();
    range.selectNodeContents(words);
    return [...range.getClientRects()].map((box) => [words.textContent, box]);
  });
  const boxes = [...document.querySelectorAll('.side, .plate')].map((part) => [
    part.className,
    part.getBoundingClientRect(),
  ]);
  const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  return signs.flatMap(({ name, pole }, i) => [
    ...(meet(name, signs[1 - i].name) ? ['on the other name'] : []),
    ...(meet(name, signs[1 - i].pole) ? ['on the other pole'] : []),
    ...(name.left > pole.left + 0.5 || name.right < pole.right - 0.5 ? ['beside its own pole'] : []),
    ...(name.left < 0 || name.right > innerWidth || name.top < 0 ? ['at the edge of the window'] : []),
    ...[...lines, ...boxes].filter(([, box]) => meet(name, box)).map(([what]) => `on ${what}`),
  ]);
}

/** A phone that is long enough to have the globe and the towers in one photo. */
const PHONE = [390, 1000];

describe.skipIf(!chrome)('the picture says the same as the words', () => {
  test.concurrent.each([
    ['laptop', 'the first match', [1200, 700], null],
    ['laptop', 'a number is missing', [1200, 700], ['Michigan', 'Michigan State']],
    ['phone', 'the first match', PHONE, null],
    ['phone', 'neighbours', PHONE, ['Illinois', 'Purdue']],
  ])(
    '%s, %s: how tall each tower is, whose it is, which one is in full color, and how the points are shared',
    async (device, what, size, schools) => {
      const { context, page } = await open({ size, prepare: ownClock });
      await turnToPicture(page);
      if (schools) await choose(page, ...schools);

      // All twenty towers end at their numbers, on one scale, each in the color of its school.
      const quiet = await look(page, 'All at zero');
      const tops = quiet.towers.map((pair) => pair.map((colors, side) => findTop(colors, quiet.marks[side])));
      // A number that nobody published has no tower at all.
      expect(tops.map((pair) => pair.map((top) => top === -1))).toEqual(
        quiet.heights.map((pair) => pair.map((height) => height === null)),
      );
      expect(quiet.heights.flat().filter((height) => height === null)).toHaveLength(
        schools?.includes('Michigan State') ? 1 : 0,
      );
      const towers = straighten(
        tops
          .flatMap((pair, lane) => pair.map((top, side) => [quiet.heights[lane][side], top]))
          .filter(([height]) => height !== null),
      );
      expect(towers.off).toBeLessThan(1.5);
      expect(towers.line(0) - towers.line(1)).toBeGreaterThan(80);
      expect(quiet.poles).toEqual([0, 0]);
      expect(await page.evaluate(misplaced)).toEqual([]);

      const poles = [];
      for (const example of ['Money matters', 'Know my teachers', 'Big and sunny']) {
        const now = await look(page, example);
        for (const [lane, winner] of now.winners.entries()) {
          if (Math.min(...now.heights[lane]) < LOWEST) continue;
          const winners = winner === 'none' ? [] : [winner];
          expect([example, lane, inColor(now, lane, towers.line)]).toEqual([example, lane, winners]);
          // They stand on the zero of that scale (rule VIZ-2). Only the gap below the lowest block is in between, one or
          // two dots high like all the others.
          for (const side of winners.map((name) => SIDES.indexOf(name))) {
            const foot = now.towers[lane][side].findLastIndex((color) => same(color, now.marks[side])) + 1;
            expect(towers.line(0) - foot).toBeWithin(-0.5, 2.5);
          }
        }

        // The shelf is darker below every fader that is not at zero, and only there.
        const [counts, waits] = [true, false].map((is) => now.shelf.filter((_, lane) => now.wished[lane] === is));
        expect(Math.min(...waits) - Math.max(...counts)).toBeGreaterThan(8);

        // Beside each town stand its points, and its pole is as long as its share of them.
        expect(now.points).toEqual(await score(page));
        // A full pole is never less than one whole fader. Otherwise 1 to 0 would look like 11 to 0.
        const all = Math.max(
          11,
          now.points.reduce((sum, points) => sum + Number(points), 0),
        );
        now.poles.forEach((long, side) => {
          poles.push([now.points[side] / all, long]);
        });
      }
      const share = straighten(poles);
      const off = [towers.off, share.off].map((dots) => dots.toFixed(1));
      console.log(`        ${device}, ${what}: towers within ${off[0]} dots of their numbers, poles within ${off[1]}`);
      expect(share.off).toBeLessThan(1.5);
      expect(Math.abs(share.line(0))).toBeLessThan(1.5);
      expect(share.line(1)).toBeGreaterThan(60);
      await context.close();
    },
    LIMIT,
  );

  // The other tests turn the clock themselves, and then everything is drawn anew at the end. Here the page is on its own.
  test.concurrent(
    'when a fader moves, both poles follow at once, and nobody draws the globe again for it',
    async () => {
      const prepare = async (tab) => {
        await steady(tab);
        await tab.addInitScript(() => {
          globalThis.globes = 0;
          const { drawArrays } = WebGL2RenderingContext.prototype;
          WebGL2RenderingContext.prototype.drawArrays = function (what, ...more) {
            if (what === this.POINTS) globalThis.globes += 1; // The dots of the 18 campuses are the only ones.
            drawArrays.call(this, what, ...more);
          };
        });
      };
      const { context, page } = await open({ size: [1200, 700], prepare });
      await picture(page);
      const state = () =>
        page.evaluate(async (sides) => {
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const room = document.querySelector('#globe').getBoundingClientRect().height;
          const signs = sides.map((side) => document.querySelector(`.town.${side}`));
          return {
            globes: globalThis.globes,
            points: signs.map((sign) => Number(sign.querySelector('b').textContent)),
            poles: signs.map((sign) => sign.querySelector('.pole').getBoundingClientRect().height / room),
          };
        }, SIDES);
      const before = await state();
      expect(before.globes).toBeGreaterThan(0);
      await page.locator('.band[data-band="0"] input').focus();
      for (const [key, times] of [
        ['ArrowUp', 11],
        ['ArrowDown', 22],
      ]) {
        for (let i = 0; i < times; i++) await page.keyboard.press(key);
        const { globes, points, poles } = await state();
        expect(points.reduce((sum, count) => sum + count)).toBe(30);
        poles.forEach((long, side) => {
          expect(long).toBeCloseTo((0.3 * points[side]) / 30, 2);
        });
        expect(globes).toBe(before.globes);
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'while the globe still turns, every tower stands, and no color tells who wins',
    async () => {
      const { context, page } = await open({ calm: false, size: [1200, 700], prepare: ownClock });
      await turnToPicture(page);
      await page.locator('#play').click(); // It skips the match: straight to its end.
      const quiet = await look(page, 'All at zero');
      const { line } = straighten(
        quiet.towers.flatMap((pair, lane) =>
          pair.map((colors, side) => [quiet.heights[lane][side], findTop(colors, quiet.marks[side])]),
        ),
      );
      await look(page, 'Money matters');
      await choose(page, 'UCLA', 'Rutgers'); // From the middle of the country to both of its coasts.
      const lanes = [6, 7]; // Price and borrowing are in play.
      const lights = async () => {
        const seen = await measure(page);
        return lanes.map((lane) => inColor(seen, lane, line));
      };
      let [flown, told] = [0, null];
      do {
        await turn(page, 0.2);
        await page.waitForTimeout(50); // The physics needs a moment on the wall to load, or nothing could fall.
        flown += 0.2;
        if (told === null && (await lights()).flat().length > 0) told = flown;
        // The first picture of the flight takes the names of the towns away, and the last one brings them back.
      } while ((await page.locator('.town .name:visible').count()) === 0);
      expect(flown).toBeGreaterThan(1.5);
      // A match may begin when the flight is nearly over, and never earlier.
      expect(told ?? flown).toBeGreaterThan(0.8 * flown);
      await turnToRest(page);
      expect(await lights()).toEqual([['second'], ['first']]); // Rutgers costs less, and UCLA's graduates borrow less.
      await context.close();
    },
    LIMIT,
  );

  test.concurrent.each([
    ['laptop', [1440, 900], 1],
    ['phone', [390, 844], 1],
    ['phone with a sharp screen', [390, 844], 2],
  ])(
    '%s: the globe is a map. Lakes, oceans, land and state lines are where everybody knows them, and it is day there',
    async (_, size, dots) => {
      const { context, page } = await open({ size, dots, prepare: ownClock });
      await turnToPicture(page);
      await page.getByRole('button', { name: 'All at zero' }).click();
      await page.evaluate(() => {
        const clear = new CSSStyleSheet();
        clear.replaceSync('.town { visibility: hidden }'); // Then nothing lies on the map.
        document.adoptedStyleSheets = [clear];
      });
      // Two schools, and what lies so many kilometres to the east and to the south of each of them.
      const around = [
        [
          ['Oregon', [-170, 0, 'the Pacific Ocean'], [120, 0, 'land']],
          ['Rutgers', [150, 80, 'the Atlantic Ocean'], [-150, 0, 'land']],
        ],
        [
          ['UCLA', [-150, 150, 'the Pacific Ocean'], [150, -50, 'land']],
          ['Northwestern', [45, -105, 'Lake Michigan'], [-120, 0, 'land']],
        ],
      ];
      // The line between Illinois and Indiana runs from north to south. On a phone the dots of the campuses hide it.
      if (size[0] > 1000) around.push([['Illinois', [59.6, 0, 'the state line']], ['Penn State']]);
      for (const pair of around) {
        await choose(page, ...pair.map(([name]) => name));
        await turnToRest(page);
        const { feet } = await measure(page);
        // Straight through the Earth from one to the other, and as long as that on the page: this gives the scale.
        const [one, other] = pair.map(([name]) => {
          const { lat, lon } = campuses.find((school) => school.name === name);
          const [a, b] = [lat, lon].map((degrees) => (degrees * Math.PI) / 180);
          return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
        });
        const far = 6371 * Math.hypot(...one.map((part, i) => part - other[i]));
        const scale = Math.hypot(feet[0][0] - feet[1][0], feet[0][1] - feet[1][1]) / far;
        const spots = pair.flatMap(([name, ...places], side) =>
          [[0, 0, 'the white dot of the campus'], ...places].map(([east, south, there]) => {
            const [x, y] = [feet[side][0] + east * scale, feet[side][1] + south * scale].map(Math.round);
            return { x, y, words: `${east} km east and ${south} km south of ${name}: ${there}`, there };
          }),
        );
        // What lies around each spot: 15 columns of 9 dots.
        const lines = spots.flatMap(({ x, y }) =>
          Array.from({ length: 15 }, (_, i) => ({ x: x + i - 6.5, top: y - 4, bottom: y + 5, wide: 1 })),
        );
        const colors = await colorsAlong(page, lines);
        spots.forEach(({ words, there }, i) => {
          const columns = colors.slice(15 * i, 15 * i + 15);
          const light = columns.map((column) => column.map((color) => (color[0] + color[1] + color[2]) / 3));
          if (there === 'the white dot of the campus') {
            expect([words, light[7][4] > 200]).toEqual([words, true]);
            return;
          }
          if (there === 'the state line') {
            // It is one dot wide. So one of the three columns in the middle is lighter than those a little farther away:
            // by 40 when this was written.
            const means = light.map((column) => column.reduce((sum, one) => sum + one, 0) / column.length);
            const beside = (means[4] + means[5] + means[9] + means[10]) / 4;
            expect([words, Math.max(...means.slice(6, 9)) - beside > 25]).toEqual([words, true]);
            return;
          }
          // The middle color of the five by five dots around the spot is the ground, also where a state line or the dot of
          // a campus runs through them.
          const square = columns.slice(5, 10).flatMap((column) => column.slice(2, 7));
          const [red, green, blue] = [0, 1, 2].map(
            (part) => square.map((color) => color[part]).sort((a, b) => a - b)[12],
          );
          // Only water has more blue than anything else. And in daylight both are bright enough to be seen at once. When
          // this was written, the darkest land had 129 here and the darkest water, the lake, 108.
          const wet = blue > Math.max(red, green);
          const seen = wet ? ['water', blue > 102] : ['land', Math.max(red, green) > 122];
          expect([words, ...seen]).toEqual([words, there === 'land' ? 'land' : 'water', true]);
        });
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent.each([
    [320, 640],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ])(
    '%d dots wide: whichever two schools meet, both signs can be read, and west is left',
    async (...size) => {
      const prepare = async (tab) => {
        await undrawn(tab);
        await ownClock(tab);
        await tab.addInitScript(`globalThis.misplaced = ${misplaced}`);
      };
      const { context, page } = await open({ size, prepare });
      await turnToPicture(page);
      const wrong = await page.evaluate(async (schools) => {
        const [first, second] = document.querySelectorAll('[data-choose]');
        const choose = (menu, place) => {
          menu.value = place;
          menu.dispatchEvent(new Event('change'));
        };
        // With points and without. Then there are poles, and there are none.
        const examples = [...document.querySelectorAll('[data-preset]')].slice(-2);
        const found = [];
        for (let a = 0; a < 17; a++) {
          choose(second, 17);
          choose(first, a);
          for (let b = a + 1; b < 18; b++) {
            choose(second, b);
            for (const example of examples) {
              example.click();
              await globalThis.turn(0.1);
              const names = [...document.querySelectorAll('.town .name')];
              const [one, other] = names.map((name) => name.getBoundingClientRect().left);
              const what = globalThis.misplaced();
              if (one < other !== schools[a].lon < schools[b].lon) what.push('west is right');
              if (what.length > 0) found.push([example.textContent, ...names.map((name) => name.textContent), ...what]);
            }
          }
        }
        return found;
      }, campuses);
      expect(wrong).toEqual([]);
      const signs = async (...schools) => {
        await choose(page, ...schools);
        await turn(page, 0.1);
        return page.locator('.town .name').allInnerTexts();
      };
      expect(await signs('UCLA', 'USC')).toEqual(['UCLA 0', 'USC 0']); // One city, so they go by their own names.
      const long = ['University Park 0', 'New Brunswick 0'];
      expect(await signs('Penn State', 'Rutgers')).toEqual(long);
      // Somebody needs letters twice as large. Where there is no room for two long names then, marks and points stay.
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const large = await signs('Rutgers', 'Penn State');
      expect([['0', '0'], long.toReversed()]).toContainEqual(large);
      if (size[0] < 768) expect(large).toEqual(['0', '0']);
      expect(await page.evaluate(misplaced)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );
});
