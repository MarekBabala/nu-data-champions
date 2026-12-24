/**
 * The twenty towers: one for each number, built from blocks that light up like an equalizer.
 *
 * - Version: 2.0.0 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 10:43 CST by Marek Babala (new heights for each match; no tower without a number)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: turns heights into blocks, and lets a tower light up, fall and stand up again.
 *
 * Inputs: the height of each tower (0 to 1 of a full one), two colors, the size of a block, and orders:
 * light this one, knock that one over, call it back.
 *
 * Outputs: `openTowers()`: a group of meshes, and the orders `build`, `light`, `knockOver`, `standUp`,
 * `prepare` and `advance`.
 *
 * Run: used by src/stage/stage.js. The physics (src/engines/tumbler.js) is loaded when the first match starts, or
 * when a fader moves.
 *
 * All blocks are drawn with one single call. The graphics card gets one cube and three lists: where each
 * block is, which color it has, and how brightly it shines.
 */
import {
  BoxGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  ShaderMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { across, BOARD } from './board.js';

/** A full tower has 20 blocks, so in a share of 100% each block is 5 points. */
export const BLOCKS = 20;
export const WIDE = 0.86;
/** The light runs up a tower: each block starts a little later than the one below it. */
const RISE = { each: 0.012, block: 0.18 };

const VERTEX = `
attribute vec3 tint;
attribute float glow;
varying vec3 vTint;
varying vec3 spot;
varying vec3 turned;
varying vec3 local;
varying float lid;
varying float shine;
void main() {
  mat4 pose = modelMatrix * instanceMatrix;
  // The matrix also stretches the cube into a flat block. Its directions must not be stretched.
  vec3 size = vec3(length(pose[0].xyz), length(pose[1].xyz), length(pose[2].xyz));
  turned = mat3(pose) * (normal / (size * size));
  spot = (pose * vec4(position, 1.0)).xyz;
  local = abs(position);
  lid = abs(normal.y);
  vTint = tint;
  shine = glow;
  gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
}`;

const FRAGMENT = `
uniform bool mirror;
varying vec3 vTint;
varying vec3 spot;
varying vec3 turned;
varying vec3 local;
varying float lid;
varying float shine;
void main() {
  float strength = 1.0;
  if (mirror) {
    // A reflection exists only under the board, and only where we look through the board at it.
    if (spot.y > 0.0) discard;
    vec3 glass = mix(cameraPosition, spot, cameraPosition.y / (cameraPosition.y - spot.y));
    if (abs(glass.x) > ${(BOARD.width / 2).toFixed(1)} || abs(glass.z) > ${(BOARD.depth / 2).toFixed(1)}) discard;
    strength = exp(spot.y * 0.45);
  }
  vec3 toEye = normalize(cameraPosition - spot);
  float edge = pow(max(0.0, 1.0 - abs(dot(normalize(turned), toEye))), 3.0);
  // Like a lamp behind frosted glass: brightest in the middle of each face.
  float outward = local.x + local.y + local.z - max(local.x, max(local.y, local.z));
  float lamp = 1.05 - 0.45 * outward * outward;
  // Only the sides give light. The dark tops are what we see in the gaps between the blocks.
  lamp *= 1.0 - 0.8 * lid;
  vec3 color = vTint * (0.02 + shine * lamp) + vec3(0.45, 0.60, 1.00) * edge * 0.03;
  gl_FragColor = vec4(color * strength, 1.0);
}`;

const material = (mirror) =>
  new ShaderMaterial({ uniforms: { mirror: { value: mirror } }, vertexShader: VERTEX, fragmentShader: FRAGMENT });

/** Cells without light: a hint of how tall a full tower would be, and no more. */
const EMPTY = new MeshBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.045, depthWrite: false });

/** Draws one shape many times: once for each box ({ x, y, z, w, h, d, tint, glow }) in a list. */
function boxes(cube, list, materials) {
  cube.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(list.flatMap(({ tint }) => tint)), 3));
  cube.setAttribute('glow', new InstancedBufferAttribute(new Float32Array(list.map(({ glow }) => glow)), 1));
  const poses = new Float32Array(
    list.flatMap(({ x, y, z, w, h, d }) => [w, 0, 0, 0, 0, h, 0, 0, 0, 0, d, 0, x, y, z, 1]),
  );
  const matrix = new InstancedBufferAttribute(poses, 16);
  const meshes = materials.map((look, i) => {
    const mesh = new InstancedMesh(cube, look, list.length);
    mesh.instanceMatrix = matrix;
    mesh.frustumCulled = false;
    if (i === 1) mesh.scale.y = -1; // the reflection: the same boxes upside down
    return mesh;
  });
  return {
    meshes,
    matrix,
    glow: cube.attributes.glow,
    /** Gives the memory on the graphics card back. */
    dispose() {
      for (const thing of [cube, ...meshes]) thing.dispose();
    },
  };
}

export function openTowers({ colors }) {
  const group = new Group();
  const materials = [material(false), material(true)];
  const tints = colors.map((color) => new Color(color).toArray());

  let heights = []; // for each lane, for each side: from 0 to 1, or null for a number that nobody published
  let blocks = []; // what falls
  let lit = null; // the same, as drawn
  let lines = null; // the line at the top of each tower, which stays when the tower falls
  let cells = null; // the cells above it, without light
  let towers = []; // for each lane, for each side: { first, count, to, clock }
  let tumbler = null;
  let loading = null;
  let missing = false; // The physics did not load.
  let tumbling = false;

  /** Builds everything again, with blocks this far apart and this much air between them. */
  function build(step, gap) {
    for (const old of [lit, lines, cells]) old?.dispose();
    group.clear();
    tumbler?.close();
    [tumbler, loading, tumbling] = [null, null, false];
    blocks = [];
    const [marks, empty] = [[], []];
    const full = step * BLOCKS;

    towers = heights.map((pair, lane) =>
      pair.map((height, side) => {
        const [x, tint] = [across(lane, side), tints[side]];
        const first = blocks.length;
        const glow = towers[lane]?.[side].to ?? 0; // A new tower shines like the one it replaces.
        const tower = { first, count: 0, to: glow, from: null, clock: Number.POSITIVE_INFINITY };
        // An unknown number has no tower, and no hint of one either. A zero would have both an edge and empty cells.
        if (height === null) return tower;
        const top = height * full;
        for (let cell = 0; cell < BLOCKS; cell++) {
          const low = cell * step + gap;
          if (cell * step >= top - 1e-6) {
            empty.push({ x, y: low + (step - gap) / 2, z: 0, w: WIDE, h: step - gap, d: WIDE, tint, glow: 0 });
            continue;
          }
          // The top block is cut so that the tower ends exactly at its number.
          const high = Math.min((cell + 1) * step, top);
          const bottom = Math.min(low, high - 0.02);
          blocks.push({ x, y: (bottom + high) / 2, z: 0, w: WIDE, h: high - bottom, d: WIDE, tint, glow });
        }
        // A thin frame around the upper edge. Its top is the number too (plus a hair, so that it is seen).
        marks.push({ x, y: top - 0.013, z: 0, w: WIDE * 1.06, h: 0.03, d: WIDE * 1.06, tint, glow: 5 });
        return { ...tower, count: blocks.length - first };
      }),
    );
    lit = boxes(new RoundedBoxGeometry(1, 1, 1, 1, 0.09), blocks, materials);
    lines = boxes(new BoxGeometry(), marks, materials);
    cells = boxes(new BoxGeometry(), empty, [EMPTY]);
    group.add(...lit.meshes, ...lines.meshes, ...cells.meshes);
  }

  async function load() {
    const mine = blocks;
    const { openTumbler } = await import('../engines/tumbler.js');
    const opened = await openTumbler({ ...BOARD, blocks: mine });
    if (mine === blocks) tumbler = opened;
    else opened.close(); // The window changed its size in the meantime, and these blocks are gone.
  }

  /** Loads the physics and tells it about the blocks. Only the first call does the work. If that goes wrong nothing
   * falls on this visit, and nobody asks for the file again: no move of a fader, and no new size of the window. */
  function prepare() {
    if (!missing) {
      loading ??= load().catch((problem) => {
        missing = true;
        console.warn('Nothing will fall, because the physics did not load:', problem);
      });
    }
    return loading;
  }

  function fade(seconds) {
    let fading = false;
    for (const tower of towers.flat()) {
      const { first, count, to, from, clock } = tower;
      if (clock > RISE.block + RISE.each * count) continue;
      tower.clock += seconds;
      for (let i = 0; i < count; i++) {
        const t = Math.min(1, Math.max(0, (tower.clock - i * RISE.each) / RISE.block));
        lit.glow.array[first + i] = from[i] + (to - from[i]) * t;
      }
      fading = true;
    }
    if (fading) lit.glow.needsUpdate = true;
    return fading;
  }

  return {
    group,
    build,
    /** Takes the numbers of two other schools. Their towers come with the next `build`, and start dark. */
    meet(others) {
      heights = others;
      towers = [];
    },
    prepare,
    /** Sets how brightly a tower shines: 0 is dark glass, 1 is fully lit. */
    light(lane, side, level) {
      const tower = towers[lane][side];
      if (tower.to === level) return;
      tower.to = level;
      tower.from = lit.glow.array.slice(tower.first, tower.first + tower.count);
      tower.clock = 0;
    },
    /** Needs `prepare` first. Without the physics nothing falls. */
    knockOver(lane, side, goat) {
      if (!tumbler) return;
      const { first, count } = towers[lane][side];
      // Toward the viewer and a little outward, away from the other tower of the lane.
      tumbler.knockOver(first, count, [side === 0 ? -0.3 : 0.3, 0.95], goat);
      tumbling = true;
    },
    standUp(lane, side) {
      if (!tumbler) return;
      const { first, count } = towers[lane][side];
      tumbler.standUp(first, count);
      tumbling = true;
    },
    /** Lets time pass. True while something still moves. */
    advance(seconds) {
      const fading = fade(seconds);
      if (tumbling) {
        tumbling = tumbler.advance(seconds, lit.matrix.array) > 0;
        lit.matrix.needsUpdate = true;
      }
      return fading || tumbling;
    },
  };
}
