/**
 * A clock that runs only while the picture is drawn.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 04:56 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: the story of a match waits by this clock and not by the clock on the wall. A browser stops drawing
 * a page that nobody looks at, but its ordinary timers run on. The story then ran ahead of the picture, and a
 * tower that fell late was never picked up again.
 *
 * Inputs: how much time passed from one picture to the next.
 *
 * Outputs: `openClock()`: an object with `advance`, `wait` and `waiting`.
 *
 * Run: used by src/stage/stage.js, and by tests/show.test.js, which turns the hands itself
 */
export function openClock() {
  let now = 0;
  const alarms = new Set();

  return {
    /** True while somebody waits. Then the pictures have to go on. */
    get waiting() {
      return alarms.size > 0;
    },
    /** Lets time pass, and wakes those whose time has come. */
    advance(seconds) {
      now += seconds;
      for (const alarm of alarms) {
        if (alarm.at > now) continue;
        alarms.delete(alarm);
        alarm.ring();
      }
    },
    /** Waits, but not for a story that was called off. */
    wait(seconds, signal) {
      return new Promise((ring) => {
        if (signal.aborted) return ring();
        const alarm = { at: now + seconds, ring };
        alarms.add(alarm);
        const callOff = () => {
          alarms.delete(alarm);
          ring();
        };
        signal.addEventListener('abort', callOff, { once: true });
      });
    },
  };
}
