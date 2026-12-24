/**
 * Tries the page in a real browser: its words, its controls and its layout.
 *
 * - Version: 1.4.1 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 12:04 CST by Marek Babala (a picked school stands, whatever key comes next)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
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
  LIMIT,
  lift,
  openBrowser,
  ownClock,
  picture,
  score,
  shot,
  swipe,
  text,
  tooFaint,
  turn,
  turnToPicture,
} from './browser.js';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const { chrome, site, open } = await openBrowser();

/** Everything axe-core has to say, as short lines. */
async function axeFindings(page) {
  await page.evaluate(axe.source);
  const { violations } = await page.evaluate((tags) => globalThis.axe.run({ runOnly: tags }), RULES);
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`);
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
      expect(await page.locator('main').locator('h1, #faders, table').count()).toBe(3);
      expect(await page.locator('#play').textContent()).toBe('Play the match');
      expect(await text(page, '#self-check')).toContain('All 612 results agree');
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
      expect(await sums()).toEqual(['Borrowing 8', 'Price 11']);
      expect(await spoken(6)).toBe('+11, less is better. Illinois takes 11 points');
      expect(await spoken(7)).toBe('+8, less is better. Northwestern takes 8 points');
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
      expect(await text(page, '.band[data-band="0"] .wish b')).toBe('+4');
      expect(await score(page)).toEqual(['8', '15']);
      expect(await sums()).toEqual(['Borrowing 8', 'Price 11 + Getting in 4']);
      expect(await spoken(0)).toBe('+4, more is better. Illinois takes 4 points');
      expect(await text(page, 'tr[data-row="0"] [data-cell="taken"]')).toBe('Illinois +4');
      await page.getByRole('button', { name: 'Play a million random matches' }).press('Enter');
      await page.waitForFunction(() => document.querySelector('#crowd').textContent.includes('1,000,000 times'));
      expect(problems).toEqual([]);

      await page.evaluate(() => scrollTo(0, 0));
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

      const menu = (which) => page.getByRole('combobox', { name: `The ${which} school` });
      const chosen = (which) => menu(which).evaluate((list) => list.selectedOptions[0].text);
      await menu('first').focus();
      await page.keyboard.type('Michigan S');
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
      const said = await page.locator('tbody tr').evaluateAll((lines) =>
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
      expect(await page.title()).toStartWith('Michigan State meets Wisconsin');
      // Nothing is left of the two schools from before, except in the menus.
      const left = await page.evaluate(() => {
        const copy = document.querySelector('main').cloneNode(true);
        for (const part of copy.querySelectorAll('select, script')) part.remove();
        return copy.textContent.match(/Northwestern|Illinois/g);
      });
      expect(left).toBeNull();
      expect(await page.locator('.crowd-bar:visible').count()).toBe(0);

      await page.getByRole('button', { name: 'Know my teachers' }).click();
      expect(await score(page)).toEqual(['0', '6']);
      const silent = page.locator('.band[data-band="8"]');
      expect(await silent.locator('.values').innerText()).toContain('no signal');
      expect(await silent.locator('.taken').innerText()).toBe('no signal');
      expect(await page.getByRole('button', { name: /^Know my teachers/ }).textContent()).toContain('Wisconsin wins');
      expect(await axeFindings(page)).toEqual([]);
      expect(problems).toEqual([]);
      await shot(page, 'no-signal');
      await page.evaluate(() => scrollTo(0, 0));
      expect(await tooFaint(page, await lift(page))).toEqual([]);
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
      expect((await page.locator('.score-bar').boundingBox()).y).toBe(0);
      await shot(page, 'phone-faders');
      await page.evaluate(() => scrollTo(0, 0));
      expect(await tooFaint(page, await lift(page))).toEqual([]);
      await page.setViewportSize({ width: 320, height: 640 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'no word runs into the next column, also for a reader who spreads the letters',
    async () => {
      const { context, page } = await open({ size: [1200, 800], without: '**/stage*' });
      await picture(page);
      const widths = [320, 390, 768, 960, 1024, 1100, 1200];
      const outside = async () => {
        const found = [];
        for (const width of widths) {
          await page.setViewportSize({ width, height: 800 });
          const words = await page.evaluate(() =>
            [...document.querySelectorAll('.band')].flatMap((band) => {
              const [edge, reader] = [
                band.getBoundingClientRect(),
                document.createTreeWalker(band, NodeFilter.SHOW_TEXT),
              ];
              const wrong = [];
              while (reader.nextNode()) {
                const { currentNode: words } = reader;
                if (words.parentElement.closest('.unseen')) continue;
                const range = document.createRange();
                range.selectNodeContents(words);
                const boxes = [...range.getClientRects()];
                if (boxes.some(({ left, right }) => left < edge.left - 0.5 || right > edge.right + 0.5))
                  wrong.push(words.data);
              }
              return wrong;
            }),
          );
          if (words.length > 0) found.push([width, words]);
        }
        return found;
      };
      expect(await outside()).toEqual([]);
      // The spacing that WCAG 1.4.12 asks a page to bear.
      await page.evaluate(() => {
        const wider = new CSSStyleSheet();
        const spacing =
          'line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important';
        wider.replaceSync(`* { ${spacing} } p { margin-bottom: 2em !important }`);
        document.adoptedStyleSheets = [wider];
      });
      expect(await outside()).toEqual([]);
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
    'small laptop: the towers and all ten faders fit on one screen, and what only moves here is open to everyone too',
    async () => {
      const { context, page } = await open({ calm: false, size: [1366, 768], prepare: ownClock });
      await turnToPicture(page);
      await page.locator('#play').click(); // Straight to the end of the first match.
      await turn(page, 1.5);
      await shot(page, 'small-laptop');
      expect(await page.locator('#play, #goat').filter({ visible: true }).count()).toBe(2);
      expect(await axeFindings(page)).toEqual([]);
      const sizes = [
        { width: 1366, height: 768, towers: 200 },
        { width: 1280, height: 720, towers: 180 },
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
            return [Number(await fader.inputValue()), await text(page, '.band[data-band="1"] .wish b')];
          };
          expect([size, await tap(0.99)]).toEqual([size, [11, '+11']]);
          expect([size, await tap(0.01)]).toEqual([size, [-11, '−11']]);
          expect([size, await tap(0.5)]).toEqual([size, [0, '0']]);
          // Close to where the finger was, on both sides of the middle.
          const [[above], [below]] = [await tap(0.75), await tap(0.25)];
          expect([size, above, below]).toEqual([size, -below, below]);
          expect(above).toBeWithin(6, 9);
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
      expect(await text(page, '#verdict')).toBe('Illinois wins, 11 to 8.');
      expect(await page.locator('tbody tr').count()).toBe(10);
      expect(await page.locator('.bars:visible').count()).toBe(10);
      expect(await page.locator('.score .side').allInnerTexts()).toEqual(['Northwestern', 'Illinois']);
      expect(await page.locator('input:visible, button:visible, select:visible').count()).toBe(0);
      // Playwright stops the scripts, but its Chrome still hides <noscript>. So this looks at the file.
      const html = await (await fetch(site.url)).text();
      expect(html).toContain('Other schools and other wishes need JavaScript');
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
      expect(await text(page, '#verdict')).toBe('Illinois wins, 11 to 8.');
      expect(await text(page, '#trouble')).toContain('could not load');
      expect(await page.locator('.score .side').allInnerTexts()).toEqual(['Northwestern', 'Illinois']);
      expect(await page.locator('input:visible, button:visible, select:visible').count()).toBe(0);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'if the browser works out other results than the build did, the page shows none',
    async () => {
      const prepare = (tab) =>
        tab.route(site.url.href, async (route) => {
          const html = await (await fetch(site.url)).text();
          // One point more in one of the 612 results, and not in the match that is on the page.
          const [, before, points] = html.match(/(.*"expected":.*\[)(\d+)(?=,\d+\]\]\])/s);
          const body = `${before}${Number(points) + 1}${html.slice(before.length + points.length)}`;
          await route.fulfill({ contentType: 'text/html', body });
        });
      const { context, page } = await open({ prepare });
      await picture(page);
      expect(await score(page)).toEqual(['–', '–']);
      expect(await text(page, '#verdict')).toStartWith('No result');
      expect(await text(page, '.arena')).not.toContain('wins');
      await context.close();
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
      expect(
        await page
          .locator('select')
          .first()
          .evaluate((menu) => getComputedStyle(menu).backgroundImage),
      ).toBe('none');
      const seen = await page.evaluate(() => {
        const [first, second, desk, chosen] = [
          '.band .mark.first',
          '.band .mark.second',
          '.bands',
          '[aria-pressed="true"]',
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
