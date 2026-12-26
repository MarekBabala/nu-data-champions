/**
 * The little crowd in the key: which ring is which, with a line from each of them to its word.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 18:09 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 18:09 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: three loose dots would name the colors, but nobody would see from them that the rings lie inside each other.
 * The sample is a true crowd: for one school or for all of them, its three areas have the ratio of the three counts.
 *
 * Inputs: the counts applied, selected and came.
 *
 * Outputs: the size of the three circles and the three lines, in the units of the little picture.
 *
 * Run: imported by src/crowds/crowds.astro when the site is built, and by src/crowds/crowds.js in the browser
 */

/** The little picture, the middle of its crowd and the size of it. Each of the three words beside it has a third of the
 * height. */
export const SAMPLE = { width: 104, height: 120, x: 47, y: 60, size: 46 };

const turn = (degrees) => (degrees * Math.PI) / 180;
const short = (number) => Number(number.toFixed(1));

/** A third of a circle with the size 1. Three of them show the colors of three schools at once. */
export const third = (i) => {
  const [from, to] = [turn(120 * i - 90), turn(120 * i + 30)];
  const point = (angle) => `${Math.cos(angle).toFixed(4)} ${Math.sin(angle).toFixed(4)}`;
  return `M0 0L${point(from)}A1 1 0 0 1 ${point(to)}Z`;
};

/** How large the three circles are, and where the line of each begins, bends and ends. */
export function sample({ applied, selected, came }) {
  const { width, height, x, y, size } = SAMPLE;
  const sizes = [applied, selected, came].map((count) => short(size * Math.sqrt(count / applied)));
  const lines = sizes.map((edge, i) => {
    // It begins in the middle of what can be seen of its ring: up, straight ahead, or down on the right side.
    const [middle, angle] = [(edge + (sizes[i + 1] ?? 0)) / 2, turn(50 * (i - 1))];
    const row = (height * (2 * i + 1)) / 6;
    const from = [x + middle * Math.cos(angle), y + middle * Math.sin(angle)].map(short);
    return { from, path: `M${from.join(' ')}L${x + size - 4} ${row}H${width}` };
  });
  return { sizes, lines };
}
