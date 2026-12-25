/**
 * Checks the geometry of the globe, for every two schools and in windows of many sizes.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 20:13 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 20:13 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: a globe is only worth something if everybody recognizes it. So north is up, the whole country is in sight
 * whichever two schools meet, and dots, lines and picture agree about where a place is.
 *
 * Inputs: src/stage/earth.js without a browser, data/schools.csv, and public/earth/state-lines.json.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun test globe`, in apps/web
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { readLeague } from '../src/league.js';
import { allPairs } from '../src/match.js';
import { openEarth } from '../src/stage/earth.js';

const LINES = JSON.parse(readFileSync(`${import.meta.dir}/../public/earth/state-lines.json`, 'utf8'));
// Two things of a browser that this test does not need: a network, and somebody who unpacks pictures.
globalThis.fetch = async (url) => ({ ok: true, json: async () => LINES, blob: async () => url });
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });

const { schools } = readLeague();
const pairs = allPairs({ schools }).map((pair) => pair.map((place) => schools[place]));
const earth = await openEarth({ campuses: schools });
const [ground, lines] = earth.scene.children;
const RADIANS = Math.PI / 180;

/** The room of the globe in windows of these sizes, measured on the page: how wide the window is, where the room
 * begins, and how wide and high it is. On the last three it has the whole width. */
const ROOMS = [
  [2560, 512, 2048, 638],
  [1920, 512, 1408, 424],
  [1440, 512, 928, 396],
  [1366, 512, 854, 308],
  [1200, 504, 696, 277],
  [1024, 430, 594, 286],
  [768, 0, 768, 272],
  [390, 0, 390, 272],
  [320, 0, 320, 272],
].map(([wide, left, width, height]) => ({ wide, room: { left, top: left ? 0 : 300, width, height } }));

/** The five ends of the country without Alaska and Hawaii. */
const COUNTRY = {
  'Cape Flattery, Washington': { lat: 48.38, lon: -124.72 },
  'San Diego, California': { lat: 32.53, lon: -117.12 },
  'Brownsville, Texas': { lat: 25.84, lon: -97.4 },
  'East Cape, Florida': { lat: 25.12, lon: -81.08 },
  'Eastport, Maine': { lat: 44.81, lon: -66.95 },
};

/** Sets the globe for two towns, and says what the graphics card is told about it. */
function aim(towns, { wide, room }) {
  earth.meet(towns);
  const height = room.top + room.height + 200;
  earth.frame({ width: wide, height, room });
  earth.land();
  const { globe, facing } = ground.material.uniforms;
  const [x, up, radius] = globe.value;
  const [lat, lon] = facing.value;
  return { x, y: height - up, radius, lat, lon };
}

/** Where a place is seen: the usual formula for a globe that is looked at from far away. */
function seen(globe, place) {
  const [a, b] = [place.lat * RADIANS, place.lon * RADIANS - globe.lon];
  return {
    x: globe.x + globe.radius * Math.cos(a) * Math.sin(b),
    y: globe.y - globe.radius * (Math.cos(globe.lat) * Math.sin(a) - Math.sin(globe.lat) * Math.cos(a) * Math.cos(b)),
    toward: Math.sin(globe.lat) * Math.sin(a) + Math.cos(globe.lat) * Math.cos(a) * Math.cos(b),
  };
}

test('whichever two schools meet: the whole country is in sight, and there is room for a pole and a name', () => {
  for (const where of ROOMS) {
    const { left, top, width, height } = where.room;
    for (const towns of pairs) {
      const globe = aim(towns, where);
      const names = towns.map(({ name }) => name);
      for (const [end, place] of Object.entries(COUNTRY)) {
        const { x, y } = seen(globe, place);
        const inside = x > left && x < left + width && y > top && y < top + height;
        expect([where.wide, names, end, inside]).toEqual([where.wide, names, end, true]);
      }
      // A pole may be 0.3 of the room high (src/stage/signs.js), and the name on top of it is 24 pixels high.
      const highest = Math.min(...towns.map((town) => seen(globe, town).y)) - 0.3 * height - 24;
      expect([where.wide, names, highest > top]).toEqual([where.wide, names, true]);
      // The edge of the planet is in sight too. Otherwise it would be a map.
      expect(globe.y - globe.radius).toBeWithin(top, top + 0.1 * height);
      // The Census Bureau made the lines for maps of 1 : 20,000,000 or smaller.
      expect(6_371_000 / ((globe.radius / 96) * 0.0254)).toBeGreaterThan(19_999_999);
    }
  }
});

test('the dots, the lines and the picture agree about where a place is, and it is the true one', () => {
  for (const where of ROOMS) {
    for (const towns of pairs) {
      const globe = aim(towns, where);
      for (const [side, town] of towns.entries()) {
        const [x, y] = earth.spot(side);
        const true_ = seen(globe, town);
        expect([true_.toward > 0.5, Math.hypot(true_.x - x, true_.y - y) < 0.01]).toEqual([true, true]);
        // The way back, as the shader goes it for each dot of the picture: from a spot to a latitude and a longitude.
        const at = [(x - globe.x) / globe.radius, (globe.y - y) / globe.radius];
        const near = Math.sqrt(1 - at[0] ** 2 - at[1] ** 2);
        const lat = Math.asin(at[1] * Math.cos(globe.lat) + near * Math.sin(globe.lat));
        const lon = globe.lon + Math.atan2(at[0], near * Math.cos(globe.lat) - at[1] * Math.sin(globe.lat));
        expect(lat / RADIANS).toBeCloseTo(town.lat, 2);
        expect(lon / RADIANS).toBeCloseTo(town.lon, 2);
      }
    }
  }
});

test('north is up and west is left', () => {
  const globe = aim(pairs[0], ROOMS[2]);
  const [seattle, miami, boston, diego] = [
    { lat: 47.6, lon: -122.3 },
    { lat: 25.8, lon: -80.2 },
    { lat: 42.4, lon: -71.1 },
    { lat: 32.7, lon: -117.2 },
  ].map((place) => seen(globe, place));
  expect(seattle.x).toBeLessThan(boston.x);
  expect(diego.x).toBeLessThan(miami.x);
  expect(seattle.y).toBeLessThan(diego.y);
  expect(boston.y).toBeLessThan(miami.y);
});

test('the state lines are where the states are', () => {
  const list = lines.geometry.attributes.position.array;
  const points = Array.from({ length: list.length / 3 }, (_, i) => {
    const [x, y, z] = list.slice(3 * i, 3 * i + 3);
    return { lat: Math.asin(y) / RADIANS, lon: Math.atan2(x, z) / RADIANS };
  });
  expect(points.length).toBeGreaterThan(13_000); // 13,630 when this was written. Fewer would mean that a border is missing.
  const away = ({ lat, lon }) => Math.min(...points.map((point) => Math.hypot(point.lat - lat, point.lon - lon)));
  // Corners that everybody can look up. Each of the 14 Big Ten states has at least one of them.
  const corners = {
    'Arizona, Colorado, New Mexico, Utah': { lat: 37, lon: -109.05 },
    'Colorado, Kansas, Nebraska': { lat: 40, lon: -102.05 },
    'Illinois, Iowa, Missouri': { lat: 40.38, lon: -91.42 },
    'Illinois, Indiana, Lake Michigan': { lat: 41.76, lon: -87.53 },
    'Indiana, Michigan, Ohio': { lat: 41.7, lon: -84.81 },
    'Iowa, Minnesota, Wisconsin': { lat: 43.5, lon: -91.22 },
    'Michigan, Wisconsin, Lake Superior': { lat: 46.57, lon: -90.42 },
    'Ohio, Pennsylvania, West Virginia': { lat: 40.64, lon: -80.52 },
    'New Jersey, New York, Pennsylvania': { lat: 41.36, lon: -74.69 },
    'Delaware, Maryland, Pennsylvania': { lat: 39.72, lon: -75.79 },
    'California, Nevada, Oregon': { lat: 42, lon: -120 },
    'Idaho, Oregon, Washington': { lat: 46, lon: -116.92 },
    'the northern end of Maine': { lat: 47.46, lon: -69.22 },
  };
  for (const [name, corner] of Object.entries(corners)) expect([name, away(corner) < 0.05]).toEqual([name, true]);
});

test('the first flight begins with the whole planet, and every flight ends when it said', async () => {
  const { wide, room } = ROOMS[2];
  const other = await openEarth({ campuses: schools });
  const { globe } = other.scene.children[0].material.uniforms;
  other.meet([schools[0], schools[17]]);
  other.frame({ width: wide, height: 700, room });
  const ready = other.fly();
  const [x, up, radius] = globe.value;
  expect(700 - up - radius).toBeGreaterThan(room.top);
  expect(700 - up + radius).toBeLessThan(room.top + room.height);
  expect(x - radius).toBeGreaterThan(room.left);
  expect(other.spot(0)).toBeNull(); // No sign while the globe turns.
  let flown = 0;
  while (other.advance(0.05)) flown += 0.05;
  expect(ready).toBeWithin(0.8 * flown, flown);
  expect(globe.value.z).toBeGreaterThan(3 * radius);
  expect(other.spot(0)).not.toBeNull();
  // Another match: from here to there, without a look at the whole planet.
  const before = globe.value.z;
  other.meet([schools[2], schools[3]]);
  other.frame({ width: wide, height: 700, room });
  other.fly();
  let least = before;
  while (other.advance(0.05)) least = Math.min(least, globe.value.z);
  expect(least).toBeGreaterThan(0.6 * before);
  expect(globe.value.z).toBeCloseTo(before, 0);
});

test('whoever chooses another school in the middle of a flight sees the globe go on from where it is', async () => {
  const { wide, room } = ROOMS[2];
  const other = await openEarth({ campuses: schools });
  const { globe, facing } = other.scene.children[0].material.uniforms;
  const meet = (...pair) => {
    other.meet(pair.map((place) => schools[place]));
    other.frame({ width: wide, height: 700, room });
    other.fly();
  };
  meet(0, 17);
  /** Where the globe is and how large, as parts of the width of its room, and which place faces us, as an angle. */
  const see = () => [...globe.value.toArray().map((pixels) => pixels / room.width), ...facing.value];
  // In the middle of the very first flight, which begins with the whole planet, and in the middle of the next one.
  for (const [seconds, ...pair] of [
    [3, 2, 9],
    [0.8, 11, 15],
  ]) {
    for (let flown = 0; flown < seconds; flown += 0.05) other.advance(0.05);
    const before = see();
    meet(...pair);
    other.advance(1 / 60);
    const jump = Math.max(...see().map((now, i) => Math.abs(now - before[i])));
    expect([pair, jump < 0.005]).toEqual([pair, true]);
  }
});
