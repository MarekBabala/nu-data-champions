/**
 * Checks the referee a second way: the rules of a match written out again, in another language.
 *
 * - Version: 1.4.0 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:26 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 11:38 CST by Marek Babala (the new sentences)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: the page believes everything the Rust program says. So does the Rust program, reached through
 * its door, really follow the rules we print on the page? Slow and simple code gives the same answers.
 *
 * Inputs: the numbers of all 18 schools, and the built referee in src/wasm/referee/.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun test`, in apps/web, after `scripts/build-wasm.sh referee`
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { openReferee } from '../src/engines/referee.js';
import { readLeague } from '../src/league.js';
import { allPairs, pickMatch } from '../src/match.js';
import { crowd, PRESETS, proud, spoken, sum, taken, tippingPoint, verdict, winner } from '../src/words.js';

// Through text and back, like on its way to the browser. There an unknown number is null, and must not become 0.
const league = JSON.parse(JSON.stringify(readLeague()));
const place = (school) => league.schools.findIndex(({ name }) => name === school);
const meet = (...schools) => pickMatch(league, schools.map(place));
const match = meet('Northwestern', 'Illinois');
const pairs = allPairs(league);
/** All 153 matches, each also with the two schools the other way round. */
const matches = [...pairs, ...pairs.map(([a, b]) => [b, a])].map((pair) => pickMatch(league, pair));

const referee = await openReferee(league, {
  bytes: readFileSync(`${import.meta.dir}/../src/wasm/referee/referee_bg.wasm`),
});
const lowest = match.measures.map(({ better }) => (better === 'either' ? -11 : 0));

/** The rules as the page explains them: the school that has more of what you ask for takes the points. */
function play({ measures }, mix) {
  const gains = measures.map(({ better, values: [a, b] }, band) => {
    if (a === null || b === null || a === b || mix[band] === 0) return 0;
    const wantsMore = better === 'less' ? false : mix[band] > 0;
    return (a > b === wantsMore ? 1 : -1) * Math.abs(mix[band]);
  });
  const sum = (side) => gains.reduce((total, gain) => total + Math.max(0, gain * side), 0);
  return { gains, score: [sum(1), sum(-1)] };
}

// The same "random" mixes on every run.
let seed = 7;
const roll = (low, high) => {
  seed = (seed * 48271) % 2147483647;
  return low + (seed % (high - low + 1));
};
const mixes = Array.from({ length: 3000 }, () => lowest.map((low) => (roll(0, 2) === 0 ? 0 : roll(low, 11))));

const leader = ([a, b]) => Math.sign(a - b);

/** A different match for each of these mixes. */
const matchOf = (i) => matches[(i * 7) % matches.length];

test('the referee and the rules on the page agree: every example in every match, and 3000 other mixes', () => {
  const games = matches.flatMap((one) => PRESETS.map(({ mix }) => [one, mix]));
  expect(games).toHaveLength(306 * 4);
  for (const [one, mix] of [...games, ...mixes.map((mix, i) => [matchOf(i), mix])]) {
    const [answer, expected] = [referee.play(one.pair, mix), play(one, mix)];
    expect(answer.gains.map((gain) => gain + 0)).toEqual(expected.gains.map((gain) => gain + 0));
    expect(answer.score).toEqual(expected.score);
  }
});

test('a number that nobody published gives no points to either side, and the page says why', () => {
  const [one, band] = [meet('Michigan State', 'Northwestern'), 8];
  for (const fader of [1, 11]) {
    const { gains, score } = referee.play(one.pair, Array(10).fill(0).with(band, fader));
    expect([gains[band] + 0, ...score]).toEqual([0, 0, 0]);
    expect(taken(one, one.measures[band], fader, gains[band])).toBe('no signal');
    expect(spoken(one, one.measures[band], fader, gains[band])).toEndWith('because a number is missing');
  }
});

test('the tipping point changes the winner, and no shorter move of one fader does', () => {
  for (const [i, mix] of mixes.slice(0, 400).entries()) {
    const one = matchOf(i);
    const before = leader(play(one, mix).score);
    if (before === 0) continue;
    let shortest = Number.POSITIVE_INFINITY;
    for (let band = 0; band < mix.length; band++) {
      for (let fader = lowest[band]; fader <= 11; fader++) {
        if (leader(play(one, mix.with(band, fader)).score) === -before) {
          shortest = Math.min(shortest, Math.abs(fader - mix[band]));
        }
      }
    }
    const tip = referee.tippingPoint(one.pair, mix);
    if (shortest === Number.POSITIVE_INFINITY) expect(tip).toBeNull();
    else {
      expect(leader(play(one, mix.with(tip.band, tip.fader)).score)).toBe(-before);
      expect(Math.abs(tip.fader - mix[tip.band])).toBe(shortest);
    }
  }
});

test('the crowd is counted to the last person, and leans the way the rules say', () => {
  for (const one of [match, meet('Oregon', 'Purdue'), meet('Purdue', 'Oregon')]) {
    const wins = referee.crowd(one.pair, 200_000);
    expect(wins.reduce((a, b) => a + b)).toBe(200_000);
    const mine = [0, 0, 0];
    for (const mix of mixes) mine[1 - leader(play(one, mix).score)] += 1;
    expect(wins.every((count) => count > 0)).toBe(true);
    expect(wins[0] > wins[1]).toBe(mine[0] > mine[2]);
  }
});

test('the sentences name the right school', () => {
  const [first, second] = match.schools;
  const [{ mix }] = PRESETS;
  expect(verdict(match, [13, 11], mix)).toBe(`${first} wins, 13 to 11.`);
  expect(verdict(match, [2, 20], mix)).toBe(`${second} wins, 20 to 2.`);
  expect(verdict(match, [5, 5], mix)).toStartWith('A draw, 5 to 5');
  const [measure] = match.measures;
  expect(taken(match, measure, 4, 4)).toBe(`${first} +4`);
  expect(taken(match, measure, 4, -4)).toBe(`${second} +4`);
  expect(taken(match, measure, 4, 0)).toBe('even');
  expect(taken(match, measure, 0, 0)).toBe('not in play');
  expect(
    [
      [8, 11],
      [11, 8],
      [5, 5],
    ].map((score) => winner(match, score)),
  ).toEqual([`, ${second} wins`, `, ${first} wins`, '']);
  const small = 'the larger share of classes with under 20 students: 76.8% against 37.5%';
  expect(proud(match, [8, 11])).toBe(`${first} can be proud of ${small}.`);
  const price = 'its lower price for a year (out of state, before aid): $49,646 against $89,448';
  expect(proud(match, [11, 8])).toBe(`${second} can be proud of ${price}.`);
  expect(crowd(match, [600, 300, 100], 1000, '0.01')).toContain(
    `${first} won 60 and ${second} won 30. The other 10 were draws.`,
  );
});

test('only a visitor who has not moved a fader yet is told to push one', () => {
  const says = (one, mix) => verdict(one, referee.play(one.pair, mix).score, mix);
  const only = (id) => league.measures.map((measure) => (measure.id === id ? 11 : 0));
  expect(says(match, only('nothing'))).toStartWith('Nobody wins yet. Push a fader');
  // Michigan State has not published its class sizes, and the two schools in Los Angeles have the same sun.
  for (const one of [meet('Michigan State', 'Iowa'), meet('Iowa', 'Michigan State')]) {
    expect(says(one, only('small-classes'))).toStartWith('Nobody takes a point');
  }
  expect(says(meet('UCLA', 'USC'), only('winter-sun'))).toStartWith('Nobody takes a point');
});

test('whoever loses has something true to be proud of, in every match', () => {
  const number = (text) => Number(text.replace(/[$,%]/g, ''));
  const praised = new Set();
  for (const one of matches) {
    const text = proud(one, [0, 1]);
    const [, school, what, mine, theirs] = text.match(/^(.+) can be proud of (.+): (\S+) against (\S+)\.$/) ?? [];
    expect([text, school]).toEqual([text, one.schools[0]]);
    // The two numbers stand side by side in one measure, and the first of them leads the way the sentence says.
    const measure = one.measures.find(({ printed }) => printed[0] === mine && printed[1] === theirs);
    const less = /lower|smaller/.test(what);
    expect([text, less]).toEqual([text, measure.better === 'less']);
    expect([text, less ? number(mine) < number(theirs) : number(mine) > number(theirs)]).toEqual([text, true]);
    praised.add(measure.id);
  }
  expect(praised.size).toBeGreaterThan(5);
});

test('an example holds only the wishes that its name speaks of', () => {
  const speaks = {
    'Money matters': ['price', 'borrowing'],
    'Know my teachers': ['campus-size', 'small-classes'],
    'Big and sunny': ['campus-size', 'winter-sun'],
    'All at zero': [],
  };
  for (const { name, mix } of PRESETS) {
    expect([name, league.measures.filter((_, band) => mix[band] !== 0).map(({ id }) => id)]).toEqual([
      name,
      speaks[name],
    ]);
  }
});

test('a small move is called a close call, a big one is counted, and none at all means firm', () => {
  const [, second] = match.schools;
  const mix = PRESETS[0].mix;
  const says = (tip) => tippingPoint(match, mix, tip, [13, 11]);
  expect(says({ band: 7, fader: 5 })).toBe(`A close call: move Borrowing from +8 to +5, and ${second} wins.`);
  expect(says({ band: 7, fader: 3 })).toStartWith('A close call');
  // Not "a clear win": two smaller moves on two faders can change it as well. Nor "to change this": a draw may be nearer.
  expect(says({ band: 7, fader: 2 })).toBe(`${second} needs 6 steps on one fader to win: Borrowing from +8 to +2.`);
  // Not "nobody can take it away": one fader may still make it a draw.
  expect(says(null)).toBe(`A firm result: no single fader can make ${second} win.`);
});

test('the points under a score add up to it, for the examples and 3000 other mixes', () => {
  const { gains: teachers } = referee.play(match.pair, PRESETS[1].mix);
  expect(sum(match, teachers, 0)).toBe('Small classes 11 + Campus size 6');
  for (const [i, mix] of [...PRESETS.map((preset) => preset.mix), ...mixes].entries()) {
    const one = matchOf(i);
    const { gains, score } = referee.play(one.pair, mix);
    for (const side of [0, 1]) {
      const text = sum(one, gains, side);
      const parts = text === 'no points' ? [] : text.split(' + ').map((part) => Number(part.match(/\d+/)[0]));
      expect(parts.reduce((total, part) => total + part, 0)).toBe(score[side]);
      expect(parts.length).toBeLessThanOrEqual(4);
    }
  }
});
