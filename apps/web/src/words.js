/**
 * Every sentence the page says about a result.
 *
 * - Version: 4.1.0 (7 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:07 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 03:54 CST by Marek Babala (the words of the knockout, and a tie is called a tie)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: one place for the wording. The page is written once while the site is built and again in the
 * browser after every move, and both must say the same.
 *
 * Inputs: the match (schools and measures) or the whole league, a mix of ten faders, and the referee's answers.
 *
 * Outputs: plain sentences. Who wins, and by how much, is never worked out here.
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

/** Wishes with which no school beats all the others. So here the draw of the knockout has a say. */
export const CLOSE_RACE = [0, 0, 6, 5, 0, 0, 8, 0, 0, 7];

/** A fader position as people say it: +8, -3, 0. */
export const position = (fader) => (fader > 0 ? `+${fader}` : `${fader}`.replace('-', '−'));

const points = (count) => `${count} ${count === 1 ? 'point' : 'points'}`;

/** What a number counts, without the % or $ that stands at the number already. */
export const counted = ({ unit }) => unit.replace(/^[%$] /, '');

/** What a fader position means for its measure. */
export function wish(measure, fader) {
  if (fader === 0) return 'don’t care';
  if (measure.better === 'less') return 'less is better';
  if (measure.better === 'more') return 'more is better';
  return fader > 0 ? 'more is better' : 'less is better';
}

/** Who takes the points of a fader. `gain` is positive for the first school and negative for the second. */
export function taker(match, measure, fader, gain) {
  if (fader === 0) return 'not in play';
  if (measure.silent) return 'no signal';
  if (gain === 0) return 'even';
  return match.schools[gain > 0 ? 0 : 1];
}

/** The same with the points, for the table. Below a fader its own number says how many they are. */
export function taken(match, measure, fader, gain) {
  const who = taker(match, measure, fader, gain);
  return gain === 0 ? who : `${who} +${Math.abs(gain)}`;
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

/** Where a school is, for everybody who does not see the globe. */
export const home = ({ town, state }) => `${town}, ${state}`;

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

/** What stands behind the points of one side: where they come from, the most first. "13" is followed by "points:
 * Borrowing 8 + Finishing 3 + Small classes 2". */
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
  const all = won.reduce((total, { gain }) => total + gain, 0);
  return `${all === 1 ? 'point' : 'points'}${parts.length > 0 ? `: ${parts.join(' + ')}` : ''}`;
}

export function verdict(match, score, mix) {
  const [a, b] = score;
  if (mix.every((fader) => fader === 0)) return 'Nobody wins yet: every fader is at 0. Move one.';
  if (a === 0 && b === 0) return 'Nobody takes a point: on what you asked for, the numbers are equal or missing.';
  if (a === b) return `A tie, ${points(a)} each.`;
  const [winner, more, less] = a > b ? [match.schools[0], a, b] : [match.schools[1], b, a];
  return `${winner} wins, ${points(more)} to ${less}.`;
}

/**
 * How firm the result is, told by the smallest move of a single fader that makes the other school win. It says no more
 * than that: a firm result may still become a tie, and two faders together can do more than one. So it never says that
 * there is no other way.
 */
export function tippingPoint(match, mix, tip, score) {
  if (score[0] === score[1]) return '';
  const other = match.schools[score[0] > score[1] ? 1 : 0];
  if (!tip) return `No single fader can make ${other} win.`;
  const [from, to] = [mix[tip.band], tip.fader].map(position);
  return `Move the ${match.measures[tip.band].label} fader from ${from} to ${to} and ${other} wins.`;
}

/** What a school has when it has more, or for the last two less, than the other one. Most of these numbers are shares, and
 * no sentence may sound as if they were heads. */
const PRIDE = {
  'getting-in': (school, a, b) => `${school} admits a larger share of its applicants: ${a} against ${b}.`,
  'campus-size': (school, a, b) => `${school} has more undergraduates: ${a} against ${b}.`,
  'city-size': (school, a, b) => `${school} is in the larger metro area: ${a} people against ${b}.`,
  'winter-sun': (school, a, b) => `${school} gets more winter sun: ${a} kWh per m² a day against ${b}.`,
  'from-afar': (school, a, b) =>
    `${school} draws a larger share of its US first-years from other states: ${a} against ${b}.`,
  'on-campus': (school, a, b) => `At ${school} a larger share of undergraduates live on campus: ${a} against ${b}.`,
  'small-classes': (school, a, b) =>
    `${school} has a larger share of classes with under 20 students: ${a} against ${b}.`,
  finishing: (school, a, b) =>
    `At ${school} a larger share of first-years graduate within six years: ${a} against ${b}.`,
  price: (school, a, b) => `${school} costs out-of-state students less: ${a} a year before aid against ${b}.`,
  borrowing: (school, a, b) => `A smaller share of ${school} graduates took out loans: ${a} against ${b}.`,
};

/** A lead of less than 3 in 100 is no reason to be proud. */
const CLEAR = 1.03;

/**
 * Something true to be proud of, for the side that has fewer points: its clearest lead, if it has one, in a measure where
 * only one direction makes sense. But nobody is praised for the very thing that this visitor does not want.
 */
export function proud(match, gains, score) {
  if (score[0] === score[1]) return '';
  const [school, other] = score[0] < score[1] ? [0, 1] : [1, 0];
  const leads = match.measures.flatMap((measure, band) => {
    const ratio = measure.values[school] / measure.values[other];
    const lead = measure.better === 'less' ? 1 / ratio : ratio;
    const unwanted = school === 0 ? gains[band] < 0 : gains[band] > 0;
    if (measure.silent || unwanted || lead <= 1) return [];
    // A matter of taste comes later, a number that needs a note later still, and a tiny lead comes last.
    const noted = measure.sources.some(({ note }) => note !== '');
    return [{ measure, lead, last: 4 * (lead < CLEAR) + 2 * noted + (measure.better === 'either') }];
  });
  const [best] = leads.sort((a, b) => a.last - b.last || b.lead - a.lead);
  if (!best) return '';
  const { id, starred } = best.measure;
  const printed = best.measure.printed.map((number, i) => number + (starred[i] ? '*' : ''));
  return PRIDE[id](match.schools[school], printed[school], printed[other]);
}

/** How many of every 100 matches each side won. What is left over were ties. */
export const outOf100 = (wins, count) => wins.slice(0, 2).map((n) => Math.round((100 * n) / count));

/** What came out of many matches with random faders. */
export function crowd(match, wins, count, seconds) {
  const [first, second] = outOf100(wins, count);
  const ties = 100 - first - second;
  return (
    `Your computer played ${count.toLocaleString('en-US')} random matches in ${seconds} seconds. ` +
    `Of every 100, ${match.schools[0]} won ${first} and ${match.schools[1]} won ${second}` +
    (ties > 0 ? `, and ${ties} ${ties === 1 ? 'was a tie' : 'were ties'}.` : '.') +
    ' Random faders are not real people, so this is no poll.'
  );
}

const footnotes = (measures, schools) =>
  measures
    .flatMap(({ label, starred, sources }) =>
      schools.flatMap((school, i) =>
        starred[i] ? [`${school}, ${label}: ${sources[i].note.replace(/^\*\s*/, '')}`] : [],
      ),
    )
    .join(' ');

/** What the asterisk behind a number means: the note about it, after the name of its school. Empty without one. */
export const footnote = (match) => footnotes(match.measures, match.schools);

/** The same for the knockout, where all schools play: the notes about the measures that count there, and the schools that
 * they are about. */
export function sheetNote({ schools, measures }, mix) {
  const counting = measures.filter((_, band) => mix[band] !== 0);
  return {
    about: schools.map((_, school) => counting.some(({ starred }) => starred[school])),
    note: footnotes(
      counting,
      schools.map(({ name }) => name),
    ),
  };
}

/** The rounds of the knockout, and how many games each of them has. */
export const ROUNDS = [
  { name: 'First games', games: 2 },
  { name: 'Round of 16', games: 8 },
  { name: 'Quarter-finals', games: 4 },
  { name: 'Semi-finals', games: 2 },
  { name: 'Final', games: 1 },
];

/** The names of the schools where there is no room for the whole word: on the sheet, on a small phone. */
export const SHORT = {
  Illinois: 'ILL',
  Indiana: 'IND',
  Iowa: 'IOWA',
  Maryland: 'MD',
  Michigan: 'MICH',
  'Michigan State': 'MSU',
  Minnesota: 'MINN',
  Nebraska: 'NEB',
  Northwestern: 'NU',
  'Ohio State': 'OSU',
  Oregon: 'ORE',
  'Penn State': 'PSU',
  Purdue: 'PUR',
  Rutgers: 'RUT',
  UCLA: 'UCLA',
  USC: 'USC',
  Washington: 'WASH',
  Wisconsin: 'WIS',
};

/** The faders that count, the strongest first: "Price +8, Finishing +7". The faders are out of sight at the knockout. */
export function wishes(measures, mix) {
  const set = measures.map(({ label }, band) => ({ label, fader: mix[band] })).filter(({ fader }) => fader !== 0);
  if (set.length === 0) return 'every fader is at 0';
  return set
    .sort((a, b) => Math.abs(b.fader) - Math.abs(a.fader))
    .map(({ label, fader }) => `${label} ${position(fader)}`)
    .join(', ');
}

/** One game of the knockout as it stands on the sheet: who goes on, the points with its own first, and the other school. */
export function goesOn(schools, { pair, winner, score }) {
  const upper = winner === pair[0];
  return {
    winner: schools[winner].name,
    score: (upper ? score : score.toReversed()).join('–'),
    other: schools[pair[upper ? 1 : 0]].name,
  };
}

/** Who wins the title, and how the final went. */
export function champion(schools, { champion: school, games }) {
  if (school === null) return ['Nobody wins yet: every fader is at 0.', 'Move one, or try a close race.'];
  const last = games.at(-1);
  const { winner, other } = goesOn(schools, last);
  const [most, least] = last.score.toSorted((a, b) => b - a);
  const tied = `The final against ${other} is tied, ${points(most)} each`;
  const final = {
    points: `It beats ${other} in the final, ${points(most)} to ${least}.`,
    record: `${tied}, and ${winner} has the better record against all others.`,
    lot: `${tied}, and their records are the same too. So the luck of the draw decides.`,
  };
  return [`${winner} wins the title.`, final[last.reason]];
}

/** How many draws there are. The key "Randomize" picks one of them. */
export const DRAWS = 10_000;

/** What the draw has to do with it. `titles` says how many of all draws each school wins. */
export function luck(schools, titles, wins) {
  const total = DRAWS.toLocaleString('en-US');
  const winners = titles.filter((won) => won > 0).length;
  if (winners !== 1) return `Here the draw has a say. The share of all ${total} draws that each school wins:`;
  const best = titles.findIndex((won) => won > 0);
  const why = wins[best] === 17 ? ' It beats each of the other 17 schools.' : '';
  return `Here the draw changes nothing: ${schools[best].name} wins all ${total} draws.${why} Only other wishes can change that.`;
}

/** The schools with the most titles, and all others in one line, out of 100. */
export function shares(schools, titles) {
  const share = (won) => {
    const part = (100 * won) / DRAWS;
    return part >= 1 ? `${Math.round(part)}%` : 'under 1%';
  };
  const won = titles
    .map((count, i) => ({ name: schools[i].name, count }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
  if (won.length < 2) return [];
  const named = won.length > 5 ? 4 : 5;
  const rest = won.slice(named);
  const lines = won.slice(0, named);
  if (rest.length > 0)
    lines.push({ name: `${rest.length} others`, count: rest.reduce((sum, { count }) => sum + count, 0) });
  return lines.map(({ name, count }) => ({ name, part: count / DRAWS, says: share(count) }));
}
