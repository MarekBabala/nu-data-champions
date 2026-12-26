/**
 * The outlines of a crowd: its rings, its slices, and the line to its town.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:45 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:45 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: before the people come, and where they cannot be drawn, the plain shapes say the same. So they are as large as
 * the people will be: the area is the number, in the rings, in the slices of a pie, and in the two groups of those who
 * did and did not have a grant.
 *
 * Inputs: a school with its counts, its color, and its place from tools/place-crowds.js.
 *
 * Outputs: the attributes of circles, paths and lines, with the middle of the crowd at 0, 0.
 *
 * Run: imported by src/crowds/crowds.astro, src/crowds/signs.astro and src/crowds/rows.astro
 */
import { edge, GRAY, pale, RIM } from './colors.js';
import { ROOM, radius } from './map.js';

export const short = (number) => Number(number.toFixed(1));

/** How far the edge of a crowd is from its middle. One school of students is `parted` in two groups, and a student has
 * more room than an application. */
export const sizeOf = (school, people = school.applied) =>
  radius(people, 'parted' in school ? ROOM.student : ROOM.application);

/** From the edge of a crowd to its town. */
export const toTown = (school) => {
  const { x, y, town } = school;
  const [across, down] = [town.x - x, town.y - y];
  const share = sizeOf(school) / Math.hypot(across, down);
  return { x1: short(x + across * share), y1: short(y + down * share), x2: town.x, y2: town.y };
};

/** Where the words beside a dot begin, end or have their middle. The numbers fit tools/place-crowds.js. */
export const beside = ({ x, y, right, down }, away) => ({
  x: short(x + (right === 1 || right === -1 ? right * away : right === 0 ? 0 : -right * 4)),
  y: short(y + 4 + down * (away + 5)),
  'text-anchor': right === 0 ? 'middle' : right > 0 ? 'start' : 'end',
});

/** All of them, around whoever was selected or finished. The applications have a third ring: whoever came. */
export const rings = (school) => {
  const { applied, selected, came, main } = school;
  return [
    { class: 'disc applied', r: short(sizeOf(school, applied)), fill: GRAY, stroke: RIM },
    { class: 'disc selected', r: short(sizeOf(school, selected)), fill: pale(main), stroke: edge(main) },
    ...('parted' in school
      ? []
      : [{ class: 'disc came', r: short(sizeOf(school, came)), fill: main, stroke: edge(main) }]),
  ];
};

/** A slice of a circle with this size, clockwise from one share of the full turn to another. Its corners are exact: the
 * middle of an arc that is almost half a circle moves far when its end moves a little. */
function slice(size, from, to) {
  const at = (share) => {
    const turn = 2 * Math.PI * share;
    return `${(size * Math.sin(turn)).toFixed(4)} ${(-size * Math.cos(turn)).toFixed(4)}`;
  };
  const start = from === 0 ? `V${-size}` : `L${at(from)}`;
  return `M0 0${start}A${size} ${size} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}Z`;
}

/**
 * The same circle, cut like a pie. From the top, clockwise: all who were selected, and on top of them whoever came.
 *
 * Or parted in two groups. From the top, clockwise: those with a grant, then those without. Each group is filled from the
 * middle, so far that the colored area is the part of the group that finished.
 */
export const slices = (school) => {
  const { applied, selected, came, parted, main } = school;
  const line = { stroke: edge(main) };
  const size = short(sizeOf(school));
  if (parted === undefined)
    return [
      { class: 'slice selected', fill: pale(main), ...line, d: slice(size, 0, selected / applied) },
      { class: 'slice came', fill: main, ...line, d: slice(size, 0, came / applied) },
    ];
  const border = parted / applied;
  const filled = (some, all) => Number((sizeOf(school) * Math.sqrt(some / all)).toFixed(3));
  return [
    { class: 'slice border', fill: 'none', stroke: RIM, d: slice(size, 0, border) },
    {
      class: 'slice selected',
      fill: pale(main),
      ...line,
      d: slice(filled(selected - came, applied - parted), border, 1),
    },
    { class: 'slice came', fill: main, ...line, d: slice(filled(came, parted), 0, border) },
  ];
};

/** An asterisk for a school that counts in another way than the rest. What it means stands below the map. */
export const titled = ({ name, starred }) => `${name}${starred ? '*' : ''}`;
