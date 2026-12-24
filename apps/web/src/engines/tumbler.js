/**
 * The door to the tumbler.
 *
 * - Version: 1.1.1 (2 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:07 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 07:10 CST by Marek Babala (says exactly when it is loaded)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: lets the 3D scene knock towers over and call them back, with the physics done in Rust. It is
 * loaded when the first match starts, or when a fader moves before that (rule WEB-6).
 *
 * Inputs: blocks (where, and how big), pushes, the goat dial, and time. No schools and no numbers.
 *
 * Outputs: `openTumbler()`: an object with `knockOver`, `standUp`, `close`, and `advance`, which also copies
 * where every block is now into the list it is given.
 *
 * Run: loaded by src/stage/towers.js; needs `scripts/build-wasm.sh` first
 */
import init, { Tumbler } from '../wasm/tumbler/tumbler.js';
import url from '../wasm/tumbler/tumbler_bg.wasm?url';

const FLOATS_PER_BLOCK = 16;

export async function openTumbler({ width, depth, blocks }) {
  const wasm = await init({ module_or_path: url });
  const tumbler = new Tumbler(width, depth, 2027);
  for (const { x, y, z, w, h, d } of blocks) tumbler.add_block(x, y, z, w, h, d);

  return {
    knockOver(first, count, [pushX, pushZ], goat) {
      tumbler.knock_over(first, count, pushX, pushZ, goat);
    },
    standUp(first, count) {
      tumbler.stand_up(first, count);
    },
    /** Lets time pass. Fills `matrices` and says how many blocks still move. */
    advance(seconds, matrices) {
      const moving = tumbler.advance(seconds);
      matrices.set(new Float32Array(wasm.memory.buffer, tumbler.matrices_ptr(), blocks.length * FLOATS_PER_BLOCK));
      return moving;
    },
    /** Gives the memory back. */
    close: () => tumbler.free(),
  };
}
