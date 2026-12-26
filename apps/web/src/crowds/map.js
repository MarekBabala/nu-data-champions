/**
 * The map under the crowds: where a place stands on it, and how large a crowd is.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:05 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (the room of a student, and lines in short pieces)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the page, the drawing of the people and the program that finds a place for each crowd all need the same map.
 * If each of them had its own, a line would end beside its town.
 *
 * Inputs: a longitude and a latitude in degrees, a number of people with the room of each, or a line of points.
 *
 * Outputs: places and lengths in dots of a picture that is 1400 dots wide, and lines with fewer points, in pieces. The page
 * makes it all larger or smaller.
 *
 * Run: imported by src/crowds/crowds.astro, tools/place-crowds.js and tests/crowds.test.js
 */

/** The picture that everything is measured in. The country lies a little right of its middle, the key in the corner. */
export const PICTURE = { width: 1400, height: 800 };
/** The middle of the country on the picture, and how many dots a kilometre has. */
const MIDDLE = { x: 700, y: 404 };
const SCALE = 0.25;
/** The room of one figure, in square dots. All crowds that are seen together have the same (rule VIZ-2). There were more
 * than eleven times as many applications as students who began, so an application gets less room than a student. */
export const ROOM = { application: 0.12, student: 1.35 };

const EARTH = 6371; // kilometres from the middle of the Earth to its surface
const turn = (degrees) => (degrees * Math.PI) / 180;
/** The Albers projection with the two parallels that maps of the 48 states usually have. It keeps areas true. */
const [SOUTH, NORTH] = [turn(29.5), turn(45.5)];
const CONE = (Math.sin(SOUTH) + Math.sin(NORTH)) / 2;
const reach = (latitude) =>
  (EARTH / CONE) * Math.sqrt(Math.cos(SOUTH) ** 2 + 2 * CONE * (Math.sin(SOUTH) - Math.sin(turn(latitude))));
const HOME = { longitude: -96, reach: reach(37.5) };

/** Where a place on the Earth stands on the picture: from the left, and from the top. */
export function onMap(longitude, latitude) {
  const [angle, far] = [CONE * turn(longitude - HOME.longitude), reach(latitude)];
  return [MIDDLE.x + SCALE * far * Math.sin(angle), MIDDLE.y - SCALE * (HOME.reach - far * Math.cos(angle))];
}

/** From the middle of a round crowd to its edge. Twice as many people take twice the area, not twice the width. */
export const radius = (people, room = ROOM.application) => Math.sqrt((people * room) / Math.PI);

/** The lines of the states, from hundredths of a degree with steps from point to point (scripts/get_earth.py). */
export const stateLines = (lines) =>
  lines.map((line) => {
    let [longitude, latitude] = [0, 0];
    const points = [];
    for (let i = 0; i < line.length; i += 2) {
      longitude += line[i];
      latitude += line[i + 1];
      points.push(onMap(longitude / 100, latitude / 100));
    }
    return points;
  });

/**
 * The same line with fewer points: a point goes when the line without it passes within `error` dots of where it was. The
 * two ends stay, so lines that met still meet. (The way of Douglas and Peucker: keep the point that is farthest from the
 * straight way, then look at both halves.)
 */
export function simpler(points, error) {
  const [from, to] = [points[0], points.at(-1)];
  const [x, y] = [to[0] - from[0], to[1] - from[1]];
  const long = x * x + y * y;
  let [farthest, which] = [0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b] = [points[i][0] - from[0], points[i][1] - from[1]];
    const along = long === 0 ? 0 : Math.max(0, Math.min(1, (a * x + b * y) / long));
    const far = Math.hypot(a - along * x, b - along * y);
    if (far > farthest) [farthest, which] = [far, i];
  }
  if (farthest <= error) return points.length > 1 ? [from, to] : points;
  return [...simpler(points.slice(0, which + 1), error).slice(0, -1), ...simpler(points.slice(which), error)];
}

/** A long line as pieces of at most `most` points. Each begins where the last one ended. */
export function pieces(points, most) {
  const all = [];
  for (let i = 0; i < points.length - 1; i += most - 1) all.push(points.slice(i, i + most));
  return all;
}
