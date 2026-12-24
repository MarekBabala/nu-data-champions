/**
 * Every sentence the page says about a result.
 *
 * - Version: 3.0.0 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:07 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 11:38 CST by Marek Babala (says why nobody wins, and what a far tipping point really means)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: one place for the wording. The page is written once while the site is built and again in the
 * browser after every move, and both must say the same.
 *
 * Inputs: the match (schools and measures), a mix of ten faders, and the referee's answers.
 *
 * Outputs: plain sentences. No numbers are worked out here, only printed.
 *
 * Run: called by src/pages/index.astro and src/main.js
 */

/**
 * Example sets of wishes. Not advice: they were picked to show how much depends on you. An example holds only the
 * wishes that its name speaks of. Any other one could decide a match, and the name would not say so.
 */
export const PRESETS = [
  { name: 'Money matters', mix: [0, 0, 0, 0, 0, 0, 11, 8, 0, 0] },
  { name: 'Know my teachers', mix: [0, -6, 0, 0, 0, 0, 0, 0, 11, 0] },
  { name: 'Big and sunny', mix: [0, 9, 0, 7, 0, 0, 0, 0, 0, 0] },
  { name: 'All at zero', mix: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
];

/** A fader position as people say it: +8, -3, 0. */
export const position = (fader) => (fader > 0 ? `+${fader}` : `${fader}`.replace('-', '−'));

const points = (count) => `${count} ${count === 1 ? 'point' : 'points'}`;

/** What a number counts, without the % or $ that stands at the number already. */
export const counted = ({ unit }) => unit.replace(/^[%$] /, '');

/** A move of one fader that is this short, or shorter, makes the match a close call. */
const CLOSE = 5;

/** What a fader position means for its measure. */
export function wish(measure, fader) {
  if (fader === 0) return 'don’t care';
  if (measure.better === 'less') return 'less is better';
  if (measure.better === 'more') return 'more is better';
  return fader > 0 ? 'more is better' : 'less is better';
}

/** Who takes a measure. `gain` is positive for the first school and negative for the second. */
export function taken(match, measure, fader, gain) {
  if (fader === 0) return 'not in play';
  if (measure.silent) return 'no signal';
  if (gain === 0) return 'even';
  return `${match.schools[gain > 0 ? 0 : 1]} +${Math.abs(gain)}`;
}

/** What a screen reader says while a fader moves. */
export function spoken(match, measure, fader, gain) {
  if (fader === 0) return '0, don’t care';
  const nobody = measure.silent ? 'Nobody takes points, because a number is missing' : 'Nobody takes points';
  const who = gain === 0 ? nobody : `${match.schools[gain > 0 ? 0 : 1]} takes ${points(Math.abs(gain))}`;
  return `${position(fader)}, ${wish(measure, fader)}. ${who}`;
}

/** The name of the page, as it stands on the tab of the browser. */
export const title = ({ schools }) => `${schools.join(' meets ')} · Big Ten Data Viz 2027`;

/** Which side a number of points speaks for: a word for the style sheet. */
export const side = (gain) => (gain > 0 ? 'first' : gain < 0 ? 'second' : 'none');

/** What is said about an example besides its name: who wins it. */
export const winner = (match, score) => {
  if (score[0] === score[1]) return '';
  return `, ${match.schools[score[0] > score[1] ? 0 : 1]} wins`;
};

/** Where a number comes from: the words of the link, and what stands behind it. */
export const sourceName = (school, { source, file }) => `${school}, ${source}${file && ` (${file} file)`}`;
export const sourceMore = ({ asOf, where, note }) => `, ${asOf} (${where})${note && `. ${note}`}`;

/** Where the points of one side come from, the most first: "Borrowing 8 + Finishing 3 + Small classes 2". */
export function sum(match, gains, side) {
  const won = gains
    .map((gain, band) => ({ label: match.measures[band].label, gain: side === 0 ? gain : -gain }))
    .filter(({ gain }) => gain > 0)
    .sort((a, b) => b.gain - a.gain);
  const named = won.length > 4 ? 3 : 4;
  const parts = won.slice(0, named).map(({ label, gain }) => `${label} ${gain}`);
  const others = won.slice(named);
  const rest = others.reduce((total, { gain }) => total + gain, 0);
  if (others.length > 0) parts.push(`${rest} from ${others.length} more`);
  return parts.join(' + ') || 'no points';
}

export function verdict(match, score, mix) {
  const [a, b] = score;
  if (mix.every((fader) => fader === 0)) return 'Nobody wins yet. Push a fader to say what matters to you.';
  if (a === 0 && b === 0) return 'Nobody takes a point: where you want something, the numbers are equal or missing.';
  if (a === b) return `A draw, ${a} to ${b}: with these wishes both take the same points.`;
  const [winner, more, less] = a > b ? [match.schools[0], a, b] : [match.schools[1], b, a];
  return `${winner} wins, ${more} to ${less}.`;
}

/**
 * How firm the result is, told by the smallest move of a single fader that makes the other school win. It says no more
 * than that: a firm result may still become a draw, and two faders together can do more than one.
 */
export function tippingPoint(match, mix, tip, score) {
  if (score[0] === score[1]) return '';
  const other = match.schools[score[0] > score[1] ? 1 : 0];
  if (!tip) return `A firm result: no single fader can make ${other} win.`;
  const from = mix[tip.band];
  const steps = Math.abs(tip.fader - from);
  const move = `${match.measures[tip.band].label} from ${position(from)} to ${position(tip.fader)}`;
  if (steps <= CLOSE) return `A close call: move ${move}, and ${other} wins.`;
  return `${other} needs ${steps} steps on one fader to win: ${move}.`;
}

/** What a school can be proud of when it has more, or for the last two less, than the other one. */
const PRIDE = {
  'getting-in': 'the larger share of applicants it admits',
  'campus-size': 'its larger number of undergraduates',
  'city-size': 'the larger number of people in its metro area',
  'winter-sun': 'its sunnier winters, in kWh per m² a day',
  'from-afar': 'the larger share of US first-years from another state',
  'on-campus': 'the larger share of undergraduates who live on campus',
  'small-classes': 'the larger share of classes with under 20 students',
  finishing: 'the larger share of students who graduate within six years',
  price: 'its lower price for a year (out of state, before aid)',
  borrowing: 'the smaller share of graduates who took out loans',
};

/**
 * Something true to be proud of, for the side that has fewer points: its clearest lead in a measure where only one
 * direction makes sense. A school that has none against this other one leads in something else.
 */
export function proud(match, score) {
  if (score[0] === score[1]) return '';
  const school = score[0] < score[1] ? 0 : 1;
  const other = 1 - school;
  const leads = match.measures
    .filter(({ silent }) => !silent)
    .map((measure) => {
      const ratio = measure.values[school] / measure.values[other];
      return { measure, lead: measure.better === 'less' ? 1 / ratio : ratio };
    })
    .filter(({ lead }) => lead > 1)
    .sort((x, y) => (x.measure.better === 'either') - (y.measure.better === 'either') || y.lead - x.lead);
  if (leads.length === 0) return '';
  const [{ id, printed }] = leads.map(({ measure }) => measure);
  return `${match.schools[school]} can be proud of ${PRIDE[id]}: ${printed[school]} against ${printed[other]}.`;
}

/** What came out of many matches with random faders. */
export function crowd(match, wins, count, seconds) {
  const [first, second] = wins.map((n) => Math.round((100 * n) / count));
  const draws = 100 - first - second;
  return (
    `Your computer just set all ten faders at random ${count.toLocaleString('en-US')} times, in ${seconds} seconds. ` +
    `Of every 100 matches, ${match.schools[0]} won ${first} and ${match.schools[1]} won ${second}.` +
    (draws > 0 ? ` The other ${draws === 1 ? 'one was a draw' : `${draws} were draws`}.` : '') +
    ' Random faders are not real people, so this is no poll.'
  );
}
