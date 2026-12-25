/**
 * The door to the referee.
 *
 * - Version: 2.1.0 (2 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:07 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 03:54 CST by Marek Babala (asks for a knockout and for the titles of all draws)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: lets the page ask the Rust referee who wins, in terms a page understands. It is used twice:
 * while the site is built, and in the visitor's browser.
 *
 * Inputs: the league of src/league.js, and the bytes or the address of referee_bg.wasm. Then two schools, by their
 * places in the list of the league, a mix of ten faders, and the number of a draw.
 *
 * Outputs: `openReferee()`: an object with `play(pair, mix)`, `tippingPoint(pair, mix)` and `crowd(pair, count)` for a
 * match, and `knockout(mix, draw)` and `draws(mix, from, count)` for all schools.
 *
 * Run: called by src/pages/index.astro and src/main.js; needs `scripts/build-wasm.sh` first
 */
import init, { initSync, Referee } from '../wasm/referee/referee.js';

const BANDS = 10;
const SCHOOLS = 18;
const GAMES = 17;
/** What decided a game: the points, the better record against all others, or the lot. */
const REASONS = ['points', 'record', 'lot'];

export async function openReferee({ schools, measures }, { bytes, url }) {
  const wasm = bytes ? initSync({ module: bytes }) : await init({ module_or_path: url });

  const values = new Float64Array(schools.length * BANDS);
  measures.forEach((measure, band) => {
    // Where less is better the numbers go in upside down, so that pushing up always means "I care".
    const direction = measure.better === 'less' ? -1 : 1;
    measure.values.forEach((value, school) => {
      // In JavaScript null counts as 0, and an unknown number must never become a zero (rule SRC-3).
      values[school * BANDS + band] = value === null ? Number.NaN : value * direction;
    });
  });
  const oneWay = Uint8Array.from(measures, ({ better }) => (better === 'either' ? 0 : 1));
  const referee = new Referee(values, oneWay, 2027);

  // The answers lie in the memory of the Rust program. That memory can move, so look again each time.
  const look = (address, count) => Array.from(new Float32Array(wasm.memory.buffer, address, count));

  return {
    /** One match: who gains what on each measure (positive for the first school), and the score. */
    play([first, second], mix) {
      referee.duel(first, second, Float32Array.from(mix));
      const answer = look(referee.rounds_ptr(), BANDS + 2);
      return { gains: answer.slice(0, BANDS), score: answer.slice(BANDS) };
    },
    /** The smallest move of one fader that changes the winner, or null. */
    tippingPoint([first, second], mix) {
      if (!referee.tipping_point(first, second, Float32Array.from(mix))) return null;
      const moved = look(referee.found_ptr(), BANDS);
      const band = moved.findIndex((fader, i) => fader !== mix[i]);
      return { band, fader: moved[band] };
    },
    /** The same match under many random mixes: wins for each side, and draws. */
    crowd: ([first, second], count) => Array.from(referee.crowd(first, second, count)),
    /** The knockout with one draw: who stands on which line, how many of its 17 matches each school wins, the 17 games,
     * and the champion, or null while no fader counts. */
    knockout(mix, draw) {
      const champion = referee.tournament(Float32Array.from(mix), draw);
      const sheet = look(referee.sheet_ptr(), 2 * SCHOOLS + 6 * GAMES);
      const games = Array.from({ length: GAMES }, (_, game) => {
        const row = sheet.slice(2 * SCHOOLS + 6 * game, 2 * SCHOOLS + 6 * (game + 1));
        const [upper, lower, winner, reason, ...score] = row;
        return { pair: [upper, lower], winner, reason: REASONS[reason], score };
      });
      return {
        lines: sheet.slice(0, SCHOOLS),
        wins: sheet.slice(SCHOOLS, 2 * SCHOOLS),
        games,
        champion: champion < SCHOOLS ? champion : null,
      };
    },
    /** How many titles each school wins with the draws from this number on. */
    draws: (mix, from, count) => Array.from(referee.draws(Float32Array.from(mix), from, count)),
  };
}
