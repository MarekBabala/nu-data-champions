/**
 * The words about the 18 desks: what one school looks at, what all of them think of one thing, and what they agree on.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:35 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:35 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: every sentence is worked out from the table, by the same code when the site is built and in the browser. When
 * the table changes, no sentence can stay behind and be wrong (rule WORDS-1).
 *
 * Inputs: the schools, each with its name and its 18 levels from 0 to 3, in the order of src/desks/things.js.
 *
 * Outputs: sentences.
 *
 * Run: imported by src/desks/desks.astro and src/desks/desks.js
 */
import { LEVELS, THINGS } from './things.js';

const MOST = LEVELS.length - 1;
/** Up to so many schools are named. More are counted. */
const FEW = 5;

/** One, two and three. */
export const listed = (words) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** What one school looks at, in numbers. */
export function deskSays({ name, levels }) {
  const [looks, very, important] = [
    levels.filter((level) => level > 0),
    levels.filter((level) => level === MOST),
    levels.filter((level) => level === MOST - 1),
  ].map(({ length }) => length);
  const start = `${name} looks at ${looks} of the ${THINGS.length} things`;
  if (very > 0) return `${start} and calls ${very} of them very important.`;
  return `${start} and calls ${important === looks ? 'all' : important} of them important.`;
}

/** The same desk in words, for whoever cannot see it: every level with its things, the highest first. */
export const deskInWords = ({ levels }) =>
  [...LEVELS.keys()]
    .reverse()
    .map((level) => ({
      level,
      names: THINGS.filter((_, i) => levels[i] === level).map(({ full }) => full.toLowerCase()),
    }))
    .filter(({ names }) => names.length > 0)
    .map(({ level, names }) => `${LEVELS[level][0].toUpperCase()}${LEVELS[level].slice(1)}: ${listed(names)}.`)
    .join(' ');

/** What all schools think of one thing. */
export function thingSays(thing, schools) {
  const parts = [...LEVELS.keys()].reverse().flatMap((level) => {
    const names = schools.filter(({ levels }) => levels[thing] === level).map(({ name }) => name);
    if (names.length === 0) return [];
    if (names.length === schools.length) return [`${LEVELS[level]} at all ${schools.length}`];
    return [`${LEVELS[level]} at ${names.length <= FEW ? listed(names) : `${names.length} schools`}`];
  });
  return `${THINGS[thing].full}: ${parts.join('; ')}.`;
}

/** How much two desks have in common. */
export function together([one, other]) {
  if (one.name === other.name) return `Both desks are set like that of ${one.name}.`;
  const same = one.levels.filter((level, i) => level === other.levels[i]).length;
  return `${one.name} and ${other.name} have set ${same} of the ${THINGS.length} faders alike.`;
}

/** What all schools agree on. The page is built around these three facts, so it is not built when one of them is gone. */
export function agreed(schools) {
  const things = (test) =>
    THINGS.filter((_, i) => schools.every(({ levels }) => test(levels[i]))).map(({ full }) => full.toLowerCase());
  const [high, none] = [things((level) => level >= MOST - 1), things((level) => level === 0)];
  if (high.length === 0) throw new Error('There is nothing left that all schools call important or very important');
  if (none.length === 0) throw new Error('There is nothing left that no school considers');
  const settings = new Set(schools.map(({ levels }) => levels.join('')));
  if (settings.size !== schools.length) throw new Error('Two schools have set their faders alike');
  return `All ${schools.length} call ${listed(high)} important or very important, and none considers ${listed(none)}. In between, no two desks are alike.`;
}
