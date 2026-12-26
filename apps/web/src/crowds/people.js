/**
 * Draws the people: one figure for every application, more than a million at once.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:18 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (people stand in slices too, and graduates get a cap)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: a circle says "many". Only when you come down to it and find that it is made of people do you feel how many.
 * So nothing here stands for ten or for a thousand: each application has its own figure and its own place.
 *
 * Inputs: a canvas. For each picture the crowds (where, how many, how many of them selected and came, how many belong to the
 * smaller of two groups, their colors), the eye of the visitor, how far the story is, and how far the rings have become
 * slices.
 *
 * Outputs: the picture. It never decides or counts anything: the graphics card gets the three numbers of each school from
 * the page and draws that many figures.
 *
 * Run: loaded by src/crowds/crowds.js
 */
import { GRAY, INK, PAPER, pale, parts } from './colors.js';

/** How wide the eye opens, from top to bottom, in radians. */
export const OPEN = 0.66;
/** One figure has the room of a square with this side. Everything below is measured in these steps. */
export const STEP = Math.SQRT2;
/** From this many steps down the eye begins to lift towards the horizon, and here it has arrived. */
const HIGH = 900;
export const LOW = 9;

/**
 * Where figure number `k` of a crowd stands: like the seeds of a sunflower, each a golden angle further and a little
 * further out. So every circle is full and even, however many people are in it.
 *
 * In the order of their numbers the ones who came stand in the middle, the other selected ones around them, and the rest
 * outside. Before anybody has decided they all stand mixed: `mixed` gives each number another place, and no place twice.
 */
const PEOPLE = `#version 300 es
precision highp float;
precision highp int;
uniform mat4 eye;
uniform vec2 middle;          // of this crowd, in steps from the point we look at
uniform uvec3 people;         // applied, selected, came
uniform uint parted;          // so many belong to the first of two groups. 0: there is only one
uniform uint mask;            // the next power of two, less one
uniform float gathered;       // 0: all stand mixed. 1: everybody has walked to the others with the same answer
uniform float selected;       // 0 to 1: how many of the selected know it already
uniform float came;           // 0 to 1: how many of them have decided
uniform float sliced;         // 0: the same answers stand in rings. 1: they stand in the slices of a pie
uniform float focal, dots;    // how large one step is at a distance of one, and how many dots a pixel has
uniform vec3 gray, palest, full, head, ink;
out vec3 body, top, cap;
out float figure, cover;

vec2 place(uint k) {
  float far = sqrt((float(k) + 0.5) * 2.0 / 3.14159265);
  // The golden angle in two parts. A single product would lose its last digits in a large crowd.
  float turn = fract(fract(float(k >> 9u) * 0.566597786) + fract(float(k & 511u) * 0.381966011));
  return far * vec2(cos(6.283185307 * turn), sin(6.283185307 * turn));
}

// The same circle, cut like a pie: whoever came has the first slice, clockwise from the top, then the other selected ones,
// then the rest. Everybody still has the same room, so each slice is as large as its number of people.
//
// Or it is parted in two groups. Then each has a slice of its own, and is filled from the middle: first with those of the
// group who made it, then with the others. How far out the color reaches says how many made it, for both on one scale.
vec2 slice(uint k) {
  uint from, own, all;
  if (parted == 0u) {
    uvec2 part = k < people.z ? uvec2(0u, people.z) : k < people.y ? uvec2(people.z, people.y) : uvec2(people.y, people.x);
    from = part.x;
    own = k - part.x;
    all = part.y - part.x;
  } else {
    uint missed = parted - people.z; // so many of the first group did not make it
    bool made = k < people.y;
    bool first = made ? k < people.z : k - people.y < missed;
    own = made ? (first ? k : k - people.z) : first ? k - people.y + people.z : k - missed - people.z;
    from = first ? 0u : parted;
    all = first ? parted : people.x - parted;
  }
  float far = sqrt((float(own) + 0.5) / float(all) * float(people.x) * 2.0 / 3.14159265);
  float across = fract(fract(float(own >> 9u) * 0.433402240) + fract(float(own & 511u) * 0.6180339887));
  float turn = (float(from) + across * float(all)) / float(people.x) * 6.283185307;
  return far * vec2(sin(turn), cos(turn));
}

uint mixed(uint k) {
  uint high = mask >> 1u;
  do { // Each step can be undone, so two numbers never end at the same place.
    k = (k * 0x9E3779B1u + 0x7F4A7C15u) & mask;
    k ^= k >> 7u;
    k = (k * 0x85EBCA6Bu + high) & mask;
    k ^= k >> 5u;
    k = (k * 0xC2B2AE35u) & mask;
    k ^= k >> 9u;
  } while (k >= people.x);
  return k;
}

float chance(uint k) {
  k = (k ^ 61u) ^ (k >> 16u);
  k *= 9u;
  k ^= k >> 4u;
  k *= 0x27d4eb2du;
  k ^= k >> 15u;
  return float(k >> 8u) / 16777216.0;
}

void main() {
  uint k = uint(gl_VertexID);
  float own = chance(k * 3u + people.x), other = chance(k * 7u + 11u);
  bool wanted = k < people.y, comes = k < people.z;

  float walk = clamp((gathered * 1.45 - own * 0.45), 0.0, 1.0);
  walk = walk * walk * (3.0 - 2.0 * walk);
  vec2 at = middle + mix(place(mixed(k)), mix(place(k), slice(k), sliced), walk) + (vec2(other, fract(own * 37.3)) - 0.5) * 0.95;
  gl_Position = eye * vec4(at, 0.0, 1.0);

  // From far away a dot that covers as much as its place. Near by a figure, a little larger or smaller than the next one.
  // The students are fewer, so each of their dots is seen by itself. They are wide enough to hide most of the paper.
  float far = focal * (parted > 0u ? 1.65 : 1.13) / gl_Position.w;
  float tall = focal * (1.75 + 0.4 * fract(own * 53.0)) / gl_Position.w;
  figure = smoothstep(7.0, 16.0, tall / dots);
  float size = mix(far, tall, figure);
  gl_PointSize = max(size, 1.0);
  cover = min(1.0, far * far / (gl_PointSize * gl_PointSize) * 4.2);

  float light = 0.94 + 0.12 * fract(own * 17.0);
  float knows = smoothstep(0.0, 0.12, selected * 1.12 - own);
  float decided = smoothstep(0.0, 0.12, came * 1.12 - other);
  vec3 quiet = gray * mix(1.0, light, figure);
  vec3 coat = wanted ? mix(quiet, mix(palest, full, comes ? decided : 0.0) * mix(1.0, light, figure), knows) : quiet;
  body = coat;
  vec3 plain = mix(coat, vec3(1.0), 0.18);
  // Whoever comes puts on a cap in the second color of the school. And so does everybody who finished.
  float own_cap = !wanted ? 0.0 : parted > 0u ? knows : comes ? knows * decided : 0.0;
  cap = mix(plain, head, own_cap);
  top = mix(plain, mix(coat, vec3(1.0), 0.5), own_cap);
}`;

const FIGURE = `#version 300 es
precision highp float;
uniform vec3 ink;
in vec3 body, top, cap;
in float figure, cover;
out vec4 color;

float box(vec2 at, vec2 half_, float round_) {
  vec2 away = abs(at) - half_;
  return length(max(away, 0.0)) + min(max(away.x, away.y), 0.0) - round_;
}

void main() {
  vec2 at = gl_PointCoord * 2.0 - 1.0;
  if (figure < 0.5) {
    float seen = (1.0 - smoothstep(0.8, 1.0, length(at))) * cover;
    color = vec4(body * seen, seen);
    return;
  }
  // A head, a coat that widens downwards, and two legs. Each is a distance: below zero is inside.
  float skull = length(at - vec2(0.0, -0.66)) - 0.19;
  vec2 waist = at - vec2(0.0, 0.06);
  waist.x /= 1.0 + 0.22 * waist.y;
  float coat = box(waist, vec2(0.13, 0.24), 0.17);
  float legs = box(vec2(abs(at.x) - 0.115, at.y - 0.66), vec2(0.045, 0.24), 0.045);
  float seen = clamp(0.5 - min(skull, min(coat, legs)) / fwidth(at.x), 0.0, 1.0);
  if (seen < 0.05) discard;
  // The light comes from the left.
  float side = at.x * 0.5 + 0.5;
  vec3 shade = skull < coat && skull < legs ? mix(cap, top, step(-0.67, at.y)) * (1.03 - 0.18 * side)
    : coat < legs ? body * (1.05 - 0.26 * side) : mix(body, ink, 0.5);
  color = vec4(shade * seen, seen);
}`;

function build(gl) {
  const program = gl.createProgram();
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, PEOPLE],
    [gl.FRAGMENT_SHADER, FIGURE],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const reasons = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
    throw new Error(`The people cannot be drawn here: ${[gl.getProgramInfoLog(program), ...reasons].join(' ')}`);
  }
  return program;
}

function multiply(one, two) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1)
    for (let row = 0; row < 4; row += 1)
      for (let k = 0; k < 4; k += 1) out[4 * column + row] += two[4 * column + k] * one[4 * k + row];
  return out;
}

/** How far the eye has lifted from straight down, in radians, at this height in steps. */
export function lifted(height) {
  const way = Math.log(height / 7) / Math.log(HIGH / 7);
  return 1.42 * (1 - Math.min(1, Math.max(0, way))) ** 0.55;
}

/** The eye looks at the point 0, 0 from so many steps away. */
function eyeAt(height, shape) {
  const lift = lifted(height);
  const [sine, cosine] = [Math.sin(lift), Math.cos(lift)];
  const [near, far, wide] = [height * 0.04, height * 30 + 4000, 1 / Math.tan(OPEN / 2)];
  const lens = [wide / shape, 0, 0, 0, 0, wide, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0];
  lens.push((2 * far * near) / (near - far), 0);
  const [x, y, z] = [
    [1, 0, 0],
    [0, cosine, sine],
    [0, -sine, cosine],
  ];
  // Close to the ground it stands a little higher than the point it looks at, as people do.
  const at = [0, z[1] * height, z[2] * height + (height < 60 ? 0.7 : 0)];
  const back = (axis) => -(axis[0] * at[0] + axis[1] * at[1] + axis[2] * at[2]);
  return multiply(lens, [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, back(x), back(y), back(z), 1]);
}

/** Which spot on the ground is seen at `x`, `y` of the picture (from -1 to 1, up is more), in steps from the point the eye
 * looks at. Above the horizon there is none. */
export function groundAt(height, shape, x, y) {
  const lift = lifted(height);
  const [sine, cosine, wide] = [Math.sin(lift), Math.cos(lift), Math.tan(OPEN / 2)];
  const [up, sinks] = [y * wide * cosine + sine, y * wide * sine - cosine];
  if (sinks > -0.01) return null;
  const far = (cosine * height + (height < 60 ? 0.7 : 0)) / -sinks;
  return [far * x * wide * shape, far * up - sine * height];
}

/** The other way round: where a spot on the ground is in the picture, from -1 to 1. Behind the eye there is none. */
export function seenAt(height, shape, right, ahead) {
  const lift = lifted(height);
  const [sine, cosine, wide] = [Math.sin(lift), Math.cos(lift), Math.tan(OPEN / 2)];
  const [along, below] = [ahead + sine * height, -(cosine * height + (height < 60 ? 0.7 : 0))];
  const far = along * sine - below * cosine;
  return far > 0 ? [right / (far * wide * shape), (along * cosine + below * sine) / (far * wide)] : null;
}

/** From how far away a picture that is `tall` pixels high shows everything in its true size. */
export const homeHeight = (tall) => tall / 2 / Math.tan(OPEN / 2);

/** `changed` is told `false` when the graphics card is taken away from the page, and `true` when it is back. */
export function openPeople(canvas, changed) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This browser has no WebGL 2.');
  let program;
  let at;
  /** Everything the graphics card has to know once, and again after it was taken away from the page. */
  function prepare() {
    program = build(gl);
    at = new Proxy({}, { get: (seen, name) => (seen[name] ??= gl.getUniformLocation(program, name)) });
    gl.bindVertexArray(gl.createVertexArray()); // It stays empty: a figure is known by its number alone.
    gl.useProgram(program);
    gl.uniform3fv(at.gray, parts(GRAY));
    gl.uniform3fv(at.ink, parts(INK));
    gl.clearColor(0, 0, 0, 0);
  }
  prepare();
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault(); // This asks for it back.
    changed(false);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    prepare();
    changed(true);
  });

  return {
    /**
     * One picture. `crowds` stand where they stand on the canvas, in pixels from its upper left corner. The eye looks at
     * `look` from `eye` pixels away. `story` says how far things are: gathered, selected and came, each from 0 to 1.
     * `share` is the part of the people that is drawn, for a try.
     */
    draw({ width, height, dots, crowds, look, eye, story, near }, share = 1) {
      const [across, down] = [Math.round(width * dots), Math.round(height * dots)];
      if (canvas.width !== across || canvas.height !== down) Object.assign(canvas, { width: across, height: down });
      gl.viewport(0, 0, across, down);
      if (near) gl.clearColor(...parts(PAPER), 1);
      else gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Far away the dots lie over each other like paint. Near by one figure hides the next, so they need their depth.
      for (const [what, on] of [
        [gl.BLEND, !near],
        [gl.DEPTH_TEST, near],
        [gl.SAMPLE_ALPHA_TO_COVERAGE, near],
      ])
        on ? gl.enable(what) : gl.disable(what);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(at.gathered, story.gathered);
      gl.uniform1f(at.selected, story.selected);
      gl.uniform1f(at.came, story.came);
      gl.uniform1f(at.sliced, story.sliced ?? 0);
      gl.uniform1f(at.dots, dots);
      gl.uniform1f(at.focal, homeHeight(down));
      for (const { x, y, size, applied, selected, came, parted = 0, main, second } of crowds) {
        const step = Math.sqrt((Math.PI * size * size) / applied) / STEP; // in pixels
        gl.uniformMatrix4fv(at.eye, false, eyeAt(eye / step, width / height));
        gl.uniform2f(at.middle, (x - look.x) / step, (look.y - y) / step);
        gl.uniform3ui(at.people, applied, selected, came);
        gl.uniform1ui(at.parted, parted);
        gl.uniform1ui(at.mask, 2 ** Math.ceil(Math.log2(applied)) - 1);
        gl.uniform3fv(at.full, parts(main));
        gl.uniform3fv(at.palest, parts(pale(main)));
        gl.uniform3fv(at.head, parts(second));
        gl.drawArrays(gl.POINTS, 0, Math.ceil(applied * share));
      }
    },
    /** Draws this share of the people, waits until they are really there, and says how long it took, in milliseconds. */
    measure(picture, share) {
      const begun = performance.now();
      this.draw(picture, share);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - begun;
    },
  };
}
