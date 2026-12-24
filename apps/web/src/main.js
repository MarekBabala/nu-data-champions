/**
 * Makes the page answer: every move of a fader, and every choice of a school, is judged again at once.
 *
 * - Version: 1.3.1 (6 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:15 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 12:04 CST by Marek Babala (a school that was picked stands, whatever key comes next)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: connects the two schools and the ten faders to the referee, and the referee's answers to the words, the
 * table and the 3D picture. It works in that order: words first, and the picture only if this browser can draw it.
 *
 * Inputs: the HTML of src/pages/index.astro with the numbers of all 18 schools inside it, and what the visitor does.
 *
 * Outputs: changed words and numbers on the page, the stage of the 3D picture (src/stage/stage.js), and orders for
 * src/show.js, which plays on it.
 *
 * Run: loaded by src/pages/index.astro
 */
import { openReferee } from './engines/referee.js';
import { allPairs, pickMatch } from './match.js';
import refereeUrl from './wasm/referee/referee_bg.wasm?url';
import {
  crowd,
  PRESETS,
  position,
  proud,
  side,
  sourceMore,
  sourceName,
  spoken,
  sum,
  taken,
  tippingPoint,
  title,
  verdict,
  winner,
  wish,
} from './words.js';

const CROWD = 1_000_000;

const find = (selector) => document.querySelector(selector);
const findAll = (selector) => [...document.querySelectorAll(selector)];
const league = JSON.parse(find('#league').textContent);
const LESS_MOTION = '(prefers-reduced-motion: reduce)';
const calm = matchMedia(LESS_MOTION);

/** The match on the page. It is another one as soon as somebody chooses another school. */
let match = pickMatch(league, league.pair);

const SIDES = ['first', 'second'];
const bands = league.measures.map((_, band) => {
  const box = find(`.band[data-band="${band}"]`);
  const row = find(`tr[data-row="${band}"]`);
  return {
    box,
    fader: box.querySelector('input'),
    position: [box.querySelector('.wish b'), row.querySelector('[data-cell="fader"]')],
    wish: box.querySelector('.wish span'),
    taken: [box.querySelector('.taken'), row.querySelector('[data-cell="taken"]')],
    bars: [...box.querySelectorAll('.bars rect')],
    values: SIDES.map((which) => [box, row].map((part) => part.querySelector(`[data-value="${which}"]`))),
    sources: SIDES.map((which) => row.querySelector(`[data-source="${which}"]`).children),
  };
});
const sides = SIDES.map((which) => ({
  menu: find(`[data-choose="${which}"]`),
  names: findAll(`[data-school="${which}"]`),
  scores: findAll(`[data-score="${which}"]`),
  sum: find(`[data-sum="${which}"]`),
}));
const presets = findAll('[data-preset]');
const play = find('#play');
const playWords = play.textContent;
const goat = find('#goat');

/** Changes a text only when it is a new one, so that a screen reader does not repeat itself. */
function say(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** Fills the groove of a fader between its zero and where it stands. */
function fillGroove(fader) {
  const [low, high] = [Number(fader.min), Number(fader.max)];
  const part = (value) => (value - low) / (high - low);
  const [zero, now] = [part(0), part(Number(fader.value))];
  // One that only goes up is filled from the very end of its groove: a start before 0 does that.
  fader.style.setProperty('--low', zero === 0 && now > 0 ? -1 : Math.min(zero, now));
  fader.style.setProperty('--high', Math.max(zero, now));
}

/**
 * A finger that lands on a knob moves it, before the browser knows that the finger only wants to scroll the page.
 * As soon as the browser takes the finger over, the fader goes back to where it was.
 */
function letFingersScroll(fader) {
  let before;
  fader.addEventListener('pointerdown', () => {
    before = fader.value;
  });
  fader.addEventListener('pointercancel', () => {
    if (fader.value === before) return;
    fader.value = before;
    fader.dispatchEvent(new Event('input'));
  });
}

/**
 * A tap beside the knob brings the knob there, for whoever cannot drag. A finger that scrolls never taps, so this can
 * wait for the end of the touch. With a mouse the browser moves the knob by itself, and the fader is the target.
 */
function letFingersTap(fader) {
  fader.parentElement.addEventListener('click', ({ target, clientX: x, clientY: y }) => {
    const { left, right, top, bottom, width, height } = fader.getBoundingClientRect();
    if (target === fader || x < left || x > right || y < top || y > bottom) return;
    // The middle of the knob stays half a knob away from both ends.
    const half = Number.parseFloat(getComputedStyle(fader).getPropertyValue('--half')) || 0;
    const [way, length] = height > width ? [bottom - y, height] : [x - left, width];
    const [low, high] = [Number(fader.min), Number(fader.max)];
    fader.value = low + ((way - half) / (length - 2 * half)) * (high - low);
    fader.dispatchEvent(new Event('input'));
  });
}

/** Writes down everything that belongs to the two schools and not to the wishes: names, numbers and sources. */
function introduce(referee) {
  document.title = title(match);
  sides.forEach(({ menu, names }, i) => {
    menu.value = match.pair[i];
    for (const name of names) say(name, match.schools[i]);
  });
  match.measures.forEach(({ printed, heights, sources }, band) => {
    const { bars, values, sources: lines } = bands[band];
    heights.forEach((height, i) => {
      for (const text of values[i]) say(text, printed[i]);
      const [link, more] = lines[i];
      link.href = sources[i].url;
      say(link, sourceName(match.schools[i], sources[i]));
      say(more, sourceMore(sources[i]));
      // The groove of a bar, and then the bar. Without a number there is neither.
      bars[2 * i].setAttribute('width', height === null ? 0 : 100);
      bars[2 * i + 1].setAttribute('width', 100 * height);
    });
  });
  presets.forEach((button, i) => {
    const { score } = referee.play(match.pair, PRESETS[i].mix);
    const [mark, words] = button.children;
    mark.className = `mark ${side(score[0] - score[1])}`;
    say(words, winner(match, score));
  });
  // What the crowd said was about two other schools.
  say(find('#crowd'), '');
  find('#crowd-bar').hidden = true;
}

/** Asks the referee about the ten faders as they stand now, and writes down the answer. */
function judge(referee) {
  const mix = bands.map(({ fader }) => Number(fader.value));
  const { gains, score } = referee.play(match.pair, mix);
  bands.forEach(({ fader, ...texts }, band) => {
    const measure = match.measures[band];
    fillGroove(fader);
    fader.setAttribute('aria-valuetext', spoken(match, measure, mix[band], gains[band]));
    for (const text of texts.position) say(text, position(mix[band]));
    for (const text of texts.taken) say(text, taken(match, measure, mix[band], gains[band]));
    say(texts.wish, wish(measure, mix[band]));
    texts.box.dataset.winner = side(gains[band]);
  });
  sides.forEach((texts, i) => {
    for (const text of texts.scores) say(text, `${score[i]}`);
    say(texts.sum, sum(match, gains, i));
  });
  say(find('#verdict'), verdict(match, score, mix));
  say(find('#tipping'), tippingPoint(match, mix, referee.tippingPoint(match.pair, mix), score));
  say(find('#proud'), proud(match, score));
  presets.forEach((button, i) => {
    button.setAttribute('aria-pressed', `${PRESETS[i].mix.every((fader, band) => fader === mix[band])}`);
  });
  return { mix, gains, score };
}

/**
 * Rule WEB-2: works the examples out again, for every two schools that can meet, and compares them with what was
 * worked out at build time. Says how many results were compared, or 0 if one of them is another one.
 */
function checkItself(referee) {
  const pairs = allPairs(league);
  const same = pairs.every((pair, i) =>
    PRESETS.every(({ mix }, k) => `${referee.play(pair, mix).score}` === `${league.expected[i][k]}`),
  );
  return same ? pairs.length * PRESETS.length : 0;
}

/** Sets all ten faders at random a million times, in slices so short that the page never stops. It gives up when
 * somebody chooses another school in the meantime. */
async function askTheCrowd(referee) {
  const mine = match;
  const wins = [0, 0, 0];
  const bar = find('#crowd-bar');
  const [first, draws, second] = bar.children;
  let asked = 0;
  let slice = 10_000;
  let working = 0;
  say(find('#crowd'), '');
  bar.hidden = false;
  while (asked < CROWD) {
    const count = Math.min(slice, CROWD - asked);
    const start = performance.now();
    referee.crowd(mine.pair, count).forEach((won, i) => {
      wins[i] += won;
    });
    const took = performance.now() - start;
    working += took;
    asked += count;
    // Rule WEB-3: half a frame at most, on a fast computer and on a slow phone.
    slice = Math.max(1000, Math.round((count * 6) / Math.max(took, 0.5)));
    [first, second, draws].forEach((part, i) => {
      part.style.flexGrow = wins[i];
    });
    await new Promise(requestAnimationFrame);
    if (match !== mine) return;
  }
  say(find('#crowd'), crowd(mine, wins, CROWD, Math.max(working / 1000, 0.01).toFixed(2)));
}

/** Loads the 3D picture once the words are there. Without it, everything else still works. */
async function openPicture() {
  const [{ openShow }, { openStage }] = await Promise.all([import('./show.js'), import('./stage/stage.js')]);
  const stage = await openStage({
    canvas: find('#stage'),
    view: find('#view'),
    bands: bands.map(({ box }) => box),
    calm: () => calm.matches,
  });
  return openShow({
    stage,
    lanes: bands.length,
    calm: () => calm.matches,
    onPlaying: (playing) => say(play, playing ? 'Skip' : playWords),
  });
}

/** Puts away what does not work without the referee, and says so in a frame below the numbers. */
function switchOff(trouble) {
  document.documentElement.dataset.faders = 'off';
  document.documentElement.dataset.picture = 'off';
  const note = find('#trouble');
  note.hidden = false;
  say(note, trouble);
}

async function start() {
  let referee;
  try {
    referee = await openReferee(league, { url: refereeUrl });
  } catch (problem) {
    // What is on the page was worked out when it was built, so it stays true. Only nothing can be changed.
    console.error(problem);
    switchOff(
      `This is the match for a visitor whose wish is “${PRESETS[0].name}”. For other schools and other wishes this browser would need the program that decides who wins, and it could not load it.`,
    );
    return;
  }
  const checked = checkItself(referee);
  if (checked === 0) {
    // Then no result can be trusted, the ones on the page included.
    for (const text of sides.flatMap(({ scores }) => scores)) say(text, '–');
    for (const text of [...sides.map((texts) => texts.sum), find('#tipping'), find('#proud')]) say(text, '');
    for (const text of bands.flatMap((band) => band.taken)) say(text, '–');
    say(find('#verdict'), 'No result: this browser works out other results than we did when we built the page.');
    say(find('#self-check'), 'The check of the examples failed in this browser, so the page shows no result.');
    switchOff(
      'The faders are put away. The numbers of the two schools are not touched by this, and in the table below.',
    );
    return;
  }
  say(
    find('#self-check'),
    `The program that decides who wins worked out the ${PRESETS.length} examples for every two schools when this page was built, and again just now in your browser. All ${checked} results agree. Nothing you do here leaves your computer.`,
  );

  let now = judge(referee);
  let show = null;
  for (const control of findAll('input, button, select')) control.disabled = control === play;

  // The two schools that met before somebody began to walk through a menu with the keys. The arrow keys choose every
  // school on the way, so each step starts from those two again, and a school that was only passed leaves no trace.
  let before = null;
  sides.forEach(({ menu }, i) => {
    menu.addEventListener('keydown', () => {
      before ??= match.pair;
    });
    menu.addEventListener('change', () => {
      const from = before ?? match.pair;
      const pair = from.with(i, Number(menu.value));
      // Nobody plays against themselves. Whoever chooses the school of the other side lets the two change places.
      if (pair[0] === pair[1]) pair[1 - i] = from[i];
      match = pickMatch(league, pair);
      introduce(referee);
      now = judge(referee);
      show?.meet(match, now);
    });
    for (const end of ['pointerdown', 'blur']) {
      menu.addEventListener(end, () => {
        before = null;
      });
    }
  });

  bands.forEach(({ fader }, band) => {
    fader.addEventListener('input', () => {
      now = judge(referee);
      show?.move(band, now);
    });
  });
  presets.forEach((button, i) => {
    button.addEventListener('click', () => {
      bands.forEach(({ fader }, band) => {
        fader.value = PRESETS[i].mix[band];
      });
      now = judge(referee);
      show?.play(now);
    });
  });
  play.addEventListener('click', () => (show?.playing ? show.skip() : show?.play(now)));
  const setGoat = () => {
    fillGroove(goat);
    say(find('#goat-now'), goat.value);
    show?.setGoat(Number(goat.value));
  };
  goat.addEventListener('input', setGoat);
  for (const fader of [...bands.map((band) => band.fader), goat]) {
    letFingersScroll(fader);
    letFingersTap(fader);
  }

  let busy = null; // the match the crowd is being asked about
  find('#ask-crowd').addEventListener('click', async () => {
    const mine = match;
    if (busy === mine) return;
    busy = mine;
    try {
      await askTheCrowd(referee);
    } finally {
      if (busy === mine) busy = null;
    }
  });

  try {
    show = await openPicture();
    document.documentElement.dataset.picture = 'on';
    setGoat(); // Somebody may have turned it already.
    show.meet(match, now);
    play.disabled = false;
    // Someone who asks for less motion in the middle of a match gets it at once. The picture asks `calm` before it
    // draws, and Chrome then tells it nothing about a change any more. So this one only listens.
    matchMedia(LESS_MOTION).addEventListener('change', () => show.skip());
  } catch (problem) {
    // No WebGL, or no memory for it. The page has said everything already.
    console.warn('The 3D picture stays off:', problem);
    document.documentElement.dataset.picture = 'off';
  }
}

start();
