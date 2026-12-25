/**
 * The Earth by day, as a globe with north at the top.
 *
 * - Version: 3.0.0 (4 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (the Earth by day, with states and all 18 campuses)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: shows where the two schools are, so that everybody knows the place at first sight. So the whole country is
 * always in the picture, in daylight and the right way up, and the edge of the planet above it.
 *
 * Inputs: NASA's two pictures and the state lines in public/earth/, the 18 campuses, the towns of the two schools, and
 * time.
 *
 * Outputs: `openEarth()`: a scene, its camera, and the orders `meet`, `frame`, `setDots`, `fly`, `land`, `advance` and
 * `spot`.
 *
 * Run: used by src/stage/stage.js
 *
 * The camera is so far away that near and far things look equally large. That makes the globe a plain circle, and a
 * place on it easy to find: across and up on the circle, and the depth follows from Pythagoras. The graphics card does
 * it for every pixel, so there is no ball built from triangles, and the edge is perfectly round.
 */
import {
  BufferGeometry,
  CircleGeometry,
  LineSegments,
  Mesh,
  OrthographicCamera,
  Points,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
} from 'three';

const RADIANS = Math.PI / 180;

/** Above this place the sun stands. All of the country lies in daylight, and it is still night on the far Pacific. The
 * words of the page stand on that dark side. */
const SUN = { lat: 24, lon: -52 };
/** The middle of the country. The two towns pull our eyes away from it, but only by this part of the way. */
const COUNTRY = { lat: 38.5, lon: -96.5 };
const PULL = 0.45;
/** Where the edge of the globe and the middle of the country stand in the room we have, from its top, and how far the
 * middle of the globe is from its left side when the words of the page stand there. */
const EDGE = 0.075;
const MIDDLE = 0.56;
const ACROSS = 0.61;
/** The radius of the globe, in heights and in widths of that room. Then the whole country fits, coast to coast. */
const FITS = { height: 1.62, width: 1.02 };
/** The two ends of the country: Cape Flattery in Washington, and Eastport in Maine. On a narrow screen the globe moves
 * over until the two towns are in the middle, but both ends stay this many pixels away from the edge. */
const ENDS = [
  { lat: 48.4, lon: -124.7 },
  { lat: 44.8, lon: -67 },
];
const MARGIN = 8;
/** The words of the page may stand to the left of that room. At its lower edge the globe reaches into their part of the
 * window by this share of it, and no farther. */
const REACH = 0.15;
/** The state lines come from the file that the Census Bureau made for maps of 1 : 20,000,000. On a larger globe they
 * would claim more than they know. A screen counts 96 pixels to an inch, so the radius may be 1,204 pixels. */
const LARGEST = (6_371_000 / 20_000_000 / 0.0254) * 96;

/** The first flight begins with the whole planet in the room. */
const START = { lat: 14, lon: -58, size: 0.43 };
const FLIGHT_SECONDS = 4.5;
/** From one pair of towns to the next: a short hop takes this long, and a flight from coast to coast longer. That one
 * turns the globe by about 20 degrees. */
const HOP = { shortest: 1.6, longest: 3 };
const WAY = 20;
/** On the way there the globe shrinks by up to this part, as if we stepped back to look for the next town. */
const STEP_BACK = 0.3;
/** The part of a flight after which a match may begin. By then the towns are in sight. */
const NEARLY_THERE = 0.84;

/** A place on a ball of radius 1. The y axis runs through the North Pole. */
function place({ lat, lon }) {
  const [a, b] = [lat * RADIANS, lon * RADIANS];
  return new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
}

/** The air around the globe can be seen up to here, in radii. Farther out the sky is black, and nothing is drawn. */
const AIR_ENDS = 1.1;

const FACING_US = `
void main() {
  // A flat disc around the middle of the globe that always faces us.
  gl_Position = projectionMatrix * (viewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(position.xy, 0.0, 0.0));
}`;

const GROUND = `
uniform sampler2D america;
uniform sampler2D world;
uniform vec3 globe;   // where its middle is, and its radius, in dots of the screen
uniform vec2 facing;  // the latitude and the longitude in the middle of the globe
uniform vec3 sun;     // where the light comes from: across, up, and toward us

const float PI = 3.14159265;
// West, south, east and north edge of the sharp picture, in degrees.
const vec4 AMERICA = vec4(-180.0, 0.0, -30.0, 85.0);
const vec3 AIR = vec3(0.30, 0.55, 1.00);

void main() {
  vec2 at = (gl_FragCoord.xy - globe.xy) / globe.z;
  float r = length(at);

  // Past the edge there is only a thin shell of air, bright where the sun reaches it.
  float reached = clamp(0.45 + 0.9 * dot(at / max(r, 0.001), sun.xy), 0.0, 1.0);
  vec3 sky = AIR * 0.5 * reached * exp(-max(0.0, r - 1.0) / 0.011);

  // A place on the globe: seen from here, and then as latitude and longitude.
  vec3 here = vec3(at, sqrt(max(0.0, 1.0 - r * r)));
  float up = here.y * cos(facing.x) + here.z * sin(facing.x);
  float ahead = here.z * cos(facing.x) - here.y * sin(facing.x);
  float lat = asin(clamp(up, -1.0, 1.0));
  // Not cut at the date line. Otherwise a seam would show there, and the picture simply repeats.
  float lon = facing.y + atan(here.x, ahead);

  vec2 sharp = (vec2(lon, lat) * 180.0 / PI - AMERICA.xy) / (AMERICA.zw - AMERICA.xy);
  vec2 inside = smoothstep(vec2(0.0), vec2(0.03), sharp) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - sharp);
  vec3 ground = mix(
    texture2D(world, vec2(lon / PI / 2.0 + 0.5, lat / PI + 0.5)).rgb,
    texture2D(america, sharp).rgb,
    inside.x * inside.y
  );

  // Full daylight soon after sunrise, because this is a map too.
  float day = 1.3 * smoothstep(-0.12, 0.45, dot(here, sun));
  // Toward the edge we look through more and more air.
  float haze = pow(max(0.0, 1.0 - here.z), 3.0);
  ground = ground * (0.03 + day) * (1.0 - 0.75 * haze) + AIR * 0.55 * haze * day;

  float soft = 1.0 / globe.z;
  gl_FragColor = vec4(mix(ground, sky, smoothstep(1.0 - soft, 1.0 + soft, r)), 1.0);
  #include <colorspace_fragment>
}`;

/** For what lies on the globe: `toUs` is 1 in its middle, 0 at its edge, and below that on the far side. What lies there
 * would shine through, so it fades out toward the edge. From where we look today no line and no campus comes so far. */
const ON_THE_GLOBE = `
uniform float dots;   // of the screen, for each pixel
uniform vec3 eye;
varying float toUs;
void main() {
  toUs = dot(position, eye);
  gl_PointSize = 6.0 * dots;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const LINE = `
varying float toUs;
void main() {
  gl_FragColor = vec4(1.0, 1.0, 1.0, 0.55 * smoothstep(0.05, 0.40, toUs));
}`;

const DOT = `
varying float toUs;
void main() {
  float away = length(gl_PointCoord - 0.5) * 2.0;
  float soft = max(fwidth(away), 0.0001);
  vec3 color = mix(vec3(1.0), vec3(0.05, 0.07, 0.08), smoothstep(0.62, 0.62 + soft, away));
  gl_FragColor = vec4(color, (1.0 - smoothstep(1.0 - soft, 1.0, away)) * step(0.0, toUs));
}`;

const FOLDER = `${import.meta.env.BASE_URL}earth/`;

async function load(name) {
  const file = await fetch(FOLDER + name);
  if (!file.ok) throw new Error(`${name} did not come: ${file.status}`);
  return file;
}

/** A picture from NASA. It is unpacked on another thread, so that the page does not stop for it (rule WEB-3). */
async function openPicture(name) {
  const file = await load(name);
  const texture = new Texture(await createImageBitmap(await file.blob(), { imageOrientation: 'flipY' }));
  texture.flipY = false; // It is done already.
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** The state lines, as pairs of points on the globe. scripts/get_earth.py says how they are written down. */
async function openLines(name) {
  const lines = await (await load(name)).json();
  const ends = lines.flatMap((steps) => {
    let [lon, lat] = [0, 0];
    const points = [];
    for (let i = 0; i < steps.length; i += 2) {
      lon += steps[i];
      lat += steps[i + 1];
      points.push(place({ lat: lat / 100, lon: lon / 100 }));
    }
    return points.slice(1).flatMap((point, i) => [points[i], point]);
  });
  return new BufferGeometry().setFromPoints(ends);
}

export async function openEarth({ campuses }) {
  const [america, world, lines] = await Promise.all([
    openPicture('day-america.avif'),
    openPicture('day-world.avif'),
    openLines('state-lines.json'),
  ]);
  world.wrapS = RepeatWrapping;

  const looks = {
    america: { value: america },
    world: { value: world },
    globe: { value: new Vector3() },
    facing: { value: new Vector2() },
    sun: { value: new Vector3() },
    eye: { value: new Vector3() },
    dots: { value: 1 },
  };
  const paint = (vertexShader, fragmentShader) =>
    new ShaderMaterial({ uniforms: looks, vertexShader, fragmentShader, depthTest: false, transparent: true });
  const scene = new Scene();
  const things = [
    new Mesh(new CircleGeometry(AIR_ENDS, 96), paint(FACING_US, GROUND)),
    new LineSegments(lines, paint(ON_THE_GLOBE, LINE)),
    new Points(new BufferGeometry().setFromPoints(campuses.map(place)), paint(ON_THE_GLOBE, DOT)),
  ];
  things.forEach((thing, order) => {
    thing.renderOrder = order;
    thing.frustumCulled = false;
    scene.add(thing);
  });
  const camera = new OrthographicCamera();
  const sun = place(SUN);

  let towns = null;
  let size = { width: 1, height: 1 };
  let dots = 1;
  /** A pose of the globe: the place that faces us, its radius, where its middle stands across the picture, and where
   * its upper edge is. The last three are in pixels. */
  let [now, start, end] = [null, null, null];
  let first = true; // the first flight, which begins with the whole planet
  let flown = 1;
  let seconds = FLIGHT_SECONDS;

  /** The pose in which both towns are seen, and all of the country. */
  function aim(room) {
    const [one, other] = towns.map(place);
    const between = one.clone().add(other).normalize();
    const [lat, lon] = [Math.asin(between.y), Math.atan2(between.x, between.z)].map((angle) => angle / RADIANS);
    // How large a circle is that is seen this deep, and this wide at that depth.
    const [deep, half] = [(1 - EDGE) * room.height, ACROSS * room.width + REACH * room.left];
    const beside = room.left > 0 ? (half ** 2 + deep ** 2) / (2 * deep) : LARGEST;
    const radius = Math.min(LARGEST, FITS.height * room.height, FITS.width * room.width, beside);
    // The country lies this far below the edge of the globe. That says how far we lean over it.
    const lean = Math.asin(Math.max(0, 1 - ((MIDDLE - EDGE) * room.height) / radius)) / RADIANS;
    const facing = COUNTRY.lon + PULL * (lon - COUNTRY.lon);
    const aside = (spot) => radius * place({ ...spot, lon: spot.lon - facing }).x;
    const x = room.left + (room.left > 0 ? ACROSS * room.width : room.width / 2 - aside({ lat, lon }));
    const [west, east] = ENDS.map((end) => x + aside(end));
    const over = Math.max(0, room.left + MARGIN - west) - Math.max(0, east + MARGIN - room.left - room.width);
    return {
      lat: COUNTRY.lat + PULL * (lat - COUNTRY.lat) - lean,
      lon: facing,
      radius,
      x: x + over,
      top: room.top + EDGE * room.height,
    };
  }

  /** Turns the globe and the camera to a pose. */
  function show(pose) {
    now = pose;
    const { width, height } = size;
    const middle = pose.top + pose.radius;
    const eye = place(pose);
    camera.position.copy(eye).multiplyScalar(10);
    camera.lookAt(0, 0, 0);
    camera.left = -pose.x / pose.radius;
    camera.right = (width - pose.x) / pose.radius;
    camera.top = middle / pose.radius;
    camera.bottom = (middle - height) / pose.radius;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // The graphics card counts from the lower edge.
    looks.globe.value.set(pose.x, height - middle, pose.radius).multiplyScalar(dots);
    looks.facing.value.set(pose.lat * RADIANS, pose.lon * RADIANS);
    looks.eye.value.copy(eye);
    looks.sun.value.copy(sun).transformDirection(camera.matrixWorldInverse);
    looks.dots.value = dots;
  }

  /** Shows the globe somewhere between the start (0) and the end (1) of a flight. */
  function look(part) {
    const progress = part * part * (3 - 2 * part); // sets off gently and lands gently
    const between = (name) => start[name] + (end[name] - start[name]) * progress;
    const way = Math.min(1, Math.abs(end.lon - start.lon) / WAY);
    const back = first ? 1 : 1 - STEP_BACK * way * Math.sin(Math.PI * progress) ** 2;
    show({
      lat: between('lat'),
      lon: between('lon'),
      // It grows by the same share every moment, so that the ground comes up evenly.
      radius: start.radius * (end.radius / start.radius) ** progress * back,
      x: between('x'),
      top: between('top'),
    });
  }

  return {
    scene,
    camera,
    /** Two other towns. The globe stays as it is until `frame` has worked out how it has to turn. It goes on from there,
     * also when it is still on its first flight. */
    meet(others) {
      towns = others;
      start = now;
      if (now) first = false;
    },
    /** Fits the globe to the page. `room` is the place that it has, in a picture of `width` times `height` pixels. */
    frame({ width, height, room }) {
      size = { width, height };
      end = aim(room);
      if (first) {
        const { lat, lon, size: part } = START;
        const radius = part * Math.min(room.height, room.width);
        start = { lat, lon, radius, x: end.x, top: room.top + room.height / 2 - radius };
      }
      look(flown);
    },
    /** How many dots of the screen are drawn for each pixel. */
    setDots(many) {
      dots = many;
      if (now) show(now);
    },
    /** Sets off: the first time with the whole planet, and later from wherever we are. Says after how many seconds a
     * match may begin. */
    fly() {
      const way = Math.min(1, Math.abs(end.lon - start.lon) / WAY);
      seconds = first ? FLIGHT_SECONDS : HOP.shortest + (HOP.longest - HOP.shortest) * way;
      flown = 0;
      look(0);
      return seconds * NEARLY_THERE;
    },
    land() {
      flown = 1;
      look(1);
      first = false;
    },
    /** Lets time pass. True while the globe still turns. */
    advance(passed) {
      if (flown === 1) return false;
      flown = Math.min(1, flown + passed / seconds);
      look(flown);
      if (flown === 1) first = false;
      return true;
    },
    /** Where a town is in the picture, across and down, in pixels. Null while the globe turns. */
    spot(side) {
      if (flown < 1) return null;
      const seen = place(towns[side]).project(camera);
      return [((seen.x + 1) / 2) * size.width, ((1 - seen.y) / 2) * size.height];
    },
  };
}
