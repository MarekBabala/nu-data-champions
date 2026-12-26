/**
 * Tries the bar at the top: it stays, it leads to every part, and it says where one is.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:27 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:27 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: a bar that covers what somebody has just jumped to, or that takes half of a small window, is worse than none.
 * Rules A11Y-1, A11Y-2 and WEB-7.
 *
 * Inputs: the built site in dist/ through tests/browser.js, with Google Chrome.
 *
 * Outputs: passed or failed, and a picture in screenshots/ to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test top-bar`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import axe from 'axe-core';
import { LIMIT, openBrowser, plainCrowds, shot } from './browser.js';

const { chrome, open } = await openBrowser();
const NO_STAGE = '**/stage*';
const PARTS = [
  ['#crowds', 'Who says no?'],
  ['#yeses', 'Two times yes'],
  ['#desks', 'What counts?'],
  ['#match', 'Who’s asking?'],
  ['#knockout', 'Knockout'],
  ['#sources', 'Sources'],
];

const wishes = { from: 'top', without: NO_STAGE, prepare: plainCrowds };
const here = (page) => page.locator('.top-bar [aria-current]').evaluateAll((links) => links.map(({ hash }) => hash));

describe.skipIf(!chrome)('the bar at the top', () => {
  test.concurrent(
    'laptop: it is thin, stays in sight, leads to every part, and underlines the one that is on the screen',
    async () => {
      const { context, page } = await open(wishes);
      const links = page.locator('.top-bar li a');
      expect(await links.evaluateAll((all) => all.map(({ hash, textContent }) => [hash, textContent]))).toEqual(PARTS);
      expect(await here(page)).toEqual(['#crowds']);
      for (const [hash, name] of [...PARTS].reverse()) {
        await page.locator('.top-bar').getByRole('link', { name }).click();
        await page.waitForFunction((goal) => document.querySelector('.top-bar [aria-current]')?.hash === goal, hash);
        const seen = await page.evaluate((goal) => {
          const [bar, part] = ['.top-bar', goal].map((what) => document.querySelector(what).getBoundingClientRect());
          const end = scrollY + innerHeight > document.documentElement.scrollHeight - 2;
          return { bar: [bar.top, bar.height], below: Math.round(part.top - bar.bottom), end };
        }, hash);
        expect([hash, seen.bar]).toEqual([hash, [0, 44]]);
        // The last part may be too short to reach the top. Every other one begins right below the bar.
        if (!seen.end) expect([hash, Math.abs(seen.below) <= 1]).toEqual([hash, true]);
        expect(await here(page)).toEqual([hash]);
      }
      // The title leads back to the beginning, from wherever one is.
      await page.locator('.top-bar').getByRole('link', { name: 'Knockout' }).click();
      await page.waitForFunction(() => document.querySelector('.top-bar [aria-current]')?.hash === '#knockout');
      const title = page.locator('.top-bar .title');
      expect(await title.evaluate(({ hash }) => hash)).toBe(PARTS[0][0]);
      await title.click();
      await page.waitForFunction(() => document.querySelector('.top-bar [aria-current]')?.hash === '#crowds');
      expect(await page.evaluate(() => scrollY)).toBeLessThan(2);
      // A part is underlined from the moment that its beginning has risen into the upper third of the window, not sooner
      // and not later. So with the next part at 40 of 100 the one before is still the one, and at 27 of 100 it is not.
      const rise = (part, share) =>
        page.evaluate(
          ([goal, at]) => {
            scrollBy({
              top: document.querySelector(goal).getBoundingClientRect().top - at * innerHeight,
              behavior: 'instant',
            });
            return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          },
          [part, share],
        );
      await rise('#yeses', 0.4);
      expect(await here(page)).toEqual(['#crowds']);
      await rise('#yeses', 0.27);
      expect(await here(page)).toEqual(['#yeses']);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'phone: the parts open as a list, a tap leads there and closes it, and Escape closes it too',
    async () => {
      const { context, page } = await open({ ...wishes, size: [390, 844], phone: true });
      const [key, list] = [page.locator('.top-bar button'), page.locator('#parts')];
      expect(await list.isVisible()).toBe(false);
      await key.tap();
      expect(await list.isVisible()).toBe(true);
      await shot(page, 'top-bar-phone');
      await page.evaluate(axe.source);
      const { violations } = await page.evaluate(() => axe.run('.top-bar'));
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].target}`)).toEqual([]);
      for (const link of await list.locator('a').all())
        expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await list.getByRole('link', { name: 'Knockout' }).tap();
      await page.waitForFunction(() => document.querySelector('.top-bar [aria-current]')?.hash === '#knockout');
      expect(await list.isVisible()).toBe(false);
      // Nothing of the part before is left between the bar and the one that was asked for.
      const below = await page.evaluate(
        () =>
          document.querySelector('#knockout').getBoundingClientRect().top -
          document.querySelector('.top-bar').getBoundingClientRect().bottom,
      );
      expect(Math.abs(below)).toBeLessThanOrEqual(1);
      await key.focus();
      await page.keyboard.press('Enter');
      expect(await list.isVisible()).toBe(true);
      await page.keyboard.press('Escape');
      expect(await list.isVisible()).toBe(false);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'it asks for no more room than it has: at every width, also with letters twice as large, nothing in it touches',
    async () => {
      const { context, page } = await open({ ...wishes, size: [1440, 900] });
      for (const letters of [100, 200])
        for (let width = 320; width <= 2000; width += 40) {
          await page.setViewportSize({ width, height: 900 });
          const { free, over } = await page.evaluate((large) => {
            document.documentElement.style.fontSize = `${large}%`;
            const box = (name) => document.querySelector(`.top-bar ${name}`).getBoundingClientRect();
            const words = ['.title', 'p'].map(box).filter((one) => one.width > 0);
            return {
              free: box('nav').left - Math.max(...words.map(({ right }) => right)),
              over: box('nav').right - innerWidth,
            };
          }, letters);
          expect([letters, width, free > 8, over <= 0]).toEqual([letters, width, true, true]);
        }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'in a very low window, as with everything four times as large, it scrolls away, and nothing sticks out',
    async () => {
      const { context, page } = await open({ ...wishes, size: [320, 256] });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
      expect(await page.evaluate(() => document.querySelector('.top-bar').getBoundingClientRect().bottom)).toBeLessThan(
        0,
      );
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without JavaScript the links and the list work all the same',
    async () => {
      const { context, page } = await open({ from: 'top', script: false, size: [390, 844] });
      await page.locator('.top-bar button').click();
      await page.locator('#parts').getByRole('link', { name: 'Two times yes' }).click();
      expect(page.url()).toEndWith('#yeses');
      await context.close();
    },
    LIMIT,
  );
});
