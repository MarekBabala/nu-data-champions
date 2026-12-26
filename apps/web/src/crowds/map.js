/**
 * The map under the crowds: where a place stands on it, and how large a crowd is.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:05 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 17:05 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the page, the drawing of the people and the program that finds a place for each crowd all need the same map.
 * If each of them had its own, a line would end beside its town.
 *
 * Inputs: a longitude and a latitude in degrees, or a number of applications.
 *
 * Outputs: places and lengths in dots of a picture that is 1400 dots wide. The page makes it larger or smaller.
 *
 * Run: imported by src/crowds/crowds.astro, tools/place-crowds.js and tests/crowds.test.js
 */

/** The picture that everything is measured in. The country lies a little right of its middle, the key in the corner. */
export const PICTURE = { width: 1400, height: 800 };
/** The middle of the country on the picture, and how many dots a kilometre has. */
const MIDDLE = { x: 700, y: 404 };
const SCALE = 0.25;
/** The room of one application, in square dots. All crowds have the same (rule VIZ-2). */
export const ROOM = 0.12;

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
export const radius = (people) => Math.sqrt((people * ROOM) / Math.PI);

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
