/**
 * The order of events: what lights up, what falls, and when.
 *
 * - Version: 4.0.0 (4 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (poles instead of beams, and a match that can end early)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: turns a result that is already on the page in words into a short story in the picture
 * (rule VIZ-3). It never works out a result itself.
 *
 * Inputs: the match (two schools and their numbers), the referee's answers ({ mix, gains, score }), the dial that the
 * page calls Silliness (`goat` in here), the visitor's wish for calm, and a stage to play on.
 *
 * Outputs: orders to that stage (src/stage/stage.js), and word to the page when a match starts or ends. A match starts
 * only once the towers are in sight.
 *
 * Run: loaded by src/main.js. Knows neither the page nor three.js, so tests/show.test.js can try it alone.
 */

/** How strong the color of a tower is, where 1 is the full color of its school. */
const LIGHT = { calling: 1.3, winner: 1, falling: 0.8, waiting: 0.6, pale: 0.25 };
/** Seconds. */
const TIME = { settle: 0.25, call: 0.8, lie: 2.1, next: 0.9, rise: 1.3 };

export function openShow({ stage, lanes, calm, onPlaying }) {
  let goat = 3;
  let now = null;
  let game = null; // the match that is being played, or waits until somebody can see it
  let playing = false; // There is something to skip.
  const stories = new Array(lanes).fill(null); // the running story of each lane
  const fallen = new Array(lanes).fill(null); // which side of each lane lies on the board

  /** Nothing falls for visitors who ask for less motion, on a computer that is too slow, or at goat 0. */
  const still = () => calm() || stage.tired || goat === 0;

  /** How a lane looks when nothing happens in it: whoever takes its points has the full color, and nobody else. */
  function rest(lane) {
    const gain = now.gains[lane];
    stage.light(
      lane,
      [gain > 0, gain < 0].map((takes) => (takes ? LIGHT.winner : LIGHT.pale)),
    );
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

  function announce(news) {
    playing = news;
    onPlaying(news);
  }

  /** Calls everything off that is still being told. */
  function stop() {
    game?.abort();
    game = null;
    for (const story of stories) story?.abort();
    announce(false);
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
      return playing;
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
    /** The whole match: from the lane with the fewest points at stake to the one with the most. `after` says how many
     * seconds of a flight come first. */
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
      for (const { lane } of order) stage.light(lane, [LIGHT.waiting, LIGHT.waiting]);
      const mine = new AbortController();
      game = mine;
      const flight = stage.wait(after, mine.signal);
      // On a phone the towers may begin below the edge of the window. Nothing falls there while nobody can see it.
      if (!stage.inSight()) await stage.comeInSight(mine.signal);
      if (mine.signal.aborted) return;
      announce(true);
      await Promise.all([flight, stage.prepare()]);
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

  stage.onBreak(() => {
    stop();
    if (now) settle();
  });
  return self;
}
