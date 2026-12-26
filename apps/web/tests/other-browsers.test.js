/**
 * Tries the page in Firefox, and in the engine of Safari.
 *
 * - Version: 1.2.0 (4 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-25 01:02 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-26 02:26 CST by Marek Babala (the bar, both questions, pies, a flight and the desks)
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
import { choose, LIMIT, openBrowser, picture, score, shot, text, toMatch } from './browser.js';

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
        await toMatch(page);
        await shot(page, `${name.toLowerCase().split(' ').at(-1)}-${device}`);
        await context.close();
      },
      LIMIT,
    );

    test.concurrent.each([
      ['laptop', [1440, 900]],
      ['phone', [390, 844]],
    ])(
      '%s: the crowds at the top stand where they should, and one of them can be entered and left',
      async (device, size) => {
        const { context, page, problems } = await open({ from: 'top', size, phone: device === 'phone' });
        await page.waitForSelector('#crowds[data-people]');
        // Without a graphics card every browser is slow. But none of them may be without the people.
        expect(['on', 'slow']).toContain(await page.locator('#crowds').getAttribute('data-people'));
        expect(await page.locator('#crowds .signs').isVisible()).toBe(device === 'laptop');
        expect(await page.locator('.legend b').allInnerTexts()).toEqual(['1,313,075', '569,675', '129,215']);
        await page.locator('.legend .row').nth(1).click();
        expect(await text(page, '#told')).toStartWith('The universities said yes to 569,675');
        const crowd = page.locator('.list li[data-school="Northwestern"] .spot');
        await crowd.click();
        await page.waitForSelector('#down[data-there]');
        expect(await text(page, '#down-told')).toStartWith('Northwestern said yes to 3,933 of 52,676 applications.');
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        expect(problems).toEqual([]);
        await shot(page, `${name.toLowerCase().split(' ').at(-1)}-crowd-${device}`);
        // In Safari's engine taking a photo adds a style to the page, and our security policy refuses it, as it should.
        problems.length = 0;
        await page.locator('#up').click();
        await page.waitForFunction(() => !document.querySelector('#down').open);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(problems).toEqual([]);
        await shot(page, `${name.toLowerCase().split(' ').at(-1)}-crowds-${device}`);
        await context.close();
      },
      LIMIT,
    );

    test.concurrent.each([
      ['laptop', [1440, 900]],
      ['phone', [390, 844]],
    ])(
      '%s: the bar, the second question, pies, a flight, the graph and the desks do what they do in Chrome',
      async (device, size) => {
        const { context, page, problems } = await open({ from: 'top', size, phone: device === 'phone' });
        await page.waitForSelector('#crowds[data-people]');
        const inside = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

        await page.getByRole('button', { name: 'Pies', exact: true }).click();
        expect(await page.locator('#crowds').getAttribute('data-shape')).toBe('pies');
        await page.locator('#topic').selectOption('finishing');
        expect(await text(page, '#crowds h1')).toBe('Who reaches the finish line?');
        await page.locator('.legend .row').nth(2).click();
        expect(await text(page, '#told')).toStartWith('Together, 78 of every 100 students with a Pell grant finished');
        expect(await inside()).toBe(true);

        // Down into one crowd, and on to another one without going back to the map: from a menu, or from the list beside it.
        await page.locator('.list li[data-school="Nebraska"] .spot').click();
        await page.waitForSelector('#down[data-there]');
        if (device === 'phone') await page.locator('#fly-to').selectOption('Oregon');
        else await page.locator('.others [data-to="Oregon"]').click();
        await page.waitForFunction(() => document.querySelector('#down-told').textContent.startsWith('At Oregon,'));
        await page.waitForSelector('#down[data-there]');
        await page.locator('#up').click();
        await page.waitForFunction(() => !document.querySelector('#down').open);

        await page.locator('#yeses-school').selectOption('Nebraska');
        expect(await text(page, '#yeses-told')).toStartWith('Nebraska said yes to');
        await page.locator('#thing').selectOption('religion');
        expect(await page.locator('#desks [data-followed]').count()).toBe(20);
        await page.locator('#desks').getByRole('button', { name: 'Rutgers' }).click();
        expect(await page.locator('#desk-1').inputValue()).toBe('Rutgers');
        expect(await inside()).toBe(true);

        // On a phone the parts of the page are a list that opens. Its links lead below the bar, and the list closes.
        const link = page.locator('.top-bar').getByRole('link', { name: 'Knockout' });
        if (device === 'phone') {
          expect(await link.isVisible()).toBe(false);
          await page.getByRole('button', { name: 'Parts' }).click();
        }
        await link.click();
        await page.waitForFunction(() => {
          const [bar, part] = ['.top-bar', '#knockout'].map((one) =>
            document.querySelector(one).getBoundingClientRect(),
          );
          return bar.top === 0 && part.top >= bar.bottom - 1 && part.top < innerHeight / 2;
        });
        if (device === 'phone') expect(await link.isVisible()).toBe(false);
        expect(problems).toEqual([]);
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
