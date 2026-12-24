/**
 * The board the towers stand on: dark glass, squares, and a lane of light for each measure in play.
 *
 * - Version: 1.0.1 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:20 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 04:56 CST by Marek Babala (no division by zero in the shader)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: gives the match a floor, and says in one place where everything on it stands. The board itself
 * is scenery. A lane lights up when its fader is not at zero.
 *
 * Inputs: which lanes are in play.
 *
 * Outputs: the sizes and places that towers.js and stage.js use, and `openBoard()`: a mesh with `play`.
 *
 * Run: used by src/stage/stage.js
 */
import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';

/** One square, in metres. A lane is two squares wide, one for each school. */
const SQUARE = 1.2;
export const LANES = 10;
export const LANE = 2 * SQUARE;
export const BOARD = { width: LANES * LANE, depth: 5 * SQUARE };

/** How far across the board the tower of a school stands. The two in a lane stand close together. */
export const across = (lane, side) => (lane - (LANES - 1) / 2) * LANE + (side - 0.5);

const VERTEX = `
varying vec2 spot;
void main() {
  spot = uv * vec2(${BOARD.width.toFixed(1)}, ${BOARD.depth.toFixed(1)});
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform float lanes[${LANES}];
varying vec2 spot;
const vec2 SIZE = vec2(${BOARD.width.toFixed(1)}, ${BOARD.depth.toFixed(1)});

// 1 on a line, 0 beside it, and never thinner than a pixel.
float line(float away, float thick) {
  float soft = max(fwidth(away), 0.0001);
  return 1.0 - smoothstep(thick, thick + soft, away);
}

void main() {
  vec2 square = floor(spot / ${SQUARE.toFixed(1)});
  float light = mod(square.x + square.y, 2.0);
  vec3 color = mix(vec3(0.004, 0.006, 0.014), vec3(0.020, 0.028, 0.050), light);

  int lane = int(clamp(spot.x / ${LANE.toFixed(1)}, 0.0, ${(LANES - 1).toFixed(1)}));
  float toBorder = abs(fract(spot.x / ${LANE.toFixed(1)} - 0.5) - 0.5) * ${LANE.toFixed(1)};
  color += vec3(0.03, 0.10, 0.13) * lanes[lane] * (0.5 + light);
  color += vec3(0.10, 0.15, 0.22) * line(toBorder, 0.015);

  vec2 toEdge = min(spot, SIZE - spot);
  color += vec3(0.35, 0.60, 0.75) * line(min(toEdge.x, toEdge.y), 0.03);
  gl_FragColor = vec4(color, 0.80);
}`;

export function openBoard() {
  const lanes = new Array(LANES).fill(0);
  const board = new Mesh(
    new PlaneGeometry(BOARD.width, BOARD.depth).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      uniforms: { lanes: { value: lanes } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
    }),
  );
  return {
    mesh: board,
    /** Lights the lanes whose fader is not at zero. */
    play(mix) {
      mix.forEach((fader, lane) => {
        lanes[lane] = fader === 0 ? 0 : 1;
      });
    },
  };
}
