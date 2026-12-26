/**
 * The two colors of each school, and the paler ones that are mixed from them.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:18 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 17:18 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: a crowd has three colors: gray for all who applied, a pale one for the selected, and the full color of the
 * school for those who came. The page and the drawing of the people have to mix them alike.
 *
 * Inputs: colors as in data/school-colors.csv, such as #4E2A84.
 *
 * Outputs: colors in the same form, or as three numbers from 0 to 1 for the graphics card.
 *
 * Run: imported by src/crowds/crowds.astro and src/crowds/people.js
 */

export const PAPER = '#EFEEE9';
export const INK = '#15181A';
/** Everybody who applied. */
export const GRAY = '#C9C9C2';
/** The line around them. The gray itself is too pale to be told from the paper by everybody. */
export const RIM = '#7F807A';

export const parts = (color) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16) / 255);

/** So much of the first color, the rest of the second. */
export function mix(color, other, share) {
  const [one, two] = [parts(color), parts(other)];
  const hex = (value) =>
    Math.round(255 * value)
      .toString(16)
      .padStart(2, '0');
  return `#${one.map((value, i) => hex(value * share + two[i] * (1 - share))).join('')}`.toUpperCase();
}

/** Selected, but not decided yet, or decided for another place. */
export const pale = (color) => mix(color, PAPER, 0.45);
/** The thin line around the selected and around those who came. It is darker, so that a pale gold can be told from gray. */
export const edge = (color) => mix(color, INK, 0.4);
