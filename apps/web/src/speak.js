/**
 * Says to somebody who listens to the page what has just changed on it.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 03:04 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 03:04 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: with the arrow keys somebody walks through a menu of 18 schools one by one, and a mouse passes many dots on its
 * way. The page shows each of them at once. A program that reads the page aloud would read a sentence for every step and be
 * heard long after the visitor has arrived. So it gets only the last sentence, as soon as nothing changes any more.
 *
 * Inputs: an element with role="status" that nobody sees, and the sentence.
 *
 * Outputs: the sentence in that element, a moment later. A screen reader reads it aloud.
 *
 * Run: used by src/crowds/crowds.js, src/crowds/yeses.js and src/desks/desks.js
 */

/** So many milliseconds without another change, and it is said. */
export const REST = 600;
const waiting = new WeakMap();

export function speak(place, words) {
  clearTimeout(waiting.get(place));
  waiting.set(
    place,
    setTimeout(() => {
      place.textContent = words;
    }, REST),
  );
}
