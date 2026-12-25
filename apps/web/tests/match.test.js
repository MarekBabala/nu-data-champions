/**
 * Checks that the page compares, prints and draws one and the same number, in all 153 matches.
 *
 * - Version: 2.1.0 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:26 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (the name of a source that is a zip file)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: any two of the 18 schools can meet. Rule SRC-4 says the numbers are compared as they are printed, rule
 * SRC-3 that an unknown number stays unknown, and rule VIZ-2 that every tower starts at zero. All of it has to stay
 * true when the table changes.
 *
 * Inputs: data/ten-measures.csv and data/schools.csv.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun test`, in apps/web
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { readable, readLeague, readNumber } from '../src/league.js';
import { allPairs, lieDown, pickMatch } from '../src/match.js';
import { across, LANES } from '../src/stage/board.js';
import { BLOCKS, openTowers } from '../src/stage/towers.js';
import { sourceName } from '../src/words.js';

const league = readLeague();
const matches = allPairs(league).map((pair) => pickMatch(league, pair));
/** The table once more, read without the page's own reader. */
const rows = readFileSync(`${import.meta.dir}/../../../data/ten-measures.csv`, 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => line.split(','));

test('18 schools make 153 matches, each with two schools, their towns, and ten measures', () => {
  expect(matches).toHaveLength(153);
  expect(new Set(matches.map(({ schools }) => schools.toSorted().join())).size).toBe(153);
  for (const { schools, towns, measures } of matches) {
    expect(schools[0]).not.toBe(schools[1]);
    expect(towns.every(({ town, lat, lon }) => town && lat > 25 && lat < 50 && lon < -66 && lon > -125)).toBe(true);
    expect(measures).toHaveLength(LANES);
  }
});

test('what is printed is what is compared, and both are what the table says', () => {
  expect(rows).toHaveLength(180);
  for (const { schools, measures } of matches) {
    for (const { id, printed, values } of measures) {
      const cells = schools.map((school) => rows.find((row) => row[0] === id && row[4] === school)[5]);
      expect(values).toEqual(cells.map((cell) => (cell === '' ? null : Number(cell))));
      expect(printed.map((text) => text.replace(/[$,%]/g, ''))).toEqual(cells.map((cell) => cell || 'no signal'));
    }
  }
});

test('an empty cell stays unknown: never a zero, never a tower', () => {
  expect(readNumber('7.5', 'a test')).toBe(7.5);
  expect(readNumber('0', 'a test')).toBe(0);
  expect(readNumber('', 'a test')).toBeNull();
  for (const text of [' ', 'C or t', '12%']) expect(() => readNumber(text, 'a test')).toThrow('should be a number');
  const silent = matches.flatMap(({ measures }) => measures.filter((measure) => measure.silent));
  expect(silent).toHaveLength(17); // Michigan State's class sizes, against each of the other 17 schools.
  for (const { id, values, heights } of silent) {
    expect(id).toBe('small-classes');
    expect(heights.map((height) => height === null)).toEqual(values.map((value) => value === null));
  }
});

test('a school cannot play against itself, or against one that is not there', () => {
  for (const pair of [
    [4, 4],
    [0, 18],
    [-1, 3],
    [2, Number.NaN],
  ]) {
    expect(() => pickMatch(league, pair)).toThrow('two different schools');
  }
});

test('the first school stays the first one, also when it comes later in the alphabet', () => {
  const [one, two] = [pickMatch(league, [2, 9]), pickMatch(league, [9, 2])];
  expect(two.schools).toEqual(one.schools.toReversed());
  expect(two.towns).toEqual(one.towns.toReversed());
  two.measures.forEach((measure, band) => {
    for (const part of ['values', 'printed', 'heights', 'sources']) {
      expect(measure[part]).toEqual(one.measures[band][part].toReversed());
    }
  });
});

test('long numbers in a sentence get their commas, and school years stay as they are', () => {
  expect(readable('3_933 of 52_676 in 2024-25, or $1_234_567')).toBe('3,933 of 52,676 in 2024-25, or $1,234,567');
  expect(readable("The school's own form")).toBe('The school’s own form');
});

test('all schools are measured at the same time', () => {
  // Rule SRC-4: like is compared with like, and that includes the year.
  for (const { label, sources } of league.measures) {
    expect([label, ...new Set(sources.map(({ asOf }) => asOf))]).toHaveLength(2);
  }
});

test('every number says where it comes from', () => {
  for (const { sources } of league.measures) {
    for (const { asOf, source, where, url } of sources) {
      expect([asOf, source, where].every(Boolean)).toBe(true);
      expect(url).toStartWith('https://');
      expect(where).not.toMatch(/\d{5}|_/); // Long numbers carry commas.
    }
  }
});

test('a link that downloads a file says so', () => {
  const [price, admitted] = ['price', 'getting-in'].map(
    (name) => league.measures.find(({ id }) => id === name).sources[0],
  );
  expect([price.url.endsWith('.zip'), price.file, admitted.file]).toEqual([true, 'zip', '']);
  expect(sourceName('Illinois', price)).toEndWith(' (zip file)');
  expect(sourceName('Illinois', admitted)).not.toContain('file)');
});

test('shares are drawn out of 100, and in the rest the larger number fills its tower', () => {
  for (const { unit, silent, values, heights } of matches.flatMap(({ measures }) => measures)) {
    if (silent) continue;
    const full = unit.startsWith('%') ? 100 : Math.max(...values);
    heights.forEach((height, side) => {
      expect(height).toBeCloseTo(values[side] / full, 10);
    });
  }
});

test('two zeros are two towers without height, and a number that is missing is none', () => {
  const measures = league.measures.map((measure) => ({ ...measure, values: measure.values.map(() => 0) }));
  for (const { heights } of pickMatch({ ...league, measures }, [0, 1]).measures) expect(heights).toEqual([0, 0]);
});

test('a bar ends where its tower does, and its end is a part of it', () => {
  for (const height of matches.flatMap(({ measures }) => measures.flatMap(({ heights }) => heights))) {
    const [groove, bar, end] = lieDown(height);
    if (height === null) {
      expect([groove.width, bar.width, end.width]).toEqual([0, 0, 0]);
      continue;
    }
    expect([groove.x, groove.width, bar.x, bar.width]).toEqual([0, 100, 0, 100 * height]);
    expect(end.x + end.width).toBeCloseTo(100 * height, 10);
    expect(end.x).toBeGreaterThanOrEqual(0);
    expect(end.width).toBeWithin(0, 2);
  }
});

test('every tower stands on the board and ends exactly at its number, also after other schools have come', () => {
  const towers = openTowers({ colors: ['#fff', '#fff'] });
  const [step, gap] = [0.25, 0.05];
  // The second match has a school without a number, and the last one a town 128 times as big as the other.
  for (const names of [
    ['Northwestern', 'Illinois'],
    ['Michigan', 'Michigan State'],
    ['Rutgers', 'Penn State'],
  ]) {
    const pair = names.map((name) => league.schools.findIndex((school) => school.name === name));
    const match = pickMatch(league, pair);
    towers.meet(match.measures.map(({ heights }) => heights));
    towers.build(step, gap);
    // Every block is a matrix of 16 numbers. Number 5 is how tall it is, and 12 and 13 are where it is.
    const read = ({ instanceMatrix: { array: list } }) =>
      Array.from({ length: list.length / 16 }, (_, i) => ({
        x: list[i * 16 + 12],
        low: list[i * 16 + 13] - list[i * 16 + 5] / 2,
        high: list[i * 16 + 13] + list[i * 16 + 5] / 2,
      }));
    // The blocks, their shadows, the caps, and the empty cells.
    const [blocks, , caps] = towers.group.children.map(read);
    match.measures.forEach(({ heights }, lane) => {
      heights.forEach((height, side) => {
        const mine = blocks.filter(({ x }) => Math.abs(x - across(lane, side)) < 0.01);
        expect([names, lane, mine.length]).toEqual([names, lane, Math.max(0, Math.ceil(height * BLOCKS - 1e-6))]);
        if (height === null) return;
        const top = height * step * BLOCKS;
        expect(Math.max(...mine.map(({ high }) => high))).toBeCloseTo(top, 4);
        expect(Math.min(...mine.map(({ low }) => low))).toBeCloseTo(Math.min(gap, top - 0.02), 4);
        // The cap in full color ends at the number too, a hair higher, and never reaches below the shelf.
        const [cap, ...more] = caps.filter(({ x }) => Math.abs(x - across(lane, side)) < 0.01);
        expect(more).toEqual([]);
        expect(cap.high).toBeCloseTo(Math.max(top, gap) + 0.002, 4);
        expect(cap.low).toBeGreaterThan(0);
      });
    });
  }
});
