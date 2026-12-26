/**
 * Visits the page as somebody does who uses keys, listens to it, or needs larger or looser letters.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 03:09 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 03:09 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: axe-core sees only what is wrong in the HTML. It does not see that the focus is on a button nobody can see, that
 * the page has scrolled away below somebody's hands, or that a screen reader is told 24 sentences for one choice. All of
 * this went wrong once, and a reviewer found it (rules A11Y-1 and TEST-2).
 *
 * Inputs: the finished site in apps/web/dist/.
 *
 * Outputs: the verdicts of the tests.
 *
 * Run: `bun run build && bun test keys-and-letters`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { chromium } from 'playwright-core';
import { colorsOf } from '../src/league.js';
import { LIMIT, openBrowser, ownClock, turn, undrawn } from './browser.js';

const { open } = await openBrowser();
/** The browser of somebody who has set all letters twice as large. Unlike the zoom this leaves the width as it is. */
const { open: openLarge } = await openBrowser({
  name: 'Google Chrome with large letters',
  start: () =>
    chromium.launch({
      channel: 'chrome',
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--blink-settings=defaultFontSize=32'],
    }),
});
/** A computer that draws the people in no time, whatever else it does. Nobody looks at the picture here. */
const quick = async (page) => {
  await undrawn(page);
  await page.addInitScript(() => {
    performance.now = () => 0;
  });
};
const visit = async ({ own = false, large = false, ...wishes } = {}) => {
  const visitor = await (large ? openLarge : open)({
    from: 'top',
    calm: !own,
    prepare: async (page) => {
      await quick(page);
      if (own) await ownClock(page);
    },
    ...wishes,
  });
  await visitor.page.waitForSelector('#crowds[data-people="on"]');
  return visitor;
};
const crowd = (page, name) => page.locator(`.list li[data-school="${name}"] .spot`);
/** What has the focus, and whether it can be seen in the window. */
const focus = (page) =>
  page.evaluate(() => {
    const one = document.activeElement;
    const { top, bottom } = one.getBoundingClientRect();
    const { visibility } = getComputedStyle(one);
    let opacity = 1;
    for (let part = one; part; part = part.parentElement) opacity *= Number(getComputedStyle(part).opacity);
    const inWindow = top >= 0 && bottom <= innerHeight;
    return { name: one.id || one.textContent.trim(), seen: visibility === 'visible' && opacity === 1 && inWindow };
  });
/** Counts how often each place that a screen reader listens to says something new. */
const listen = (page, places) =>
  page.evaluate((list) => {
    globalThis.heard = [];
    for (const place of list)
      new MutationObserver(() => globalThis.heard.push(document.querySelector(place).textContent)).observe(
        document.querySelector(place),
        { childList: true, characterData: true, subtree: true },
      );
  }, places);
const heard = (page) => page.evaluate(() => globalThis.heard);

describe('with keys alone', () => {
  test.concurrent(
    'on the way down into a crowd and up again the focus is on something that can be seen, and Tab finds nothing hidden',
    async () => {
      const { context, page } = await visit({ own: true });
      await crowd(page, 'Northwestern').focus();
      await page.keyboard.press('Enter');
      for (const time of [0.1, 1, 2]) {
        await turn(page, time);
        expect(await focus(page)).toEqual({ name: 'up', seen: true });
      }
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement.closest('.key, .others'))).toBeNull();
      await page.locator('#up').focus();
      await turn(page, 5);
      expect(await page.locator('#down[data-there]').count()).toBe(1);
      await page.keyboard.press('Enter');
      await turn(page, 1);
      expect(await focus(page)).toEqual({ name: 'up', seen: true });
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'whoever turns back at once is back at once, and whoever asks twice does not wait at all',
    async () => {
      const { context, page } = await visit({ own: true });
      const isOpen = () => page.evaluate(() => document.querySelector('#down').open);
      await crowd(page, 'Iowa').click();
      await turn(page, 0.1);
      await page.keyboard.press('Escape');
      await turn(page, 0.6);
      expect(await isOpen()).toBe(false);

      await crowd(page, 'Iowa').click();
      await turn(page, 7);
      await page.locator('#up').click();
      await turn(page, 1);
      expect(await isOpen()).toBe(true);
      await page.locator('#up').click();
      expect(await isOpen()).toBe(false);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a small desk keeps the focus in the window, also in a low one, and the page goes up to the map with whoever asks for it',
    async () => {
      for (const size of [
        [1250, 700],
        [390, 844],
      ]) {
        const { context, page } = await visit({ size });
        await page.locator('#desks').getByRole('button', { name: 'Iowa' }).focus();
        await page.keyboard.press('Enter');
        expect(await page.locator('#desk-1').inputValue()).toBe('Iowa');
        expect((await focus(page)).seen).toBe(true);

        await page.locator('#other-topic').focus();
        await page.keyboard.press('Enter');
        expect(await focus(page)).toEqual({ name: 'topic', seen: false }); // The menu lies over the title and is not seen itself.
        expect(
          await page.evaluate(() => {
            const title = document.querySelector('#crowds .title');
            const { top, bottom } = title.getBoundingClientRect();
            return [getComputedStyle(title).outlineStyle, top >= 0 && bottom <= innerHeight];
          }),
        ).toEqual(['solid', true]);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'the list of the parts closes behind somebody who walks on, and does not lie on what comes next',
    async () => {
      const { context, page } = await visit({ size: [390, 844], phone: true });
      const isOpen = () => page.evaluate(() => document.querySelector('#parts').matches(':popover-open'));
      await page.getByRole('button', { name: 'Parts' }).focus();
      await page.keyboard.press('Enter');
      for (let i = 0; i < 6; i += 1) await page.keyboard.press('Tab');
      expect([await isOpen(), (await focus(page)).name]).toEqual([true, 'Sources']);
      await page.keyboard.press('Tab');
      expect([await isOpen(), (await focus(page)).name]).toEqual([false, 'topic']);
      await context.close();
    },
    LIMIT,
  );
});

describe('for somebody who listens', () => {
  test.concurrent(
    'the arrow keys go through a menu, and only the last sentence is said',
    async () => {
      const { context, page } = await visit();
      await listen(page, ['#desks-spoken', '#yeses-spoken', '#spoken']);
      for (const menu of ['#desk-0', '#yeses-school']) {
        await page.locator(menu).focus();
        // From one school to the next, faster than anybody listens.
        for (const name of ['Illinois', 'Indiana', 'Iowa'])
          await page.locator(menu).evaluate((select, value) => {
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }, name);
        await page.waitForFunction((count) => globalThis.heard.length === count, menu === '#desk-0' ? 1 : 2);
      }
      const [desk, graph] = await heard(page);
      expect(desk).toBe(
        `${await page.locator('[data-desk="0"] .says').textContent()} ${await page.locator('.alike').textContent()}`,
      );
      expect(graph).toBe(await page.locator('#yeses-told').textContent());
      expect([desk, graph].every((words) => words.startsWith('Iowa '))).toBe(true);

      // Another question: what the map shows now comes first, and not the last sentence of its story.
      await page.locator('#topic').selectOption('finishing');
      await page.waitForFunction(() => globalThis.heard.length === 3);
      expect((await heard(page))[2]).toBe((await page.locator('#headline').innerText()).trim());
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'inside a crowd the arrow keys look for a school in the menu, and one flight begins, to the one that was meant',
    async () => {
      const { context, page } = await visit({ size: [390, 844] });
      await crowd(page, 'Illinois').click();
      await page.waitForSelector('#down[data-there]');
      await listen(page, ['#down-told']);
      const menu = page.locator('#fly-to');
      await menu.focus();
      for (const name of ['Indiana', 'Iowa', 'Maryland']) {
        await menu.press('ArrowDown');
        await menu.evaluate((select, value) => {
          select.value = value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }, name);
      }
      await page.waitForFunction(() => document.querySelector('#down-title').textContent === 'Maryland');
      expect((await heard(page)).every((words) => words.includes('Maryland'))).toBe(true);
      await context.close();
    },
    LIMIT,
  );

  test(
    'the table of who finished says what a Pell grant is, also without a script and before the map has changed',
    async () => {
      const { context, page } = await open({ from: 'top', crowds: false, script: false });
      await page.locator('.of-finishing summary').click();
      const words = await page.locator('.of-finishing').innerText();
      expect(words).toContain('A Pell grant is money from the government that is given by financial need');
      expect(words).toContain('Finished means at the same university');
      await context.close();
    },
    LIMIT,
  );
});

describe('with larger letters, and with more room between them', () => {
  const stickingOut = (page) =>
    page.evaluate(() => {
      const wide = document.documentElement.clientWidth;
      return [...document.querySelectorAll('.top-bar *, .crowds *, .yeses *, .desks *')]
        .filter(
          (one) => !one.closest('.scroll, .unseen, dialog, [popover]:not(:popover-open)') && one.checkVisibility(),
        )
        .filter((one) => one.getBoundingClientRect().right > wide + 1)
        .map((one) => `${one.tagName} ${one.getAttribute('class')} ${one.textContent.trim().slice(0, 30)}`);
    });

  test.concurrent(
    'the room between letters, words and lines that WCAG 1.4.12 asks for takes nothing out of the window',
    async () => {
      for (const [size, phone] of [
        [[390, 844], true],
        [[1440, 900], false],
      ]) {
        const { context, page } = await visit({ size, phone });
        await page.evaluate(() => {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(`
            * { letter-spacing: 0.12em !important; word-spacing: 0.16em !important; line-height: 1.5 !important; }
            p { margin-block-end: 2em !important; }`);
          document.adoptedStyleSheets.push(sheet);
        });
        for (const topic of ['applications', 'finishing']) {
          await page.locator('#topic').selectOption(topic);
          expect([size, topic, await stickingOut(page)]).toEqual([size, topic, []]);
        }
        // Everything in the bar lies in the bar.
        expect(
          await page.evaluate(() => {
            const bar = document.querySelector('.top-bar');
            const { top, bottom } = bar.getBoundingClientRect();
            return [...bar.querySelectorAll('.title, p, button, li')]
              .filter((one) => one.checkVisibility())
              .map((one) => [one.textContent, one.getBoundingClientRect()])
              .filter(([, box]) => box.top < top - 1 || box.bottom > bottom + 1)
              .map(([words]) => words);
          }),
        ).toEqual([]);
        await context.close();
      }
    },
    LIMIT,
  );

  test.concurrent(
    'whoever has set letters twice as large gets rows and no map with tiny words, and the signs of the graph hold their numbers',
    async () => {
      const { context, page } = await visit({ size: [1280, 1000], large: true });
      expect(await page.locator('.signs').isVisible()).toBe(false);
      for (const name of ['Northwestern', 'Nebraska', 'Oregon']) {
        await page.locator('#yeses-school').selectOption(name);
        const signs = await page.evaluate(() =>
          [...document.querySelectorAll('.yeses .read')].map((sign) => {
            const [paper, words] = ['rect', 'text'].map((part) => sign.querySelector(part).getBoundingClientRect());
            return [paper.left < words.left, paper.right > words.right];
          }),
        );
        expect([name, ...signs.flat()]).toEqual([name, true, true, true, true]);
      }
      expect(await stickingOut(page)).toEqual([]);
      await context.close();
    },
    LIMIT,
  );
});

describe('with a mouse or a finger', () => {
  test.concurrent(
    'a press on a small desk scrolls to the large one, and nothing is followed until the mouse moves over it',
    async () => {
      const { context, page } = await visit({ size: [1250, 700] });
      const follows = () => page.evaluate(() => document.querySelector('#desks').hasAttribute('data-following'));
      // At one of these places the large desk comes to lie below the mouse.
      for (const name of ['Rutgers', 'Iowa', 'Penn State', 'Michigan', 'USC']) {
        await page.locator('#desks').getByRole('button', { name, exact: true }).click();
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        expect([name, await follows()]).toEqual([name, false]);
      }
      const { x, y, width, height } = await page.locator('#desks .board').nth(1).boundingBox();
      await page.mouse.move(x + 0.4 * width, y + height / 2, { steps: 3 });
      expect(await follows()).toBe(true);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on the way up the map stays covered until the people are almost there, and nobody flies on from there',
    async () => {
      const { context, page } = await visit({ own: true });
      const state = () =>
        page.evaluate(() => {
          const { open: isOpen, dataset } = document.querySelector('#down');
          return { isOpen, covers: 'covers' in dataset };
        });
      await crowd(page, 'Nebraska').click();
      await turn(page, 7);
      await page.locator('#up').click();
      await turn(page, 2.5);
      expect(await state()).toEqual({ isOpen: true, covers: true });
      // The list has gone. A press that comes too late changes nothing.
      await page.locator('[data-to="Iowa"]').evaluate((button) => button.click());
      await turn(page, 1);
      expect(await state()).toEqual({ isOpen: true, covers: false });
      await turn(page, 1);
      expect(await state()).toEqual({ isOpen: false, covers: false });
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a hand that still holds the ground when the window closes holds nothing the next time',
    async () => {
      const { context, page } = await visit();
      const canvas = page.locator('#down .people');
      const press = (type, x) =>
        canvas.dispatchEvent(type, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: 500 });
      await crowd(page, 'Iowa').click();
      // The browser itself holds only pointers that exist. This one is made up.
      await canvas.evaluate((one) => {
        one.setPointerCapture = () => {};
      });
      await press('pointerdown', 700);
      await page.keyboard.press('Escape');
      await crowd(page, 'Iowa').click();
      const eye = () => page.evaluate(() => globalThis.eyes.at(-1));
      await page.evaluate(() => {
        globalThis.eyes = [];
        const { uniform2f } = WebGL2RenderingContext.prototype;
        WebGL2RenderingContext.prototype.uniform2f = function (...what) {
          globalThis.eyes.push(what.slice(1));
          return uniform2f.apply(this, what);
        };
        dispatchEvent(new Event('resize'));
      });
      await page.waitForFunction(() => globalThis.eyes.length > 0);
      const before = await eye();
      await press('pointermove', 900);
      await page.evaluate(() => dispatchEvent(new Event('resize')));
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      expect(await eye()).toEqual(before);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'when the graphics card goes away inside a crowd, the page goes back to the map with its plain circles',
    async () => {
      const { context, page } = await visit();
      await crowd(page, 'Iowa').click();
      await page.waitForSelector('#down[data-there]');
      await page.evaluate(() =>
        document.querySelector('.people').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(),
      );
      await page.waitForFunction(() => !document.querySelector('#down').open);
      expect(await page.locator('#crowds').getAttribute('data-live')).toBeNull();
      await context.close();
    },
    LIMIT,
  );
});

test('a school that no table of colors knows, or that stands twice in a table, stops the build and is named', () => {
  const colors = [{ school: 'Iowa', primary: '#ffcd00', secondary: '#000000' }];
  const rows = [{ school: 'Iowa' }, { school: 'Ohio' }];
  expect(colorsOf('Iowa', colors, rows, 'finishing.csv')).toEqual({ main: '#ffcd00', second: '#000000' });
  expect(() => colorsOf('Ohio', colors, rows, 'finishing.csv')).toThrow(
    'no colors for Ohio, which is in finishing.csv',
  );
  expect(() => colorsOf('Iowa', colors, [...rows, rows[0]], 'what-counts.csv')).toThrow(
    'what-counts.csv: Iowa is there twice',
  );
});
