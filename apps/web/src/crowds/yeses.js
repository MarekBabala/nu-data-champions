/**
 * Lets visitors look at one school after the other in “Two times yes”.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:17 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:17 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the rectangle says more than the dot: how much of all the asking ends with a yes from both. It has to follow
 * whoever points at a school, also with a finger, which covers more than one dot.
 *
 * Inputs: the HTML of src/crowds/yeses.astro with the counts of each school, a pointer over the graph, and the menu.
 *
 * Outputs: the rectangle, the two numbers at its corners and the sentence, for the school that is chosen.
 *
 * Run: loaded by src/crowds/yeses.astro
 */

import { speak } from '../speak.js';
import { edge, pale } from './colors.js';
import { bothYes } from './words.js';
import { covered, spot } from './yeses-scale.js';

const box = document.querySelector('#yeses');
const menu = box.querySelector('select');
const ground = box.querySelector('.ground');
const share = box.querySelector('.share');
const told = box.querySelector('#yeses-told');
/** The numbers at the edge of the graph: which way they count, and what they say. */
const ticks = ['across', 'upwards'].flatMap((way) =>
  [...box.querySelectorAll(`[data-${way}]`)].map((sign) => ({ sign, way, number: Number(sign.dataset[way]) })),
);
const [across, upwards] = ['.read.across', '.read.upwards'].map((which) => box.querySelector(which));
/** A pointer chooses the next school, if there is one within so many pixels. */
const REACH = 48;

const schools = [...box.querySelectorAll('.school')].map((sign) => {
  const { school: name, applied, selected, came, main } = sign.dataset;
  const counts = { name, applied: Number(applied), selected: Number(selected), came: Number(came) };
  return { ...counts, sign, main, at: spot(counts) };
});

const set = (element, values) => {
  for (const [name, value] of Object.entries(values)) element.setAttribute(name, value);
};

function choose(name) {
  const school = schools.find((one) => one.name === name);
  if (school.sign.hasAttribute('data-chosen')) return;
  for (const { sign } of schools) sign.toggleAttribute('data-chosen', sign === school.sign);
  // What lies last lies on top.
  across.before(school.sign);
  const { at, main } = school;
  set(share, { y: at.top, width: at.left, height: at.high, fill: pale(main), stroke: edge(main) });
  set(across, { x: at.left });
  set(upwards, { y: at.top });
  across.querySelector('text').textContent = at.across;
  upwards.querySelector('text').textContent = at.upwards;
  for (const { sign, way, number } of ticks) sign.toggleAttribute('data-covered', covered(number, at[way]) === '');
  told.textContent = bothYes(school);
  speak(box.querySelector('#yeses-spoken'), bothYes(school));
  menu.value = name;
}

for (const event of ['pointermove', 'pointerdown'])
  ground.addEventListener(event, ({ clientX, clientY }) => {
    const { left, top, width, height } = ground.getBoundingClientRect();
    const away = ({ at }) =>
      Math.hypot(
        left + (width * Number.parseFloat(at.left)) / 100 - clientX,
        top + (height * Number.parseFloat(at.top)) / 100 - clientY,
      );
    const next = schools.reduce((one, other) => (away(other) < away(one) ? other : one));
    if (away(next) < REACH) choose(next.name);
  });
menu.addEventListener('change', () => choose(menu.value));
// Firefox keeps what was chosen before the page was loaded again.
choose(menu.value);
