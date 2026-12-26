/**
 * Moves the faders of the two large desks, and follows one thing through all 18.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:36 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:36 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: two schools can be compared fader by fader, and one question can be asked of all: who looks at the essay? The
 * answer is seen at once on every desk, and stands in a sentence.
 *
 * Inputs: what src/desks/desks.astro wrote into the page, and what a visitor chooses, presses or points at.
 *
 * Outputs: the two large desks, their sentences, and the faders of one thing in color while the others step back.
 *
 * Run: loaded by src/desks/desks.astro
 */

import { edge } from '../crowds/colors.js';
import { speak } from '../speak.js';
import { fill, LEVELS, THINGS } from './things.js';
import { deskInWords, deskSays, thingSays, together } from './words.js';

const box = document.querySelector('#desks');
const thing = box.querySelector('#thing');
const says = box.querySelector('#thing-says');
const spoken = box.querySelector('#desks-spoken');
/** What stands there while nothing is followed: how the small desks are used. */
const usual = says.textContent;

const schools = [...box.querySelectorAll('.every li')].map((item) => {
  // Now the small desks can be pressed. Without this script they are only looked at.
  const small = item.querySelector('.small');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = small.className;
  button.append(...small.childNodes);
  small.replaceWith(button);
  const { school: name, main, levels } = item.dataset;
  return { name, main, levels: [...levels].map(Number), button, level: button.querySelector('.level') };
});
const large = [...box.querySelectorAll('.mixer')].map((desk) => ({
  desk,
  menu: desk.querySelector('select'),
  faders: [...desk.querySelectorAll('.fader-of')],
}));

const say = (element, words) => {
  if (element.textContent !== words) element.textContent = words;
};
const on = ({ menu }) => schools.find(({ name }) => name === menu.value);

/** The two large desks as their menus say. */
function set() {
  const pair = large.map(on);
  for (const [i, { desk, faders }] of large.entries()) {
    const { main, levels } = pair[i];
    for (const [k, fader] of faders.entries()) {
      const { y, height } = fill(levels[k]);
      const color = fader.querySelector('.fill');
      for (const [name, value] of Object.entries({ y, height, fill: main, stroke: edge(main) }))
        color.setAttribute(name, value);
      for (const part of fader.querySelectorAll('.knob, .mark-of-knob')) part.setAttribute('y', y);
    }
    say(desk.querySelector('.says'), deskSays(pair[i]));
    say(desk.querySelector('.in-words'), deskInWords(pair[i]));
  }
  for (const one of schools) one.button.setAttribute('aria-pressed', String(one === pair[1]));
  say(box.querySelector('.alike'), together(pair));
  return pair;
}

/** Sets them, and says what stands on the one that has changed. */
function change(i) {
  const pair = set();
  speak(spoken, `${deskSays(pair[i])} ${together(pair)}`);
}

/** Follows one thing through all desks, or none. */
function follow(id) {
  const place = THINGS.findIndex((one) => one.id === id);
  box.toggleAttribute('data-following', place >= 0);
  for (const sign of box.querySelectorAll('[data-thing]'))
    sign.toggleAttribute('data-followed', sign.dataset.thing === id);
  for (const { level, levels } of schools) say(level, place < 0 ? '' : LEVELS[levels[place]]);
  say(says, place < 0 ? usual : thingSays(place, schools));
}

for (const [i, { menu }] of large.entries()) menu.addEventListener('change', () => change(i));
for (const { name, button } of schools)
  button.addEventListener('click', ({ detail }) => {
    large[1].menu.value = name;
    change(1);
    // On a phone the large desk is far above. Whoever pressed wants to see what happened there. With a key they would lose
    // the button they are on, and with it the way to the next one. They hear it, and the button shows that it is down.
    if (detail === 0) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    large[1].desk.scrollIntoView({ block: 'nearest', behavior: calm ? 'instant' : 'smooth' });
  });
thing.addEventListener('change', () => {
  follow(thing.value);
  speak(spoken, says.textContent);
});

/** The thing under a pointer, on a large desk. */
const under = ({ target }) => target.closest('[data-thing]')?.dataset.thing;
for (const { desk } of large) {
  const board = desk.querySelector('.board');
  // A mouse only has to point. When it leaves, what the menu says holds again.
  // It has to move for that: when the page scrolls below a mouse that rests, nobody has pointed at anything.
  let pointed = null;
  board.addEventListener('pointermove', (event) => {
    const id = under(event) ?? thing.value;
    if (event.pointerType !== 'mouse' || id === pointed) return;
    pointed = id;
    follow(id);
  });
  board.addEventListener('pointerleave', () => {
    pointed = null;
    follow(thing.value);
  });
  board.addEventListener('click', (event) => {
    const id = under(event);
    if (!id) return;
    thing.value = thing.value === id ? '' : id;
    follow(thing.value);
    speak(spoken, says.textContent);
  });
}

// Firefox keeps what was chosen before the page was loaded again.
set();
follow(thing.value);
