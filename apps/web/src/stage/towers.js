/**
 * The twenty towers: one for each number, built from blocks like the bars of an equalizer.
 *
 * - Version: 3.0.0 (6 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (plain colors and plain light, and no glow)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: turns heights into blocks, and lets a tower take on its color, fall and stand up again.
 *
 * Inputs: the height of each tower (0 to 1 of a full one), two colors, the size of a block, and orders:
 * light this one, knock that one over, call it back.
 *
 * Outputs: `openTowers()`: a group of meshes, and the orders `meet`, `build`, `light`, `knockOver`, `standUp`,
 * `prepare` and `advance`.
 *
 * Run: used by src/stage/stage.js. The physics (src/engines/tumbler.js) is loaded when the first match starts, or
 * when a fader moves.
 *
 * The graphics card draws all blocks at once: it gets one cube and three lists, which say where each block is, which
 * color it has, and how strong that color is. The shadows, the caps and the empty cells are drawn the same way, each kind
 * at once.
 */
import {
  BoxGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  MeshBasicMaterial,
  ShaderMaterial,
} from 'three';
import { across, BOARD, SHADOW } from './board.js';

/** A full tower has 20 blocks, so in a share of 100% each block is 5 points. */
export const BLOCKS = 20;
export const WIDE = 0.86;
/** The color runs up a tower: each block starts a little later than the one below it. */
const RISE = { each: 0.012, block: 0.18 };

const VERTEX = `
attribute vec3 tint;
attribute float strength;
varying vec3 vTint;
varying vec3 turned;
varying float vStrength;
void main() {
  mat4 pose = modelMatrix * instanceMatrix;
  // The matrix also stretches the cube into a flat block. Its directions must not be stretched.
  vec3 size = vec3(length(pose[0].xyz), length(pose[1].xyz), length(pose[2].xyz));
  turned = mat3(pose) * (normal / (size * size));
  vTint = tint;
  vStrength = strength;
  gl_Position = projectionMatrix * viewMatrix * pose * vec4(position, 1.0);
}`;

// All colors here are those of the screen, as the style sheet writes them. So the front of a tower has exactly the color
// of the marks on the page.
const FRAGMENT = `
varying vec3 vTint;
varying vec3 turned;
varying float vStrength;
const vec3 PAPER = vec3(0.86, 0.87, 0.86);
void main() {
  vec3 color = mix(PAPER, vTint, min(vStrength, 1.0));
  color = mix(color, vec3(1.0), 0.5 * max(0.0, vStrength - 1.0));
  // How much light each side gets: the top most, the front exactly its own color, the bottom least.
  vec3 way = normalize(turned);
  vec3 side = way * way;
  float light = side.x * (way.x > 0.0 ? 0.90 : 0.68) + side.y * (way.y > 0.0 ? 1.35 : 0.45) + side.z;
  gl_FragColor = vec4(color * min(light, 1.0) + (1.0 - color) * max(0.0, light - 1.0), 1.0);
}`;

const PAINT = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT });

/** Cells without a number: a hint of how tall a full tower would be, and no more. */
const EMPTY = new MeshBasicMaterial({ color: 0x0d1214, transparent: true, opacity: 0.055, depthWrite: false });

/** Draws one shape many times: once for each box ({ x, y, z, w, h, d, tint, strength }) in a list. */
function boxes(list, materials) {
  const cube = new BoxGeometry();
  cube.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(list.flatMap(({ tint }) => tint)), 3));
  const strength = new Float32Array(list.map(({ strength: strong }) => strong));
  cube.setAttribute('strength', new InstancedBufferAttribute(strength, 1));
  const poses = new Float32Array(
    list.flatMap(({ x, y, z, w, h, d }) => [w, 0, 0, 0, 0, h, 0, 0, 0, 0, d, 0, x, y, z, 1]),
  );
  const matrix = new InstancedBufferAttribute(poses, 16);
  const meshes = materials.map((look) => {
    const mesh = new InstancedMesh(cube, look, list.length);
    mesh.instanceMatrix = matrix;
    mesh.frustumCulled = false;
    if (look === SHADOW) mesh.renderOrder = -1;
    return mesh;
  });
  return {
    meshes,
    matrix,
    strength: cube.attributes.strength,
    /** Gives the memory on the graphics card back. */
    dispose() {
      for (const thing of [cube, ...meshes]) thing.dispose();
    },
  };
}

export function openTowers({ colors }) {
  const group = new Group();
  const tints = colors.map((color) => new Color().setStyle(color, LinearSRGBColorSpace).toArray());

  let heights = []; // for each lane, for each side: from 0 to 1, or null for a number that nobody published
  let blocks = []; // what falls
  let drawn = null; // the same, for the graphics card
  let caps = null; // the cap on each tower. It marks the number, and stays there when the tower falls.
  let cells = null; // the empty cells above it
  let towers = []; // for each lane, for each side: { first, count, to, clock }
  let tumbler = null;
  let loading = null;
  let missing = false; // The physics did not load.
  let tumbling = false;

  /** Builds everything again, with blocks this far apart and this much air between them. */
  function build(step, gap) {
    for (const old of [drawn, caps, cells]) old?.dispose();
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
        const strength = towers[lane]?.[side].to ?? 0; // A new tower looks like the one it replaces.
        const tower = { first, count: 0, to: strength, from: null, clock: Number.POSITIVE_INFINITY };
        // An unknown number has no tower, and no hint of one either. A zero would have both a cap and empty cells.
        if (height === null) return tower;
        const top = height * full;
        for (let cell = 0; cell < BLOCKS; cell++) {
          const low = cell * step + gap;
          if (cell * step >= top - 1e-6) {
            empty.push({ x, y: low + (step - gap) / 2, z: WIDE / 2, w: WIDE, h: step - gap, d: 0, tint, strength });
            continue;
          }
          // The top block is cut so that the tower ends exactly at its number.
          const high = Math.min((cell + 1) * step, top);
          const bottom = Math.min(low, high - 0.02);
          blocks.push({ x, y: (bottom + high) / 2, z: 0, w: WIDE, h: high - bottom, d: WIDE, tint, strength });
        }
        // Its upper edge is the number too, plus a hair, so that the block inside it is covered. A number close to zero
        // has a flatter cap, because nothing may reach below the shelf.
        const high = Math.max(top, gap);
        const thick = Math.min(step - gap, high);
        const wide = WIDE + 0.01;
        marks.push({ x, y: high - thick / 2 + 0.002, z: 0, w: wide, h: thick, d: wide, tint, strength: 1 });
        return { ...tower, count: blocks.length - first };
      }),
    );
    drawn = boxes(blocks, [PAINT, SHADOW]);
    caps = boxes(marks, [PAINT]);
    cells = boxes(empty, [EMPTY]);
    group.add(...drawn.meshes, ...caps.meshes, ...cells.meshes);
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
        drawn.strength.array[first + i] = from[i] + (to - from[i]) * t;
      }
      fading = true;
    }
    if (fading) drawn.strength.needsUpdate = true;
    return fading;
  }

  return {
    group,
    build,
    /** Takes the numbers of two other schools. Their towers come with the next `build`, and start pale. */
    meet(others) {
      heights = others;
      towers = [];
    },
    prepare,
    /** Sets how strong the color of a tower is: 0 is none, 1 the full color of its school, and more is brighter. */
    light(lane, side, level) {
      const tower = towers[lane][side];
      if (tower.to === level) return;
      tower.to = level;
      tower.from = drawn.strength.array.slice(tower.first, tower.first + tower.count);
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
        tumbling = tumbler.advance(seconds, drawn.matrix.array) > 0;
        drawn.matrix.needsUpdate = true;
      }
      return fading || tumbling;
    },
  };
}
