/**
 * The way through the air from one place above the crowds to another.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 00:55 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 00:55 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: whoever flies straight from one crowd to the next, close above the ground, sees only a blur and does not know
 * where they are. So the way rises until both places are in sight and comes down again, and the ground passes below at
 * the same speed all the time.
 *
 * Inputs: two places, each with x and y in pixels on the map and its height above it.
 *
 * Outputs: how long the way is, and where the eye is after a share of it. It draws nothing.
 *
 * Run: used by src/crowds/crowds.js. The curve is from "Smooth and Efficient Zooming and Panning" by Jarke J. van Wijk
 * and Wim A. A. Nuij, 2003.
 */
import { OPEN } from './people.js';

/** How much rather it flies far than high. With a larger number it rises higher. */
const BEND = 1.15;
/** So much of the map the eye sees from a height of one, from top to bottom. */
const SEEN = 2 * Math.tan(OPEN / 2);

/** The length of the way is measured in what the eye sees: 1 is about as much as one full view. */
export function wayBetween(from, to) {
  const [across, down] = [to.x - from.x, to.y - from.y];
  const far = Math.hypot(across, down);
  const [first, last] = [from.high * SEEN, to.high * SEEN];
  if (far < 1e-6 * Math.max(first, last)) {
    // Straight up or down. The height changes by the same share in every moment, or the last part would be over at once.
    const length = Math.abs(Math.log(last / first)) / BEND;
    return { length, at: (share) => ({ x: from.x, y: from.y, high: from.high * (to.high / from.high) ** share }) };
  }
  const bent = BEND ** 2 * far;
  const lean = (wide, sign) => -Math.asinh((last ** 2 - first ** 2 + sign * bent ** 2) / (2 * wide * bent));
  const [start, end] = [lean(first, 1), lean(last, -1)];
  const at = (share) => {
    const here = start + share * (end - start);
    // The same as first * (cosh(start) * tanh(here) - sinh(start)) / bent, but exact for two places close together.
    const gone = (first * Math.sinh(here - start)) / (Math.cosh(here) * bent);
    return {
      x: from.x + gone * across,
      y: from.y + gone * down,
      high: (from.high * Math.cosh(start)) / Math.cosh(here),
    };
  };
  return { length: (end - start) / BEND, at };
}
