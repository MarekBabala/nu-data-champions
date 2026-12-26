/**
 * Finds a place for each of the 18 crowds beside the map, so that every line ends in sight at its town.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:05 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (finds places for the students too)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: eleven of the 18 towns lie close together in the Midwest, and a crowd is larger than the way from one to the
 * next. So the crowds stand aside, each with a line to its town. No crowd may lie on a town, no line may cross another
 * line, a crowd or a name. Moved by hand, one crowd would push the next. This program tries a few million moves instead.
 *
 * Inputs: data/schools.csv, data/cities.csv, and the size of the crowds: data/admissions.csv for the applications, and
 * data/finishing.csv for the students who began.
 *
 * Outputs: src/crowds/places.json for the applications, and src/crowds/places-finishing.json for the students, who stand
 * as near as possible to the applications of their school. For each school the middle of its crowd and the places of its
 * two names, and the big cities that have room for theirs. The same numbers always give the same places. With --check it
 * writes nothing, and exits with 1 if something in these files lies on something else.
 *
 * Run: bun run place, bun run place finishing for the second file alone, or bun run place --check, in apps/web
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { onMap, PICTURE, ROOM, radius } from '../src/crowds/map.js';

const HERE = import.meta.dir;
/** What the map can show: how many figures each school has, how much room each figure and the words below a name need, and
 * the file for the places. */
const TOPICS = {
  applications: {
    file: 'places.json',
    room: ROOM.application,
    words: 60,
    count: () => table('admissions.csv').map(({ school, applied }) => [school, Number(applied)]),
  },
  finishing: {
    file: 'places-finishing.json',
    room: ROOM.student,
    words: 104,
    count: () =>
      table('finishing.csv').map((row) => [
        row.school,
        ['pell_began', 'loan_began', 'neither_began'].reduce((sum, group) => sum + Number(row[group]), 0),
      ]),
  },
};
const fileOf = (topic) => `${HERE}/../src/crowds/${TOPICS[topic].file}`;

/** The rows of a table in data/. No cell holds a comma. */
function table(name) {
  const [head, ...rows] = readFileSync(`${HERE}/../../../data/${name}`, 'utf8').trim().split('\n');
  const columns = head.split(',');
  return rows.map((row) => Object.fromEntries(row.split(',').map((cell, i) => [columns[i], cell])));
}

/** The corner with the key to the colors. Nothing else may stand there: left, top, right, bottom. */
export const KEY = [0, 545, 360, PICTURE.height];
/** How wide a letter is, how high the words are, and how far they stand from what they name. */
const TOWN = { letter: 5, height: 14, away: 7 };
const SCHOOL = { letter: 7, height: 36, away: 4 };
const CITY = { letter: 5.6, height: 13, away: 5 };
/** The dot of a town. */
const DOT = 3.5;
/** The shortest line that is still seen as one. */
const LEAST = 13;
/** The search keeps a little more air than it must, so that a number may be rounded afterwards. */
const SPARE = 0.3;

/** What stands on the map, and how many dots of air it needs to each of the others. */
const AIR = {
  crowd: { crowd: 9, line: 8, town: 9, townName: 4, name: 4 },
  line: { line: 9, town: 8, townName: 2, name: 4 },
  town: { town: 0, townName: 9, name: 6 }, // A name that stands nearer to another dot would lie.
  townName: { townName: 8, name: 5 },
  name: { name: 6 },
};
/** Everything keeps this far from a big city and its name. */
const CITY_AIR = 4;
/** Farther than it must, a name should stand from the dot of another town, or one has to look twice whose name it is. */
const CLEAR = 18;
const unclear = (one, other, gap) =>
  (one === 'town' && other === 'townName') || (one === 'townName' && other === 'town')
    ? (0.2 * Math.max(0, CLEAR - gap)) / CLEAR
    : 0;
const air = (one, other) => AIR[one]?.[other] ?? AIR[other]?.[one] ?? CITY_AIR;

const within = (value, low, high) => Math.max(low, Math.min(high, value));

/** From a point to a line between two points. */
function fromLine(x, y, [ax, ay, bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const long = dx * dx + dy * dy;
  const at = long === 0 ? 0 : within(((x - ax) * dx + (y - ay) * dy) / long, 0, 1);
  return Math.hypot(x - ax - at * dx, y - ay - at * dy);
}

function cross([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const side = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return (
    side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 &&
    side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0
  );
}

/** Between two lines, or two dots: a dot is a line that ends where it begins. */
function betweenLines(one, other) {
  if (cross(one, other)) return 0;
  return Math.min(
    fromLine(one[0], one[1], other),
    fromLine(one[2], one[3], other),
    fromLine(other[0], other[1], one),
    fromLine(other[2], other[3], one),
  );
}

const fromBox = (x, y, [left, top, right, bottom]) =>
  Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));

function lineToBox(line, box) {
  const [left, top, right, bottom] = box;
  const ends = Math.min(fromBox(line[0], line[1], box), fromBox(line[2], line[3], box));
  if (ends === 0 || (line[0] === line[2] && line[1] === line[3])) return ends;
  return Math.min(
    ends,
    betweenLines(line, [left, top, right, top]),
    betweenLines(line, [right, top, right, bottom]),
    betweenLines(line, [right, bottom, left, bottom]),
    betweenLines(line, [left, bottom, left, top]),
  );
}

const betweenBoxes = (one, other) =>
  Math.hypot(Math.max(one[0] - other[2], 0, other[0] - one[2]), Math.max(one[1] - other[3], 0, other[1] - one[3]));

/** How far apart two things are. A thing is a line with a thickness, or a box with words. */
export function apart(one, other) {
  if (one.box && other.box) return betweenBoxes(one.box, other.box);
  if (one.box) return lineToBox(other.line, one.box) - other.thick;
  if (other.box) return lineToBox(one.line, other.box) - one.thick;
  return betweenLines(one.line, other.line) - one.thick - other.thick;
}

/** The eight places for a name beside a dot: how far to the right, how far down, and how much harder it is to see there
 * which dot it belongs to. */
const BESIDE = [
  [1, 0, 0],
  [-1, 0, 0.1],
  [0, -1, 0.4],
  [0, 1, 0.4],
  [0.8, -1, 0.7],
  [0.8, 1, 0.7],
  [-0.8, -1, 0.8],
  [-0.8, 1, 0.8],
];

function boxBeside(x, y, words, { letter, height, away }, [right, down]) {
  const width = words.length * letter;
  const [middle, line] = [x + right * (width / 2 + away), y + down * (height / 2 + away * 0.8)];
  return [middle - width / 2, line - height / 2, middle + width / 2, line + height / 2];
}

/** A thing with the smallest box around it. Most things are far apart, and two boxes tell that quickly. */
function thing(kind, line, thick, box) {
  const around = box ?? [
    Math.min(line[0], line[2]) - thick,
    Math.min(line[1], line[3]) - thick,
    Math.max(line[0], line[2]) + thick,
    Math.max(line[1], line[3]) + thick,
  ];
  return { kind, line, thick, box, around };
}

/** Everything that belongs to one school on the picture, if the middle of its crowd stands at `x` and `y`. */
export function thingsOf(school, { x, y, beside, under }) {
  const { town, name, size, words } = school;
  const long = Math.hypot(town.x - x, town.y - y) || 1;
  const edge = [x + ((town.x - x) * size) / long, y + ((town.y - y) * size) / long];
  const width = Math.max(words, name.length * SCHOOL.letter);
  const top = under ? y + size + SCHOOL.away : y - size - SCHOOL.away - SCHOOL.height;
  const things = [
    thing('crowd', [x, y, x, y], size),
    thing('line', [...edge, town.x, town.y], 0),
    thing('town', [town.x, town.y, town.x, town.y], DOT),
    thing('name', null, 0, [x - width / 2, top, x + width / 2, top + SCHOOL.height]),
  ];
  if (!town.shared) things.push(thing('townName', null, 0, boxBeside(town.x, town.y, town.name, TOWN, BESIDE[beside])));
  return things;
}

/** How much is missing between two things. A small bit counts too, so that the search does not rest on the border. */
const missing = (gap, need) => (gap >= need ? 0 : 0.2 + (need - gap) / 12);

/** What is wrong with one school alone. `more` is asked for on top of the air that everything needs. */
function own([crowd, line, town, name, townName], more) {
  const words = townName ? [name, townName] : [name];
  let sum = missing(apart(crowd, town), LEAST + more);
  for (const { around, box } of [crowd, ...words]) {
    const [left, top, right, bottom] = around;
    sum += missing(Math.min(left, top, PICTURE.width - right, PICTURE.height - bottom), 6 + more);
    const [x, y] = crowd.line;
    sum += missing(box ? betweenBoxes(box, KEY) : fromBox(x, y, KEY) - crowd.thick, 10 + more);
  }
  sum += missing(apart(line, name), air('line', 'name') + more);
  if (townName)
    for (const other of [crowd, line, name]) sum += missing(apart(other, townName), air(other.kind, 'townName') + more);
  return sum;
}

/** What is wrong between two schools. In Los Angeles two of them share a town, so their lines may meet there. While it
 * searches (`more` is not 0), this also counts what is only a pity. */
function between(one, other, neighbours, more) {
  let sum = 0;
  for (const a of one)
    for (const b of other) {
      if (neighbours && a.kind !== 'crowd' && b.kind !== 'crowd' && a.kind !== 'name' && b.kind !== 'name') continue;
      const need = air(a.kind, b.kind) + more;
      if (farApart(a.around, b.around, Math.max(need, more && CLEAR))) continue;
      const gap = apart(a, b);
      sum += missing(gap, need) + (more && unclear(a.kind, b.kind, gap));
    }
  return sum;
}

const farApart = (one, other, need) =>
  one[0] - other[2] > need || other[0] - one[2] > need || one[1] - other[3] > need || other[1] - one[3] > need;

/** Long lines are harder to follow. And a name is read most easily on the right of its dot. A school that has a place on
 * the map already should be found near it again. */
const wished = (things, { x, y, beside, under }, home) => {
  const [ax, ay, bx, by] = things[1].line;
  const long = Math.hypot(bx - ax, by - ay);
  const moved = home ? Math.hypot(home.x - x, home.y - y) / 110 : 0;
  return long / 170 + Math.max(0, (long - 160) / 90) ** 2 + BESIDE[beside][2] + (under ? 0 : 0.05) + moved;
};

/** Chance that comes out the same every time (mulberry32). */
function dice(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Begins anywhere and moves one crowd or one name at a time. At first it also takes moves that make things worse, later
 * fewer and fewer of them, so that it does not get stuck in the first corner (this is called simulated annealing).
 */
export function search(schools, fixed, seed, moves) {
  const chance = dice(seed);
  const WEIGHT = 12;
  const aroundFixed = (one) => fixed.reduce((sum, other) => sum + between(one, other, false, SPARE), 0);
  const near = (i, j) => schools[i].town.x === schools[j].town.x && schools[i].town.y === schools[j].town.y;
  const around = (i, far) => {
    const [angle, away] = [chance() * 2 * Math.PI, schools[i].size + far];
    return { x: schools[i].town.x + away * Math.cos(angle), y: schools[i].town.y + away * Math.sin(angle) };
  };
  const now = schools.map((_, i) => ({ ...around(i, 60), beside: 0, under: true }));
  const things = schools.map((school, i) => thingsOf(school, now[i]));
  const alone = things.map(
    (one, i) => WEIGHT * (own(one, SPARE) + aroundFixed(one)) + wished(one, now[i], schools[i].home),
  );
  const pairs = schools.map((_, i) =>
    schools.map((_, j) => (i === j ? 0 : WEIGHT * between(things[i], things[j], near(i, j), SPARE))),
  );
  const sum = (list) => list.reduce((all, one) => all + one, 0);
  let total = sum(alone) + sum(pairs.map(sum)) / 2;
  let best = { total, places: [...now] };
  for (let move = 0; move < moves; move += 1) {
    const past = move / moves;
    const heat = 5 * (0.004 / 5) ** past;
    const i = Math.floor(chance() * schools.length);
    const kind = chance();
    const step = 4 + 220 * (1 - past) ** 1.6;
    let next;
    if (kind < 0.62) next = { ...now[i], x: now[i].x + (chance() - 0.5) * step, y: now[i].y + (chance() - 0.5) * step };
    else if (kind < 0.74) next = { ...now[i], ...around(i, 24 + chance() ** 2 * 300) };
    else if (kind < 0.92) next = { ...now[i], beside: Math.floor(chance() * BESIDE.length) };
    else next = { ...now[i], under: !now[i].under };
    const tried = thingsOf(schools[i], next);
    const cost = WEIGHT * (own(tried, SPARE) + aroundFixed(tried)) + wished(tried, next, schools[i].home);
    const row = schools.map((_, j) => (i === j ? 0 : WEIGHT * between(tried, things[j], near(i, j), SPARE)));
    const worse = cost - alone[i] + sum(row) - sum(pairs[i]);
    if (worse > 0 && chance() >= Math.exp(-worse / heat)) continue;
    now[i] = next;
    things[i] = tried;
    alone[i] = cost;
    row.forEach((one, j) => {
      pairs[i][j] = one;
      pairs[j][i] = one;
    });
    total += worse;
    if (total < best.total - 1e-9) best = { total, places: [...now] };
  }
  return best;
}

/** Everything that lies on something else, in words. */
export function problems(schools, fixed, places) {
  const things = schools.map((school, i) => thingsOf(school, places[i]));
  const found = [];
  things.forEach((one, i) => {
    if (fixed.some((other) => between(one, other, false, 0) > 0))
      found.push(`${schools[i].name}: on one of the big cities`);
    if (own(one, 0) > 0) found.push(`${schools[i].name}: too close to its own names, its town, the key or the border`);
    for (let j = 0; j < i; j += 1) {
      const same = schools[i].town.x === schools[j].town.x && schools[i].town.y === schools[j].town.y;
      if (between(one, things[j], same, 0) > 0)
        found.push(`${schools[i].name} and ${schools[j].name} lie too close together`);
    }
  });
  return found;
}

/** The 18 schools with their towns and the size of their crowds. */
export function readSchools(topic = 'applications') {
  const { room, words: least, count } = TOPICS[topic];
  const people = new Map(count());
  const homes = topic === 'applications' ? [] : JSON.parse(readFileSync(fileOf('applications'), 'utf8')).schools;
  const seen = new Map();
  return table('schools.csv').map(({ school: name, town, state, lat, lon }) => {
    const words = `${town}, ${state}`;
    // Two schools in one city share its dot and its name.
    const shared = seen.has(words);
    if (!shared) seen.set(words, onMap(Number(lon), Number(lat)));
    const [x, y] = seen.get(words);
    return {
      name,
      size: radius(people.get(name), room),
      words: least,
      home: homes.find((school) => school.name === name),
      town: { name: words, x, y, shared },
    };
  });
}

/** A city that has more than this many people around it may be named, if there is room. The rest would be too much. */
const NAMED = 12;
/** For these the crowds make room, because people look for them first when they want to know where they are. The names
 * stand on the right, where the sea is, or close to it. */
const LANDMARKS = ['New York', 'Boston', 'Atlanta'];
/** The Census puts the middle of San Francisco into the sea, because some far islands belong to the city. */
const AT_SEA = 'San Francisco';

/** What the crowds have to go around: a dot and a name for each of the landmarks. */
export const landmarks = (cities) =>
  LANDMARKS.map((name) => {
    const { lat, lon } = cities.find(({ city }) => city === name);
    const [x, y] = onMap(Number(lon), Number(lat));
    return [thing('city', [x, y, x, y], 2), thing('cityName', null, 0, boxBeside(x, y, name, CITY, BESIDE[0]))];
  });

/** The biggest cities whose names touch nothing. The towns of the schools have their names already. */
export function citiesWithRoom(schools, places, cities) {
  const taken = schools.flatMap((school, i) => thingsOf(school, places[i]));
  const found = [];
  const first = [...cities].sort((one, other) => LANDMARKS.includes(other.city) - LANDMARKS.includes(one.city));
  for (const { city: name, lat, lon } of first) {
    if (name === AT_SEA || schools.some(({ town }) => town.name.startsWith(`${name},`))) continue;
    const [x, y] = onMap(Number(lon), Number(lat));
    const dot = thing('city', [x, y, x, y], 2);
    if (taken.some((other) => apart(dot, other) < CITY_AIR)) continue;
    const beside = BESIDE.findIndex((place) => {
      const words = thing('cityName', null, 0, boxBeside(x, y, name, CITY, place));
      const [left, top, right, bottom] = words.box;
      const inside = left > 6 && top > 6 && right < PICTURE.width - 6 && bottom < PICTURE.height - 6;
      return inside && betweenBoxes(words.box, KEY) > 10 && taken.every((other) => apart(words, other) >= CITY_AIR);
    });
    if (beside === -1) continue;
    taken.push(dot, thing('cityName', null, 0, boxBeside(x, y, name, CITY, BESIDE[beside])));
    found.push({ name, x, y, beside });
    if (found.length === NAMED) break;
  }
  return found;
}

/** So many beginnings, and so many moves from each. Together they take about a minute. */
const BEGINNINGS = 12;
const MOVES = 1_500_000;

const short = (number) => Number(number.toFixed(1));

/** What the page needs to know: middles, and where the words begin or end. */
function asFile(schools, places, cities) {
  const [right, down] = [(beside) => BESIDE[beside][0], (beside) => BESIDE[beside][1]];
  const words = ({ x, y, beside }) => ({ x: short(x), y: short(y), right: right(beside), down: down(beside) });
  return {
    schools: schools.map(({ name, town }, i) => ({
      name,
      x: short(places[i].x),
      y: short(places[i].y),
      under: places[i].under,
      town: { name: town.name, shared: town.shared, ...words({ ...town, beside: places[i].beside }) },
    })),
    cities: cities.map((city) => ({ name: city.name, ...words(city) })),
  };
}

/** The places in the file, in the form that the search uses. */
export const fromFile = ({ schools }) =>
  schools.map(({ x, y, under, town }) => ({
    x,
    y,
    under,
    beside: BESIDE.findIndex(([right, down]) => right === town.right && down === town.down),
  }));

if (import.meta.main) {
  const cities = table('cities.csv');
  const fixed = landmarks(cities);
  const [, , order, ...values] = process.argv;
  if (order === '--begin') {
    const [topic, seed] = values;
    console.log(JSON.stringify(search(readSchools(topic), fixed, Number(seed), MOVES)));
  } else if (order === '--check') {
    for (const topic of Object.keys(TOPICS)) {
      const schools = readSchools(topic);
      const file = JSON.parse(readFileSync(fileOf(topic), 'utf8'));
      const wrong = problems(schools, fixed, fromFile(file));
      const same = JSON.stringify(asFile(schools, fromFile(file), citiesWithRoom(schools, fromFile(file), cities)));
      if (same !== JSON.stringify(file)) wrong.push('A town, a crowd or a city has changed since. Run: bun run place');
      for (const line of wrong) console.error(`${topic}: ${line}`);
      if (wrong.length > 0) process.exit(1);
      console.log(
        `${topic}: ${file.schools.length} crowds and ${file.cities.length} cities, and nothing lies on anything else.`,
      );
    }
  } else {
    if (order && !TOPICS[order]) throw new Error(`The map shows ${Object.keys(TOPICS).join(' and ')}, not "${order}"`);
    // One after the other: the students look for the places that the applications have found.
    for (const topic of order ? [order] : Object.keys(TOPICS)) {
      const schools = readSchools(topic);
      const tries = Array.from({ length: BEGINNINGS }, async (_, i) => {
        const run = Bun.spawn([process.execPath, import.meta.path, '--begin', topic, String(i + 1)], {
          stdout: 'pipe',
        });
        return JSON.parse(await new Response(run.stdout).text());
      });
      const [best] = (await Promise.all(tries)).sort((one, other) => one.total - other.total);
      // The file keeps one decimal, so that is what has to be free of problems.
      const file = asFile(schools, best.places, citiesWithRoom(schools, best.places, cities));
      const wrong = problems(schools, fixed, fromFile(file));
      if (wrong.length > 0) throw new Error(`No beginning led to a map without problems:\n${wrong.join('\n')}`);
      writeFileSync(fileOf(topic), `${JSON.stringify(file, null, 2)}\n`);
      console.log(`${TOPICS[topic].file} written: ${file.schools.length} crowds, ${file.cities.length} cities`);
    }
  }
}
