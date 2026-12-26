/**
 * Makes the page answer: every move of a fader, and every choice of a school, is judged again at once.
 *
 * - Version: 1.6.0 (9 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:15 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 18:21 CST by Marek Babala (loads the 3D stage only when the visitor comes near it)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: connects the two schools and the ten faders to the referee, and the referee's answers to the words, the
 * table, the knockout and the 3D picture. It works in that order: words first, and the picture only if this browser
 * can draw it, and only when the visitor comes near it. The crowds above have a script of their own.
 *
 * Inputs: the HTML of src/pages/index.astro with the numbers of all 18 schools inside it, and what the visitor does.
 *
 * Outputs: changed words and numbers on the page, the stage of the 3D picture (src/stage/stage.js), and orders for
 * src/show.js, which plays on it, and for src/knockout.js, which fills in the sheet.
 *
 * Run: loaded by src/pages/index.astro
 */
import { openReferee } from './engines/referee.js';
import { openKnockout } from './knockout.js';
import { allPairs, lieDown, pickMatch } from './match.js';
import refereeUrl from './wasm/referee/referee_bg.wasm?url';
import {
  CLOSE_RACE,
  crowd,
  footnote,
  home,
  outOf100,
  PRESETS,
  position,
  proud,
  side,
  sourceMore,
  sourceName,
  spoken,
  sum,
  taken,
  taker,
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
    taker: box.querySelector('.taken'),
    taken: row.querySelector('[data-cell="taken"]'),
    note: box.querySelector('.to-note'),
    bars: [...box.querySelectorAll('.bars rect')],
    values: SIDES.map((which) => [box, row].map((part) => part.querySelector(`[data-value="${which}"]`))),
    sources: SIDES.map((which) => row.querySelector(`[data-source="${which}"]`).children),
  };
});
const sides = SIDES.map((which) => ({
  menu: find(`[data-choose="${which}"]`),
  names: findAll(`[data-school="${which}"]`),
  home: find(`[data-home="${which}"]`),
  scores: findAll(`[data-score="${which}"]`),
  sum: find(`[data-sum="${which}"]`),
}));
const presets = findAll('[data-preset]');
const play = find('#play');
const playWords = play.textContent;
const goat = find('#goat');
const goatWords = find('#goat-says').textContent;
/** The million random matches: a groove with a key in it, and room for the answer. */
const chance = {
  box: find('#chance'),
  key: find('#ask-crowd'),
  parts: [...find('#crowd-bar').children],
  answer: find('#crowd'),
};

/** The knockout of all schools. It follows the same faders. */
let knockout = null;

/** Changes a text only when it is a new one, so that a screen reader does not repeat itself. */
function say(element, text) {
  if (element.textContent !== text) element.textContent = text;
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
  sides.forEach((texts, i) => {
    texts.menu.value = match.pair[i];
    for (const name of texts.names) say(name, match.schools[i]);
    say(texts.home, home(match.towns[i]));
  });
  match.measures.forEach(({ printed, starred, heights, sources }, band) => {
    const { bars, values, sources: lines } = bands[band];
    heights.forEach((height, i) => {
      for (const text of values[i]) {
        say(text, printed[i]);
        text.toggleAttribute('data-star', starred[i]);
      }
      bands[band].note.hidden = !starred.includes(true);
      const [link, more] = lines[i];
      link.href = sources[i].url;
      say(link, sourceName(match.schools[i], sources[i]));
      say(more, sourceMore(sources[i]));
      lieDown(height).forEach((part, k) => {
        for (const [name, value] of Object.entries(part)) bars[3 * i + k].setAttribute(name, value);
      });
    });
  });
  presets.forEach((button, i) => {
    const { score } = referee.play(match.pair, PRESETS[i].mix);
    const [mark, words] = button.children;
    mark.className = `mark ${side(score[0] - score[1])}`;
    say(words, winner(match, score));
  });
  find('#silent').hidden = !match.measures.some(({ silent }) => silent);
  const star = footnote(match);
  find('#star').hidden = star === '';
  say(find('#star span'), star);
  knockout?.meet(match.pair);
  // What came out of the random matches was about two other schools.
  fillGroove('no');
}

/** Fills the groove with what the random matches say so far: the first school from the left, the second from the right,
 * and the ties in between. `asked` says whether the key still lies in it. Names and answer follow at the end. */
function fillGroove(asked, [first, second, ties] = [0, 0, 0]) {
  chance.box.dataset.asked = asked;
  [first, ties, second].forEach((count, i) => {
    chance.parts[i].style.flexGrow = count;
  });
  for (const text of [chance.answer, ...chance.parts.flatMap((part) => [...part.children])]) say(text, '');
}

/** Asks the referee about the ten faders as they stand now, and writes down the answer. */
function judge(referee) {
  const mix = bands.map(({ fader }) => Number(fader.value));
  const { gains, score } = referee.play(match.pair, mix);
  bands.forEach(({ fader, ...texts }, band) => {
    const measure = match.measures[band];
    fader.setAttribute('aria-valuetext', spoken(match, measure, mix[band], gains[band]));
    for (const text of texts.position) say(text, position(mix[band]));
    say(texts.taker, taker(match, measure, mix[band], gains[band]));
    say(texts.taken, taken(match, measure, mix[band], gains[band]));
    say(texts.wish, wish(measure, mix[band]));
    texts.box.dataset.winner = side(gains[band]);
    texts.box.dataset.wish = mix[band] === 0 ? 'none' : 'some';
  });
  sides.forEach((texts, i) => {
    for (const text of texts.scores) say(text, `${score[i]}`);
    say(texts.sum, sum(match, gains, i));
  });
  say(find('#verdict'), verdict(match, score, mix));
  say(find('#tipping'), tippingPoint(match, mix, referee.tippingPoint(match.pair, mix), score));
  say(find('#proud'), proud(match, gains, score));
  presets.forEach((button, i) => {
    button.setAttribute('aria-pressed', `${PRESETS[i].mix.every((fader, band) => fader === mix[band])}`);
  });
  knockout?.judge(mix);
  return { mix, gains, score };
}

/**
 * Rule WEB-2: works the examples out again, for every two schools that can meet and as a knockout of all 18, and compares
 * them with what was worked out at build time. Says how many results were compared, or 0 if one of them is another one.
 */
function checkItself(referee) {
  const pairs = allPairs(league);
  const same = pairs.every((pair, i) =>
    PRESETS.every(({ mix }, k) => `${referee.play(pair, mix).score}` === `${league.expected[i][k]}`),
  );
  const sheets = PRESETS.every(
    ({ mix }, k) => JSON.stringify(referee.knockout(mix, 1)) === JSON.stringify(league.sheets[k]),
  );
  return same && sheets ? pairs.length * PRESETS.length + PRESETS.length : 0;
}

/** Sets all ten faders at random a million times, in slices so short that the page never stops. It gives up when
 * somebody chooses another school in the meantime. */
async function askTheCrowd(referee) {
  const mine = match;
  const wins = [0, 0, 0];
  const begun = performance.now();
  let asked = 0;
  let slice = 10_000;
  while (asked < CROWD) {
    const count = Math.min(slice, CROWD - asked);
    const start = performance.now();
    referee.crowd(mine.pair, count).forEach((won, i) => {
      wins[i] += won;
    });
    const took = performance.now() - start;
    asked += count;
    // Rule WEB-3: half a frame at most, on a fast computer and on a slow phone.
    slice = Math.max(1000, Math.round((count * 6) / Math.max(took, 0.5)));
    fillGroove('yes', wins);
    await new Promise(requestAnimationFrame);
    if (match !== mine) return;
  }
  const [first, , second] = chance.parts;
  outOf100(wins, CROWD).forEach((won, i) => {
    const part = [first, second][i];
    say(part.querySelector('b'), `${won}`);
    say(part.querySelector('span'), mine.schools[i]);
  });
  say(chance.answer, crowd(mine, wins, CROWD, ((performance.now() - begun) / 1000).toFixed(2)));
}

/** Loads the 3D picture once the words are there. Without it, everything else still works. */
async function openPicture() {
  const [{ openShow }, { openStage }] = await Promise.all([import('./show.js'), import('./stage/stage.js')]);
  const stage = await openStage({
    canvas: find('#stage'),
    globe: find('#globe'),
    view: find('#view'),
    bands: bands.map(({ box }) => box),
    campuses: league.schools,
    calm: () => calm.matches,
  });
  return openShow({
    stage,
    lanes: bands.length,
    calm: () => calm.matches,
    onPlaying: (playing) => say(play, playing ? 'Skip the match' : playWords),
  });
}

/** Waits until somebody is about to see this part of the page. What nobody has come to yet, nobody has to load. */
const near = (part) =>
  new Promise((resolve) => {
    const watcher = new IntersectionObserver(
      (seen) => {
        if (!seen.some(({ isIntersecting }) => isIntersecting)) return;
        watcher.disconnect();
        resolve();
      },
      { rootMargin: '10% 0px' },
    );
    watcher.observe(part);
  });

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
    say(find('#self-check'), 'This browser could not load that program, so it could not play them again.');
    switchOff(
      `This is the match for the wish “${PRESETS[0].name}”. Other schools and other wishes need the program that works out who wins, and this browser could not load it.`,
    );
    return;
  }
  const checked = checkItself(referee);
  if (checked === 0) {
    // Then no result can be trusted, the ones on the page included.
    for (const text of sides.flatMap(({ scores }) => scores)) say(text, '–');
    for (const text of [...sides.map((texts) => texts.sum), find('#tipping'), find('#proud')]) say(text, '');
    for (const text of bands.flatMap(({ taker, taken }) => [taker, taken])) say(text, '–');
    find('#knockout').hidden = true;
    say(find('#verdict'), 'No result: this browser works out other results than we did when the page was built.');
    say(find('#self-check'), 'In your browser some of them ended in another way, so the page shows no result.');
    switchOff(
      'The faders are switched off. The numbers of the two schools are still right, here and in the table below.',
    );
    return;
  }
  say(
    find('#self-check'),
    `Your browser has just played them again, and all ${checked} results agree. Nothing you do here leaves your computer.`,
  );

  let show = null;
  knockout = openKnockout({
    box: find('#knockout'),
    league,
    referee,
    calm: () => calm.matches,
    onPick: (pair) => {
      choose(pair);
      find('.arena').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
      // Whoever uses the keyboard goes on where the match is.
      sides[0].menu.focus({ preventScroll: true });
    },
  });
  knockout.meet(match.pair);
  let now = judge(referee);
  // The crowds at the top have keys of their own. They do not need the referee.
  for (const control of findAll('input, button, select'))
    if (!control.closest('#crowds')) control.disabled = control === play;

  /** These two meet now. */
  function choose(pair) {
    match = pickMatch(league, pair);
    introduce(referee);
    now = judge(referee);
    show?.meet(match, now);
  }

  /** All ten faders at once, and the match with them. */
  function wishFor(mix) {
    bands.forEach(({ fader }, band) => {
      fader.value = mix[band];
    });
    now = judge(referee);
    show?.play(now);
  }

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
      choose(pair);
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
    button.addEventListener('click', () => wishFor(PRESETS[i].mix));
  });
  find('#close-race').addEventListener('click', () => {
    wishFor(CLOSE_RACE);
    knockout.tell();
  });
  // Someone who asks for less motion in the middle of a match or a shuffle gets it at once. The picture asks `calm` before
  // it draws, and Chrome then tells it nothing about a change any more. So this one only listens.
  matchMedia(LESS_MOTION).addEventListener('change', () => {
    show?.skip();
    knockout.rest();
  });
  play.addEventListener('click', ({ detail }) => {
    // A double click counts once. Its second half would call off what the first one began.
    if (detail > 1) return;
    if (show.playing) return show.skip();
    // On a phone the towers may still lie below the edge of the window.
    find('#view').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    show.play(now);
  });
  const setGoat = () => {
    say(find('#goat-now'), goat.value);
    say(find('#goat-says'), goat.value === '0' ? 'nothing falls at 0' : goatWords);
    show?.setGoat(Number(goat.value));
  };
  goat.addEventListener('input', setGoat);
  for (const fader of [...bands.map((band) => band.fader), goat]) {
    letFingersScroll(fader);
    letFingersTap(fader);
  }

  let busy = null; // the match the crowd is being asked about
  chance.key.addEventListener('click', async () => {
    const mine = match;
    if (busy === mine) return;
    busy = mine;
    try {
      await askTheCrowd(referee);
    } finally {
      if (busy === mine) busy = null;
    }
  });

  await near(find('.arena'));
  try {
    show = await openPicture();
    document.documentElement.dataset.picture = 'on';
    setGoat(); // Somebody may have turned it already.
    show.meet(match, now);
    play.disabled = false;
  } catch (problem) {
    // No WebGL, or no memory for it. The page has said everything already.
    console.warn('The 3D picture stays off:', problem);
    document.documentElement.dataset.picture = 'off';
  }
}

start();
