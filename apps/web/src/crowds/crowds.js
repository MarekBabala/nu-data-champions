/**
 * Makes the crowds answer: the three moments of the story, one school at a time, and the way down among the people.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 17:19 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 17:19 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the page already shows the end of the story. This file lets a visitor see how it came to it, and stand in one
 * of the crowds, where every figure is an application.
 *
 * Inputs: the HTML of src/crowds/crowds.astro with the counts and colors of each school, and what the visitor does.
 *
 * Outputs: changed words on the page, and orders for src/crowds/people.js, which draws. It draws only while something
 * moves. Where drawing takes too long, or cannot be done at all, the plain circles of the page stay.
 *
 * Run: loaded by src/crowds/crowds.astro
 */
import { edge } from './colors.js';
import { homeHeight, LOW, openPeople, STEP } from './people.js';
import { SAMPLE, sample } from './sample.js';
import { ACTS, told, written } from './words.js';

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
const TIME = { forget: 0.5, hear: 1.8, walk: 3.2, decide: 2, rest: 1.1, down: 6, up: 4 };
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

const schools = [...box.querySelectorAll('.list li')].map((item) => {
  const { school: name, title, note, applied, selected, came, main, second } = item.dataset;
  const [a, s, c] = [applied, selected, came].map(Number);
  return {
    item,
    name,
    title,
    note,
    applied: a,
    selected: s,
    came: c,
    main,
    second,
    spot: makeButton(item.querySelector('.spot')),
  };
});
const signs = new Map([...box.querySelectorAll('.signs g')].map((sign) => [sign.dataset.crowd, sign]));
const sum = (what) => schools.reduce((all, school) => all + school[what], 0);
const everybody = { applied: sum('applied'), selected: sum('selected'), came: sum('came') };
const rows = [...box.querySelectorAll('.legend li')].map((item) => {
  const button = makeButton(item.querySelector('.row'));
  return { button, count: button.querySelector('b') };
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

let act = LAST;
/** The school whose crowd we are in, or on the way to. */
let inside = null;
let people = null;
/** How far each part of the story is, from 0 to 1. The page begins with the end. */
const story = { gathered: 1, selected: 1, came: 1 };
/** The way down or up, while somebody is on it. */
let flight = null;
/** What still has to happen, one after the other, when somebody watches the whole story. */
let plan = [];
let asked = false; // A picture has been asked for.
let last = 0;

/** The key says the numbers of one school, or of all. */
function writeKey(school) {
  say(find('#whose'), school?.title ?? 'All 18 universities');
  rows.forEach(({ button, count }, i) => {
    say(count, written((school ?? everybody)[ACTS[i].id]));
    button.setAttribute('aria-pressed', String(i === act));
  });
  const colors =
    school && [...signs.get(school.name).querySelectorAll('.disc')].map((disc) => disc.getAttribute('fill'));
  const { sizes, lines } = sample(school ?? everybody);
  model.rings.forEach((ring, i) => {
    ring.setAttribute('r', sizes[i]);
    if (i > 0) ring.setAttribute('stroke', school ? edge(school.main) : usual.rings[i]);
  });
  model.parts.forEach((part, k) => {
    const i = Number(part.dataset.part);
    part.setAttribute('fill', colors ? colors[i] : usual.parts[k]);
    part.setAttribute('transform', `translate(${SAMPLE.x} ${SAMPLE.y}) scale(${sizes[i]})`);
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
  writeKey(inside);
  say(find('#under'), ACTS[act].label.toLowerCase());
  say(find('#told'), told(everybody, act));
  if (inside) say(find('#down-told'), told(inside, act));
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

/** The picture as it has to be now. */
function picture() {
  const { width, height } = inside ? { width: innerWidth, height: innerHeight } : field.getBoundingClientRect();
  const crowds = spots();
  const home = { x: width / 2, y: height / 2 };
  const high = homeHeight(height);
  const all = { width, height, dots: Math.min(2, devicePixelRatio), crowds, look: home, eye: high, story };
  if (!inside) return all;
  const crowd = crowds.find(({ name }) => name === inside.name);
  const step = Math.sqrt((Math.PI * crowd.size ** 2) / crowd.applied) / STEP;
  const goal = { x: crowd.x + 0.42 * crowd.size, y: crowd.y + 0.3 * crowd.size, high: LOW * step };
  const way = glide(flight ? flight.way : 1);
  // The height shrinks by the same share in every moment, or the last part would be over at once.
  const eye = high * (goal.high / high) ** way;
  const share = (high - eye) / (high - goal.high);
  return {
    ...all,
    // Between the people the other crowds would only be a thin line at the horizon that nobody can explain.
    crowds: people.slow || eye < 60 * step ? [crowd] : crowds,
    look: { x: home.x + (goal.x - home.x) * share, y: home.y + (goal.y - home.y) * share },
    eye,
    near: eye < 400 * step,
  };
}

function draw() {
  if (!people || (people.slow && !inside)) return;
  people.draw(picture());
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
  });
  // Whoever is on the way arrives.
  if (flight?.back) leave();
  else if (flight) arrive();
}

function next(now) {
  asked = false;
  const time = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  let busy = live(time);
  if (flight) {
    flight.way = Math.min(1, Math.max(0, flight.way + (flight.back ? -time / TIME.up : time / TIME.down)));
    busy = true;
    if (flight.way === 1 && !flight.back) arrive();
    else if (flight.way === 0 && flight.back) leave();
  }
  if (!busy && plan.length > 0) {
    plan[0].wait -= time;
    busy = true;
    if (plan[0].wait <= 0) {
      act = plan.shift().act;
      writeAct();
      if (still()) jump();
    }
  }
  // While they walk about there are no rings. Without people the plain circles are all there is, so they stay.
  box.toggleAttribute('data-mixed', story.gathered < 1 && box.hasAttribute('data-live'));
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

/** Goes to one of the three moments. */
function show(moment) {
  plan = [];
  act = moment;
  writeAct();
  if (still()) jump();
  ask();
}

function arrive() {
  flight = null;
  down.toggleAttribute('data-there', true);
}

/** Down into the crowd of one school. The picture leaves the page and fills the window. */
function enter(school) {
  if (inside) return;
  if (!people) {
    // Nobody to stand among, but there is something to say.
    writeKey(school);
    say(find('#told'), told(school, act));
    return;
  }
  plan = [];
  // The people first, or they would stand on the words. The key last, so that the way back comes before it.
  down.prepend(canvas);
  down.append(key);
  inside = school;
  say(find('#down-title'), school.title);
  say(find('#down-note'), school.note);
  writeAct();
  down.showModal();
  find('#up').focus();
  down.toggleAttribute('data-covers', true);
  flight = { way: 0, back: false };
  if (still()) jump();
  ask();
}

function leave() {
  const school = inside;
  flight = null;
  inside = null;
  down.close(); // The browser gives the focus back to the crowd.
  find('.list').before(key);
  find('.land').after(canvas);
  writeAct();
  if (school.spot === document.activeElement) writeKey(school);
  if (still()) jump();
  ask();
}

function goUp() {
  down.removeAttribute('data-there');
  down.removeAttribute('data-covers');
  if (still()) return leave();
  flight = { way: flight?.way ?? 1, back: true };
  ask();
}

schools.forEach((school) => {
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
});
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
find('#up').addEventListener('click', goUp);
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
'requestIdleCallback' in globalThis ? requestIdleCallback(open, { timeout: 1500 }) : setTimeout(open, 200);
