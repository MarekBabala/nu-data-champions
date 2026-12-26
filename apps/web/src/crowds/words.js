/**
 * The words of the crowds: what the universities decided, and what the students decided then.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:18 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (the words for the graph of both yeses)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the same sentences stand on the page before any script runs and change afterwards, so they are made in one
 * place.
 *
 * Inputs: three counts of one school or of all 18: applied, selected, came.
 *
 * Outputs: sentences and numbers as visitors read them.
 *
 * Run: imported by src/crowds/crowds.astro and src/crowds/crowds.js
 */

/** The three moments of the story, in the words that Marek chose for them. */
export const ACTS = [
  { id: 'applied', label: 'Applied' },
  { id: 'selected', label: 'Selected' },
  { id: 'came', label: 'Decided to attend' },
];

export const written = (number) => number.toLocaleString('en-US');

/** So many of every hundred. */
export const ofHundred = (part, whole) => Math.round((100 * part) / whole);

/** What has happened up to this moment, for one school or, without a name, for all of them. The forms count a yes. What is
 * not a yes can be many things, a waiting list for example. So the sentences count the yes too, and only name the rest. */
export function told({ name, applied, selected, came }, act) {
  const [all, some, few] = [applied, selected, came].map(written);
  if (act === 0)
    return name
      ? `${all} first-year students applied to ${name} for fall 2025.`
      : `${all} first-year applications went to the 18 universities for fall 2025.`;
  if (act === 1) {
    const rest = `The other ${written(applied - selected)} were not selected.`;
    return `${name ?? 'The universities'} said yes to ${some} of ${all} applications. ${rest}`;
  }
  const rest = written(selected - came);
  return name
    ? `${few} of the ${some} students that ${name} selected decided to attend. The other ${rest} did not enroll.`
    : `The students said yes to ${few} of ${some} offers. The other ${rest} were not taken up.`;
}

/** The whole story in one line, for a crowd that somebody hears instead of seeing it. */
export const inOneLine = ({ name, town, applied, selected, came }) =>
  `${name}, ${town}: ${written(applied)} applied, ${written(selected)} selected, ${written(came)} decided to attend.`;

/** What stands above the map. The last sentence is there because nobody can take two offers, so this share is never high. */
export const headline = ({ applied, selected, came }) => [
  `Together, the 18 Big Ten universities said yes to ${ofHundred(selected, applied)} of every 100 first-year applications for fall 2025.`,
  `Then the students said yes to ${ofHundred(came, selected)} of every 100 offers.`,
  'Nobody can take two.',
];

/** The two decisions of one school as shares, and what they come to together. */
export const bothYes = ({ name, applied, selected, came }) =>
  `${name} said yes to ${ofHundred(selected, applied)} of every 100 applications, and ${ofHundred(came, selected)} of every 100 students it selected said yes back. So ${ofHundred(came, applied)} of every 100 applications ended with a new student.`;

const FEW = 4;
/** What stands out when the two decisions are seen together. If new numbers make it untrue, the build stops. */
export function together(schools) {
  const sorted = (share) => [...schools].sort((one, other) => share(one) - share(other)).map(({ name }) => name);
  const rare = sorted(({ applied, selected }) => selected / applied).slice(0, FEW);
  const loved = sorted(({ selected, came }) => came / selected).slice(-FEW);
  if (rare.some((name) => !loved.includes(name)))
    throw new Error(`The ${FEW} schools that say yes least often are no longer those whose students say it most often`);
  const most = schools.reduce((one, other) => (other.came / other.applied > one.came / one.applied ? other : one));
  return `The four that say yes least often are ${rare.slice(0, -1).join(', ')} and ${rare.at(-1)}. They are also the four whose students most often say yes back. At ${most.name} the most applications end with a new student: ${ofHundred(most.came, most.applied)} of every 100. The forms do not say why.`;
}

/** Even the school that heard yes most often did not hear it from everybody. */
export function hardest(schools) {
  const share = ({ came, selected }) => came / selected;
  const best = schools.reduce((one, other) => (share(other) > share(one) ? other : one));
  return `${best.name} heard yes most often: from ${ofHundred(best.came, best.selected)} of every 100 students it had selected.`;
}
