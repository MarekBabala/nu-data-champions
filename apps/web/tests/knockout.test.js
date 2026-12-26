/**
 * Plays with the knockout on the page as a visitor would: draws lots, moves faders, and looks at single games.
 *
 * - Version: 1.1.1 (2 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 03:22 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-25 17:59 CST by Marek Babala (keys of the knockout only, the match at the edge)
 * - Last edited with: Claude Sonnet 5.5 (LLM version claude-sonnet-5-5), thinking effort xhigh
 *
 * Purpose: the sheet has 17 games, and one wrong name in it would tell a wrong story. Does it always show what the referee
 * says, also when somebody presses a key in the middle of a shuffle?
 *
 * Inputs: the built site in dist/, and Google Chrome.
 *
 * Outputs: passed or failed, and pictures in screenshots/.
 *
 * Run: `bun run build && bun test knockout`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import { openReferee } from '../src/engines/referee.js';
import { readLeague } from '../src/league.js';
import { CLOSE_RACE, champion as championWords, DRAWS, goesOn, luck, PRESETS, SHORT, shares } from '../src/words.js';
import { choose, LIMIT, matchTop, openBrowser, picture, score, shot, text } from './browser.js';

const { chrome, open } = await openBrowser();
const league = readLeague();
const referee = await openReferee(league, {
  bytes: readFileSync(`${import.meta.dir}/../src/wasm/referee/referee_bg.wasm`),
});
const NO_PICTURE = '**/stage*';

/** Everything that stands on the sheet. */
const read = (page) =>
  page.evaluate(() => ({
    draw: Number(document.querySelector('#draw').textContent.replace(',', '')),
    lines: [...document.querySelectorAll('[data-line] .name')].map(({ textContent }) => textContent),
    strong: [...document.querySelectorAll('[data-line]')].map((line) => line.hasAttribute('data-won')),
    games: [...document.querySelectorAll('[data-game]')].map((game) => ({
      winner: game.querySelector('.long').textContent,
      short: game.querySelector('.short').textContent,
      score: game.querySelector('.points').textContent,
      other: game.querySelector('.unseen').textContent,
      from: game.dataset.from,
      won: game.hasAttribute('data-won'),
    })),
    champion: ['#champion', '#final'].map((name) => document.querySelector(name).textContent),
    rounds: document.querySelector('.sheet').dataset.rounds,
    shuffling: document.querySelector('.sheet').hasAttribute('data-shuffling'),
  }));

/** The same as the referee has it. */
function expected(mix, draw) {
  const { lines, games, champion } = referee.knockout(mix, draw);
  const nextOf = (school, after) => games.slice(after).find(({ pair }) => pair.includes(school));
  return {
    draw,
    lines: lines.map((school) => league.schools[school].name),
    strong: lines.map((school) => nextOf(school, 0).winner === school),
    games: games.map((game, i) => {
      const { winner, score: points, other } = goesOn(league.schools, game);
      return {
        winner,
        short: SHORT[winner],
        score: points,
        other: ` against ${other}. Show this match`,
        from: game.winner === game.pair[0] ? 'upper' : 'lower',
        won: (nextOf(game.winner, i + 1)?.winner ?? champion) === game.winner,
      };
    }),
    champion: championWords(league.schools, { champion, games }),
    rounds: '5',
    shuffling: false,
  };
}

/** What a visitor without scripts reads: the same, but nothing asks to be pressed. */
const unpressed = ({ games, ...sheet }) => ({
  ...sheet,
  games: games.map((game) => ({ ...game, other: game.other.replace('. Show this match', '') })),
});

/** What the page says about all draws: the sentence, and each bar with its name and its length, of a hundred. */
const readLuck = (page) =>
  page.evaluate(() => ({
    says: document.querySelector('#luck').textContent,
    bars: [...document.querySelectorAll('#titles li:not([hidden])')].map((row) => {
      const [groove, bar] = [...row.querySelectorAll('i')].map((one) => one.getBoundingClientRect().width);
      return [row.firstElementChild.textContent, row.lastElementChild.textContent, Math.round((100 * bar) / groove)];
    }),
  }));

/** The same, worked out here. */
function expectedLuck(mix) {
  const titles = referee.draws(mix, 1, DRAWS);
  return {
    says: luck(league.schools, titles, referee.knockout(mix, 1).wins),
    bars: shares(league.schools, titles).map(({ name, part, says }) => [name, says, Math.round(100 * part)]),
  };
}

/** The two schools with a mark on the sheet, and the two in the menus above. */
const marks = (page) =>
  page.evaluate(() => {
    const on = (side) => document.querySelector(`[data-line]:has(.mark.${side}:not([hidden])) .name`)?.textContent;
    const above = [...document.querySelectorAll('.score-bar [data-school]')].map(({ textContent }) => textContent);
    return { sheet: [on('first'), on('second')], above };
  });

/** Everything that axe-core finds in the knockout. */
async function findings(page) {
  if (!(await page.evaluate(() => 'axe' in globalThis))) await page.evaluate(axe.source);
  const { violations } = await page.evaluate(() => globalThis.axe.run('#knockout'));
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`);
}

const settled = (page) =>
  page.waitForFunction(() => document.querySelector('#champion').textContent.endsWith('title.'));

describe.skipIf(!chrome)('the knockout', () => {
  test.concurrent(
    'the sheet shows what the referee says, after every change of the faders and every draw',
    async () => {
      const { context, page } = await open({ without: NO_PICTURE });
      await picture(page);
      expect(await read(page)).toEqual(expected(PRESETS[0].mix, 1));
      expect(await text(page, '#wishes')).toBe('Price +11, Borrowing +8');
      const quiet = () => page.waitForSelector('.luck:not([data-counting])');
      await quiet();
      expect(await readLuck(page)).toEqual(expectedLuck(PRESETS[0].mix));
      expect(await page.locator('#titles').isVisible()).toBe(false);

      await page.getByRole('button', { name: 'Try a close race' }).click();
      expect(await read(page)).toEqual(expected(CLOSE_RACE, 1));
      const faders = await page.locator('.band input').evaluateAll((all) => all.map(({ value }) => Number(value)));
      expect(faders).toEqual(CLOSE_RACE);
      await quiet();
      const said = await readLuck(page);
      expect(said).toEqual(expectedLuck(CLOSE_RACE));
      expect(said.bars).toHaveLength(5);
      const news = () => page.locator('#news').textContent();
      expect(await news()).toBe(`Draw 1. ${expected(CLOSE_RACE, 1).champion.join(' ')}`);

      const seen = new Set();
      for (let i = 0; i < 12; i += 1) {
        await page.getByRole('button', { name: 'Randomize' }).click();
        const now = await read(page);
        expect(now).toEqual(expected(CLOSE_RACE, now.draw));
        seen.add(now.draw);
        // A screen reader hears of each new draw, also when the same school wins again.
        expect(await news()).toBe(`Draw ${now.draw.toLocaleString('en-US')}. ${now.champion.join(' ')}`);
      }
      expect(seen.size).toBeGreaterThan(9);

      // While a fader moves, only the match above speaks. What was said of the last draw is gone, because another school
      // may win now, and a screen reader would still find the old one beside it.
      await page.locator('.band[data-band="6"] input').press('ArrowDown');
      expect(await text(page, '#wishes')).toStartWith('Price +7');
      expect(await news()).toBe('');

      // With winter sun alone two schools share the first place. The page does not call one of them the better one.
      await page.getByRole('button', { name: 'All at zero' }).click();
      await page.locator('.band[data-band="3"] input').press('End');
      for (let i = 0; i < 30 && !(await text(page, '#final')).includes('luck of the draw'); i += 1)
        await page.getByRole('button', { name: 'Randomize' }).click();
      const sun = await read(page);
      expect(sun).toEqual(expected(PRESETS[3].mix.with(3, 11), sun.draw));
      expect(sun.champion[1]).toEndWith('their records are the same too. So the luck of the draw decides.');

      // With every fader at zero nobody wins, and nothing on the sheet says otherwise.
      await page.getByRole('button', { name: 'All at zero' }).click();
      const empty = await read(page);
      expect(empty.games.every(({ winner, score: points, other }) => `${winner}${points}${other}` === '')).toBe(true);
      expect([...empty.strong, ...empty.games.map(({ won }) => won)]).not.toContain(true);
      expect(await text(page, '#champion')).toStartWith('Nobody wins yet');
      expect(await page.locator('.luck').isVisible()).toBe(false);
      expect(await page.locator('#knockout .key:enabled, #knockout .key:visible').count()).toBe(0);
      expect(await findings(page)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without JavaScript the first draw stands on the sheet, and nothing asks to be pressed',
    async () => {
      const { context, page } = await open({ script: false });
      expect(await read(page)).toEqual(unpressed(expected(PRESETS[0].mix, 1)));
      expect(await page.locator('#knockout button:visible').count()).toBe(0);
      expect(await text(page, '#knockout')).not.toContain('Press');
      expect(await page.locator('[data-star]').count()).toBe(0);
      expect(await text(page, '#luck')).toContain(
        'Purdue wins all 10,000 draws. It beats each of the other 17 schools.',
      );
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the shuffle ends with every card on its line, and whoever interrupts it sees the right sheet at once',
    async () => {
      const { context, page, problems } = await open({ calm: false, without: NO_PICTURE });
      await picture(page);
      const key = page.getByRole('button', { name: 'Randomize' });
      const moved = () =>
        page.evaluate(() => document.getAnimations().filter(({ effect }) => effect.target.matches('.card')).length);
      await key.click();
      expect(await text(page, '#champion')).toBe('Drawing lots …');
      expect(await moved()).toBeGreaterThan(17);
      // Nobody can press a result that is not to be seen yet, and no button is without a name.
      expect(await page.locator('#knockout .key:enabled, #knockout .key:visible').count()).toBe(0);
      expect(await findings(page)).toEqual([]);
      await settled(page);
      const first = await read(page);
      expect(first.draw).not.toBe(1);
      expect(first).toEqual(expected(PRESETS[0].mix, first.draw));
      expect(await moved()).toBe(0);
      expect(await page.locator('#knockout .key:enabled:visible').count()).toBe(17);

      // Another school in the middle of a shuffle: the marks belong to the match above.
      await key.click();
      await choose(page, 'Purdue', 'Iowa');
      expect(await marks(page)).toEqual({ sheet: ['Purdue', 'Iowa'], above: ['Purdue', 'Iowa'] });
      await settled(page);
      expect(await marks(page)).toEqual({ sheet: ['Purdue', 'Iowa'], above: ['Purdue', 'Iowa'] });

      // The key once more in the middle of a shuffle: only the last draw counts.
      await key.click();
      await key.click();
      await settled(page);
      const second = await read(page);
      expect(second).toEqual(expected(PRESETS[0].mix, second.draw));

      // A fader in the middle of a shuffle: the new draw stands, and it is played with the new wishes.
      await key.click();
      await page.locator('[data-preset="1"]').evaluate((example) => example.click());
      const third = await read(page);
      expect(third).toEqual(expected(PRESETS[1].mix, third.draw));
      expect(third.draw).not.toBe(second.draw);
      expect(await moved()).toBe(0);
      await page.waitForTimeout(600);
      expect(await read(page)).toEqual(third);

      // Somebody asks for less motion in the middle of a shuffle.
      await key.click();
      expect(await moved()).toBeGreaterThan(17);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(() => document.querySelector('.sheet').dataset.rounds === '5');
      expect(await moved()).toBe(0);
      const fourth = await read(page);
      expect(fourth).toEqual(expected(PRESETS[1].mix, fourth.draw));

      // With every fader at zero nobody wins, also after a shuffle, and no empty key is left on the sheet.
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.getByRole('button', { name: 'All at zero' }).click();
      await key.click();
      await page.waitForFunction(() => document.querySelector('#champion').textContent.startsWith('Nobody'));
      expect(await page.locator('#knockout .key:enabled, #knockout .key:visible').count()).toBe(0);
      expect(await findings(page)).toEqual([]);
      expect(problems.filter((problem) => !/stage|ERR_FAILED|3D/.test(problem))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on a small screen the page shows the sheet, and the key that was pressed stays in sight',
    async () => {
      for (const size of [
        [320, 568],
        [844, 390],
        [1440, 900],
      ]) {
        const { context, page } = await open({ calm: false, size, without: NO_PICTURE });
        await picture(page);
        const key = page.getByRole('button', { name: 'Randomize' });
        await key.press('Enter');
        await settled(page);
        const { top, bottom } = await key.evaluate((one) => one.getBoundingClientRect().toJSON());
        expect([size, top >= 0, bottom <= size[1]]).toEqual([size, true, true]);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'a game that is pressed is played above, with the same score, and the keyboard goes along',
    async () => {
      const { context, page } = await open({ without: NO_PICTURE });
      await picture(page);
      await page.getByRole('button', { name: 'Try a close race' }).click();
      for (const game of [0, 5, 16]) {
        const { winner, score: points, other } = (await read(page)).games[game];
        await page.locator(`[data-game="${game}"] button`).press('Enter');
        const names = await page.locator('.score-bar [data-school]').allTextContents();
        expect(other).toBe(` against ${names.find((name) => name !== winner)}. Show this match`);
        const shown = await score(page);
        expect(names[0] === winner ? shown.join('–') : shown.toReversed().join('–')).toBe(points);
        expect(await page.evaluate(() => document.activeElement.dataset.choose)).toBe('first');
        expect(Math.abs(await matchTop(page))).toBeLessThan(5); // The match is at the upper edge again.
        // On the sheet the two have the marks that they have above.
        expect((await marks(page)).sheet).toEqual(names);
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'it is open to everyone, and no name leaves its place, from a large screen to a small phone',
    async () => {
      const { context, page } = await open({ without: NO_PICTURE });
      await picture(page);
      await page.getByRole('button', { name: 'Try a close race' }).click();
      for (const [width, height, letters = 100] of [
        [1920, 1080],
        [1440, 900],
        [1024, 768],
        [1024, 768, 200],
        [768, 1024],
        [700, 900],
        [600, 900],
        [390, 844],
        [390, 844, 200],
        [320, 640],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = `${size}%`;
        }, letters);
        const found = await page.evaluate((large) => {
          const wrong = [];
          // Every name can win a first game, and there the column is the narrowest.
          const names = [...document.querySelectorAll('[data-line] .name')].map(({ textContent }) => textContent);
          const first = document.querySelector('[data-game="0"] .long');
          const now = first.textContent;
          for (const name of names) {
            first.textContent = name;
            if (first.parentElement.scrollWidth > first.parentElement.clientWidth) wrong.push(`no room for ${name}`);
          }
          first.textContent = now;
          for (const head of document.querySelectorAll('.sheet h3'))
            if (head.scrollWidth > head.clientWidth) wrong.push(`no room for ${head.textContent}`);
          const paper = document.querySelector('.paper');
          if (!large && paper.scrollWidth > paper.clientWidth) wrong.push('the sheet is too wide');
          if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page is too wide');
          const boxes = [...document.querySelectorAll('#knockout :is(.card, .key b > span, .points)')].flatMap(
            (one) => {
              const range = document.createRange();
              range.selectNodeContents(one);
              const box = range.getBoundingClientRect();
              const { clipPath, display } = getComputedStyle(one);
              return clipPath !== 'none' || display === 'none' || box.width === 0
                ? []
                : [[one.textContent.trim(), box]];
            },
          );
          boxes.forEach(([name, a], i) => {
            if (!large && a.right > innerWidth) wrong.push(`${name} leaves the window`);
            for (const [other, b] of boxes.slice(i + 1)) {
              const [wide, high] = [
                Math.min(a.right, b.right) - Math.max(a.left, b.left),
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
              ];
              // The boxes of letters are higher than what is seen of them.
              if (wide > 1 && high > 6) wrong.push(`${name} lies on ${other}`);
            }
          });
          return wrong;
        }, letters > 100);
        expect([width, ...found]).toEqual([width]);
        expect(await findings(page)).toEqual([]);
        await page.locator('#knockout').scrollIntoViewIfNeeded();
        if (width === 1440 || width === 390) {
          await page.locator('#knockout').screenshot({
            path: `${import.meta.dir}/../screenshots/knockout-${width === 390 ? 'phone' : 'laptop'}.png`,
          });
        }
      }
      // On the smallest phone the short names are seen, and a screen reader still hears the whole ones.
      const final = page.locator('[data-game="16"] button');
      expect(await final.innerText()).toMatch(/^[A-Z]{2,4}\b/m);
      const winner = (await read(page)).games[16].winner;
      expect(
        await page
          .getByRole('button', { name: new RegExp(`^${winner} \\d+–\\d+ against .+ Show this match$`) })
          .count(),
      ).toBeGreaterThan(0);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the asterisk stands beside the number of Purdue, with its note, and nowhere else',
    async () => {
      const { context, page } = await open({ without: NO_PICTURE });
      await picture(page);
      const stars = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('[data-value]')]
            .filter((one) => getComputedStyle(one, '::after').content.includes('*'))
            .map(({ textContent }) => textContent),
        );
      expect(await stars()).toEqual([]);
      expect(await page.locator('#star, #sheet-note').filter({ visible: true }).count()).toBe(0);
      await choose(page, 'Purdue', 'Iowa');
      expect(await stars()).toEqual(['43,356', '43,356']);
      expect(await text(page, '#star')).toStartWith('* Purdue, Campus size: Besides West Lafayette');
      await shot(page, 'purdue');
      // On a phone the note is far away, and a link leads to it.
      const link = page.getByRole('link', { name: 'What it counts' });
      expect(await link.count()).toBe(0);
      await page.setViewportSize({ width: 390, height: 844 });
      await link.click();
      const { y, height } = await page.locator('#star').boundingBox();
      expect(y >= 0 && y + height <= 844).toBe(true);
      expect(await findings(page)).toEqual([]);
      await page.setViewportSize({ width: 1440, height: 900 });

      // In the knockout it stands beside Purdue, but only while the size of the campus counts.
      const onSheet = () => page.locator('.name[data-star]').allTextContents();
      expect(await onSheet()).toEqual([]);
      await page.getByRole('button', { name: 'Big and sunny' }).click();
      expect(await onSheet()).toEqual(['Purdue']);
      expect(await text(page, '#sheet-note')).toStartWith('* Purdue, Campus size: Besides West Lafayette');
      await choose(page, 'Ohio State', 'Iowa');
      expect(await stars()).toEqual([]);
      expect(await page.locator('#star').isVisible()).toBe(false);
      await context.close();
    },
    LIMIT,
  );
});
