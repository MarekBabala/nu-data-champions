/**
 * The shelf the towers stand on, and the shadows they throw on it.
 *
 * - Version: 2.0.0 (2 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (a shelf in daylight instead of a glowing board)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: gives the match a floor, and says in one place where everything on it stands. The shelf itself is scenery.
 * The part of it below a measure is darker while that measure's fader is not at zero.
 *
 * Inputs: which lanes are in play.
 *
 * Outputs: the sizes and places that towers.js and stage.js use; `openBoard()`: a mesh with `play`; and `SHADOW`, a
 * material that presses whatever wears it flat onto the shelf.
 *
 * Run: used by src/stage/stage.js and src/stage/towers.js
 *
 * Shelf and shadows are only a darker or lighter veil. What lies behind them is the panel of the page itself.
 */
import { Mesh, NotEqualStencilFunc, PlaneGeometry, ReplaceStencilOp, ShaderMaterial } from 'three';

export const LANES = 10;
/** In metres, like everything here. */
export const LANE = 2.4;
export const BOARD = { width: LANES * LANE, depth: 6 };

/** How far across the board the tower of a school stands. The two in a lane stand close together. */
export const across = (lane, side) => (lane - (LANES - 1) / 2) * LANE + (side - 0.5);

const VERTEX = `
varying vec2 spot;
void main() {
  spot = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform float lanes[${LANES}];
varying vec2 spot;
void main() {
  int lane = int(clamp(spot.x / ${LANE.toFixed(1)} + ${(LANES / 2).toFixed(1)}, 0.0, ${(LANES - 1).toFixed(1)}));
  // Darker toward the back, where less light comes in.
  float back = 0.5 - spot.y / ${BOARD.depth.toFixed(1)};
  gl_FragColor = vec4(0.05, 0.07, 0.08, 0.05 + 0.05 * back + 0.10 * lanes[lane]);
}`;

/** The light comes from above and a little from the front. So for each metre that something is high, its shadow lies this
 * far to the back, and behind a tower nobody sees it. From the side the shadows of tall towers would run into the next
 * lanes, and look like a mistake there. */
const FALLS = -0.12;

const FLAT = `
varying vec2 spot;
void main() {
  vec3 high = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
  spot = high.xz + max(0.0, high.y) * vec2(0.0, ${FALLS});
  gl_Position = projectionMatrix * viewMatrix * vec4(spot.x, 0.0, spot.y, 1.0);
}`;

const DARK = `
varying vec2 spot;
void main() {
  if (abs(spot.x) > ${(BOARD.width / 2).toFixed(1)} || abs(spot.y) > ${(BOARD.depth / 2).toFixed(1)}) discard;
  gl_FragColor = vec4(0.05, 0.07, 0.08, 0.22);
}`;

/** Two shadows on one spot are not darker than one. The stencil remembers where there is one already. */
export const SHADOW = new ShaderMaterial({
  vertexShader: FLAT,
  fragmentShader: DARK,
  transparent: true,
  depthWrite: false,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: NotEqualStencilFunc,
  stencilZPass: ReplaceStencilOp,
});

export function openBoard() {
  const lanes = new Array(LANES).fill(0);
  const board = new Mesh(
    new PlaneGeometry(BOARD.width, BOARD.depth).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      uniforms: { lanes: { value: lanes } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    }),
  );
  board.renderOrder = -2; // first the shelf, and then the shadows on it
  return {
    mesh: board,
    /** Marks the lanes whose fader is not at zero. */
    play(mix) {
      mix.forEach((fader, lane) => {
        lanes[lane] = fader === 0 ? 0 : 1;
      });
    },
  };
}
