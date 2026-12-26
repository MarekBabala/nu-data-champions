/**
 * The scale of “Two times yes”: where a school stands on the graph, and where the dotted lines run.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:17 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:17 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the page draws the graph when it is built, and moves its rectangle in the browser. Both have to measure alike.
 *
 * Inputs: the counts applied, selected and came of one school.
 *
 * Outputs: places in percent of the graph, from its upper left corner, the two shares as whole numbers, and which numbers
 * at the edge give way to them.
 *
 * Run: imported by src/crowds/yeses.astro, src/crowds/yeses.js and tests/yeses.test.js
 */
import { ofHundred } from './words.js';

/** The graph goes from 0 to 100 across, and from 0 to this upwards. */
export const TOP = 60;
/** On each of these lines the same share of all applications, in percent, ended with a new student. */
export const CURVES = [5, 10, 15, 25];
/** The school that is chosen when the page opens. */
export const FIRST = 'Northwestern';

const percent = (share) => `${Number((100 * share).toFixed(3))}%`;

export function spot({ applied, selected, came }) {
  const [right, up] = [selected / applied, (100 * came) / selected / TOP];
  return {
    left: percent(right),
    top: percent(1 - up),
    high: percent(up),
    across: ofHundred(selected, applied),
    upwards: ofHundred(came, selected),
  };
}

/** A number at the edge gives way to the black sign of the chosen school when they are closer than this. In the form of an
 * attribute that is there or not. */
export const covered = (number, sign) => (Math.abs(number - sign) < 5 ? '' : undefined);

/** Across times upwards is always the same on such a line. It is drawn in the units of the graph, with 0 at the top. */
export function curve(share) {
  const points = [];
  for (let x = (100 * share) / TOP; x < 100; x *= 1.03) points.push([x, TOP - (100 * share) / x]);
  points.push([100, TOP - share]);
  return `M${points.map((point) => point.map((value) => value.toFixed(2)).join(' ')).join('L')}`;
}
