/**
 * Measures the 3D picture dot by dot, and compares it with what the page says in words.
 *
 * - Version: 1.3.0 (3 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 06:50 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 11:38 CST by Marek Babala (the signs wait until the flight is over)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: the words and the picture are made by different parts of the page. If one of them mixed up the two
 * schools, both would still look fine. So this takes a photo of the window and measures it, like a visitor with a
 * ruler (rules VIZ-1, VIZ-2 and VIZ-4).
 *
 * Inputs: the built site in dist/, through tests/browser.js.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun run build && bun test picture-and-words`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import {
  choose,
  colorsAlong,
  LIMIT,
  openBrowser,
  ownClock,
  score,
  turn,
  turnToPicture,
  turnToRest,
} from './browser.js';

const { chrome, open } = await openBrowser();
const SIDES = ['first', 'second'];

/** An Earth without its city lights. Chicago is bright enough to outshine the top of a tower on a phone. */
const BLACK = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>';
const darkEarth = (page) =>
  page.route('**/earth/*', (route) => route.fulfill({ contentType: 'image/svg+xml', body: BLACK }));

/** Chooses an example, waits until the picture rests, and looks at it. */
async function look(page, example) {
  await page.getByRole('button', { name: example }).click();
  await turnToRest(page);
  return measure(page);
}

/**
 * Says what the page claims now, and which colors the picture has along the middle of each tower and each beam, from
 * the upper edge of its part of the window to the lower one.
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
    const signs = ['left', 'right'].map((side) => document.querySelector(`.town.${side}`));
    return {
      top: Math.ceil(view.top),
      bottom: Math.floor(view.bottom),
      towers: boxes.map(middle).flatMap((x) => [x - 0.2 * lane, x + 0.2 * lane]), // the first school on the left
      beams: signs.map(({ style }) => (innerWidth * Number.parseFloat(style.left)) / 100),
      feet: signs.map(({ style }) => Number.parseFloat(style.top)),
      names: signs.map((sign) => sign.getBoundingClientRect().toJSON()),
      points: signs.map((sign) => sign.querySelector('b').textContent),
      winners: bands.map((band) => band.dataset.winner),
      heights: bands.map(tall),
      marks: sides
        .map((side) => getComputedStyle(document.querySelector(`.band .mark.${side}`)).backgroundColor)
        .map((color) => color.match(/\d+/g).map(Number)),
    };
  }, SIDES);
  const { top, bottom } = said;
  const lines = [...said.towers, ...said.beams].map((x) => ({ x, top, bottom }));
  const colors = await colorsAlong(page, lines);
  return {
    ...said,
    towers: said.winners.map((_, lane) => colors.slice(2 * lane, 2 * lane + 2)),
    beams: colors.slice(-2),
  };
}

/** Where a color stands on the color wheel, in degrees. */
const hue = ([r, g, b]) => (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;

/** Could this be the edge on top of a tower, in the color of this mark? */
function isEdge(color, mark) {
  const [most, least] = [Math.max(...color), Math.min(...color)];
  const apart = Math.abs(((hue(color) - hue(mark) + 540) % 360) - 180);
  return most > 200 && most - least > 0.35 * most && apart < 15;
}

/** Where the bright line on top of a tower is, or -1. The edge behind it and the blue air of the horizon can have its
 * color too, so of the first dots in that color, and those below them, the brightest is the line. */
function findTop(colors, mark) {
  const first = colors.findIndex((color) => isEdge(color, mark));
  if (first === -1) return -1;
  const light = colors.slice(first, first + 14).map((color) => color.reduce((sum, part) => sum + part));
  return first + light.indexOf(Math.max(...light));
}

/** Puts the best straight line through these points, and says how far the farthest of them is away from it. */
function straighten(points) {
  const [x, y] = [0, 1].map((i) => points.reduce((sum, point) => sum + point[i], 0) / points.length);
  const [up, along] = points.reduce(([a, b], [p, q]) => [a + (p - x) * (q - y), b + (p - x) ** 2], [0, 0]);
  const line = (at) => y + (up / along) * (at - x);
  return { line, off: Math.max(...points.map(([p, q]) => Math.abs(line(p) - q))) };
}

/** A tower of only two or three blocks is all edge, and too low to compare its light. */
const LOWEST = 0.2;

/** Which of the two towers in a lane shines brighter: the first, the second, or none. One that lies on the board does
 * not shine where it stood. `line` says at which dot a height stands. */
function brighter({ towers, heights }, lane, line) {
  // Both are looked at from the board up to the middle of the shorter one.
  const [from, to] = [line(Math.min(...heights[lane]) / 2), line(0) - 1].map(Math.round);
  const [first, second] = towers[lane].map((colors) =>
    colors.slice(from, to).reduce((sum, color) => sum + Math.max(...color), 0),
  );
  return first > 1.5 * second ? 'first' : second > 1.5 * first ? 'second' : 'none';
}

describe.skipIf(!chrome)('the picture says the same as the words', () => {
  test.concurrent.each([
    ['laptop', 'the first match', [1200, 700], null],
    ['laptop', 'a number is missing', [1200, 700], ['Michigan', 'Michigan State']],
    ['phone', 'the first match', [390, 844], null],
    ['phone', 'neighbours', [390, 844], ['Illinois', 'Purdue']],
  ])(
    '%s, %s: how tall each tower is, whose it is, which one is lit, and how the points are shared',
    async (device, what, size, schools) => {
      const { context, page } = await open({ size, prepare: (tab) => Promise.all([ownClock(tab), darkEarth(tab)]) });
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
      // The names of the towns lie side by side inside the window, and not on a tower.
      const [first, second] = quiet.names;
      const places = [0, first.left, first.right, second.left, second.right, size[0]];
      expect(places).toEqual(places.toSorted((a, b) => a - b));
      expect(Math.max(first.bottom, second.bottom) - quiet.top).toBeLessThanOrEqual(
        Math.min(...tops.flat().filter((top) => top !== -1)),
      );

      const beams = [];
      for (const example of ['Money matters', 'Know my teachers', 'Big and sunny']) {
        const lit = await look(page, example);
        for (const [lane, winner] of lit.winners.entries()) {
          if (winner === 'none' || Math.min(...lit.heights[lane]) < LOWEST) continue;
          expect([example, lane, brighter(lit, lane, towers.line)]).toEqual([example, lane, winner]);
        }

        // Beside each town stand its points, and its beam is as long as its share of them.
        expect(lit.points).toEqual(await score(page));
        // A full beam is never less than one whole fader. Otherwise 1 to 0 would look like 11 to 0.
        const all = Math.max(
          11,
          lit.points.reduce((sum, points) => sum + Number(points), 0),
        );
        lit.beams.forEach((colors, side) => {
          const foot = Math.round(lit.feet[side] - lit.top);
          // How much brighter each dot above the foot is than without any points.
          const added = colors
            .slice(0, foot)
            .map((color, row) => Math.max(...color.map((part, i) => Math.abs(part - quiet.beams[side][row][i]))));
          // The glow above a beam is soft and its end is sharp, so it ends at the biggest jump. A side without points
          // has no beam. What is left there then is only the glow of its neighbour.
          const jumps = added.map((light, row) => light - (added[row - 1] ?? light));
          const none = Number(lit.points[side]) === 0 && Math.max(...added) < 60;
          beams.push([lit.points[side] / all, none ? 0 : foot - jumps.indexOf(Math.max(...jumps))]);
        });
      }
      const share = straighten(beams);
      const off = [towers.off, share.off].map((dots) => dots.toFixed(1));
      console.log(`        ${device}, ${what}: towers within ${off[0]} dots of their numbers, beams within ${off[1]}`);
      expect(share.off).toBeLessThan(2);
      expect(Math.abs(share.line(0))).toBeLessThan(2);
      expect(share.line(1)).toBeGreaterThan(30);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'while the Earth still flies past, every tower stands, and no light tells who wins',
    async () => {
      const size = [1200, 700];
      const prepare = (tab) => Promise.all([ownClock(tab), darkEarth(tab)]);
      const { context, page } = await open({ calm: false, size, prepare });
      await turnToPicture(page);
      await page.locator('#play').click(); // "Skip": straight to the end of the first match.
      const quiet = await look(page, 'All at zero');
      const { line } = straighten(
        quiet.towers.flatMap((pair, lane) =>
          pair.map((colors, side) => [quiet.heights[lane][side], findTop(colors, quiet.marks[side])]),
        ),
      );
      await look(page, 'Money matters');
      await choose(page, 'UCLA', 'Rutgers'); // From coast to coast: the longest flight there is.
      const lanes = [6, 7]; // Price and borrowing are in play.
      const lights = async () => {
        const seen = await measure(page);
        return lanes.map((lane) => brighter(seen, lane, line));
      };
      let [flown, told] = [0, null];
      do {
        await turn(page, 0.4);
        await page.waitForTimeout(50); // The physics needs a moment on the wall to load, or nothing could fall.
        flown += 0.4;
        if (told === null && (await lights()).some((one) => one !== 'none')) told = flown;
        // The first picture of the flight takes the names of the towns away, and the last one brings them back.
      } while ((await page.locator('.town:visible').count()) === 0);
      expect(flown).toBeGreaterThan(3);
      // A match may begin when the flight is nearly over, and never earlier.
      expect(told ?? flown).toBeGreaterThan(0.8 * flown);
      await turnToRest(page);
      expect(await lights()).toEqual(['second', 'first']); // Rutgers costs less, and UCLA's graduates borrow less.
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
    '%d dots wide: the names of any two towns stand inside the window, and not on each other',
    async (...size) => {
      const { context, page } = await open({ size, prepare: (tab) => Promise.all([ownClock(tab), darkEarth(tab)]) });
      await turnToPicture(page);
      for (const schools of [
        ['Penn State', 'Rutgers'], // the two longest names
        ['Purdue', 'Illinois'],
        ['UCLA', 'USC'], // one city
        ['Oregon', 'Maryland'], // two coasts
      ]) {
        await choose(page, ...schools);
        await turnToRest(page);
        const signs = await page
          .locator('.town:visible')
          .evaluateAll((all) =>
            all.map((sign) => ({ words: sign.textContent, ...sign.getBoundingClientRect().toJSON() })),
          );
        const [first, second] = signs.toSorted((a, b) => a.left - b.left);
        const places = [0, first.left, first.right, second.left, second.right, size[0]];
        expect([schools, places]).toEqual([schools, places.toSorted((a, b) => a - b)]);
        if (schools[0] === 'UCLA') {
          expect([first, second].map(({ words }) => words.replace(/ \d+$/, ''))).toEqual(['UCLA', 'USC']);
        }
        // Both stand on the same line, also when half the Earth lies between them.
        expect(Math.abs(first.top - second.top)).toBeLessThan(1);
      }
      await context.close();
    },
    LIMIT,
  );
});
