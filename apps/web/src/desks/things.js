/**
 * The 18 things a university may look at when it chooses its first-year students, and where each has its fader on a desk.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:35 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:35 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the form asks all 18 schools the same question, C7, in words for experts. Here each of its 18 things has a
 * short name for its fader, a longer one for sentences, and the words of the form. All desks have the same order, so a
 * place always means the same.
 *
 * Inputs: none. The ids are the names of the columns in data/what-counts.csv.
 *
 * Outputs: the four levels, the things in their three groups, and the place and height of each fader as shares of a desk.
 *
 * Run: imported by src/league.js, and by the other files of src/desks/ in the browser and when the site is built
 */

/** The four answers of the form, from the lowest stop of a fader to the highest. */
export const LEVELS = ['not considered', 'considered', 'important', 'very important'];

/** Three groups. They and the short names are ours, the last name is that of the form. */
export const GROUPS = [
  {
    name: 'At school',
    things: [
      ['courses', 'Hard courses', 'Hard courses', 'rigor of secondary school record'],
      ['class_rank', 'Class rank', 'Class rank', 'class rank'],
      ['grades', 'Grades', 'Grades', 'academic GPA'],
      ['test_scores', 'Test scores', 'Test scores', 'standardized test scores'],
    ],
  },
  {
    name: 'The person',
    things: [
      ['essay', 'Essay', 'The essay', 'application essay'],
      ['recommendations', 'Letters', 'Letters of recommendation', 'recommendations'],
      ['interview', 'Interview', 'An interview', 'interview'],
      ['activities', 'Activities', 'Activities outside class', 'extracurricular activities'],
      ['talent', 'Talent', 'Talent', 'talent and ability'],
      ['character', 'Character', 'Character', 'character and personal qualities'],
      ['volunteering', 'Volunteering', 'Volunteer work', 'volunteer work'],
      ['work', 'A job', 'Work experience', 'work experience'],
      ['interest', 'Shown interest', 'Interest shown in the school', 'level of applicant’s interest'],
    ],
  },
  {
    name: 'Family and home',
    things: [
      ['first_generation', 'First in family', 'Being the first in the family to go to college', 'first generation'],
      ['alumni_family', 'Alumni family', 'Family who went there', 'alumni relation'],
      ['residence', 'Where you live', 'The place where a student lives', 'geographical residence'],
      ['state_residency', 'Same state', 'Living in the same state', 'state residency'],
      ['religion', 'Religion', 'Religion', 'religious affiliation or commitment'],
    ],
  },
].map(({ name, things }) => ({
  name,
  things: things.map(([id, label, full, form]) => ({ id, label, full, form })),
}));

export const THINGS = GROUPS.flatMap(({ things }) => things);

/** Between two groups there is so much room, in faders. */
const GAP = 0.8;
/** How many faders wide a desk is, with the room between its groups. */
export const ROOM = THINGS.length + GAP * (GROUPS.length - 1);

/** So many faders lie to the left of each fader. */
export const LEFT = GROUPS.flatMap(({ things }, group) => things.map(() => group * GAP)).map((gaps, i) => gaps + i);

const percent = (share) => `${Number((100 * share).toFixed(3))}%`;
/** Where something begins that has so many faders to its left. */
export const across = (faders) => percent(faders / ROOM);
/** The fill of a fader begins at the bottom and ends at its stop. */
export const fill = (level) => ({
  y: percent(1 - level / (LEVELS.length - 1)),
  height: percent(level / (LEVELS.length - 1)),
});
