/**
 * The Earth at night, the way a crew in orbit sees it.
 *
 * - Version: 2.0.0 (3 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 10:43 CST by Marek Babala (flies from any two towns to any other two)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: shows where the two schools are. Two beams of light stand on their towns, and the points of the
 * match are shared out between them.
 *
 * Inputs: two pictures from NASA in public/earth/, the towns of the two schools, the score, and time.
 *
 * Outputs: `openEarth()`: a scene, its camera, and the orders `meet`, `frame`, `setDots`, `fly`, `land`, `share`,
 * `advance` and `spot`.
 *
 * Run: used by src/stage/stage.js
 *
 * There is no ball here. One big triangle covers the whole screen, and for every pixel the graphics card
 * asks: does the line of sight from here hit the Earth, and where? That gives a perfectly smooth horizon.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  CylinderGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Quaternion,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three';

const RADIANS = Math.PI / 180;
const UP = new Vector3(0, 1, 0);
/** The height of a beam without points. Not quite zero, because a flat beam has no direction. */
const NOTHING = 0.00001;

/** The flight starts here, looking straight down. The Earth's radius is 1. */
const START = { lat: 39, lon: -96, height: 2.3 };
const FLIGHT_SECONDS = 5;
/** From one pair of towns to the next: a short hop takes this long, and a flight from coast to coast longer. */
const HOP = { shortest: 2.2, longest: 4.5 };
/** The part of a flight after which a match may begin. By then the towns are in sight. */
const NEARLY_THERE = 0.84;
/** At the end the two towns stand this far apart in the picture, in degrees, if the window is wide enough: neighbours
 * 13, and those on two coasts 26, so that the whole Earth does not shrink to a marble. */
const TOWNS_APART = { near: 13, far: 26 };
/** From coast to coast, in Earth radii. */
const COASTS = 0.6;
/** The camera stays this far away from the towns, in Earth radii: 700 kilometres. Nearer than that, NASA's picture
 * is only a blur. So the towns of neighbours stand closer together. */
const NEAREST = 0.11;
/** The horizon takes this part of the room between the towers and the words. The rest is its glow. */
const HORIZON = 0.66;
/** How much of the picture's height the camera takes in, in degrees. */
const VIEW_ANGLE = 36;
/** A full beam is all the points in play. But 1 to 0 must not look like 11 to 0, so it is at least one
 * whole fader. */
const FULL_BEAM = 11;

/** A place on, or above, a ball of radius 1. The y axis runs through the North Pole. */
function place(lat, lon, height = 0) {
  const [a, b] = [lat * RADIANS, lon * RADIANS];
  return new Vector3(Math.cos(a) * Math.cos(b), Math.sin(a), -Math.cos(a) * Math.sin(b)).multiplyScalar(1 + height);
}

const VERTEX = `
varying vec3 direction;
void main() {
  // From a point on the screen back to a direction in space.
  vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
  direction = mat3(inverse(viewMatrix)) * far.xyz;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

const FRAGMENT = `
uniform sampler2D usa;
uniform sampler2D world;
uniform float ground;   // below this line of the picture stand the towers
uniform float height;   // of the picture, in dots
varying vec3 direction;

const float PI = 3.14159265;
// West, south, east and north edge of the sharp picture, in degrees.
const vec4 USA = vec4(-128.0, 22.0, -64.0, 52.0);

// City lights are far brighter than the ground around them. A screen cannot show that much, so
// NASA's picture evens it out. This puts part of the difference back.
vec3 wake(vec3 light) {
  float strength = max(light.r, light.g);
  return light * (0.8 + 1.6 * smoothstep(0.12, 0.85, strength));
}

void main() {
  vec3 ray = normalize(direction);
  float along = dot(cameraPosition, ray);
  float passes = length(cameraPosition - along * ray);   // how close the line of sight gets to the centre
  vec3 air = vec3(0.10, 0.30, 0.95);

  if (along > 0.0 || passes > 1.0) {
    // Past the Earth: a thin shell of air, and the faint green line of the airglow above it.
    float up = along > 0.0 ? 1.0 : passes - 1.0;
    float apart = (up - 0.0135) / 0.0028;
    float line = exp(-apart * apart);
    gl_FragColor = vec4(air * 0.80 * exp(-up / 0.0065) + vec3(0.10, 0.22, 0.12) * line * 0.28, 0.0);
    return;
  }

  vec3 here = cameraPosition + (-along - sqrt(max(0.0, 1.0 - passes * passes))) * ray;
  float facing = -dot(here, ray);
  vec2 spot = vec2(atan(-here.z, here.x), asin(clamp(here.y, -1.0, 1.0))) * 180.0 / PI;

  vec2 sharp = (spot - USA.xy) / (USA.zw - USA.xy);
  vec2 inside = smoothstep(vec2(0.0), vec2(0.04), sharp) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - sharp);
  vec3 light = mix(
    texture2D(world, vec2(spot.x / 360.0 + 0.5, spot.y / 180.0 + 0.5)).rgb,
    texture2D(usa, sharp).rgb,
    inside.x * inside.y
  );

  // Toward the horizon we look through more and more air.
  float haze = pow(max(0.0, 1.0 - facing), 5.0);
  vec3 color = wake(light) * (1.0 - 0.8 * haze) + air * 0.80 * haze;
  // The numbers come first: behind the towers the Earth steps back.
  float above = gl_FragCoord.y / height - ground;
  gl_FragColor = vec4(color * mix(0.28, 1.0, smoothstep(-0.10, 0.0, above)), 1.0);
}`;

/** Fixed points of light. Scenery: these are not real stars. */
function starField(count) {
  const spots = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // The golden angle spreads points evenly over a ball. The sine shakes them out of their pattern.
    const y = 1 - (2 * (i + 0.5)) / count;
    const turn = i * 2.399963 + Math.sin(i * 12.9898) * 1.7;
    const r = Math.sqrt(1 - y * y);
    spots.set([Math.cos(turn) * r * 50, (y + Math.sin(i * 78.233) * 0.02) * 50, Math.sin(turn) * r * 50], i * 3);
  }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(spots, 3));
  const material = new PointsMaterial({ color: 0xc8d8ff, size: 1.6, sizeAttenuation: false, transparent: true });
  material.opacity = 0.55;
  return new Points(geometry, material);
}

/** A beam without a town yet. `stand` puts it in its place. */
function beam(color) {
  const material = new ShaderMaterial({
    uniforms: { color: { value: new Color(color) } },
    vertexShader: `
      varying vec3 toEye;
      varying vec3 out_;
      void main() {
        vec4 spot = modelMatrix * vec4(position, 1.0);
        toEye = normalize(cameraPosition - spot.xyz);
        out_ = normalize(mat3(modelMatrix) * vec3(normal.x, 0.0, normal.z));
        gl_Position = projectionMatrix * viewMatrix * spot;
      }`,
    fragmentShader: `
      uniform vec3 color;
      varying vec3 toEye;
      varying vec3 out_;
      void main() {
        // Solid, with soft sides and a clear end at the top, because its height is a number.
        float middle = dot(normalize(toEye), normalize(out_));
        gl_FragColor = vec4(color * (1.0 + 0.8 * pow(abs(middle), 6.0)), smoothstep(0.1, 0.6, abs(middle)));
      }`,
    depthTest: false,
    transparent: true,
  });
  return new Mesh(new CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0), material);
}

/** Puts a beam on a town, upright and without any points. */
function stand(mesh, { lat, lon }) {
  mesh.position.copy(place(lat, lon));
  mesh.quaternion.setFromUnitVectors(UP, mesh.position);
  mesh.scale.y = NOTHING;
}

export async function openEarth({ colors }) {
  const loader = new TextureLoader().setPath(`${import.meta.env.BASE_URL}earth/`);
  const [usa, world] = await Promise.all(['night-us.webp', 'night-world.webp'].map((name) => loader.loadAsync(name)));
  for (const picture of [usa, world]) {
    picture.colorSpace = SRGBColorSpace;
    picture.anisotropy = 8;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(VIEW_ANGLE, 1, 0.001, 100);
  const wholeScreen = new BufferGeometry().setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  const earth = new Mesh(
    wholeScreen,
    new ShaderMaterial({
      uniforms: { usa: { value: usa }, world: { value: world }, ground: { value: 0 }, height: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      // The Earth covers the stars. The air only adds its glow to them.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    }),
  );
  earth.frustumCulled = false;
  const stars = starField(1400);
  const beams = colors.map(beam);
  [stars, earth, ...beams].forEach((thing, order) => {
    thing.renderOrder = order;
    scene.add(thing);
  });

  /** What the end of a flight depends on, worked out anew for every two towns: so it fits any two schools. The first
   * one stands on the left and the second on the right, and we look at the point halfway between them, straight
   * through the Earth. That way both stand at the same height in the picture, also from coast to coast. `apart` is
   * the widest angle there is room for. */
  let aim = null;
  function takeAim(apart) {
    const [left, right] = beams.map(({ position }) => position);
    const target = left.clone().add(right).multiplyScalar(0.5);
    const up = target.clone().normalize();
    const ahead = up.clone().cross(right.clone().sub(left)).normalize();
    const between = left.distanceTo(right);
    const { near, far } = TOWNS_APART;
    const angle = Math.min(apart, (near + (far - near) * Math.min(1, between / COASTS)) * RADIANS);
    aim = { target, up, ahead, distance: Math.max(NEAREST, between / 2 / Math.tan(angle / 2)) };
  }

  /** The place from which we look down at the towns this steeply, in degrees. */
  const lookout = (steep) =>
    aim.target
      .clone()
      .addScaledVector(aim.ahead, -aim.distance * Math.cos(steep * RADIANS))
      .addScaledVector(aim.up, aim.distance * Math.sin(steep * RADIANS));

  /** How far above the towns the horizon then stands in the picture, in degrees. */
  function horizonAbove(steep) {
    const spot = lookout(steep);
    const down = Math.asin(spot.clone().normalize().dot(spot.clone().sub(aim.target).normalize()));
    return (down - Math.acos(1 / spot.length())) / RADIANS;
  }

  /** Where the camera is, and which way it looks. */
  const pose = () => ({
    height: camera.position.length() - 1,
    over: camera.position.clone().normalize(),
    turn: camera.quaternion.clone(),
  });
  function poseAt(spot, target, up) {
    camera.position.copy(spot);
    camera.up.copy(up);
    camera.lookAt(target);
    return pose();
  }
  let start = poseAt(place(START.lat, START.lon, START.height), new Vector3(), UP);
  let end = start;
  /** The first flight comes straight down from space. Later ones rise, look down on their way, and land again. */
  let first = true;
  let seconds = FLIGHT_SECONDS;

  /** Puts the camera somewhere between the start (0) and the end (1) of the flight. */
  function look(part) {
    const progress = part * part * (3 - 2 * part); // sets off gently and lands gently
    // The height changes by the same share every moment, so that the ground comes up evenly.
    let height = start.height * (end.height / start.height) ** progress;
    const way = start.over.angleTo(end.over);
    const between = Math.sin(Math.PI * progress);
    if (!first) height += between * between * way; // The farther it goes, the higher it flies.
    camera.position
      .copy(start.over)
      .lerp(end.over, progress)
      .setLength(1 + height);
    if (first) {
      // Looks down for a while before it lifts its eyes to the horizon.
      camera.quaternion.slerpQuaternions(start.turn, end.turn, progress ** 1.8);
    } else {
      camera.quaternion.slerpQuaternions(start.turn, end.turn, progress);
      // Turns the eyes toward the ground below, without turning around: from halfway up one sees where it goes.
      const sight = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const ground = camera.position.clone().normalize().negate();
      const down = new Quaternion().setFromUnitVectors(sight, ground).multiply(camera.quaternion);
      camera.quaternion.slerp(down, between * Math.min(1, 2 * way));
    }
    camera.updateMatrixWorld();
  }

  let flown = 1;
  let parked = true; // still far above, where the first flight begins
  let fullBeam = 0;
  let tallness = 1;
  const shares = [0, 0];

  return {
    scene,
    camera,
    /** Two other towns. The camera stays where it is until `frame` has worked out where it goes from there. */
    meet(towns) {
      start = pose();
      beams.forEach((mesh, side) => {
        stand(mesh, towns[side]);
      });
      shares.fill(0);
      first = parked;
    },
    /**
     * Fits the picture to the page. `ground` is how far down the towns stand, `tall` how high the beam of a school
     * with all the points reaches, and `apart` how far from each other the towns may stand, all in pixels.
     */
    frame({ width, height, ground, tall, apart }) {
      camera.aspect = width / height;
      camera.setViewOffset(width, height, 0, height / 2 - ground, width, height);
      camera.updateProjectionMatrix();
      tallness = height;
      earth.material.uniforms.ground.value = 1 - ground / height;
      const pixel = (2 * Math.tan((VIEW_ANGLE / 2) * RADIANS)) / height;
      takeAim(2 * Math.atan((apart / 2) * pixel));
      fullBeam = tall * pixel * aim.distance;
      for (const { scale } of beams) scale.set(5 * pixel * aim.distance, scale.y, 5 * pixel * aim.distance);

      // The steeper we look, the higher the horizon. Closes in on the angle that puts it where it fits.
      const goal = Math.atan(tall * HORIZON * pixel) / RADIANS;
      let [flat, steep] = [1, 60];
      for (let i = 0; i < 24; i++) {
        const middle = (flat + steep) / 2;
        if (horizonAbove(middle) < goal) flat = middle;
        else steep = middle;
      }
      end = poseAt(lookout(steep), aim.target, aim.up);
      look(flown);
    },
    /** How many dots are drawn for each pixel. */
    setDots(dots) {
      earth.material.uniforms.height.value = tallness * dots;
    },
    /** Sets off: the first time from far above, and later from wherever the camera is. Says after how many seconds
     * a match may begin. */
    fly() {
      const way = Math.min(1, start.over.angleTo(end.over) / COASTS);
      seconds = first ? FLIGHT_SECONDS : HOP.shortest + (HOP.longest - HOP.shortest) * way;
      [flown, parked] = [0, false];
      look(0);
      return seconds * NEARLY_THERE;
    },
    land() {
      [flown, parked] = [1, false];
      look(1);
    },
    /** Shares the points of a match out between the two beams. */
    share(score) {
      const all = Math.max(score[0] + score[1], FULL_BEAM);
      score.forEach((points, side) => {
        shares[side] = points / all;
      });
    },
    /** Lets time pass. True while something still moves. */
    advance(passed, calm) {
      let moving = false;
      if (flown < 1) {
        flown = Math.min(1, flown + passed / seconds);
        look(flown);
        moving = true;
      }
      beams.forEach((mesh, side) => {
        const goal = Math.max(shares[side] * fullBeam, NOTHING);
        const gap = goal - mesh.scale.y;
        if (Math.abs(gap) < fullBeam / 500 || calm) mesh.scale.y = goal;
        else {
          mesh.scale.y += gap * (1 - Math.exp(-passed / 0.15));
          moving = true;
        }
      });
      return moving;
    },
    /** Where a town is in the picture: across and down, both from 0 to 1. Null while it is out of sight. */
    spot(side) {
      const seen = beams[side].position.clone().project(camera);
      return flown === 1 && seen.z < 1 ? [(seen.x + 1) / 2, (1 - seen.y) / 2] : null;
    },
  };
}
