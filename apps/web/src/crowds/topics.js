/**
 * What the map can show: the applications of one year, or the students of one year and who of them finished.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:44 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:44 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: both are crowds of people in three steps, so they share the map, the drawing and the way down among them. What
 * differs is only what they are called and which numbers stand where, and that is all in this file.
 *
 * Inputs: one school or all of them together, as src/league.js reads them. Whatever the topic is, `applied` are all
 * people of a crowd, `selected` those for whom the first thing came true, and `came` those of them who are looked at last.
 * For the students these are: who began, who finished, and who finished with a Pell grant. `parted` is how many of those
 * who began had such a grant.
 *
 * Outputs: titles, labels, numbers and sentences.
 *
 * Run: imported by src/crowds/crowds.astro when the site is built, and by src/crowds/crowds.js in the browser
 */
import { ACTS, headline, inOneLine, ofHundred, told, written } from './words.js';

/** Of 100 students with a Pell grant, and of 100 without one, so many finished. */
export const rates = ({ applied, selected, came, parted }) => [
  ofHundred(came, parted),
  ofHundred(selected - came, applied - parted),
];

/** What had become of the students of fall 2019, for one school or, without a name, for all of them. */
function finished(school, act) {
  const { name, applied, selected, came, parted } = school;
  const [all, some] = [applied, selected].map(written);
  const [began, there] = name ? [` at ${name}`, `at ${name}`] : [' at the 18 universities', 'where they had begun'];
  if (act === 0) return `${all} students began their first year${began} in fall 2019.`;
  if (act === 1)
    return `${some} of these ${all} students had finished ${there} by the end of August 2025. The other ${written(applied - selected)} had not.`;
  const [grant, without] = rates(school);
  return `${name ? `At ${name}` : 'Together'}, ${grant} of every 100 students with a Pell grant finished (${written(came)} of ${written(parted)}), and ${without} of every 100 without one (${written(selected - came)} of ${written(applied - parted)}).`;
}

export const TOPICS = {
  applications: {
    title: 'Who says no to whom?',
    labels: ACTS.map(({ label }) => label),
    /** The number in the key, for one school or for all. */
    count: (school, act) => written(school[ACTS[act].id]),
    /** The number under the name of a school on the map, and what it means. */
    sign: (school, act) => written(school[ACTS[act].id]),
    under: ACTS.map(({ label }) => label.toLowerCase()),
    /** What the slices of the last moment are, where the key does not say it yet. */
    slices: '',
    watch: 'Watch them decide',
    headline,
    told,
    inOneLine,
  },
  finishing: {
    title: 'Who reaches the finish line?',
    labels: ['Began in fall 2019', 'Finished by 2025', 'With a Pell grant'],
    count: (school, act) =>
      [written(school.applied), `${ofHundred(school.selected, school.applied)} of 100`, `${rates(school)[0]} of 100`][
        act
      ],
    sign: (school, act) =>
      [
        written(school.applied),
        `${ofHundred(school.selected, school.applied)} of 100`,
        `Pell ${rates(school)[0]}, others ${rates(school)[1]}`,
      ][act],
    under: ['began', 'finished of 100', 'finished of 100'],
    slices: 'Dark slice: with a Pell grant. Pale: without. Gray rim: not finished.',
    watch: 'Watch them finish',
    headline: (all) => [
      `Of every 100 students who began at the 18 Big Ten universities in fall 2019, ${ofHundred(all.selected, all.applied)} had finished there six years later.`,
      `With a Pell grant, federal money for students with financial need, it was ${rates(all)[0]}. Without one, ${rates(all)[1]}.`,
      '',
    ],
    told: finished,
    inOneLine: (school) =>
      `${school.name}, ${school.town}: ${written(school.applied)} began, ${written(school.selected)} finished. Of 100 with a Pell grant ${rates(school)[0]} finished, of 100 without one ${rates(school)[1]}.`,
  },
};
