/**
 * One match, picked out of the 18 schools.
 *
 * - Version: 2.2.0 (8 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:07 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 03:54 CST by Marek Babala (says which numbers get an asterisk)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: puts two schools side by side: their numbers, how those are printed, and how tall their towers are.
 * The page does it once while it is built, and again in the browser each time a visitor chooses other schools.
 *
 * Inputs: the league of src/league.js, and the places of two schools in its list.
 *
 * Outputs: `pickMatch()`: the two schools, their towns, and the ten measures, each with two values, and which of
 * them get an asterisk. `allPairs()`: every match there is. `lieDown()`: a height as a bar.
 *
 * Run: called by src/pages/index.astro and src/main.js
 */

/** The places in the list of every two schools that can meet: 153 pairs for 18 schools. */
export const allPairs = ({ schools }) => schools.flatMap((_, a) => schools.slice(a + 1).map((_, i) => [a, a + 1 + i]));

/** The match between two schools, in the order in which they are given: the first one stands on the left. */
export function pickMatch({ schools, measures }, pair) {
  const [first, second] = pair.map((place) => schools[place]);
  if (!first || !second || first === second) throw new Error(`A match needs two different schools, not ${pair}`);
  const pick = (list) => pair.map((place) => list[place]);
  return {
    pair,
    schools: [first.name, second.name],
    towns: [first, second],
    measures: measures.map((measure) => {
      const values = pick(measure.values);
      // Shares are drawn out of 100. For everything else, the larger of the two fills its tower.
      const share = measure.unit.startsWith('%');
      const full = share ? 100 : Math.max(...values.filter((value) => value !== null)) || 1; // Two zeros stay zeros.
      return {
        ...measure,
        share,
        values,
        printed: pick(measure.printed),
        starred: pick(measure.starred),
        sources: pick(measure.sources),
        // A number that nobody published has no tower. That is not the same as a tower of height zero.
        heights: values.map((value) => (value === null ? null : value / full)),
        silent: values.includes(null),
      };
    }),
  };
}

/**
 * A tower that lies down is a bar: a groove of 100, the bar in it, and its end. Like the cap of a tower the end shows where
 * the number is, also while the bar is pale. Without a number there is nothing, and no groove either.
 */
export function lieDown(height) {
  const long = 100 * height;
  const end = Math.min(1.5, long);
  return [
    { x: 0, width: height === null ? 0 : 100 },
    { x: 0, width: long },
    { x: long - end, width: end },
  ];
}
