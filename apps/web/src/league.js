/**
 * All 18 schools with their ten measures, their counts for the crowds and their desks, read from the tables.
 *
 * - Version: 1.4.0 (4 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 10:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (reads what counts, and who finished)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: turns the tables in data/ into the numbers the referee compares and the words visitors read, once,
 * while the site is built. The result travels with the page, so any two schools can meet without asking a server
 * (rule WEB-1). What is printed is what is compared (rule SRC-4).
 *
 * Inputs: data/ten-measures.csv and data/schools.csv for the match, data/admissions.csv, data/finishing.csv and
 * data/school-colors.csv for the crowds, and data/what-counts.csv for the desks.
 *
 * Outputs: `readLeague()`: the schools with their towns, and the ten measures, each with 18 values, how they are
 * printed, and where they come from. A number that nobody published is `null`, and "no signal" in print. One that is
 * not counted like the others is marked as `starred`. And `readCrowds()`: for each school how many applied, were admitted
 * and enrolled, where that is written, and its two colors. `readFinishing()` gives the same three names to the students who
 * began, who finished, and who finished with a Pell grant. `readDesks()`: how much each of 18 things counts for each school.
 *
 * Run: called by src/pages/index.astro. Never in the browser, which has no files to read.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEVELS, THINGS } from './desks/things.js';

const TABLE = 'ten-measures.csv';
const SCHOOLS = 18;
const MEASURES = 10;

/** A number of the table as visitors read it. The table holds it rounded already; its unit says what stands around it. */
function print(text, unit) {
  if (text === '') return 'no signal';
  const digits = text.split('.')[1]?.length ?? 0;
  const number = Number(text).toLocaleString('en-US', { minimumFractionDigits: digits });
  if (unit.startsWith('$')) return `$${number}`;
  return unit.startsWith('%') ? `${number}%` : number;
}

/** In the sentences of the table long numbers are written 52_676, because a comma would start a new cell. And its
 * apostrophes are straight, while those of the page are curly. */
export const readable = (text) => text.replace(/(?<=\d)_(?=\d{3}(?!\d))/g, ',').replaceAll("'", '’');

/** Reads a table from data/. Its cells hold no commas, and a line that does stops the build. */
function readTable(file) {
  const text = readFileSync(resolve(process.cwd(), '../../data', file), 'utf8');
  const [head, ...lines] = text.trim().split('\n');
  const names = head.split(',');
  return lines.map((line) => {
    const cells = line.split(',');
    if (cells.length !== names.length) throw new Error(`${file}: wrong number of commas in "${line}"`);
    return Object.fromEntries(names.map((name, i) => [name, cells[i].trim()]));
  });
}

/**
 * Turns the text of one cell into a number. An empty cell is not a zero: it is a number nobody gave us, and it stays
 * unknown (rule SRC-3). Anything else that is no number stops the build.
 */
export function readNumber(text, what) {
  if (text === '') return null;
  const value = text.trim() === '' ? Number.NaN : Number(text);
  if (!Number.isFinite(value)) throw new Error(`${what} should be a number, not "${text}"`);
  return value;
}

/** Where a number comes from, in words that the page can print. */
const trace = ({ as_of: asOf, source, where, url, note }) => ({
  asOf,
  source,
  url,
  // Some addresses are not a page but a file. Nobody should be surprised by a download.
  file: /\.(csv|pdf|zip)$/.exec(url)?.[1] ?? '',
  where: readable(where),
  note: readable(note),
});
/** A note that begins with an asterisk says that this number is not counted like the others. */
const isStarred = ({ note }) => note.startsWith('*');

/** The two colors of a school. A name that no other table knows, or that stands twice, stops the build here and is named. */
export function colorsOf(name, colors, rows, file) {
  if (rows.filter(({ school }) => school === name).length > 1) throw new Error(`${file}: ${name} is there twice`);
  const color = colors.find(({ school }) => school === name);
  if (!color) throw new Error(`school-colors.csv: no colors for ${name}, which is in ${file}`);
  return { main: color.primary, second: color.secondary };
}

/** The three counts of each school for the crowds, its two colors, and where the counts come from. */
export function readCrowds() {
  const [counts, colors] = [readTable('admissions.csv'), readTable('school-colors.csv')];
  if (counts.length !== SCHOOLS) throw new Error(`admissions.csv: expected ${SCHOOLS} schools, found ${counts.length}`);
  return counts.map((row) => {
    const { main, second } = colorsOf(row.school, colors, counts, 'admissions.csv');
    const [applied, selected, came] = ['applied', 'admitted', 'enrolled'].map((name) =>
      readNumber(row[name], `admissions.csv: ${name} of ${row.school}`),
    );
    // A crowd cannot be drawn with a number that is missing, and it cannot select more than there are.
    if (!(came > 0 && selected >= came && applied >= selected))
      throw new Error(`admissions.csv: the three counts of ${row.school} do not fit together`);
    return { name: row.school, applied, selected, came, main, second, starred: isStarred(row), source: trace(row) };
  });
}

/** The students who began in fall 2019, for the same map: how many began, how many of them finished, how many of those had a
 * Pell grant, and how many of those who began. The names are those of the crowds of applications (src/crowds/topics.js). */
export function readFinishing() {
  const [groups, colors] = [readTable('finishing.csv'), readTable('school-colors.csv')];
  if (groups.length !== SCHOOLS) throw new Error(`finishing.csv: expected ${SCHOOLS} schools, found ${groups.length}`);
  return groups.map((row) => {
    const { main, second } = colorsOf(row.school, colors, groups, 'finishing.csv');
    const read = (name) => readNumber(row[name], `finishing.csv: ${name} of ${row.school}`);
    const all = { pell: 0, loan: 0, neither: 0 };
    for (const group of Object.keys(all)) {
      const [began, finished] = [read(`${group}_began`), read(`${group}_finished`)];
      if (!(finished > 0 && began >= finished))
        throw new Error(`finishing.csv: the numbers of ${row.school} (${group}) do not fit together`);
      all[group] = { began, finished };
    }
    const sum = (what) => Object.values(all).reduce((total, group) => total + group[what], 0);
    return {
      name: row.school,
      applied: sum('began'),
      selected: sum('finished'),
      came: all.pell.finished,
      parted: all.pell.began,
      groups: all,
      main,
      second,
      starred: false,
      source: trace(row),
    };
  });
}

/** How much each of the 18 things counts at each school, from 0 to 3, with the color of the school. */
export function readDesks() {
  const [answers, colors] = [readTable('what-counts.csv'), readTable('school-colors.csv')];
  if (answers.length !== SCHOOLS)
    throw new Error(`what-counts.csv: expected ${SCHOOLS} schools, found ${answers.length}`);
  return answers.map((row) => {
    const levels = THINGS.map(({ id }) => {
      const level = LEVELS.indexOf(row[id]);
      if (level < 0) throw new Error(`what-counts.csv: ${id} of ${row.school} is "${row[id]}"`);
      return level;
    });
    const { main } = colorsOf(row.school, colors, answers, 'what-counts.csv');
    return { name: row.school, levels, main, source: trace(row) };
  });
}

export function readLeague() {
  const schools = readTable('schools.csv').map((row) => {
    const [lat, lon] = ['lat', 'lon'].map((name) => readNumber(row[name], `schools.csv: ${name} of ${row.school}`));
    if (lat === null || lon === null || !row.town || !row.state)
      throw new Error(`schools.csv: where is ${row.school}?`);
    return { name: row.school, town: row.town, state: row.state, lat, lon };
  });
  if (schools.length !== SCHOOLS) throw new Error(`schools.csv: expected ${SCHOOLS} schools, found ${schools.length}`);

  const rows = readTable(TABLE);
  const measures = [...new Set(rows.map((row) => row.band))].map((id) => {
    const line = schools.map(({ name }) => rows.find((row) => row.band === id && row.school === name));
    if (line.includes(undefined)) throw new Error(`${TABLE}: "${id}" needs a line for each of the ${SCHOOLS} schools`);
    const { label, better, unit } = line[0];
    // A typing mistake here would turn "cheaper wins" into "dearer wins", and nobody would see it.
    if (!['more', 'less', 'either'].includes(better)) throw new Error(`${TABLE}: which way is "${better}"?`);
    return {
      id,
      label,
      better,
      unit,
      values: line.map(({ value, school }) => readNumber(value, `${TABLE}: ${id} of ${school}`)),
      printed: line.map(({ value }) => print(value, unit)),
      starred: line.map(isStarred),
      sources: line.map(trace),
    };
  });
  if (measures.length !== MEASURES) {
    throw new Error(`${TABLE}: expected ${MEASURES} measures, found ${measures.length}`);
  }
  return { schools, measures };
}
