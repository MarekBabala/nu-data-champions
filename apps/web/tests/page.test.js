/**
 * Tries the page in a real browser: its words, its controls and its layout.
 *
 * - Version: 1.6.3 (10 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (the bar and the desks have their own tests)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: proves the promises that only a browser can prove: open to everyone (rules A11Y-1 to A11Y-4), steady
 * under a finger, and still useful without JavaScript, without the Rust or without a network (rules WEB-1, WEB-2
 * and WEB-7).
 *
 * Inputs: the built site in dist/, through tests/browser.js, and data/ten-measures.csv.
 *
 * Outputs: passed or failed, and pictures of the page in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test page`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import axe from 'axe-core';
import {
  choose,
  LIMIT,
  lift,
  MATCH_TABLE,
  openBrowser,
  ownClock,
  picture,
  score,
  shot,
  swipe,
  text,
  toMatch,
  tooFaint,
  turn,
  turnToPicture,
  undrawn,
} from './browser.js';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const { chrome, site, open } = await openBrowser();
/** What the page says only where there are faders, examples and a picture. */
const NOT_WITHOUT = /Move the .+ fader|[Ss]et (the )?faders|Your fader|Plus asks|each example|Silliness|Towers\.|poles/;

/** Whose color each example has, and who wins it as a screen reader says it. */
const examples = (page) =>
  page
    .locator('[data-preset]')
    .evaluateAll((keys) =>
      keys.map((key) => [key.querySelector('.mark').className.split(' ')[1], key.querySelector('.unseen').textContent]),
    );

/** Everything axe-core has to say, as short lines. */
async function axeFindings(page) {
  await page.evaluate(axe.source);
  const { violations } = await page.evaluate((tags) => globalThis.axe.run({ runOnly: tags }), RULES);
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`);
}

/** Runs in the page. The groove below the picture: does the key lie in it, which share of it does each of its three parts
 * fill, of a hundred, and what is written there? */
function measureGroove() {
  const [groove, key] = ['#crowd-bar', '#ask-crowd'].map((name) =>
    document.querySelector(name).getBoundingClientRect(),
  );
  const parts = [...document.querySelector('#crowd-bar').children];
  return {
    keyInside: key.top > groove.top && key.bottom < groove.bottom,
    shares: parts.map((part) => (100 * part.getBoundingClientRect().width) / groove.width),
    words: parts
      .flatMap((part) => [...part.children])
      .map(({ textContent }) => textContent)
      .filter(Boolean)
      .join(' '),
  };
}

describe.skipIf(!chrome)('the page', () => {
  test.concurrent(
    'laptop: open to everyone, checks itself, needs no mouse and no network',
    async () => {
      const { context, page, problems } = await open();
      await picture(page);
      await shot(page, 'laptop');
      await shot(page, 'whole-page', { fullPage: true });
      expect(await axeFindings(page)).toEqual([]);
      // One heading above all, the faders, and four tables: two for the crowds, one for the desks, one for the match.
      const parts = (name) => page.locator('main').locator(name).count();
      expect([await parts('h1'), await parts('#faders'), await parts('table')]).toEqual([1, 1, 4]);
      expect(await page.locator('#play').textContent()).toBe('Play the match');
      expect(await text(page, '#self-check')).toContain('all 616 results agree');
      expect(await examples(page)).toEqual([
        ['second', ', Illinois wins'],
        ['first', ', Northwestern wins'],
        ['second', ', Illinois wins'],
        ['none', ''],
      ]);
      const licences = await page.locator('footer a[href$="notices.txt"]').getAttribute('href');
      expect(await (await fetch(new URL(licences, site.url))).text()).toContain('rapier3d');

      await context.setOffline(true);
      const on = () => page.evaluate(() => document.activeElement.closest('.band')?.dataset.band);
      for (let i = 0; i < 20 && (await on()) !== '0'; i++) await page.keyboard.press('Tab');
      expect(await on()).toBe('0');
      expect(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)).toBe('solid');
      const spoken = (band) => page.locator(`.band[data-band="${band}"] input`).getAttribute('aria-valuetext');
      const sums = () => page.locator('[data-sum]').allInnerTexts();
      expect(await score(page)).toEqual(['8', '11']);
      expect(await sums()).toEqual(['points: Borrowing 8', 'points: Price 11']);
      expect(await spoken(6)).toBe('+11, less is better. Illinois takes 11 points');
      expect(await spoken(7)).toBe('+8, less is better. Northwestern takes 8 points');
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
      expect(await text(page, '.band[data-band="0"] .wish b')).toBe('+4');
      expect(await score(page)).toEqual(['8', '15']);
      expect(await sums()).toEqual(['points: Borrowing 8', 'points: Price 11 + Getting in 4']);
      expect(await spoken(0)).toBe('+4, more is better. Illinois takes 4 points');
      const row = page.locator('tr[data-row="0"]');
      expect(await row.locator('[data-cell]').allInnerTexts()).toEqual(['+4', 'Illinois +4']);
      // Below each fader that is not at zero stands who takes its points, and nothing below the others.
      expect(await page.locator('.band .taken').filter({ visible: true }).allInnerTexts()).toEqual([
        'Illinois',
        'Illinois',
        'Northwestern',
      ]);

      // A million random matches fill the groove. Its three parts are as wide as the answer says.
      const key = page.getByRole('button', { name: 'Play a million random matches' });
      const groove = () => page.evaluate(measureGroove);
      expect(await groove()).toEqual({ keyInside: true, shares: [0, 0, 0], words: '' });
      await key.press('Enter');
      await page.waitForFunction(() => document.querySelector('#crowd').textContent.includes('random matches in'));
      const answer = await text(page, '#crowd');
      const [first, second, draws] = answer
        .match(/Of every 100, Northwestern won (\d+) and Illinois won (\d+), and (\d+) w/)
        .slice(1)
        .map(Number);
      expect(first + second + draws).toBe(100);
      const { keyInside, shares, words } = await groove();
      expect([keyInside, words]).toEqual([false, `${first} Northwestern Illinois ${second}`]);
      [first, draws, second].forEach((count, i) => {
        expect(Math.abs(shares[i] - count)).toBeLessThan(1);
      });
      expect(problems).toEqual([]);

      await toMatch(page);
      expect(await tooFaint(page, await lift(page))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'any two schools can meet, by keyboard alone and without a network, and everything on the page follows',
    async () => {
      const { context, page, problems } = await open();
      await picture(page);
      await context.setOffline(true);
      await page.getByRole('button', { name: 'Play a million random matches' }).click();
      await page.waitForFunction(() => document.querySelector('#crowd').textContent.includes('Northwestern won'));

      // Somebody chooses another school while the matches are still being played. Their answer would be about two others.
      await page.evaluate(async () => {
        document.querySelector('#ask-crowd').click();
        await new Promise(requestAnimationFrame);
        const menu = document.querySelector('[data-choose="second"]');
        menu.value = menu.options.length - 1;
        menu.dispatchEvent(new Event('change'));
      });
      await page.waitForTimeout(500);
      expect(await text(page, '#crowd')).toBe('');
      expect(await page.evaluate(measureGroove)).toEqual({ keyInside: true, shares: [0, 0, 0], words: '' });
      await page.locator('[data-choose="second"]').selectOption({ label: 'Illinois' });

      const menu = (which) => page.getByRole('combobox', { name: `The ${which} school` });
      const chosen = (which) => menu(which).evaluate((list) => list.selectedOptions[0].text);
      await menu('first').focus();
      // A menu forgets the letters before when a second passes until the next one, as on a computer that is busy with other
      // tests. Then "Mi" ends at Illinois. So wait until it has forgotten them, and type again, as anybody would.
      await page.keyboard.type('Michigan S');
      while ((await chosen('first')) !== 'Michigan State') {
        await page.waitForTimeout(1100);
        await page.keyboard.type('Michigan S');
      }
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement.dataset.choose)).toBe('second');
      // All the way down the list. Nobody plays against themselves, and a school that was only passed leaves no trace.
      const met = [];
      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('ArrowDown');
        met.push(`${await chosen('first')} meets ${await chosen('second')}`);
      }
      expect(met).toContain('Michigan State meets Michigan');
      expect(met).toContain('Illinois meets Michigan State');
      expect(met.at(-1)).toBe('Michigan State meets Wisconsin');

      const table = readFileSync(`${import.meta.dir}/../../../data/ten-measures.csv`, 'utf8')
        .trim()
        .split('\n');
      const rows = table.map((line) => line.split(','));
      const said = await page.locator(`${MATCH_TABLE} tbody tr`).evaluateAll((lines) =>
        lines.map((line) => ({
          values: [...line.querySelectorAll('[data-value]')].map((cell) => cell.textContent.replace(/[$,%]/g, '')),
          links: [...line.querySelectorAll('a')].map((link) => [link.textContent.split(',')[0], link.href]),
        })),
      );
      const ids = [...new Set(rows.slice(1).map(([id]) => id))];
      expect(said).toEqual(
        ids.map((id) => {
          const pair = ['Michigan State', 'Wisconsin'].map((name) =>
            rows.find((row) => row[0] === id && row[4] === name),
          );
          return {
            values: pair.map((row) => row[5] || 'no signal'),
            links: pair.map((row) => [row[4], row[9]]),
          };
        }),
      );
      // Where the two schools are stands on the globe. Whoever does not see it finds the same in the table.
      expect((await page.locator(`${MATCH_TABLE} thead th`).allInnerTexts()).slice(1, 3)).toEqual([
        'Michigan State\nEast Lansing, MI',
        'Wisconsin\nMadison, WI',
      ]);
      expect(await page.title()).toStartWith('Michigan State meets Wisconsin');
      // Nothing is left of the two schools from before, except in the menus.
      const left = await page.evaluate(() => {
        const copy = document.querySelector('main').cloneNode(true);
        // The menus, the knockout, the crowds and their graph name all 18 schools, whoever plays the match.
        for (const part of copy.querySelectorAll('select, script, #knockout, #crowds, #yeses, #desks')) part.remove();
        return copy.textContent.match(/Northwestern|Illinois|Evanston|Champaign/g);
      });
      expect(left).toBeNull();
      expect(await page.evaluate(measureGroove)).toEqual({ keyInside: true, shares: [0, 0, 0], words: '' });
      // Michigan State has not published its class sizes. The page explains that only where it happens.
      expect(await page.locator('#silent:visible').count()).toBe(1);
      await menu('first').focus();
      await menu('first').selectOption({ label: 'Michigan' });
      expect(await page.locator('#silent:visible').count()).toBe(0);
      await menu('first').selectOption({ label: 'Michigan State' });

      await page.getByRole('button', { name: 'Know my teachers' }).click();
      expect(await score(page)).toEqual(['0', '6']);
      const silent = page.locator('.band[data-band="8"]');
      expect(await silent.locator('.values').innerText()).toContain('no signal');
      expect(await silent.locator('.taken').textContent()).toBe('no signal');
      expect(await axeFindings(page)).toEqual([]);
      expect(problems).toEqual([]);
      await shot(page, 'no-signal');
      await toMatch(page);
      expect(await tooFaint(page, await lift(page))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the page keeps its word: whoever wins an example was named on it, and whoever follows the tipping point sees it tip',
    async () => {
      const { context, page } = await open({ size: [1200, 800], without: '**/stage*' });
      await picture(page);
      let tipped = 0;
      for (const pair of [
        ['Northwestern', 'Illinois'],
        ['Michigan State', 'Wisconsin'],
        ['UCLA', 'Rutgers'],
        ['Purdue', 'Iowa'],
      ]) {
        await choose(page, ...pair);
        const named = await examples(page);
        for (const [i, example] of (await page.locator('[data-preset]').all()).entries()) {
          await example.click();
          const winner = (await text(page, '#verdict')).match(/^(.+) wins, /)?.[1];
          const side = ['first', 'second'][pair.indexOf(winner)] ?? 'none';
          expect([pair, i, ...named[i]]).toEqual([pair, i, side, winner ? `, ${winner} wins` : '']);

          const said = await text(page, '#tipping');
          const [, label, to, other] = said.match(/^Move the (.+) fader from \S+ to (\S+) and (.+) wins\.$/) ?? [];
          if (!label) continue;
          expect(pair.filter((school) => school !== winner)).toEqual([other]);
          await page.getByRole('slider', { name: label, exact: true }).evaluate(
            (fader, value) => {
              fader.value = value;
              fader.dispatchEvent(new Event('input'));
            },
            Number(to.replace('−', '-')),
          );
          expect([said, await text(page, '#verdict')]).toEqual([said, expect.stringMatching(`^${other} wins, `)]);
          tipped += 1;
        }
      }
      expect(tipped).toBeGreaterThan(5); // In the others no single fader can do it.
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without the picture every bar is as long as its number says, and only the one that takes the points has the full color',
    async () => {
      const { context, page } = await open({ size: [390, 844], without: '**/stage*' });
      await picture(page);
      for (const pair of [null, ['Iowa', 'Purdue'], ['Michigan State', 'Michigan']]) {
        if (pair) await choose(page, ...pair);
        for (const example of ['Money matters', 'Know my teachers']) {
          await page.getByRole('button', { name: example }).click();
          const bands = await page.locator('.band').evaluateAll((all) =>
            all.map((band) => ({
              winner: band.dataset.winner,
              bars: ['first', 'second'].map((side) => {
                const [bar, end] = band.querySelectorAll(`.bars .${side}`);
                return {
                  number: band.querySelector(`[data-value="${side}"]`).textContent,
                  long: Number(bar.getAttribute('width')),
                  strong: [bar, end].map((part) => Number(getComputedStyle(part).opacity)),
                };
              }),
            })),
          );
          expect(bands).toHaveLength(10);
          for (const { winner, bars } of bands) {
            const values = bars.map(({ number }) =>
              number === 'no signal' ? 0 : Number(number.replace(/[$,%]/g, '')),
            );
            const full = bars.some(({ number }) => number.endsWith('%')) ? 100 : Math.max(...values);
            bars.forEach(({ number, long, strong }, i) => {
              expect([number, long]).toEqual([number, expect.closeTo((100 * values[i]) / full, 5)]);
              const wins = winner === ['first', 'second'][i];
              expect([number, strong[0] === 1, strong[1]]).toEqual([number, wins, 1]);
            });
          }
        }
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no paragraph below the match is cut in two between columns, and the page never becomes wider than its window',
    async () => {
      const { context, page } = await open({ size: [1440, 900], without: '**/stage*' });
      await picture(page);
      await page.evaluate(() => {
        document.documentElement.dataset.picture = 'on'; // It is not drawn here, but it is spoken of.
      });
      for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const seen = await page.evaluate(() => {
          const all = [...document.querySelectorAll('.caption p, .credits p')].filter(
            (words) => words.offsetHeight > 0,
          );
          return {
            all: all.length > 10,
            cut: all
              .filter((words) => words.getClientRects().length > 1)
              .map((words) => words.textContent.slice(0, 30)),
            wide: document.documentElement.scrollWidth,
          };
        });
        expect({ width, ...seen }).toEqual({ width, all: true, cut: [], wide: width });
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'phone: open to everyone, readable, the score stays in sight, and nothing sticks out at 400% zoom',
    async () => {
      const { context, page, problems } = await open({ size: [390, 844] });
      await picture(page);
      await shot(page, 'phone');
      expect(await axeFindings(page)).toEqual([]);
      expect(problems).toEqual([]);
      await page.locator('.band[data-band="8"] input').focus();
      const bar = await page.locator('.top-bar').boundingBox();
      expect([bar.y, (await page.locator('.score-bar').boundingBox()).y]).toEqual([0, bar.height]);
      await shot(page, 'phone-faders');
      await toMatch(page);
      expect(await tooFaint(page, await lift(page))).toEqual([]);
      await page.setViewportSize({ width: 320, height: 640 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      // The bar with the score, which stays in sight, has room for the longest names and points.
      const short = await page.evaluate(() => {
        const [first, second] = document.querySelectorAll('[data-choose]');
        const names = [...document.querySelectorAll('.score-bar span')];
        const found = [];
        for (const [a, b] of [...first.options].flatMap((_, i) =>
          [...second.options].slice(i + 1).map((__, k) => [i, i + 1 + k]),
        )) {
          for (const [menu, place] of [
            [second, b],
            [first, a],
          ]) {
            menu.value = place;
            menu.dispatchEvent(new Event('change'));
          }
          for (const points of document.querySelectorAll('.score-bar b')) points.textContent = '88';
          for (const name of names) if (name.scrollWidth > name.clientWidth) found.push(name.textContent);
        }
        first.value = 9;
        return [...new Set(found)];
      });
      expect(short).toEqual([]);
      // With letters twice as large the points still stand beside the names, and inside the window. And no name is cut.
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      for (const points of await page.locator('.score [data-score]').all()) {
        const { x, width } = await points.boundingBox();
        expect(x + width).toBeLessThanOrEqual(320);
      }
      const cut = await page.locator('.score select').evaluateAll((menus) =>
        menus.flatMap((menu) => {
          const style = getComputedStyle(menu);
          const [left, right] = [style.paddingLeft, style.paddingRight].map(Number.parseFloat);
          const free = menu.clientWidth - left - right;
          return [...menu.options].flatMap(({ text }) => {
            const name = document.body.appendChild(document.createElement('span'));
            for (const what of ['fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'letterSpacing', 'wordSpacing'])
              name.style[what] = style[what];
            Object.assign(name.style, { position: 'absolute', whiteSpace: 'nowrap' });
            name.textContent = text;
            const { width } = name.getBoundingClientRect();
            name.remove();
            return width > free ? [`${text}: ${Math.round(width)} of ${Math.round(free)}`] : [];
          });
        }),
      );
      expect(cut).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no word runs into the next column or breaks in the middle, whichever school wins, and also with spread letters',
    async () => {
      const { context, page } = await open({ size: [1200, 800], without: '**/stage*' });
      await picture(page);
      /** Lets every school play once on each side, with every example, and reads all words in the ten columns. */
      const wrong = async (widths) => {
        const found = [];
        for (const width of widths) {
          await page.setViewportSize({ width, height: 800 });
          const words = await page.evaluate(() => {
            const range = document.createRange();
            const seen = new Set();
            const look = () => {
              for (const band of document.querySelectorAll('.band')) {
                const edge = band.getBoundingClientRect();
                const reader = document.createTreeWalker(band, NodeFilter.SHOW_TEXT);
                while (reader.nextNode()) {
                  const { currentNode: words } = reader;
                  if (words.parentElement.closest('.unseen')) continue;
                  range.selectNodeContents(words);
                  const boxes = [...range.getClientRects()];
                  if (boxes.some(({ left, right }) => left < edge.left - 0.5 || right > edge.right + 0.5))
                    seen.add(`outside: ${words.data}`);
                  for (const { 0: word, index } of words.data.matchAll(/[^\s-]+/g)) {
                    range.setStart(words, index);
                    range.setEnd(words, index + word.length);
                    if (new Set([...range.getClientRects()].map(({ top }) => top)).size > 1)
                      seen.add(`broken: ${word}`);
                  }
                }
                for (const number of band.querySelectorAll('.values > span'))
                  if (number.getClientRects()[0].height > 30) seen.add(`below its mark: ${number.textContent}`);
              }
            };
            const [first, second] = document.querySelectorAll('[data-choose]');
            const choose = (menu, place) => {
              menu.value = place;
              menu.dispatchEvent(new Event('change'));
            };
            for (let place = 0; place < 18; place++) {
              choose(second, (place + 1) % 18);
              choose(first, place);
              for (const example of document.querySelectorAll('[data-preset]')) {
                example.click();
                look();
              }
            }
            return [...seen];
          });
          if (words.length > 0) found.push([width, words]);
        }
        return found;
      };
      expect(await wrong([320, 390, 768, 960, 1024, 1100, 1200, 1280, 1366])).toEqual([]);
      // The spacing that WCAG 1.4.12 asks a page to bear. Then a long word may break, but it still keeps to its column.
      await page.evaluate(() => {
        const wider = new CSSStyleSheet();
        const spacing =
          'line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important';
        wider.replaceSync(`* { ${spacing} } p { margin-bottom: 2em !important }`);
        document.adoptedStyleSheets = [wider];
      });
      const spread = await wrong([320, 768, 960, 1200, 1366]);
      expect(spread.flatMap(([, words]) => words).filter((words) => words.startsWith('outside'))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'choosing the school of the other side lets the two change places',
    async () => {
      const { context, page, problems } = await open({ size: [390, 844], without: '**/stage*' });
      await picture(page);
      const menus = () =>
        page.locator('[data-choose]').evaluateAll((all) => all.map((menu) => menu.selectedOptions[0].text));
      expect([await menus(), await score(page)]).toEqual([
        ['Northwestern', 'Illinois'],
        ['8', '11'],
      ]);
      await page.locator('[data-choose="first"]').selectOption({ label: 'Illinois' });
      expect([await menus(), await score(page)]).toEqual([
        ['Illinois', 'Northwestern'],
        ['11', '8'],
      ]);
      await page.locator('[data-choose="second"]').selectOption({ label: 'Illinois' });
      expect([await menus(), await score(page)]).toEqual([
        ['Northwestern', 'Illinois'],
        ['8', '11'],
      ]);
      expect(await page.locator('option:disabled').count()).toBe(0);
      // What was picked stands. Whoever goes on in the same menu, with the arrow keys or not, starts from there.
      await page.locator('[data-choose="second"]').focus();
      await page.keyboard.press('ArrowDown');
      expect(await menus()).toEqual(['Northwestern', 'Indiana']);
      await page.locator('[data-choose="second"]').dispatchEvent('pointerdown');
      await page.locator('[data-choose="second"]').selectOption({ label: 'Northwestern' });
      expect(await menus()).toEqual(['Indiana', 'Northwestern']);
      expect(problems.filter((line) => !line.includes('ERR_FAILED'))).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'where a part of the table lies beyond the edge, the page says so, and nowhere else',
    async () => {
      const { context, page } = await open({ size: [1440, 900], without: '**/stage*' });
      await picture(page);
      for (const width of [1920, 1440, 1024, 960, 959, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        const beyond = await page
          .locator(`${MATCH_TABLE} .scroll`)
          .evaluate((box) => box.scrollWidth > box.clientWidth);
        const said = await page.getByText('Move the table sideways').isVisible();
        expect({ width, beyond, said }).toEqual({ width, beyond: width < 960, said: width < 960 });
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'the first link leads past the bar to the map, the second to the faders, and the result above them stays in sight',
    async () => {
      for (const size of [
        [1440, 900],
        [1280, 720],
        [390, 844],
      ]) {
        // The first view of a visitor: the links are the first things that the Tab key finds. The crowds are above the faders.
        const { context, page } = await open({ size, prepare: undrawn, from: 'top' });
        await page.waitForSelector('.band input:enabled');
        const here = () => page.evaluate(() => document.activeElement.id || document.activeElement.textContent);
        await page.keyboard.press('Tab');
        expect(await here()).toBe('Go to the map');
        for (const key of ['Enter', 'Tab']) await page.keyboard.press(key);
        expect(await here()).toBe('topic');
        await page.reload();
        await page.waitForSelector('.band input:enabled');
        for (const key of ['Tab', 'Tab']) await page.keyboard.press(key);
        expect(await here()).toBe('Go to the faders');
        await page.keyboard.press('Enter');
        await picture(page); // Whoever comes to the match brings the picture.
        for (const key of ['Tab', 'ArrowUp']) await page.keyboard.press(key);
        const seen = await page.evaluate(() => {
          const inside = (box) => box.top >= 0 && box.bottom <= innerHeight;
          const { activeElement: here } = document;
          return {
            fader: here.closest('.band')?.dataset.band,
            value: here.value,
            faderInside: inside(here.getBoundingClientRect()),
            result: ['.score', '.verdict', '.score-bar'].filter((part) => {
              const box = document.querySelector(part).getBoundingClientRect();
              return box.height > 0 && inside(box);
            }),
          };
        });
        const result = size[0] > 960 ? ['.score', '.verdict'] : ['.score-bar'];
        expect([size, seen]).toEqual([size, { fader: '0', value: '1', faderInside: true, result }]);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'small laptop: the towers and all ten faders fit on one screen, and what only moves here is open to everyone too',
    async () => {
      const { context, page } = await open({ calm: false, size: [1366, 768], prepare: ownClock });
      await turnToPicture(page);
      await page.locator('#play').click(); // Straight to the end of the first match.
      await turn(page, 1.5);
      await shot(page, 'small-laptop');
      expect(await page.locator('#play, #goat').filter({ visible: true }).count()).toBe(2);
      expect(await axeFindings(page)).toEqual([]);
      const dial = async (number) => {
        await page.locator('#goat').fill(number);
        return [await text(page, '#goat-now'), await text(page, '#goat-says')];
      };
      expect(await dial('0')).toEqual(['0', 'nothing falls at 0']);
      expect(await dial('7')).toEqual(['7', 'changes the fall, not the winner']);
      // The globe takes the height in which the whole country, a pole and a name on top of it can be seen. All of the
      // room below it is for the towers, and it has at least this many pixels.
      const sizes = [
        { width: 1366, height: 768, towers: 150 },
        { width: 1280, height: 720, towers: 135 },
        { width: 1263, height: 720, towers: 135 }, // The same screen, with a wide scroll bar at its edge.
      ];
      for (const { towers, ...size } of sizes) {
        await page.setViewportSize(size);
        const faders = await page.locator('#faders').boundingBox();
        expect(faders.y + faders.height).toBeLessThanOrEqual(size.height);
        expect((await page.locator('#view').boundingBox()).height).toBeGreaterThan(towers);
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'nothing moves away when a match begins or ends, although the key says something else then',
    async () => {
      const prepare = (tab) => Promise.all([undrawn(tab), ownClock(tab)]);
      const { context, page } = await open({ calm: false, size: [390, 844], prepare });
      await turnToPicture(page);
      for (const width of [320, 360, 375, 390, 412, 768, 960, 1024, 1263, 1280, 1366, 1440, 1920]) {
        await page.setViewportSize({ width, height: 844 });
        const places = await page.evaluate(() => {
          const key = document.querySelector('#play');
          return ['Play the match', 'Skip the match'].map((words) => {
            key.textContent = words;
            const [{ width: wide }, { top }] = [key, document.querySelector('#view')].map((box) =>
              box.getBoundingClientRect(),
            );
            return `the key is ${Math.round(wide)} wide, and the towers begin at ${Math.round(top)}`;
          });
        });
        expect([width, places[1]]).toEqual([width, places[0]]);
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no word that changes, and no other school, moves a fader away or leaves another room to the towers',
    async () => {
      const places = async (width) => {
        const { context, page } = await open({ size: [width, 800], without: '**/stage*' });
        await picture(page);
        const count = await page.evaluate(() => {
          document.documentElement.dataset.picture = 'on'; // It is not drawn here, but its room is there.
          const faders = [...document.querySelectorAll('.band input')];
          const boxes = [document.querySelector('#view'), ...faders];
          const seen = new Set();
          const look = () => {
            const spots = boxes.map((box) => box.getBoundingClientRect());
            seen.add(spots.map(({ top, height }) => `${Math.round(top)} ${Math.round(height)}`).join());
          };
          const set = (fader, value) => {
            fader.value = value;
            fader.dispatchEvent(new Event('input'));
            look();
          };
          for (const example of document.querySelectorAll('[data-preset]')) {
            example.click();
            look();
            for (const fader of faders) {
              const before = fader.value;
              for (let value = Number(fader.min); value <= 11; value++) set(fader, value);
              set(fader, before);
            }
          }
          for (const end of ['max', 'min']) for (const fader of faders) set(fader, fader[end]);
          // Every school against every other one, with every example.
          const menus = [...document.querySelectorAll('[data-choose]')];
          const choose = (menu, place) => {
            menu.value = place;
            menu.dispatchEvent(new Event('change'));
          };
          for (let first = 0; first < 18; first++) {
            choose(menus[1], (first + 1) % 18);
            choose(menus[0], first);
            for (let step = 1; step < 18; step++) {
              choose(menus[1], (first + step) % 18);
              for (const example of document.querySelectorAll('[data-preset]')) {
                example.click();
                look();
              }
            }
          }
          return seen.size;
        });
        await context.close();
        return [width, count];
      };
      const widths = [320, 360, 390, 414, 768, 960, 1024, 1200, 1366];
      expect(await Promise.all(widths.map(places))).toEqual(widths.map((width) => [width, 1]));
    },
    LIMIT,
  );

  test.concurrent(
    'phone: a finger on a knob moves its fader and nothing else, and one that scrolls the page moves no fader',
    async () => {
      const { context, page } = await open({ size: [390, 844], phone: true, without: '**/stage*' });
      await picture(page);
      const fader = page.locator('.band[data-band="1"] input');
      await fader.evaluate((input) => {
        input.dataset.moves = 0;
        input.addEventListener('input', () => input.dataset.moves++);
      });
      const moves = () => fader.getAttribute('data-moves').then(Number);
      const place = async () => {
        const { x, y, width, height } = await fader.boundingBox();
        return { left: x + 0.2 * width, middle: x + width / 2, y: y + height / 2 };
      };
      // The upper edge of the window cuts through sentences that grow and shrink while the fader moves.
      for (const words of ['.score .side', '.verdict', '.proud']) {
        await page.locator('[data-preset="0"]').evaluate((example) => example.click());
        await page
          .locator(words)
          .first()
          .evaluate((box) => scrollBy(0, box.getBoundingClientRect().top + 4));
        const { middle, y } = await place();
        await swipe(page, [middle, y], 95, 0);
        expect([words, await fader.inputValue(), (await place()).y]).toEqual([words, '7', y]);
      }

      const [before, start] = [await moves(), await page.evaluate(() => scrollY)];
      const { left, y } = await place();
      await swipe(page, [left, y], 0, -200);
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(start + 100);
      expect([await fader.inputValue(), await moves()]).toEqual(['7', before]);

      // This one starts on the knob, a little beside its middle.
      const knob = await place();
      await swipe(page, [knob.middle + 110, knob.y], 0, 200);
      expect(await page.evaluate(() => scrollY)).toBeLessThan(start + 100);
      expect(await fader.inputValue()).toBe('7');
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'phone and tablet: a tap beside a knob brings the knob there, for whoever cannot drag',
    async () => {
      await Promise.all(
        [
          [390, 844],
          [1024, 768],
        ].map(async (size) => {
          const { context, page } = await open({ size, phone: true, without: '**/stage*' });
          await picture(page);
          const fader = page.locator('.band[data-band="1"] input');
          await fader.scrollIntoViewIfNeeded();
          const upright = size[0] > size[1];
          const tap = async (part) => {
            const { x, y, width, height } = await fader.boundingBox();
            const spot = upright ? [x + width / 2, y + (1 - part) * height] : [x + part * width, y + height / 2];
            await page.touchscreen.tap(...spot);
            // Only the knob takes a finger. So if this spot belongs to the fader now, the knob has come.
            const came = await fader.evaluate((input, at) => document.elementFromPoint(...at) === input, spot);
            return [Number(await fader.inputValue()), await text(page, '.band[data-band="1"] .wish b'), came];
          };
          expect([size, await tap(0.99)]).toEqual([size, [11, '+11', true]]);
          expect([size, await tap(0.01)]).toEqual([size, [-11, '−11', true]]);
          expect([size, await tap(0.5)]).toEqual([size, [0, '0', true]]);
          // On both sides of the middle. In a short groove the same knob has a shorter way to its end.
          const [[above, , up], [below, , down]] = [await tap(0.75), await tap(0.25)];
          expect([size, above, up, down]).toEqual([size, -below, true, true]);
          expect(above).toBeWithin(6, 10);
          await context.close();
        }),
      );
    },
    LIMIT,
  );

  test.concurrent(
    'without JavaScript the result and all numbers are there, and no control that would do nothing',
    async () => {
      const { context, page } = await open({ script: false });
      expect(await text(page, '#verdict')).toBe('Illinois wins, 11 points to 8.');
      expect(await page.locator(`${MATCH_TABLE} tbody tr`).count()).toBe(10);
      expect(await page.locator('.bars:visible').count()).toBe(10);
      expect(await page.locator('.score [data-school]').allInnerTexts()).toEqual(['Northwestern', 'Illinois']);
      expect(await page.locator('input:visible, button:visible, select:visible').count()).toBe(0);
      // Nothing tells anybody to move a fader that is not there, or speaks of a picture that nobody sees.
      expect(await page.locator('body').innerText()).not.toMatch(NOT_WITHOUT);
      expect(await text(page, '#self-check')).toStartWith('A browser with JavaScript plays them again');
      // Playwright stops the scripts, but its Chrome still hides <noscript>. So this looks at the file.
      const html = await (await fetch(site.url)).text();
      expect(html).toContain('Without JavaScript this page shows one match');
      // Astro drops a line break in front of a tag, and the space after a comma goes with it.
      const words = html.replaceAll(/<script.*?<\/script>/gs, '');
      expect(words.match(/[,;:.!?]<(?:a|b|i|small|span)\b.{0,50}/g)).toBeNull();
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'nothing gets in from another address, and no program that is not ours',
    async () => {
      const { context, page } = await open({ without: '**/stage*' });
      await picture(page);
      // This address answers inside our browser only. Without the security policy of the page it would be let in.
      const elsewhere = 'https://elsewhere.example/';
      const answer = { contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: '' };
      await page.route(`${elsewhere}*`, (route) => route.fulfill(answer));
      const tries = await page.evaluate(async (address) => {
        const add = (more) => document.body.append(Object.assign(document.createElement('script'), more));
        add({ textContent: 'globalThis.stranger = true' });
        return {
          question: await fetch(address).then(
            () => 'let in',
            () => 'refused',
          ),
          program: await new Promise((tell) => {
            add({ src: `${address}a.js`, onload: () => tell('let in'), onerror: () => tell('refused') });
          }),
          lineOfCode: globalThis.stranger ? 'let in' : 'refused',
        };
      }, elsewhere);
      expect(tries).toEqual({ question: 'refused', program: 'refused', lineOfCode: 'refused' });
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without the Rust program the page keeps the result it was built with, and says what is missing',
    async () => {
      const { context, page } = await open({ without: '**/referee_bg*' });
      await picture(page);
      expect(await score(page)).toEqual(['8', '11']);
      expect(await text(page, '#verdict')).toBe('Illinois wins, 11 points to 8.');
      expect(await text(page, '#trouble')).toContain('could not load');
      expect(await text(page, '#self-check')).toContain('could not play them again');
      expect(await page.locator('body').innerText()).not.toMatch(NOT_WITHOUT);
      expect(await page.locator('.score [data-school]').allInnerTexts()).toEqual(['Northwestern', 'Illinois']);
      // The crowds and the graph above the match do not need the referee, so their keys work. All the others would do nothing.
      const controls = page
        .locator('main > :not(#crowds, #yeses, #desks)')
        .locator('input:visible, button:visible, select:visible');
      expect(await controls.count()).toBe(0);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'if the browser works out other results than the build did, the page shows none',
    async () => {
      const html = await (await fetch(site.url)).text();
      // One point more in one of the 612 matches, and not in the one that is on the page. And then one point more in the
      // final of one of the four knockouts.
      for (const result of [/(.*"expected":.*\[)(\d+)(?=,\d+\]\]\])/s, /(.*"sheets":.*"score":\[)(\d+)/s]) {
        const [, before, points] = html.match(result);
        const body = `${before}${Number(points) + 1}${html.slice(before.length + points.length)}`;
        const prepare = (tab) => tab.route(site.url.href, (route) => route.fulfill({ contentType: 'text/html', body }));
        const { context, page } = await open({ prepare });
        await picture(page);
        expect(await score(page)).toEqual(['–', '–']);
        expect(await text(page, '#verdict')).toStartWith('No result');
        expect(await text(page, '.arena')).not.toContain('wins');
        expect(await page.locator('#knockout').isVisible()).toBe(false);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'in high contrast the two schools can still be told apart, and the chosen example too',
    async () => {
      const { context, page } = await open({ prepare: (tab) => tab.emulateMedia({ forcedColors: 'active' }) });
      await picture(page);
      await shot(page, 'high-contrast');
      // The arrow of a menu is a drawing in our own color, and nobody would see it on a light ground.
      const arrows = await page
        .locator('select')
        .evaluateAll((menus) => menus.map((menu) => getComputedStyle(menu).backgroundImage));
      expect([arrows.length, ...new Set(arrows)]).toEqual([8, 'none']);
      const seen = await page.evaluate(() => {
        const [first, second, desk, chosen] = [
          '.band .mark.first',
          '.band .mark.second',
          '.plate',
          '.presets [aria-pressed="true"]',
        ].map((name) => getComputedStyle(document.querySelector(name)));
        return {
          visible: first.backgroundColor !== desk.backgroundColor && second.backgroundColor !== desk.backgroundColor,
          different: first.borderRadius !== second.borderRadius,
          chosen: chosen.outlineStyle,
        };
      });
      expect(seen).toEqual({ visible: true, different: true, chosen: 'solid' });
      await context.close();
    },
    LIMIT,
  );
});
