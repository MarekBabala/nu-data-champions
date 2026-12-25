/**
 * Checks the order of events in a match, on a stage that only takes notes.
 *
 * - Version: 1.2.0 (3 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (every fall is as silly as the dial says)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the picture must never contradict the words (rules VIZ-1 and VIZ-3). So the right side falls, once,
 * and at the end everything stands, whatever happens in between.
 *
 * Inputs: src/show.js and the clock of the picture. No browser, no 3D and no physics.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun test show`, in apps/web
 */
import { expect, test } from 'bun:test';
import { openShow } from '../src/show.js';
import { openClock } from '../src/stage/clock.js';

const FIRST = 0;
const SECOND = 1;
/** Four measures in play: the second school takes lane 6, the first school lanes 7, 8 and 9. */
const RESULT = {
  mix: [0, 0, 0, 0, 0, 0, 11, 8, 2, 3],
  gains: [0, 0, 0, 0, 0, 0, -11, 8, 2, 3],
  score: [13, 11],
};

function open({ calm = false } = {}) {
  const clock = openClock();
  const wishes = { calm };
  let breakOff = () => {};
  const stage = {
    falls: [], // everything that ever fell, in order
    dials: [], // and how silly each of these falls was meant to be
    lying: new Set(), // the lanes in which something lies now
    lights: new Map(),
    tired: false,
    wait: clock.wait,
    prepare: async () => {},
    seen: true, // The towers are in sight.
    inSight: () => stage.seen,
    comeInSight: (signal) =>
      new Promise((done) => {
        stage.scrollTo = () => {
          stage.seen = true;
          done();
        };
        signal.addEventListener('abort', done);
      }),
    light: (lane, levels) => stage.lights.set(lane, levels),
    knockOver(lane, side, goat) {
      stage.falls.push([lane, side]);
      stage.dials.push(goat);
      stage.lying.add(lane);
    },
    standUp: (lane) => stage.lying.delete(lane),
    show() {},
    meet: () => stage.lying.clear(), // All towers are new ones.
    fly: () => 4.2,
    land() {},
    onBreak(tell) {
      breakOff = tell;
    },
  };
  const show = openShow({ stage, lanes: 10, calm: () => wishes.calm, onPlaying() {} });
  /** Lets time pass in the picture, in small steps as in a browser. */
  const pass = async (seconds) => {
    for (let i = 0; i < seconds * 20; i++) {
      clock.advance(0.05);
      await new Promise(setImmediate);
    }
  };
  return { show, stage, wishes, pass, breakOff: () => breakOff() };
}

/** Which side of a lane shines brighter: the first (0), the second (1), or neither (null). */
const brighter = (stage, lane) => {
  const [first, second] = stage.lights.get(lane);
  return first === second ? null : first > second ? FIRST : SECOND;
};

test('in a match the side that does not take a measure falls once, the small ones first, and gets up again', async () => {
  const { show, stage, pass } = open();
  show.play(RESULT);
  expect(show.playing).toBe(true);
  await pass(12);
  expect(stage.falls).toEqual([
    [8, SECOND],
    [9, SECOND],
    [7, SECOND],
    [6, FIRST],
  ]);
  expect(stage.lying.size).toBe(0);
  expect(show.playing).toBe(false);
  expect([6, 7, 8, 9, 0].map((lane) => brighter(stage, lane))).toEqual([SECOND, FIRST, FIRST, FIRST, null]);
});

test('whoever takes the points of a measure has the full color, and nobody else', () => {
  const { show, stage } = open({ calm: true });
  // The fader of lane 5 is up, but nobody takes its points: the numbers are equal, or one of them is missing.
  show.meet({}, { ...RESULT, mix: RESULT.mix.with(5, 9) });
  const pale = stage.lights.get(0)[0];
  expect(pale).toBeLessThan(0.5);
  expect([0, 5, 6, 7].map((lane) => stage.lights.get(lane))).toEqual([
    [pale, pale],
    [pale, pale],
    [pale, 1],
    [1, pale],
  ]);
});

test('nothing falls where nobody can see it: a match waits until the towers are in sight', async () => {
  const { show, stage, pass } = open();
  stage.seen = false;
  show.meet({}, RESULT);
  await pass(8);
  expect([show.playing, stage.falls]).toEqual([false, []]); // There is nothing to skip either.
  expect(brighter(stage, 6)).toBeNull(); // Who takes a lane is not told yet.
  stage.scrollTo();
  await pass(0.1);
  expect(show.playing).toBe(true); // The flight is over, so it begins at once.
  await pass(12);
  expect(stage.falls).toHaveLength(4);
  expect(show.playing).toBe(false);

  // Whoever does something else in the meantime does not get the match from before.
  for (const [name, doIt, lane] of [
    ['a fader', () => show.move(7, RESULT), 7],
    ['two other schools', () => show.meet({}, RESULT), null],
    ['no motion', () => show.skip(), null],
  ]) {
    stage.seen = false;
    show.play(RESULT);
    const old = stage.scrollTo;
    await pass(1);
    const before = stage.falls.length;
    doIt();
    await pass(0.1);
    old();
    stage.seen = false;
    await pass(12);
    expect([name, stage.falls.slice(before).map(([at]) => at)]).toEqual([name, lane === null ? [] : [lane]]);
    expect([name, show.playing, stage.lying.size]).toEqual([name, false, 0]);
  }
});

test('while no picture is drawn, the story waits', async () => {
  const { show, stage, pass } = open();
  show.play(RESULT);
  await pass(1.5);
  const before = stage.falls.length;
  expect(before).toBeGreaterThan(0);
  await Bun.sleep(1200); // Time on the wall. In a hidden tab only that one goes on.
  expect(stage.falls.length).toBe(before);
  expect(show.playing).toBe(true);
});

test('whatever calls a match off, nothing stays on the board and nothing falls afterwards', async () => {
  for (const callOff of [
    ({ show }) => show.skip(),
    ({ breakOff, stage }) => {
      stage.lying.clear(); // The window has a new size, and all towers are new.
      breakOff();
    },
    ({ breakOff, stage }) => {
      stage.tired = true; // This computer is too slow for a match.
      breakOff();
    },
    ({ show, wishes }) => {
      wishes.calm = true; // Somebody asks for less motion in the middle of a match.
      show.skip();
    },
  ]) {
    const all = open();
    all.show.play(RESULT);
    await all.pass(2.5);
    expect(all.stage.lying.size).toBeGreaterThan(0);
    callOff(all);
    const before = all.stage.falls.length;
    await all.pass(10);
    expect(all.stage.lying.size).toBe(0);
    expect(all.stage.falls.length).toBe(before);
    expect(all.show.playing).toBe(false);
    expect(brighter(all.stage, 6)).toBe(SECOND);
  }
});

test('every fall is as silly as the dial says at that moment', async () => {
  const { show, stage, pass } = open();
  show.setGoat(7);
  show.play(RESULT);
  await pass(12);
  show.setGoat(11);
  show.move(7, RESULT);
  await pass(6);
  expect(stage.dials).toEqual([7, 7, 7, 7, 11]);
});

test('nothing falls at goat 0, for those who ask for less motion, or on a tired computer, but the lights tell', async () => {
  for (const [name, set] of [
    ['goat', ({ show }) => show.setGoat(0)],
    ['calm', ({ wishes }) => Object.assign(wishes, { calm: true })],
    ['tired', ({ stage }) => Object.assign(stage, { tired: true })],
  ]) {
    const all = open();
    set(all);
    all.show.meet({}, RESULT);
    await all.pass(6);
    all.show.move(7, RESULT);
    await all.pass(6);
    expect([name, all.stage.falls]).toEqual([name, []]);
    expect([name, brighter(all.stage, 6), brighter(all.stage, 7)]).toEqual([name, SECOND, FIRST]);
  }
});

test('a computer that gets tired in the middle of a match still lights every lane', async () => {
  const { show, stage, pass } = open();
  show.play(RESULT);
  await pass(1.2);
  stage.tired = true;
  await pass(12);
  expect(stage.lying.size).toBe(0);
  expect([6, 7, 8, 9].map((lane) => brighter(stage, lane))).toEqual([SECOND, FIRST, FIRST, FIRST]);
});

test('a fader that keeps moving topples its lane only once it rests, and only its lane', async () => {
  const { show, stage, pass } = open();
  show.move(7, RESULT);
  await pass(0.1);
  show.move(7, RESULT);
  await pass(0.1);
  expect(stage.falls).toEqual([]);
  await pass(2);
  expect(stage.falls).toEqual([[7, SECOND]]);
  // The other school takes it now, while the tower still lies there.
  show.move(7, { ...RESULT, gains: RESULT.gains.with(7, -8), score: [5, 19] });
  expect(stage.lying.size).toBe(0);
  await pass(8);
  expect(stage.falls).toEqual([
    [7, SECOND],
    [7, FIRST],
  ]);
  expect(stage.lying.size).toBe(0);
});

test('two other schools in the middle of a match: the old story ends, and only the new one is told', async () => {
  const { show, stage, pass } = open();
  show.play(RESULT);
  await pass(2.5);
  const before = stage.falls.length;
  expect(stage.lying.size).toBeGreaterThan(0);
  // The new match has one measure in play, and nobody published it for one of the two schools in lane 8.
  const other = {
    mix: RESULT.mix.with(6, 0).with(7, 5).with(9, 0),
    gains: [0, 0, 0, 0, 0, 0, 0, -5, 0, 0],
    score: [0, 5],
  };
  show.meet({}, other);
  await pass(4);
  expect(stage.falls.length).toBe(before); // During the flight nothing falls.
  await pass(8);
  expect(stage.falls.slice(before)).toEqual([[7, FIRST]]);
  expect(stage.lying.size).toBe(0);
  expect(show.playing).toBe(false);
  expect([7, 8, 6].map((lane) => brighter(stage, lane))).toEqual([SECOND, null, null]);
});
