/**
 * Checks the referee a second way: the rules of a match written out again, in another language.
 *
 * - Version: 1.6.0 (7 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:26 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 03:54 CST by Marek Babala (the knockout, all draws, and the asterisk)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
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
import { initSync } from '../src/wasm/referee/referee.js';
import {
  CLOSE_RACE,
  champion,
  crowd,
  DRAWS,
  footnote,
  goesOn,
  luck,
  PRESETS,
  proud,
  SHORT,
  shares,
  sheetNote,
  spoken,
  sum,
  taken,
  taker,
  tippingPoint,
  verdict,
  winner,
  wishes,
} from '../src/words.js';

// Through text and back, like on its way to the browser. There an unknown number is null, and must not become 0.
const league = JSON.parse(JSON.stringify(readLeague()));
const place = (school) => league.schools.findIndex(({ name }) => name === school);
const meet = (...schools) => pickMatch(league, schools.map(place));
const match = meet('Northwestern', 'Illinois');
const pairs = allPairs(league);
/** All 153 matches, each also with the two schools the other way round. */
const matches = [...pairs, ...pairs.map(([a, b]) => [b, a])].map((pair) => pickMatch(league, pair));

const bytes = readFileSync(`${import.meta.dir}/../src/wasm/referee/referee_bg.wasm`);
const referee = await openReferee(league, { bytes });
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
/** Mixes where every position of every fader is equally likely, as in the million random matches. */
const evenly = Array.from({ length: 10_000 }, () => lowest.map((low) => roll(low, 11)));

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

test('the answers stay right when the memory of the Rust program grows, and moves', () => {
  const ask = () =>
    mixes.slice(0, 50).map((mix) => [referee.play(match.pair, mix), referee.tippingPoint(match.pair, mix)]);
  const before = ask();
  initSync({ module: bytes }).memory.grow(1); // This is the memory of the program that runs already.
  expect(ask()).toEqual(before);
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

test('the crowd is counted to the last person, and each side wins as often as the rules say', () => {
  for (const one of [match, meet('Oregon', 'Purdue'), meet('Purdue', 'Oregon')]) {
    const wins = referee.crowd(one.pair, 200_000);
    expect(wins.reduce((a, b) => a + b)).toBe(200_000);
    const mine = [0, 0, 0];
    for (const mix of evenly) mine[[1, -1, 0].indexOf(leader(play(one, mix).score))] += 1;
    // Two different throws of the dice. With this many of them their shares lie less than one in a hundred apart, most
    // of the time, and never three.
    wins.forEach((count, i) => {
      expect(count).toBeGreaterThan(0);
      expect(Math.abs(count / 200_000 - mine[i] / evenly.length)).toBeLessThan(0.03);
    });
  }
});

test('the sentences name the right school', () => {
  const [first, second] = match.schools;
  const [{ mix }] = PRESETS;
  expect(verdict(match, [13, 11], mix)).toBe(`${first} wins, 13 points to 11.`);
  expect(verdict(match, [2, 20], mix)).toBe(`${second} wins, 20 points to 2.`);
  expect(verdict(match, [1, 0], mix)).toBe(`${first} wins, 1 point to 0.`);
  expect(verdict(match, [5, 5], mix)).toBe('A tie, 5 points each.');
  const [measure] = match.measures;
  expect(taken(match, measure, 4, 4)).toBe(`${first} +4`);
  expect(taken(match, measure, 4, -4)).toBe(`${second} +4`);
  expect(taken(match, measure, 4, 0)).toBe('even');
  expect(taken(match, measure, 0, 0)).toBe('not in play');
  expect([4, -4, 0].map((gain) => taker(match, measure, 4, gain))).toEqual([first, second, 'even']);
  expect(
    [
      [8, 11],
      [11, 8],
      [5, 5],
    ].map((score) => winner(match, score)),
  ).toEqual([`, ${second} wins`, `, ${first} wins`, '']);
  const small = 'has a larger share of classes with under 20 students: 76.8% against 37.5%';
  const nothing = Array(10).fill(0);
  expect(proud(match, nothing, [8, 11])).toBe(`${first} ${small}.`);
  const price = 'costs out-of-state students less: $49,646 a year before aid against $89,448';
  expect(proud(match, nothing, [11, 8])).toBe(`${second} ${price}.`);
  expect(proud(match, nothing, [5, 5])).toBe('');
  const says = (...wins) => crowd(match, wins, 1000, '0.01');
  expect(says(600, 300, 100)).toContain(`Of every 100, ${first} won 60 and ${second} won 30, and 10 were ties. `);
  expect(says(690, 300, 10)).toContain(`won 69 and ${second} won 30, and 1 was a tie. `);
  expect(says(700, 300, 0)).toContain(`won 70 and ${second} won 30. `);
});

test('only a visitor who has not moved a fader yet is told to move one', () => {
  const says = (one, mix) => verdict(one, referee.play(one.pair, mix).score, mix);
  const only = (id) => league.measures.map((measure) => (measure.id === id ? 11 : 0));
  expect(says(match, only('nothing'))).toBe('Nobody wins yet: every fader is at 0. Move one.');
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
    const text = proud(one, Array(10).fill(0), [0, 1]);
    // The longest name in it, because "Michigan" is also a part of "Michigan State".
    const named = league.schools.map(({ name }) => name).filter((name) => text.includes(name));
    expect([text, named.sort((a, b) => b.length - a.length)[0]]).toEqual([text, one.schools[0]]);
    // The two numbers stand side by side in one measure, and the first of them leads the way the sentence says.
    const [, mine, theirs] = text.match(/: (\S+) (?:.+ )?against (\S+)\.$/) ?? [];
    const measure = one.measures.find(({ printed }) => printed[0] === mine && printed[1] === theirs);
    const less = /less|smaller/.test(text);
    expect([text, less]).toEqual([text, measure.better === 'less']);
    expect([text, less ? number(mine) < number(theirs) : number(mine) > number(theirs)]).toEqual([text, true]);
    praised.add(measure.id);
  }
  expect(praised.size).toBeGreaterThan(5);
});

test('the words of that praise belong to its numbers, for each of the ten measures', () => {
  const words = {
    'getting-in': 'admits',
    'campus-size': 'undergraduates:',
    'city-size': 'metro area',
    'winter-sun': 'winter sun',
    'from-afar': 'from other states',
    'on-campus': 'live on campus',
    'small-classes': 'classes with under 20',
    finishing: 'graduate within',
    price: 'costs',
    borrowing: 'loans',
  };
  expect(league.measures.map(({ id }) => id).sort()).toEqual(Object.keys(words).sort());
  for (const { id } of league.measures) {
    // Without a number in the other nine, only this one is left to speak of.
    const alone = matches.map((one) => ({
      ...one,
      measures: one.measures.map((measure) => (measure.id === id ? measure : { ...measure, silent: true })),
    }));
    const said = alone.map((one) => proud(one, Array(10).fill(0), [0, 1])).filter(Boolean);
    expect([id, said.length > 100]).toEqual([id, true]);
    const named = said.flatMap((text) => Object.keys(words).filter((other) => text.includes(words[other])));
    expect([id, ...new Set(named)]).toEqual([id, id]);
  }
});

test('nobody is praised for what the visitor does not want, and for a tiny or doubtful lead only if there is no other', () => {
  const praise = (one, mix) => {
    const { gains, score } = referee.play(one.pair, mix);
    const text = proud(one, gains, score);
    const loser = score[0] < score[1] ? 0 : 1;
    const band = one.measures.findIndex(
      ({ printed }) => text.includes(`${printed[loser]}`) && text.includes(` against ${printed[1 - loser]}.`),
    );
    return { text, band, against: band >= 0 && gains[band] * (loser === 0 ? 1 : -1) < 0 };
  };
  let [praised, silent] = [0, 0];
  for (const [i, mix] of mixes.entries()) {
    const one = matchOf(i);
    const { text, band, against } = praise(one, mix);
    if (text === '') silent += 1;
    else {
      praised += 1;
      expect([text, band >= 0, against]).toEqual([text, true, false]);
    }
  }
  expect(praised).toBeGreaterThan(2500);
  expect(silent).toBeLessThan(200); // Most of these are ties.
  // Few classmates from other states are wanted here. So Indiana, which has many, is not praised for them.
  const afar = league.measures.findIndex(({ id }) => id === 'from-afar');
  const { text } = praise(meet('Illinois', 'Indiana'), Array(10).fill(0).with(afar, -5).with(9, 11));
  expect(text).toStartWith('Indiana ');
  expect(text).not.toContain('other states');
  // Rutgers finishes at 84.0% and its rival at 83.9%. That is no lead to be proud of, and Rutgers has better ones.
  const tiny = matches.filter((one) =>
    /(finish|graduate).*84\.0% against 83\.9%/.test(praise(one, one.measures.map(() => 0).with(6, 11)).text),
  );
  expect(tiny.map(({ schools }) => schools)).toEqual([]);
  // The two readings of Nebraska's loans do not agree, and the note says so. In a sentence there is no room for a note.
  const nebraska = praise(meet('Nebraska', 'Iowa'), Array(10).fill(0).with(9, 11)).text;
  expect(nebraska).toStartWith('Nebraska ');
  expect(nebraska).not.toContain('loans');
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

test('the tipping point is told as one move of one fader, and the page says so when there is none', () => {
  const [, second] = match.schools;
  const mix = PRESETS[0].mix;
  const says = (tip) => tippingPoint(match, mix, tip, [13, 11]);
  expect(says({ band: 7, fader: 5 })).toBe(`Move the Borrowing fader from +8 to +5 and ${second} wins.`);
  expect(says({ band: 1, fader: -4 })).toBe(`Move the Campus size fader from 0 to −4 and ${second} wins.`);
  expect(says({ band: 9, fader: 5 })).toBe(`Move the Finishing fader from 0 to +5 and ${second} wins.`);
  // Not "it would have to": two smaller moves on two faders can do it as well. Nor "to change this": a tie may be nearer.
  // And not "all the way" when it is far, because that sounds like the end of the fader.
  expect(says({ band: 7, fader: 0 })).toBe(`Move the Borrowing fader from +8 to 0 and ${second} wins.`);
  // Not "nobody can take it away": one fader may still make it a tie.
  expect(says(null)).toBe(`No single fader can make ${second} win.`);
  // Nobody is ahead in a tie, so nothing can tip.
  expect(tippingPoint(match, mix, { band: 7, fader: 5 }, [11, 11])).toBe('');
});

test('the points under a score add up to it, for the examples and 3000 other mixes', () => {
  const { gains: teachers } = referee.play(match.pair, PRESETS[1].mix);
  expect(sum(match, teachers, 0)).toBe('points: Small classes 11 + Campus size 6');
  expect(sum(match, teachers, 1)).toBe('points');
  expect(sum(match, Array(10).fill(0).with(9, 1), 0)).toBe('point: Finishing 1');
  for (const [i, mix] of [...PRESETS.map((preset) => preset.mix), ...mixes].entries()) {
    const one = matchOf(i);
    const { gains, score } = referee.play(one.pair, mix);
    for (const side of [0, 1]) {
      const [word, list] = sum(one, gains, side).split(': ');
      expect(word).toBe(score[side] === 1 ? 'point' : 'points');
      const parts = list?.split(' + ').map((part) => Number(part.match(/\d+/)[0])) ?? [];
      expect(parts.reduce((total, part) => total + part, 0)).toBe(score[side]);
      expect(parts.length).toBeLessThanOrEqual(4);
    }
  }
});

/** The knockout as the page explains it: neighbors meet until one school is left. A tied game goes to the better record
 * against all 17 others: more wins, then more points. If even that is the same, the upper line goes through. */
function knockOut(lines, mix) {
  const all = league.schools.map((_, a) =>
    league.schools.map((__, b) => (a === b ? null : play(pickMatch(league, [a, b]), mix).score)),
  );
  const record = all.map((row) => {
    const played = row.filter((score) => score !== null);
    return [
      played.reduce((sum, [mine, other]) => sum + (mine > other ? 1 : mine === other ? 0.5 : 0), 0),
      played.reduce((sum, [mine, other]) => sum + mine - other, 0),
    ];
  });
  const meets = (upper, lower) => {
    const score = all[upper][lower];
    const [wins, points] = [0, 1].map((i) => record[upper][i] - record[lower][i]);
    const [lead, reason] =
      score[0] !== score[1]
        ? [score[0] - score[1], 'points']
        : wins || points
          ? [wins || points, 'record']
          : [1, 'lot'];
    return { pair: [upper, lower], score, reason, winner: lead > 0 ? upper : lower };
  };
  const first = [meets(lines[0], lines[1]), meets(lines[16], lines[17])];
  const games = [...first];
  let left = [first[0].winner, ...lines.slice(2, 16), first[1].winner];
  while (left.length > 1) {
    const round = left.flatMap((school, i) => (i % 2 === 0 ? [meets(school, left[i + 1])] : []));
    games.push(...round);
    left = round.map((game) => game.winner);
  }
  return { games, wins: record.map(([wins]) => wins), champion: left[0] };
}

test('the knockout and the rules on the page agree, for 300 mixes and as many draws', () => {
  const reasons = { points: 0, record: 0, lot: 0 };
  // Ten of the mixes hold a single wish. There whole records can be the same, and then the lot decides.
  const single = CLOSE_RACE.map((_, wish) => CLOSE_RACE.map((_, band) => (band === wish ? 11 : 0)));
  for (const [i, mix] of [
    ...PRESETS.slice(0, 3).map((one) => one.mix),
    CLOSE_RACE,
    ...single,
    ...mixes.slice(0, 286),
  ].entries()) {
    if (mix.every((fader) => fader === 0)) continue;
    const { lines, ...answer } = referee.knockout(mix, i + 1);
    expect(lines.toSorted((a, b) => a - b)).toEqual(league.schools.map((_, school) => school));
    expect(answer).toEqual(knockOut(lines, mix));
    for (const { reason } of answer.games) reasons[reason] += 1;
  }
  expect(reasons.record).toBeGreaterThan(50); // Tied games are among them, of both kinds.
  expect(reasons.lot).toBeGreaterThan(2);
  expect(referee.knockout(PRESETS[3].mix, 1).champion).toBeNull();
});

test('the same number is always the same draw, and what is said about all draws is what they do', () => {
  expect(referee.knockout(CLOSE_RACE, 4217)).toEqual(referee.knockout(CLOSE_RACE, 4217));
  // Worked out by a second program, in Python: another way to shuffle would give old numbers a new meaning.
  expect(referee.knockout(CLOSE_RACE, 1).lines).toEqual([1, 16, 0, 12, 15, 3, 7, 14, 2, 6, 5, 11, 9, 4, 17, 13, 10, 8]);
  const titles = league.schools.map(() => 0);
  for (let number = 1; number <= DRAWS; number += 1) titles[referee.knockout(CLOSE_RACE, number).champion] += 1;
  expect(referee.draws(CLOSE_RACE, 1, DRAWS)).toEqual(titles);
});

test('in the close race the draw really has a say, and in the examples it has none', () => {
  const titles = referee.draws(CLOSE_RACE, 1, DRAWS);
  const { wins } = referee.knockout(CLOSE_RACE, 1);
  expect(titles.filter((won) => won > 0).length).toBeGreaterThan(4);
  expect(Math.max(...titles)).toBeLessThan(0.6 * DRAWS);
  expect(luck(league.schools, titles, wins)).toStartWith('Here the draw has a say');
  const rows = shares(league.schools, titles);
  expect(rows).toHaveLength(5);
  expect(rows.at(-1).name).toEndWith(' others');
  expect(rows.reduce((all, { part }) => all + part, 0)).toBeCloseTo(1);
  for (const { mix } of PRESETS.slice(0, 3)) {
    const [all, one] = [referee.draws(mix, 1, DRAWS), referee.knockout(mix, 1)];
    expect(all[one.champion]).toBe(DRAWS);
    expect(shares(league.schools, all)).toEqual([]);
    const said = luck(league.schools, all, one.wins);
    expect(said).toContain(`${league.schools[one.champion].name} wins all 10,000 draws.`);
    // This reason is given only where it is true.
    expect(said.includes('beats each of the other 17')).toBe(one.wins[one.champion] === 17);
  }
});

test('the sentences about the knockout name the right school', () => {
  const schools = league.schools;
  const game = (winner, score, reason = 'points') => ({ pair: [2, 5], winner, score, reason });
  const [upper, lower] = [schools[2].name, schools[5].name];
  expect(goesOn(schools, game(2, [18, 8]))).toEqual({ winner: upper, score: '18–8', other: lower });
  expect(goesOn(schools, game(5, [8, 18]))).toEqual({ winner: lower, score: '18–8', other: upper });
  /** The final is the last game, and here the one before it has other points. */
  const final = (...last) => champion(schools, { champion: last[0], games: [game(2, [3, 1]), game(...last)] });
  expect(final(5, [8, 18])).toEqual([`${lower} wins the title.`, `It beats ${upper} in the final, 18 points to 8.`]);
  const tied = `The final against ${lower} is tied, 9 points each, and`;
  expect(final(2, [9, 9], 'record')[1]).toBe(`${tied} ${upper} has the better record against all others.`);
  expect(final(2, [9, 9], 'lot')[1]).toBe(`${tied} their records are the same too. So the luck of the draw decides.`);
  // With winter sun alone two schools share the first place, and only the draw can choose between them.
  const sun = CLOSE_RACE.map((_, band) => (band === 3 ? 11 : 0));
  const finals = Array.from({ length: 200 }, (_, i) => referee.knockout(sun, i + 1)).map((one) => one.games.at(-1));
  expect(finals.filter(({ reason }) => reason === 'lot').length).toBeGreaterThan(50);
  expect(champion(schools, { champion: null, games: [] })[0]).toStartWith('Nobody wins yet');
  expect(wishes(league.measures, CLOSE_RACE)).toBe('Price +8, Finishing +7, City size +6, Winter sun +5');
  expect(wishes(league.measures, PRESETS[1].mix)).toBe('Small classes +11, Campus size −6');
  expect(wishes(league.measures, PRESETS[3].mix)).toBe('every fader is at 0');
  // Every school has a short name of its own.
  expect(new Set(schools.map(({ name }) => SHORT[name])).size).toBe(18);
  expect(Object.values(SHORT).every((name) => name.length < 5)).toBe(true);
});

test('a number that is not counted like the others has an asterisk everywhere, and a note that explains it', () => {
  const starred = league.measures.flatMap(({ id, starred: stars }) =>
    stars.flatMap((star, i) => (star ? [`${league.schools[i].name} ${id}`] : [])),
  );
  expect(starred).toEqual(['Purdue campus-size']);
  expect(footnote(match)).toBe('');
  for (const one of [meet('Purdue', 'Iowa'), meet('Iowa', 'Purdue')]) {
    expect(footnote(one)).toStartWith('Purdue, Campus size: Besides West Lafayette this number counts Indianapolis');
  }
  // In the knockout it stands beside Purdue as soon as the size of the campus counts.
  const about = (mix) => sheetNote(league, mix).about.flatMap((yes, i) => (yes ? [league.schools[i].name] : []));
  expect(about(PRESETS[2].mix)).toEqual(['Purdue']);
  expect(sheetNote(league, PRESETS[2].mix).note).toBe(footnote(meet('Purdue', 'Iowa')));
  expect([about(CLOSE_RACE), sheetNote(league, CLOSE_RACE).note]).toEqual([[], '']);
  // If Purdue is praised for it, because there is nothing better to say, the asterisk comes along.
  const { measures, ...rest } = meet('Purdue', 'Iowa');
  const onlySize = { ...rest, measures: measures.filter(({ id }) => id === 'campus-size') };
  expect(proud(onlySize, [0], [0, 5])).toStartWith('Purdue has more undergraduates: 43,356* against ');
});
