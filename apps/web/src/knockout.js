/**
 * The knockout of all 18 schools on the page: its sheet, the key that draws the lots, and how much the draw matters.
 *
 * - Version: 1.0.1 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 03:19 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 16:57 CST by Marek Babala (after a shuffle the key and the news stay right)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: writes what the referee says into the sheet that is on the page already, and shuffles the names when somebody
 * wants another draw. It never decides a game.
 *
 * Inputs: the part of the page with the id "knockout", the schools and measures, the referee, the ten faders after each
 * change, whether the visitor asks for less motion, and what to do when somebody picks one of the games.
 *
 * Outputs: the sheet, the champion in words, the list of titles, and `openKnockout()`: `judge(mix)` for new wishes,
 * `meet(pair)` for the two schools of the match above, `tell()` for a screen reader, and `rest()` to end a shuffle.
 *
 * Run: called by src/main.js
 */
import { champion, DRAWS, goesOn, luck, ROUNDS, SHORT, shares, sheetNote, wishes } from './words.js';

/** How long each part of a new draw takes, in milliseconds. All of it together stays under four seconds. */
const TIME = { gather: 340, riffle: 380, card: 42, deal: 330, round: 270 };
/** So many draws are played in one go, and so many milliseconds of a picture may go by with them (rule WEB-3). */
const PIECE = 1000;
const PATIENCE = 6;
/** The room above the key that was pressed when the page moves down to the sheet, in pixels. */
const AIR = 12;

export function openKnockout({ box, league, referee, calm, onPick }) {
  const { schools, measures } = league;
  const find = (selector) => box.querySelector(selector);
  const sheet = find('.sheet');
  const lines = [...box.querySelectorAll('[data-line]')].map((line) => ({
    line,
    card: line.querySelector('.card'),
    mark: line.querySelector('.mark'),
    name: line.querySelector('.name'),
  }));
  /** What is only read without a script becomes a button now. */
  function makeKey(game) {
    const words = game.querySelector('.key');
    const key = Object.assign(document.createElement('button'), { type: 'button', className: 'key' });
    key.append(...words.childNodes);
    words.replaceWith(key);
    return key;
  }
  const games = [...box.querySelectorAll('[data-game]')].map((game) => ({
    game,
    key: makeKey(game),
    long: game.querySelector('.long'),
    short: game.querySelector('.short'),
    score: game.querySelector('.points'),
    other: game.querySelector('.unseen'),
  }));
  const texts = {
    champion: find('#champion'),
    final: find('#final'),
    luck: find('#luck'),
    draw: find('#draw'),
    note: find('#sheet-note'),
    news: find('#news'),
  };

  let mix = null;
  let pair = [];
  let number = 1;
  let now = null;
  /** The shuffle that is running, if there is one. */
  let running = null;
  /** The count of titles that is running. A newer one ends it. */
  let counting = 0;

  const say = (element, text) => {
    if (element.textContent !== text) element.textContent = text;
  };

  /** The two schools that meet above have their marks on the sheet too. */
  function writeMarks() {
    lines.forEach(({ mark, name }) => {
      const side = pair.findIndex((school) => schools[school].name === name.textContent);
      mark.className = `mark ${['first', 'second'][side] ?? ''}`;
      mark.hidden = side === -1;
    });
  }

  /** The names on the 18 lines. An asterisk stands where a number that counts is not like the others. */
  function writeLines() {
    const { about, note } = sheetNote(league, mix);
    texts.note.hidden = note === '';
    say(texts.note.lastElementChild, note);
    now.lines.forEach((school, i) => {
      const { name, line } = lines[i];
      say(name, schools[school].name);
      name.toggleAttribute('data-star', about[school]);
      const first = now.games.find((game) => game.pair.includes(school));
      line.toggleAttribute('data-won', now.champion !== null && first.winner === school);
    });
    writeMarks();
  }

  function writeGames() {
    now.games.forEach((played, i) => {
      const { game, long, short, score, other } = games[i];
      const open = now.champion !== null;
      const words = open ? goesOn(schools, played) : { winner: '', score: '', other: '' };
      say(long, words.winner);
      say(short, SHORT[words.winner] ?? '');
      say(score, words.score);
      say(other, open ? ` against ${words.other}. Show this match` : '');
      game.dataset.from = !open ? 'none' : played.winner === played.pair[0] ? 'upper' : 'lower';
      const next = now.games.slice(i + 1).find((later) => later.pair.includes(played.winner));
      game.toggleAttribute('data-won', open && (!next || next.winner === played.winner));
    });
  }

  function writeChampion() {
    const [title, final] = champion(schools, now);
    say(texts.champion, title);
    say(texts.final, final);
  }

  /** So many rounds of the sheet are filled in. The games can be pressed once all of them are. */
  function reveal(rounds) {
    sheet.dataset.rounds = rounds;
    for (const { key } of games) key.disabled = rounds < ROUNDS.length;
  }

  /** Says the result to a screen reader. Only after a key was pressed: while a fader moves, the match above speaks. */
  function tell() {
    say(texts.news, `Draw ${number.toLocaleString('en-US')}. ${champion(schools, now).join(' ')}`);
  }

  /** How many rounds there are to fill in. With every fader at zero nobody wins, and the sheet stays empty. */
  const inPlay = () => (now.champion === null ? 0 : ROUNDS.length);

  function writeAll() {
    say(texts.draw, number.toLocaleString('en-US'));
    writeLines();
    writeGames();
    writeChampion();
    reveal(inPlay());
  }

  /** Ends a shuffle at once. Every card is back on its line. */
  function stop() {
    running?.abort();
    running = null;
    sheet.removeAttribute('data-shuffling');
  }

  /** Plays all draws with these wishes, piece by piece, and writes down who wins how many (rule WEB-3). */
  async function count() {
    const mine = ++counting;
    const [wished, wins] = [mix, now.wins];
    const luckBox = find('.luck');
    luckBox.hidden = now.champion === null;
    if (now.champion === null) return;
    const titles = schools.map(() => 0);
    // Most computers are done within one go. On a slow one the old answer goes away until the new one is there.
    let begun = performance.now();
    for (let from = 1; from <= DRAWS; from += PIECE) {
      referee.draws(wished, from, PIECE).forEach((won, i) => {
        titles[i] += won;
      });
      if (performance.now() - begun < PATIENCE || from + PIECE > DRAWS) continue;
      say(texts.luck, 'Playing all draws …');
      luckBox.toggleAttribute('data-counting', true);
      await new Promise(requestAnimationFrame);
      if (mine !== counting) return;
      begun = performance.now();
    }
    luckBox.toggleAttribute('data-counting', false);
    say(texts.luck, luck(schools, titles, wins));
    const list = find('#titles');
    const rows = shares(schools, titles);
    list.hidden = rows.length === 0;
    [...list.children].forEach((row, i) => {
      row.hidden = !rows[i];
      const [name, bar, says] = row.children;
      say(name, rows[i]?.name ?? '');
      bar.firstElementChild.style.width = `${100 * (rows[i]?.part ?? 0)}%`;
      say(says, rows[i]?.says ?? '');
    });
  }

  /** The way of every card: together into one pile, twice through each other, and out to the lines, one by one. */
  async function shuffle(signal) {
    const pile = { x: sheet.clientWidth / 2, y: sheet.clientHeight / 2 };
    const frame = sheet.getBoundingClientRect();
    const reach = Math.min(110, pile.x * 0.45);
    const ways = lines.map(({ card }, i) => {
      const at = card.getBoundingClientRect();
      const [x, y] = [pile.x - (at.left - frame.left) - at.width / 2, pile.y - (at.top - frame.top) - at.height / 2];
      // The cards of a pile lie a little apart, or it would look like a single one.
      return { x: x + (i % 3) - 1, y: y - i * 0.7 };
    });
    const put = ({ x, y }, turn = 0) => `translate(${x}px, ${y}px) rotate(${turn}deg)`;
    const move = async (frames, timing) => {
      const all = lines.map(({ card }, i) => card.animate(frames(i), { fill: 'both', ...timing(i) }));
      signal.addEventListener('abort', () => {
        for (const one of all) one.cancel();
      });
      await Promise.all(all.map(({ finished }) => finished));
      return all;
    };

    const gathered = await move(
      (i) => [{ transform: 'none' }, { transform: put(ways[i]) }],
      (i) => ({ duration: TIME.gather, delay: 7 * i, easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' }),
    );
    // The names change while the cards lie in the pile.
    say(texts.draw, number.toLocaleString('en-US'));
    writeLines();
    writeGames();

    const total = 2 * TIME.riffle + lines.length * TIME.card + TIME.deal;
    const dealt = await move(
      (i) => {
        const half = (way) => {
          const side = way ? 1 : -1;
          return { x: ways[i].x + side * reach, y: ways[i].y + side * 6 };
        };
        const at = (time, transform, easing = 'ease-in-out') => ({ offset: time / total, transform, easing });
        const leaves = 2 * TIME.riffle + i * TIME.card;
        return [
          at(0, put(ways[i])),
          at(TIME.riffle * 0.45, put(half(i < 9), i < 9 ? 5 : -5)),
          at(TIME.riffle, put(ways[i])),
          at(TIME.riffle * 1.45, put(half(i % 2), i % 2 ? 5 : -5)),
          at(2 * TIME.riffle, put(ways[i]), 'linear'),
          at(leaves + 1, put(ways[i]), 'cubic-bezier(0.2, 0.7, 0.3, 1)'),
          at(leaves + TIME.deal, 'none'),
          at(total, 'none'),
        ];
      },
      () => ({ duration: total }),
    );
    for (const one of [...gathered, ...dealt]) one.cancel();
  }

  /** Brings the sheet into sight, but only as far as the key that was pressed stays there too. */
  function showSheet() {
    const key = find('#randomize').getBoundingClientRect().top;
    const down = Math.min(sheet.getBoundingClientRect().bottom - innerHeight, key - AIR);
    if (down > 0) scrollBy({ top: down, behavior: 'smooth' });
  }

  /** Another draw. The names are shuffled in sight, and then the sheet fills round by round. */
  async function draw() {
    stop();
    let next = number;
    while (next === number) next = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % DRAWS);
    number = next;
    now = referee.knockout(mix, number);
    if (calm()) {
      writeAll();
      return tell();
    }
    const mine = new AbortController();
    running = mine;
    say(texts.champion, 'Drawing lots …');
    say(texts.news, 'Drawing lots …');
    say(texts.final, '');
    reveal(0);
    sheet.setAttribute('data-shuffling', '');
    showSheet();
    try {
      await shuffle(mine.signal);
      sheet.removeAttribute('data-shuffling');
      for (let round = 1; round <= inPlay(); round += 1) {
        reveal(round);
        await new Promise((done) => setTimeout(done, TIME.round));
        if (mine.signal.aborted) return;
      }
    } catch (reason) {
      // Somebody moved a fader or pressed the key again. Then whoever ended this one has written everything.
      if (mine.signal.aborted) return;
      throw reason;
    }
    running = null;
    writeChampion();
    tell();
  }

  find('#randomize').addEventListener('click', draw);
  games.forEach(({ key }, i) => {
    key.addEventListener('click', () => onPick(now.games[i].pair));
  });

  return {
    /** The wishes have changed: the same draw, played again. */
    judge(faders) {
      if (mix && faders.every((fader, band) => fader === mix[band])) return;
      stop();
      mix = faders;
      now = referee.knockout(mix, number);
      say(find('#wishes'), wishes(measures, mix));
      say(texts.news, ''); // What was said of the last draw is no longer true.
      writeAll();
      count();
    },
    /** Other schools meet above. */
    meet(schoolsAbove) {
      pair = schoolsAbove;
      writeMarks();
    },
    tell,
    /** Ends a shuffle at once, with its result. For somebody who has just asked for less motion. */
    rest() {
      if (!running) return;
      stop();
      writeAll();
      tell();
    },
  };
}
