/**
 * Makes the crowds answer: the three moments of the story, one school at a time, and the way down among the people.
 *
 * - Version: 1.1.0 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:19 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (surfing, pies, a second question, and the words first)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the page already shows the end of the story. This file lets a visitor see how it came to it, and stand in one
 * of the crowds, where every figure is an application or a student. From there it flies on to any other crowd. The people can stand in
 * rings or in slices, and the menu in the title changes the question.
 *
 * Inputs: the HTML of src/crowds/crowds.astro with the counts and colors of each school for both questions, their words
 * (src/crowds/topics.js), and what the visitor does.
 *
 * Outputs: changed words on the page, and orders for src/crowds/people.js, which draws. It draws only while something
 * moves. Where drawing takes too long, or cannot be done at all, the plain circles of the page stay.
 *
 * Run: loaded by src/crowds/crowds.astro
 */

import { REST, speak } from '../speak.js';
import { edge, GRAY, pale } from './colors.js';
import { wayBetween } from './flight.js';
import { groundAt, homeHeight, LOW, lifted, OPEN, openPeople, STEP, seenAt } from './people.js';
import { sample } from './sample.js';
import { TOPICS } from './topics.js';
import { ACTS } from './words.js';

const box = document.querySelector('#crowds');
const find = (selector) => box.querySelector(selector);
const field = find('.field');
const canvas = find('.people');
const down = find('#down');
const key = find('.key');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** The map is there, and not the rows. */
const onMap = () => getComputedStyle(find('.signs')).display !== 'none';

/** So many seconds each part takes. */
const TIME = { forget: 0.5, hear: 1.8, walk: 3.2, decide: 2, rest: 1.1, down: 6 };
/** From one crowd to another, and back up to the map: so many seconds for each full view of ground that passes below, but
 * never more and never less than these. So whoever turns back at once is back at once. */
const ACROSS = { each: 0.5, least: 1, most: 6 };
const UP = { each: 0.8, least: 0.3, most: 4 };
/** So many seconds before the end of the way up the map appears. Then the people are almost at their places on it. */
const APPEAR = 0.55;
/** How closely the eye follows a hand that drags, and how softly it glides on afterwards. */
const FOLLOW = { hand: 28, glide: 3.2 };
/** Below so many steps the eye stays above its crowd. From higher up it may drift over the map to any other. */
const FREE = 220;
/** A computer that needs longer than this for one picture, in milliseconds, shows the circles instead of the people. */
const PATIENCE = 140;
/** Such shares of all people are tried out first, one after the other. A slow computer is found out with a few of them. */
const TRIES = [1 / 64, 1 / 16, 1 / 4, 1];
/** Between two tries the page answers whoever presses something, for so many milliseconds. */
const PAUSE = 20;
const LAST = ACTS.length - 1;

const say = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

/** What only shows something becomes something to press. */
function makeButton(part) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: part.className });
  button.append(...part.childNodes);
  part.replaceWith(button);
  return button;
}

/** One topic of the map: its words, its 18 crowds, and the parts of the page that belong to it. `root` holds them now: the
 * page itself, or the template with what is not shown. */
function gather(id, root) {
  const schools = [...root.querySelectorAll('.list li')].map((item) => {
    const { school: name, title, note, applied, selected, came, parted, main, second } = item.dataset;
    const [a, s, c, p] = [applied, selected, came, parted ?? 0].map(Number);
    const spot = makeButton(item.querySelector('.spot'));
    return { item, name, title, note, applied: a, selected: s, came: c, parted: p, main, second, spot };
  });
  const sum = (what) => schools.reduce((all, school) => all + school[what], 0);
  return {
    ...TOPICS[id],
    id,
    schools,
    signs: new Map([...root.querySelectorAll('.signs [data-crowd]')].map((sign) => [sign.dataset.crowd, sign])),
    everybody: { applied: sum('applied'), selected: sum('selected'), came: sum('came'), parted: sum('parted') },
    parts: ['.cities', '.signs', '.list', '.fine'].map((part) => root.querySelector(part)),
  };
}
// The first `.fine` in the box itself would be that of the window among the people.
const topics = {
  applications: gather('applications', box),
  finishing: gather('finishing', find('#finishing').content),
};
topics.applications.parts[3] = find('.below .fine');
let topic = topics.applications;
let { schools, signs, everybody } = topic;
const rows = [...box.querySelectorAll('.legend li')].map((item) => {
  const button = makeButton(item.querySelector('.row'));
  return { button, label: button.querySelector('.label'), count: button.querySelector('b') };
});
/** The sample in the key: its rings, the parts that have the colors of a school, and its lines. */
const model = {
  rings: [...box.querySelectorAll('.sample .ring')],
  parts: [...box.querySelectorAll('.sample [data-part]')],
  lines: [...box.querySelectorAll('.sample .way')],
  ends: [...box.querySelectorAll('.sample .end')],
};
const usual = {
  parts: model.parts.map((part) => part.getAttribute('fill')),
  rings: model.rings.map((ring) => ring.getAttribute('stroke')),
};

/** The list of all crowds inside the window of one. */
const flyTo = [...box.querySelectorAll('[data-to]')];
const tags = find('.tags');

let act = LAST;
/** The school whose crowd we are in, or on the way to. */
let inside = null;
let people = null;
/** How far each part of the story is, from 0 to 1. The page begins with the end. */
const story = { gathered: 1, selected: 1, came: 1, sliced: 0 };
/** A visitor wants to see the applications as pies. */
let pies = false;
/** People with the same answer stand in rings, or in the slices of a pie. The students part in two groups at the end. */
const shape = () => (topic.id === 'finishing' ? (act === LAST ? 'groups' : 'rings') : pies ? 'pies' : 'rings');
/** Down among the people nobody stands in slices. */
const sliced = () => (inside || shape() === 'rings' ? 0 : 1);
/** The way down, across or up, while somebody is on it: from where, to where, how much of it is done, and its seconds. */
let flight = null;
/** Where the eye is while nobody flies, and where a hand, a wheel or a key has sent it. It glides from one to the other. */
let eye = null;
let goal = null;
let pace = FOLLOW.glide;
/** What still has to happen, one after the other, when somebody watches the whole story. */
let plan = [];
let asked = false; // A picture has been asked for.
let last = 0;

/** The key says the numbers of one school, or of all. */
function writeKey(school) {
  say(find('#whose'), school?.title ?? 'All 18 universities');
  rows.forEach(({ button, label, count }, i) => {
    say(label, topic.labels[i]);
    say(count, topic.count(school ?? everybody, i));
    button.setAttribute('aria-pressed', String(i === act));
  });
  const colors = school && [GRAY, pale(school.main), school.main];
  // The students have no third ring: who had a grant is not a part of those who finished only.
  const { sizes, middles, lines } = sample(school ?? everybody, topic.id === 'finishing' || (pies && !inside));
  model.rings.forEach((ring, i) => {
    ring.setAttribute('r', sizes[i]);
    ring.setAttribute('cx', middles[i][0]);
    ring.setAttribute('cy', middles[i][1]);
    if (i > 0) ring.setAttribute('stroke', school ? edge(school.main) : usual.rings[i]);
  });
  model.parts.forEach((part, k) => {
    const i = Number(part.dataset.part);
    part.setAttribute('fill', colors ? colors[i] : usual.parts[k]);
    part.setAttribute('transform', `translate(${middles[i].join(' ')}) scale(${sizes[i]})`);
  });
  model.lines.forEach((line) => {
    line.setAttribute('d', lines[Number(line.dataset.way)].path);
  });
  model.ends.forEach((end, i) => {
    end.setAttribute('cx', lines[i].from[0]);
    end.setAttribute('cy', lines[i].from[1]);
  });
}

function writeAct() {
  box.dataset.act = act;
  box.dataset.shape = shape();
  writeKey(inside);
  say(find('#under'), topic.under[act]);
  say(find('#slices'), act === LAST ? topic.slices : '');
  say(find('#told'), topic.told(everybody, act));
  if (inside) say(find('#down-told'), topic.told(inside, act));
}

/** Lays the list over the map, so that every crowd can be pressed where it is seen. */
function lay() {
  const map = onMap();
  for (const { item, name } of schools) {
    const circle = signs.get(name).querySelector('.disc');
    const [x, y, r] = ['cx', 'cy', 'r'].map((part) => Number(circle.getAttribute(part)));
    const { width, height } = find('.signs').viewBox.baseVal;
    Object.assign(
      item.style,
      map
        ? { left: `${(100 * x) / width}%`, top: `${(100 * y) / height}%`, width: `${(200 * r) / width}%` }
        : { left: '', top: '', width: '' },
    );
  }
}

/** Where the crowds are in the window, or on the canvas. */
function spots() {
  const { left, top } = inside ? { left: 0, top: 0 } : field.getBoundingClientRect();
  const map = onMap();
  return schools.map((school) => {
    const circle = (map ? signs.get(school.name) : school.item).querySelector('.disc');
    const at = circle.getBoundingClientRect();
    return { ...school, x: at.left + at.width / 2 - left, y: at.top + at.height / 2 - top, size: at.width / 2 };
  });
}

const glide = (way) => way * way * way * (way * (6 * way - 15) + 10);

/** The side of the room of one figure, in pixels. It is the same in all crowds. */
const stepOf = ({ size, applied }) => Math.sqrt((Math.PI * size ** 2) / applied) / STEP;

/**
 * A place above the crowds is written down as seen from one of them: how far to its right and below its middle, in parts of
 * its radius, and how high, in steps. So it stays true when the window changes. No place at all is the map as a whole.
 */
const noted = (at, crowd) => ({
  school: crowd.name,
  across: (at.x - crowd.x) / crowd.size,
  below: (at.y - crowd.y) / crowd.size,
  steps: at.high / stepOf(crowd),
});
function placed(spot, crowds, { width, height }) {
  if (!spot) return { x: width / 2, y: height / 2, high: homeHeight(height) };
  const crowd = crowds.find(({ name }) => name === spot.school);
  return {
    x: crowd.x + spot.across * crowd.size,
    y: crowd.y + spot.below * crowd.size,
    high: spot.steps * stepOf(crowd),
  };
}
/** Where somebody lands: beside the middle, so that all three kinds of people are in sight. */
const landing = (school) => ({ school: school.name, across: 0.42, below: 0.3, steps: LOW });

/** The crowd below this place, or the next one to it. */
const nearest = ({ x, y }, crowds) => {
  const away = (crowd) => Math.hypot(crowd.x - x, crowd.y - y) - crowd.size;
  return crowds.reduce((one, other) => (away(other) < away(one) ? other : one));
};

const view = () => (inside ? { width: innerWidth, height: innerHeight } : field.getBoundingClientRect());

/** Where the eye is now, in pixels. */
function whereNow(crowds, size) {
  if (!inside) return placed(null, crowds, size);
  if (!flight) return placed(eye, crowds, size);
  const [from, to] = [placed(flight.from, crowds, size), placed(flight.to, crowds, size)];
  return wayBetween(from, to).at(glide(flight.way));
}

/** The picture as it has to be now. */
function picture() {
  const { width, height } = view();
  const crowds = spots();
  const { x, y, high } = whereNow(crowds, { width, height });
  const all = { width, height, dots: Math.min(2, devicePixelRatio), crowds, look: { x, y }, eye: high, story };
  if (!inside) return all;
  const step = stepOf(crowds[0]);
  return {
    ...all,
    // Between the people the other crowds would only be a thin line at the horizon that nobody can explain.
    crowds: people.slow || high < 60 * step ? [nearest({ x, y }, crowds)] : crowds,
    near: high < 400 * step,
  };
}

function draw() {
  if (!people || (people.slow && !inside)) return;
  const now = picture();
  people.draw(now);
  if (inside) nameThem(now);
}

/** From high up each crowd has its name above it, as on the map. Near the ground there is only one, and the title says it. */
function nameThem({ width, height, crowds, look, eye: high }) {
  const step = stepOf(crowds[0]);
  const clear = Math.min(1, Math.max(0, (high / step - 350) / 250));
  tags.style.opacity = crowds.length > 1 ? clear : 0;
  if (crowds.length === 1 || clear === 0) return;
  const words = find('.down header').getBoundingClientRect().bottom;
  const inWindow = (x, y) => {
    const spot = seenAt(high / step, width / height, (x - look.x) / step, (look.y - y) / step);
    return spot ? [((spot[0] + 1) * width) / 2, ((1 - spot[1]) * height) / 2] : [-999, -999];
  };
  crowds.forEach(({ x, y, size }, i) => {
    const [left, top] = inWindow(x, y - size);
    // Where the title covers the upper edge of a crowd, the name slides down over the crowd as long as there is any of it.
    const line = Math.max(top, Math.min(words + 34, inWindow(x, y + size)[1]));
    tags.children[i].style.transform = `translate(-50%, -110%) translate(${left.toFixed(1)}px, ${line.toFixed(1)}px)`;
  });
}

/** Moves one part of the story towards its goal, and says whether it has arrived. */
function move(part, goal, seconds, time) {
  const way = goal - story[part];
  story[part] = Math.abs(way) <= time / seconds ? goal : story[part] + Math.sign(way) * (time / seconds);
  return story[part] === goal;
}

/** One moment further. The parts follow each other: first they hear it, then they walk, then the students decide. */
function live(time) {
  const together = inside || act === 0 ? 0 : 1; // Down among the people nobody walks: there you see who stands beside you.
  if (act === 0) {
    const forgotten = [move('came', 0, TIME.forget, time), move('selected', 0, TIME.forget, time)];
    if (forgotten.includes(false)) return true;
    if (!inside) story.gathered = 0; // Nobody can see this. They are all gray.
    return !inside ? false : !move('gathered', 0, TIME.walk, time);
  }
  const back = act === 1 && !move('came', 0, TIME.forget, time);
  if (!move('selected', 1, TIME.hear, time)) return true;
  if (!move('gathered', together, inside ? TIME.down * 0.4 : TIME.walk, time)) return true;
  return back || (act === LAST && !move('came', 1, TIME.decide, time));
}

/** Everything at once, for somebody who wants no motion, or whose computer cannot do it. */
function jump() {
  Object.assign(story, {
    selected: act > 0 ? 1 : 0,
    came: act === LAST ? 1 : 0,
    gathered: inside || act === 0 ? 0 : 1,
    sliced: sliced(),
  });
  // Whoever is on the way arrives.
  if (flight) (flight.to ? arrive : leave)();
}

function next(now) {
  asked = false;
  const time = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  let busy = live(time);
  busy = !move('sliced', sliced(), TIME.walk, time) || busy;
  if (flight) {
    flight.way = Math.min(1, flight.way + time / flight.seconds);
    busy = true;
    if (!flight.to && (1 - flight.way) * flight.seconds < APPEAR) down.removeAttribute('data-covers');
    if (flight.way === 1) (flight.to ? arrive : leave)();
  } else if (inside && eye !== goal) busy = drift(time) || busy;
  if (!busy && plan.length > 0) {
    plan[0].wait -= time;
    busy = true;
    if (plan[0].wait <= 0) {
      act = plan.shift().act;
      writeAct();
      tell();
      if (still()) jump();
    }
  }
  // While they walk about there are no rings. Without people the plain circles are all there is, so they stay.
  const walking = story.gathered < 1 || (story.sliced > 0 && story.sliced < 1);
  box.toggleAttribute('data-mixed', walking && box.hasAttribute('data-live'));
  draw();
  if (busy) ask();
  else last = 0;
}

function ask() {
  if (asked) return;
  asked = true;
  requestAnimationFrame(next);
}

const still = () => calm.matches || !people || people.slow;

/** Says aloud what the map shows now. Down in a crowd the sentence at the top is heard by itself. */
const tell = () => {
  if (!inside) speak(find('#spoken'), topic.told(everybody, act));
};

/** Goes to one of the three moments. */
function show(moment) {
  plan = [];
  act = moment;
  writeAct();
  tell();
  if (still()) jump();
  ask();
}

function arrive() {
  eye = flight.to;
  goal = eye;
  flight = null;
  down.toggleAttribute('data-there', true);
}

/** Off to another place. The way begins where the eye is now, also in the middle of another flight. */
function fly(to, seconds) {
  const [crowds, size] = [spots(), view()];
  const from = flight || eye ? noted(whereNow(crowds, size), crowds[0]) : null;
  const { length } = wayBetween(placed(from, crowds, size), placed(to, crowds, size));
  const { each, least, most } = to ? ACROSS : UP;
  flight = { from, to, way: 0, seconds: seconds ?? Math.max(least, Math.min(most, each * length)) };
  if (still()) jump();
  ask();
}

/** The window says whose crowd this is. */
function introduce(school) {
  inside = school;
  say(find('#down-title'), school.title);
  say(find('#down-note'), school.note);
  find('#fly-to').value = school.name;
  for (const button of flyTo) button.setAttribute('aria-current', String(button.dataset.to === school.name));
  writeAct();
}

/** One moment nearer to where a hand has sent the eye. Whoever drifts over another crowd is in that one from then on. */
function drift(time) {
  const [crowds, size] = [spots(), view()];
  const [from, to] = [placed(eye, crowds, size), placed(goal, crowds, size)];
  const share = still() ? 1 : 1 - Math.exp(-time * pace);
  const at = {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
    high: from.high * (to.high / from.high) ** share,
  };
  const step = stepOf(crowds[0]);
  const near = Math.hypot(to.x - at.x, to.y - at.y) < 0.02 * at.high && Math.abs(Math.log(to.high / at.high)) < 0.004;
  const below = nearest(at, crowds);
  const over = Math.hypot(below.x - at.x, below.y - at.y) < below.size || at.high < FREE * step;
  const crowd = over ? below : crowds.find(({ name }) => name === inside.name);
  eye = noted(near ? to : at, crowd);
  goal = near ? eye : noted(to, crowd);
  if (crowd.name !== inside.name) introduce(schools.find(({ name }) => name === crowd.name));
  return !near;
}

/** Sends the eye somewhere else. `change` gets the place where it is going now, in pixels, and says the new one. */
function steer(change, speed = FOLLOW.glide) {
  if (!inside || flight) return;
  const [crowds, size] = [spots(), view()];
  const step = stepOf(crowds[0]);
  const to = { ...placed(goal, crowds, size) };
  Object.assign(to, change(to, step, size));
  to.high = Math.min(0.6 * homeHeight(size.height), Math.max(LOW * step, to.high));
  const crowd = nearest(to, crowds);
  if (to.high < FREE * step) {
    // Down here nobody walks out of the crowd.
    const [across, below] = [to.x - crowd.x, to.y - crowd.y];
    const out = Math.max(1, Math.hypot(across, below) / (0.96 * crowd.size));
    Object.assign(to, { x: crowd.x + across / out, y: crowd.y + below / out });
  } else {
    const [all, over] = [crowds.map(({ x }) => x), crowds.map(({ y }) => y)];
    to.x = Math.min(Math.max(...all), Math.max(Math.min(...all), to.x));
    to.y = Math.min(Math.max(...over), Math.max(Math.min(...over), to.y));
  }
  goal = noted(to, crowd);
  pace = speed;
  if (still()) drift(0);
  ask();
}

/** So many pixels of ground lie below one pixel of the window: across, and from top to bottom, where it is seen aslant. */
function groundPer(high, step, height) {
  const one = (high * 2 * Math.tan(OPEN / 2)) / height;
  return [one, one / Math.max(0.3, Math.cos(lifted(high / step)))];
}
/** The hand holds the ground and pulls it along. */
const pull = (right, lower, speed) =>
  steer(({ x, y, high }, step, { height }) => {
    const [across, along] = groundPer(high, step, height);
    return { x: x - right * across, y: y - lower * along };
  }, speed);
const rise = (times) => steer(({ high }) => ({ high: high * times }));
/** To the spot that somebody has pressed. For whoever cannot drag, this is the way to surf. */
const goTo = (left, top) =>
  steer(({ x, y, high }, step, { width, height }) => {
    const spot = groundAt(high / step, width / height, (2 * left) / width - 1, 1 - (2 * top) / height);
    return spot ? { x: x + spot[0] * step, y: y - spot[1] * step } : {};
  });

/** Down into the crowd of one school. The picture leaves the page and fills the window. */
function enter(school) {
  if (inside) return;
  if (!people) {
    // Nobody to stand among, but there is something to say.
    writeKey(school);
    say(find('#told'), topic.told(school, act));
    return;
  }
  plan = [];
  // The people first, or they would stand on the words. The key last, so that the way back comes before it.
  down.prepend(canvas);
  down.append(key);
  introduce(school);
  down.showModal();
  find('#up').focus();
  down.toggleAttribute('data-covers', true);
  fly(landing(school), TIME.down);
}

/** Out of one crowd and into another, without the way back to the map. */
function cross(name) {
  if (!inside || name === inside.name || goesUp()) return;
  introduce(schools.find((school) => school.name === name));
  fly(landing(inside));
}

function leave() {
  const school = inside;
  flight = null;
  eye = null;
  goal = null;
  inside = null;
  hands.clear(); // A finger that still lies on the picture holds nothing any more.
  down.removeAttribute('data-there');
  down.removeAttribute('data-covers');
  down.close();
  // The browser gives the focus back to the crowd where somebody went in. They may come out of another one.
  school.spot.focus({ preventScroll: true });
  find('.list').before(key);
  find('.land').after(canvas);
  writeAct();
  if (school.spot === document.activeElement) writeKey(school);
  if (still()) jump();
  ask();
}

const goesUp = () => flight !== null && !flight.to;

/** Back to the map. Whoever asks for it twice does not want to wait for the way. */
function goUp() {
  if (still() || goesUp()) return leave();
  down.removeAttribute('data-there');
  fly(null);
}

/** The map shows something else. The words change at once, and the people come and take their places. */
function change(id) {
  if (inside || id === topic.id) return;
  const before = topic;
  topic = topics[id];
  ({ schools, signs, everybody } = topic);
  before.parts.forEach((part, i) => {
    part.replaceWith(topic.parts[i]);
  });
  plan = [];
  act = LAST;
  box.dataset.topic = id;
  find('#topic').value = id;
  say(find('#crowds-title'), topic.title);
  const headline = topic.headline(everybody);
  headline.forEach((sentence, i) => {
    say(find('#headline').children[i], sentence);
  });
  say(find('#watch'), topic.watch);
  say(find('#other-topic'), before.title);
  // The window among the people says the names and shows the crowds of this topic too.
  schools.forEach(({ title, item }, i) => {
    tags.children[i].textContent = title;
    find('#fly-to').options[i].textContent = title;
    flyTo[i].lastChild.textContent = title;
    const small = item.querySelector('.spot svg').cloneNode(true);
    for (const slice of small.querySelectorAll('.slice')) slice.remove();
    flyTo[i].querySelector('svg').replaceWith(small);
  });
  lay();
  writeAct();
  speak(find('#spoken'), headline.join(' ').trim());
  if (still()) jump();
  else Object.assign(story, { gathered: 0, selected: 0, came: 0, sliced: sliced() });
  ask();
}
find('#topic').addEventListener('change', ({ target }) => change(target.value));
find('#other-topic').addEventListener('click', () => {
  change(topic.id === 'finishing' ? 'applications' : 'finishing');
  // The page goes up to the map, and whoever pressed a key goes with it.
  find('#topic').focus({ preventScroll: true });
  box.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' });
});

for (const { schools: all } of Object.values(topics))
  for (const school of all) {
    school.spot.addEventListener('click', () => enter(school));
    for (const [event, whose] of [
      ['pointerenter', school],
      ['focus', school],
      ['pointerleave', null],
      ['blur', null],
    ])
      school.spot.addEventListener(event, () => {
        if (!inside) writeKey(whose);
      });
  }
rows.forEach(({ button }, i) => {
  button.addEventListener('click', () => show(i));
});
find('#watch').addEventListener('click', () => {
  show(0);
  plan = [
    { act: 1, wait: TIME.rest },
    { act: 2, wait: TIME.rest },
  ];
});
const shapes = [...box.querySelectorAll('[data-shape-of]')];
for (const button of shapes)
  button.addEventListener('click', () => {
    pies = button.dataset.shapeOf === 'pies';
    for (const one of shapes) one.setAttribute('aria-pressed', String(one === button));
    writeAct();
    if (still()) jump();
    ask();
  });
find('#up').addEventListener('click', goUp);
for (const button of flyTo) button.addEventListener('click', () => cross(button.dataset.to));
// With the arrow keys the menu says each school on the way to the one that is meant. The flight waits until it is found.
let [byKey, found] = [false, 0];
find('#fly-to').addEventListener('keydown', () => {
  byKey = true;
});
find('#fly-to').addEventListener('pointerdown', () => {
  byKey = false;
});
find('#fly-to').addEventListener('change', ({ target }) => {
  clearTimeout(found);
  if (byKey) found = setTimeout(() => cross(target.value), REST);
  else cross(target.value);
});
find('#higher').addEventListener('click', () => rise(2.2));
find('#lower').addEventListener('click', () => rise(1 / 2.2));

/** The fingers, or the mouse, that hold the ground now: where each is, and where and when it came. */
const hands = new Map();
/** How fast the last hand moved, in pixels a second. When it lets go, the eye glides on. */
let swing = [0, 0];
canvas.addEventListener('pointerdown', (event) => {
  if (!inside || event.button > 0) return;
  canvas.setPointerCapture(event.pointerId);
  const { clientX: x, clientY: y, timeStamp: time } = event;
  hands.set(event.pointerId, { x, y, time, from: [x, y], since: time });
  swing = [0, 0];
});
canvas.addEventListener('pointermove', (event) => {
  const hand = hands.get(event.pointerId);
  if (!hand) return;
  const { clientX: x, clientY: y, timeStamp: time } = event;
  const [right, lower] = [x - hand.x, y - hand.y];
  const other = [...hands.values()].find((one) => one !== hand);
  if (other) {
    // Two fingers that part come down, and two that close go up.
    const [before, after] = [hand, { x, y }].map((one) => Math.hypot(one.x - other.x, one.y - other.y));
    if (before > 10 && after > 10) rise(before / after);
    pull(right / 2, lower / 2);
  } else {
    pull(right, lower, FOLLOW.hand);
    const passed = Math.max(8, time - hand.time) / 1000;
    swing = [right, lower].map((way, i) => 0.6 * swing[i] + (0.4 * way) / passed);
  }
  Object.assign(hand, { x, y, time });
});
for (const end of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(end, (event) => {
    const hand = hands.get(event.pointerId);
    if (!hand || !hands.delete(event.pointerId) || hands.size > 0 || end === 'pointercancel') return;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (Math.hypot(x - hand.from[0], y - hand.from[1]) < 7 && time - hand.since < 600) goTo(x, y);
    else if (!still() && time - hand.time < 60) pull(0.35 * swing[0], 0.35 * swing[1]);
  });
}
/** With very large letters the window itself has to be scrolled. Then the wheel and the arrows do that. */
const scrolls = () => down.scrollHeight > down.clientHeight + 1;
down.addEventListener(
  'wheel',
  (event) => {
    if (!inside || scrolls()) return;
    event.preventDefault();
    const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    rise(Math.exp(Math.max(-240, Math.min(240, event.deltaY * lines)) * 0.0022));
  },
  { passive: false },
);
/** Whoever has no mouse surfs with the arrows, and goes higher and lower with the keys for a page. */
const WAYS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
down.addEventListener('keydown', (event) => {
  // In the menu the arrows choose a school.
  if (event.target.matches('select') || scrolls()) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (WAYS[event.key]) pull(...WAYS[event.key].map((way) => 0.22 * innerHeight * way));
  else if (event.key === 'PageUp') rise(1.6);
  else if (event.key === 'PageDown') rise(1 / 1.6);
  else return;
  event.preventDefault();
});
down.addEventListener('cancel', (event) => {
  event.preventDefault();
  goUp();
});
// Whoever presses Escape twice does not want to wait for the way up, and the browser closes the window by itself. It says
// so a moment later, and by then the next crowd may be open already.
down.addEventListener('close', () => {
  if (inside && !down.open) leave();
});
new ResizeObserver(() => {
  lay();
  ask();
}).observe(field);
// On a phone the bar with the address comes and goes. That changes the height of the window, but not of the map.
addEventListener('resize', ask);
// Chrome tells nothing about a change to somebody who has just asked. `calm` asks all the time, so this one only listens.
matchMedia(calm.media).addEventListener('change', ({ matches }) => {
  if (matches) jump();
  ask();
});

box.dataset.ready = '';
lay();
writeAct();
// Firefox keeps what was chosen before the page was loaded again.
change(find('#topic').value);

/** From now on the people are drawn, or it is certain that this computer shows the circles. */
function settle(team, lost = false) {
  people = team;
  box.dataset.people = !people ? 'off' : people.slow ? 'slow' : 'on';
  box.toggleAttribute('data-live', people !== null && !people.slow && !lost);
  find('#watch').disabled = false;
  ask();
}

/**
 * The words were there first. Now the people come, if this computer can draw them. To draw all of them only to find out
 * that it takes too long would stop the page for a second or two, and just on the slowest computers (rule WEB-3). So it
 * begins with a few, and only a computer that is quick with those gets four times as many.
 */
function open() {
  const giveUp = (problem) => {
    console.warn('The crowds stay plain circles:', problem);
    settle(null);
  };
  let lost = false;
  let team;
  try {
    team = openPeople(canvas, (there) => {
      // Without a graphics card the plain circles take over until it is back.
      lost = !there;
      if (people) box.toggleAttribute('data-live', there && !people.slow);
      if (lost && inside) leave(); // Down there would be nobody.
      ask();
    });
  } catch (problem) {
    return giveUp(problem);
  }
  let [step, tired] = [0, 0];
  function attempt() {
    try {
      const share = TRIES[step];
      // Some of the time does not depend on how many there are, so a few of them get more than their share of it.
      if (team.measure(picture(), share) > PATIENCE * Math.sqrt(share)) tired += 1;
      else [step, tired] = [step + 1, 0];
    } catch (problem) {
      return giveUp(problem);
    }
    // Once is no proof: the first picture takes longer, and any computer may be busy for a moment.
    team.slow = tired === 2;
    if (team.slow || step === TRIES.length) settle(team, lost);
    else setTimeout(attempt, PAUSE);
  }
  setTimeout(attempt, PAUSE);
}
const soon = () =>
  'requestIdleCallback' in globalThis ? requestIdleCallback(open, { timeout: 1500 }) : setTimeout(open, 200);
/** The words come first (rule WEB-6). To start the picture keeps the graphics card busy for a moment, and as long as that
 * lasts, the browser shows nothing. A tab that nobody sees paints no words, so it does not wait for them forever. */
let started = false;
const start = () => {
  if (started) return;
  started = true;
  soon();
};
if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('paint')) {
  new PerformanceObserver((list, watch) => {
    if (list.getEntriesByName('first-contentful-paint').length === 0) return;
    watch.disconnect();
    start();
  }).observe({ type: 'paint', buffered: true });
  setTimeout(start, 3000);
} else start();
