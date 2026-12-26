/**
 * All 18 schools with their ten measures and their three counts for the crowds, read from the tables.
 *
 * - Version: 1.3.0 (3 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 10:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 18:21 CST by Marek Babala (reads the counts for the crowds, with their sources)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: turns the tables in data/ into the numbers the referee compares and the words visitors read, once,
 * while the site is built. The result travels with the page, so any two schools can meet without asking a server
 * (rule WEB-1). What is printed is what is compared (rule SRC-4).
 *
 * Inputs: data/ten-measures.csv and data/schools.csv for the match, data/admissions.csv and data/school-colors.csv for the
 * crowds.
 *
 * Outputs: `readLeague()`: the schools with their towns, and the ten measures, each with 18 values, how they are
 * printed, and where they come from. A number that nobody published is `null`, and "no signal" in print. One that is
 * not counted like the others is marked as `starred`. And `readCrowds()`: for each school how many applied, were admitted
 * and enrolled, where that is written, and its two colors.
 *
 * Run: called by src/pages/index.astro. Never in the browser, which has no files to read.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

/** The three counts of each school for the crowds, its two colors, and where the counts come from. */
export function readCrowds() {
  const [counts, colors] = [readTable('admissions.csv'), readTable('school-colors.csv')];
  if (counts.length !== SCHOOLS) throw new Error(`admissions.csv: expected ${SCHOOLS} schools, found ${counts.length}`);
  return counts.map((row) => {
    const color = colors.find(({ school }) => school === row.school);
    if (!color) throw new Error(`school-colors.csv: no colors for ${row.school}`);
    const [applied, selected, came] = ['applied', 'admitted', 'enrolled'].map((name) =>
      readNumber(row[name], `admissions.csv: ${name} of ${row.school}`),
    );
    // A crowd cannot be drawn with a number that is missing, and it cannot select more than there are.
    if (!(came > 0 && selected >= came && applied >= selected))
      throw new Error(`admissions.csv: the three counts of ${row.school} do not fit together`);
    const { primary: main, secondary: second } = color;
    return { name: row.school, applied, selected, came, main, second, starred: isStarred(row), source: trace(row) };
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
