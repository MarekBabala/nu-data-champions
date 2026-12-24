/**
 * The order of events: what lights up, what falls, and when.
 *
 * - Version: 3.0.0 (3 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 10:43 CST by Marek Babala (meet replaces open: two other schools can come any time)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: turns a result that is already on the page in words into a short story in the picture
 * (rule VIZ-3). It never works out a result itself.
 *
 * Inputs: the match (two schools and their numbers), the referee's answers ({ mix, gains, score }), the goat dial,
 * the visitor's wish for calm, and a stage to play on.
 *
 * Outputs: orders to that stage (src/stage/stage.js), and word to the page when a match starts or ends.
 *
 * Run: loaded by src/main.js. Knows neither the page nor three.js, so tests/show.test.js can try it alone.
 */

/** How brightly a tower shines. */
const LIGHT = { calling: 1.4, winner: 1, even: 0.6, falling: 0.7, resting: 0.36, loser: 0.13 };
/** Seconds. */
const TIME = { settle: 0.25, call: 0.8, lie: 2.1, next: 0.9, rise: 1.3 };

export function openShow({ stage, lanes, calm, onPlaying }) {
  let goat = 3;
  let now = null;
  let game = null; // the match that is being played, if there is one
  const stories = new Array(lanes).fill(null); // the running story of each lane
  const fallen = new Array(lanes).fill(null); // which side of each lane lies on the board

  /** Nothing falls for visitors who ask for less motion, on a computer that is too slow, or at goat 0. */
  const still = () => calm() || stage.tired || goat === 0;

  /** How a lane looks when nothing happens in it. */
  function rest(lane) {
    const gain = now.gains[lane];
    if (now.mix[lane] === 0) return stage.light(lane, [LIGHT.resting, LIGHT.resting]);
    if (gain === 0) return stage.light(lane, [LIGHT.even, LIGHT.even]);
    stage.light(lane, gain > 0 ? [LIGHT.winner, LIGHT.loser] : [LIGHT.loser, LIGHT.winner]);
  }

  function pickUp(lane) {
    if (fallen[lane] === null) return;
    stage.standUp(lane, fallen[lane]);
    fallen[lane] = null;
  }

  /** The story of one lane: both are called, one falls, and it stands up again. */
  async function tell(lane, settle = 0) {
    stories[lane]?.abort();
    const story = new AbortController();
    stories[lane] = story;
    const { signal } = story;
    pickUp(lane);
    if (!game) rest(lane);
    await stage.wait(settle, signal);
    if (signal.aborted) return;
    const gain = now.gains[lane];
    if (gain === 0 || still()) return rest(lane);
    const loser = gain > 0 ? 1 : 0;
    stage.light(lane, [LIGHT.calling, LIGHT.calling]);
    await Promise.all([stage.wait(TIME.call, signal), stage.prepare()]);
    if (signal.aborted) return;
    stage.light(lane, loser === 0 ? [LIGHT.falling, LIGHT.winner] : [LIGHT.winner, LIGHT.falling]);
    stage.knockOver(lane, loser, goat);
    fallen[lane] = loser;
    await stage.wait(TIME.lie, signal);
    if (signal.aborted) return;
    pickUp(lane);
    await stage.wait(TIME.rise, signal);
    if (!signal.aborted) rest(lane);
  }

  /** Calls everything off that is still being told. */
  function stop() {
    game?.abort();
    game = null;
    for (const story of stories) story?.abort();
    onPlaying(false);
  }

  /** Everything stands, and the lights say who won. */
  function settle() {
    now.mix.forEach((_, lane) => {
      pickUp(lane);
      rest(lane);
    });
  }

  const self = {
    get playing() {
      return game !== null;
    },
    setGoat(dial) {
      goat = dial;
    },
    /** Two schools meet, the first ones or others: new towers on the board, and then a flight to their towns and one
     * match, for those who like it. */
    async meet(match, result) {
      stop();
      now = result;
      stage.meet(match);
      fallen.fill(null); // All towers are new ones, and none of them lies on the board.
      stage.show(now.mix, now.score);
      settle();
      if (calm() || stage.tired) return stage.land();
      await self.play(result, stage.fly());
    },
    /** One fader moved. */
    move(lane, result) {
      if (game) self.skip();
      now = result;
      stage.show(now.mix, now.score);
      tell(lane, TIME.settle);
    },
    /** The whole match: from the lane with the fewest points at stake to the one with the most. */
    async play(result, after = 0) {
      stop();
      now = result;
      stage.show(now.mix, now.score);
      settle();
      const order = now.gains
        .map((gain, lane) => ({ lane, stake: Math.abs(gain) }))
        .filter(({ stake }) => stake > 0)
        .sort((a, b) => a.stake - b.stake);
      if (still() || order.length === 0) return;
      // Until its turn comes, a lane keeps to itself who takes it.
      for (const { lane } of order) stage.light(lane, [LIGHT.even, LIGHT.even]);
      const mine = new AbortController();
      game = mine;
      onPlaying(true);
      await Promise.all([stage.wait(after, mine.signal), stage.prepare()]);
      const told = [];
      for (const { lane } of order) {
        if (mine.signal.aborted) return;
        told.push(tell(lane));
        await stage.wait(TIME.next, mine.signal);
      }
      await Promise.all(told);
      if (game === mine) stop();
    },
    /** Straight to the end. */
    skip() {
      stop();
      stage.land();
      settle();
    },
  };

  // After a change of the window all towers are new ones, and none of them lies on the board.
  stage.onRebuild(() => {
    stop();
    fallen.fill(null);
    if (now) settle();
  });
  return self;
}
