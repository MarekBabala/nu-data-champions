/**
 * Tries the page in Firefox, and in the engine of Safari.
 *
 * - Version: 1.0.1 (1 edit)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 01:02 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 03:54 CST by Marek Babala (616 results)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: all other tests visit the page in Chrome. But each family of browsers has its own way to run WebAssembly, to
 * draw in 3D and to lay out a fader. And on an iPhone even Chrome shows a page with the engine of Safari.
 *
 * Inputs: the built site in dist/, through tests/browser.js, and the two browsers as Playwright packs them. They are not
 * needed for the other tests, so they are skipped where they are not installed, and say so.
 *
 * Outputs: passed or failed, and pictures of the page in screenshots/, to look at (rule TEST-4).
 *
 * Run: `bun run build && bun test other-browsers`, in apps/web. Fetch the two browsers once, before the first run, with
 * `bunx playwright-core install firefox webkit`. They take almost 600 MB, in a folder of Playwright's own, or in the one
 * that PLAYWRIGHT_BROWSERS_PATH names.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { firefox, webkit } from 'playwright-core';
import { openReferee } from '../src/engines/referee.js';
import { readLeague } from '../src/league.js';
import { PRESETS } from '../src/words.js';
import { choose, LIMIT, openBrowser, picture, score, shot, text } from './browser.js';

const league = readLeague();
const referee = await openReferee(league, {
  bytes: readFileSync(`${import.meta.dir}/../src/wasm/referee/referee_bg.wasm`),
});

// Without a graphics card Firefox refuses to draw in 3D, unless it is told to.
const firefoxUserPrefs = { 'webgl.force-enabled': true, 'webgl.disabled': false };
const browsers = [
  { name: 'Firefox', mobile: false, start: () => firefox.launch({ firefoxUserPrefs }) },
  { name: 'The engine of Safari', start: () => webkit.launch() },
];
const opened = await Promise.all(browsers.map(async (one) => ({ ...one, ...(await openBrowser(one)) })));

for (const { name, chrome: found, open } of opened) {
  describe.skipIf(!found)(`${name}`, () => {
    test.concurrent.each([
      ['laptop', [1440, 900]],
      ['phone', [390, 844]],
    ])(
      '%s: the same results, and menus, keys, a mouse and a finger work',
      async (device, size) => {
        const phone = device === 'phone';
        const { context, page, problems } = await open({ size, phone });
        await picture(page);
        expect(await page.evaluate(() => document.documentElement.dataset.picture)).toBe('on');
        expect(await text(page, '#self-check')).toContain('all 616 results agree');
        expect(await score(page)).toEqual(['8', '11']);

        const names = ['UCLA', 'Michigan State'];
        await choose(page, ...names);
        const pair = names.map((school) => league.schools.findIndex((one) => one.name === school));
        expect(await score(page)).toEqual(referee.play(pair, PRESETS[0].mix).score.map(String));

        const fader = page.locator('.band[data-band="1"] input');
        await fader.focus();
        for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp');
        expect(await fader.inputValue()).toBe('5');
        // From the knob to the lower end, or on a phone to the right one. There the knob has to be under the finger first.
        const { x, y, width, height } = await fader.boundingBox();
        const spot = (part) => (phone ? [x + part * width, y + height / 2] : [x + width / 2, y + (1 - part) * height]);
        if (phone) {
          await page.touchscreen.tap(...spot(0.99));
          expect(await fader.inputValue()).toBe('11');
        } else {
          const half = await fader.evaluate((input) =>
            Number.parseFloat(getComputedStyle(input).getPropertyValue('--half')),
          );
          const knob = half / height + (1 - (2 * half) / height) * (16 / 22); // +5 is 16 of 22 steps above the lower end.
          await page.mouse.move(...spot(knob));
          await page.mouse.down();
          await page.mouse.move(...spot(0.2), { steps: 5 });
          await page.mouse.move(...spot(-0.1), { steps: 5 });
          await page.mouse.up();
          expect(await fader.inputValue()).toBe('-11');
        }
        const mix = PRESETS[0].mix.with(1, phone ? 11 : -11);
        expect(await score(page)).toEqual(referee.play(pair, mix).score.map(String));
        expect(problems).toEqual([]);
        await page.evaluate(() => scrollTo(0, 0));
        await shot(page, `${name.toLowerCase().split(' ').at(-1)}-${device}`);
        await context.close();
      },
      LIMIT,
    );

    test.concurrent(
      'a match with falling towers runs to its end, and the result stays what it was',
      async () => {
        const { context, page, problems, loaded } = await open({ calm: false, size: [1200, 700] });
        await picture(page);
        const key = (words) =>
          page.waitForFunction((said) => document.querySelector('#play').textContent === said, words);
        await key('Skip the match');
        await key('Play the match');
        expect(loaded.some((url) => url.includes('tumbler_bg'))).toBe(true);
        expect(await score(page)).toEqual(['8', '11']);
        expect(problems).toEqual([]);
        await context.close();
      },
      LIMIT,
    );
  });
}
