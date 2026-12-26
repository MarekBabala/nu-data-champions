/**
 * The little crowd in the key: which ring is which, with a line from each of them to its word.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 18:09 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (loose circles while the crowds are pies)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: three loose dots would name the colors, but nobody would see from them that the rings lie inside each other.
 * The sample is a true crowd: for one school or for all of them, its three areas have the ratio of the three counts.
 *
 * Inputs: the counts applied, selected and came.
 *
 * Outputs: the size and the middle of the three circles and the three lines, in the units of the little picture.
 *
 * Run: imported by src/crowds/crowds.astro when the site is built, and by src/crowds/crowds.js in the browser
 */

/** The little picture, the middle of its crowd and the size of it. Each of the three words beside it has a third of the
 * height. */
export const SAMPLE = { width: 104, height: 120, x: 47, y: 60, size: 46 };

/** The size of a loose circle. It only shows a color. */
const LOOSE = 11;

const turn = (degrees) => (degrees * Math.PI) / 180;
const short = (number) => Number(number.toFixed(1));

/** A third of a circle with the size 1. Three of them show the colors of three schools at once. */
export const third = (i) => {
  const [from, to] = [turn(120 * i - 90), turn(120 * i + 30)];
  const point = (angle) => `${Math.cos(angle).toFixed(4)} ${Math.sin(angle).toFixed(4)}`;
  return `M0 0L${point(from)}A1 1 0 0 1 ${point(to)}Z`;
};

/** How large the three circles are, where their middles lie, and where the line of each begins, bends and ends. When the
 * crowds stand as pies there are no rings to point at. Then the three circles are `loose`: each lies beside its word. */
export function sample({ applied, selected, came }, loose = false) {
  const { width, height, x, y, size } = SAMPLE;
  if (loose) {
    const middles = [0, 1, 2].map((i) => [width - 26, (height * (2 * i + 1)) / 6]);
    return {
      sizes: [LOOSE, LOOSE, LOOSE],
      middles,
      lines: middles.map(([from, row]) => ({ from: [from + LOOSE, row], path: `M${from + LOOSE} ${row}H${width}` })),
    };
  }
  const sizes = [applied, selected, came].map((count) => short(size * Math.sqrt(count / applied)));
  const lines = sizes.map((edge, i) => {
    // It begins in the middle of what can be seen of its ring: up, straight ahead, or down on the right side.
    const [middle, angle] = [(edge + (sizes[i + 1] ?? 0)) / 2, turn(50 * (i - 1))];
    const row = (height * (2 * i + 1)) / 6;
    const from = [x + middle * Math.cos(angle), y + middle * Math.sin(angle)].map(short);
    return { from, path: `M${from.join(' ')}L${x + size - 4} ${row}H${width}` };
  });
  return { sizes, middles: sizes.map(() => [x, y]), lines };
}
