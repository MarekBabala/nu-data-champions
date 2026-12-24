/**
 * Tries the 3D picture in a real browser: the flight, the falls, and what happens when something goes wrong.
 *
 * - Version: 1.3.1 (6 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 12:03 CST by Marek Babala (counts pictures, not seconds, so a slow computer passes)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: the picture must never contradict the words, hide them, or weigh too much (rules VIZ-1, A11Y-3,
 * WEB-4, WEB-5 and WEB-6).
 *
 * Inputs: the built site in dist/, through tests/browser.js.
 *
 * Outputs: passed or failed, and how many megabytes a first visit takes.
 *
 * Run: `bun run build && bun test picture`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import {
  choose,
  LIMIT,
  lift,
  openBrowser,
  ownClock,
  PACKED,
  picture,
  score,
  serve,
  text,
  tooFaint,
  turn,
  turnToPicture,
  turnToRest,
} from './browser.js';

const HERE = import.meta.dir;
const { chrome, site, open } = await openBrowser();
const PHONE = { calm: false, size: [360, 820], prepare: ownClock };

/** Gives the window another width, and waits until the picture has heard of it. */
async function resize(page, [width, height]) {
  const wide = () => page.evaluate(() => document.querySelector('#stage').width);
  const before = await wide();
  await page.setViewportSize({ width, height });
  while ((await wide()) === before) await page.waitForTimeout(20);
}

/** The part of the page with the towers in it, as a text that can be compared. */
async function towers(page) {
  const clip = await page.locator('#view').boundingBox();
  return (await page.screenshot({ clip })).toString('base64');
}

/** Sets a fader, and tells the page about it. */
const setFader = (page, band, value) =>
  page.locator(`.band[data-band="${band}"] input`).evaluate((fader, to) => {
    fader.value = to;
    fader.dispatchEvent(new Event('input'));
  }, value);

describe.skipIf(!chrome)('the picture', () => {
  test.concurrent(
    'the words stay readable while the Earth flies past behind them',
    async () => {
      const { context, page } = await open({ calm: false, size: [1200, 700], prepare: ownClock });
      await turnToPicture(page);
      let words = await lift(page);
      for (const time of [1.5, 0.6, 0.6, 0.6, 0.6]) {
        await turn(page, time);
        expect(await tooFaint(page, words)).toEqual([]);
      }
      // From two schools in the middle of the country over New York to the lights of Los Angeles.
      for (const schools of [
        ['Rutgers', 'Maryland'],
        ['UCLA', 'USC'],
      ]) {
        await choose(page, ...schools);
        await turn(page, 0.2); // The first picture of the flight takes the names of the towns away.
        words = await lift(page);
        for (const time of [0, 0.7, 0.7, 0.7, 0.7, 1.5]) {
          await turn(page, time);
          expect([schools, await tooFaint(page, words)]).toEqual([schools, []]);
        }
        // The names of the towns come back once the flight is over.
        expect(await page.locator('.town:visible').count()).toBe(2);
        expect([schools, await tooFaint(page, await lift(page))]).toEqual([schools, []]);
      }
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a tower that fell stands again, also when nobody looked for a while',
    async () => {
      const { context, page, problems } = await open(PHONE);
      const zero = page.getByRole('button', { name: 'All at zero' });
      await turnToPicture(page);
      await page.locator('#play').click(); // It says "Skip" now, and ends the flight and the first match.
      await zero.click();
      await turnToRest(page);
      const before = await towers(page);
      await setFader(page, 6, 11);
      await turn(page, 1.6);
      expect(await towers(page)).not.toBe(before);
      await page.waitForTimeout(300); // Fifteen seconds for every timer, and not one picture.
      await zero.click();
      await turnToRest(page);
      expect(await towers(page)).toBe(before);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'somebody who asks for less motion in the middle of a match gets it at once',
    async () => {
      const { context, page, problems } = await open(PHONE);
      await turnToPicture(page);
      const button = () => page.evaluate(() => document.querySelector('#play').textContent);
      await turn(page, 0.3);
      expect(await button()).toBe('Skip');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      while ((await button()) === 'Skip') await page.waitForTimeout(20); // Until the page has heard of it.
      expect(await score(page)).toEqual(['8', '11']);
      await turn(page, 0.2);
      expect(await page.locator('.town:visible').count()).toBe(2); // They show once the flight is over.
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  // The test above turns the clock by hand. Here the pictures run by themselves, and each of them asks the browser about
  // the wish for less motion. In Chrome that swallowed the news of a change.
  test.concurrent(
    'and gets it at once while the pictures run by themselves',
    async () => {
      const { context, page } = await open({ calm: false, size: [360, 640] });
      await picture(page);
      await page.waitForFunction(() => document.querySelector('#play').textContent === 'Skip');
      await page.waitForTimeout(500);
      // Counts the pictures in which the match goes on although the wish is known. No matter how slow the computer is,
      // the flight alone takes fifty.
      const late = page.evaluate(
        () =>
          new Promise((resolve) => {
            let pictures = 0;
            requestAnimationFrame(function look() {
              if (document.querySelector('#play').textContent !== 'Skip') return resolve(pictures);
              if (matchMedia('(prefers-reduced-motion: reduce)').matches) pictures += 1;
              requestAnimationFrame(look);
            });
          }),
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await late).toBeLessThan(5);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'until the picture is there nothing offers to play, and a dial that was turned by then counts',
    async () => {
      let bring;
      const wait = new Promise((resolve) => {
        bring = resolve;
      });
      const prepare = (tab) => tab.route('**/stage*', (route) => wait.then(() => route.continue()));
      const { context, page, problems } = await open({ calm: false, size: [360, 640], prepare });
      await page.waitForSelector('[data-preset]:enabled');
      expect(await page.locator('#play').isDisabled()).toBe(true);
      await page.locator('#goat').fill('0'); // Nothing falls.
      bring();
      await picture(page);
      await page.waitForSelector('#play:enabled');
      expect(await text(page, '#play')).toBe('Play the match');
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'without the physics a match still ends, and the picture comes back after the loss of the graphics card',
    async () => {
      const { context, page } = await open({ ...PHONE, without: '**/tumbler_bg*' });
      let asked = 0;
      page.on('request', (request) => {
        if (request.url().includes('tumbler_bg')) asked += 1;
      });
      await turnToPicture(page);
      await page.locator('#play').click(); // "Skip"
      await page.getByRole('button', { name: 'All at zero' }).click();
      await setFader(page, 6, 11); // A match of a single lane is a short one.
      await page.locator('#play').click();
      expect(await text(page, '#play')).toBe('Skip');
      while ((await text(page, '#play')) === 'Skip') await turn(page, 0.5);
      expect(await text(page, '#play')).toBe('Play the match');
      expect(await score(page)).toEqual(['0', '11']);
      expect(asked).toBe(1);
      // A file that does not come is not asked for again: not at every move, and not in a window of another size.
      await resize(page, [844, 390]);
      await setFader(page, 6, 10);
      await turnToRest(page);
      expect(asked).toBe(1);
      await resize(page, PHONE.size);

      await turnToRest(page);
      const before = await towers(page);
      await page.evaluate(() => {
        const canvas = document.querySelector('#stage');
        globalThis.card = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        canvas.addEventListener('webglcontextlost', () => canvas.setAttribute('data-lost', ''));
        canvas.addEventListener('webglcontextrestored', () => canvas.setAttribute('data-back', ''));
        globalThis.card.loseContext();
      });
      await page.waitForSelector('#stage[data-lost]'); // The page has to hear of the loss before the card can come back.
      await page.evaluate(() => globalThis.card.restoreContext());
      await page.waitForSelector('#stage[data-back]');
      await turnToRest(page);
      expect(await towers(page)).toBe(before);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a first visit loads everything from our own address, and less than 3 MB',
    async () => {
      const { context, page, problems, loaded } = await open(PHONE);
      await turnToPicture(page);
      while (!loaded.some((url) => url.includes('tumbler_bg'))) await turn(page, 0.1);
      expect(problems).toEqual([]);
      expect(loaded.filter((url) => !url.startsWith(site.url.href))).toEqual([]);
      let bytes = 0;
      for (const url of new Set(loaded)) {
        const content = await (await fetch(url)).bytes();
        bytes += PACKED.test(url) ? content.length : Bun.gzipSync(content).length;
      }
      console.log(`        a first visit, with the physics: ${(bytes / 1e6).toFixed(2)} MB in ${loaded.length} files`);
      expect(bytes).toBeLessThan(3e6);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'with less motion nothing falls, and the site also works in a folder of another address',
    async () => {
      const folder = `${HERE}/../dist-folder`;
      const build = (SITE_BASE) =>
        Bun.spawnSync(['bunx', 'astro', 'build', '--outDir', folder], {
          cwd: `${HERE}/..`,
          env: { ...process.env, SITE_BASE },
        });
      const refused = build('/nu-data-champions');
      expect(refused.exitCode).not.toBe(0);
      expect(`${refused.stdout}${refused.stderr}`).toContain('has to begin and end with a slash');
      expect(build('/nu-data-champions/').exitCode).toBe(0);
      const other = serve(folder, '/nu-data-champions/');
      const address = `${other.url.href}nu-data-champions/`;
      const { context, page, problems, loaded } = await open({ address, size: [360, 640] });
      await picture(page);
      expect(await page.evaluate(() => document.documentElement.dataset.picture)).toBe('on');
      expect(await page.locator('#play').isVisible()).toBe(false);
      await page.locator('.band[data-band="6"] input').press('ArrowDown');
      await page.waitForTimeout(1500);
      expect(loaded.filter((url) => url.includes('tumbler'))).toEqual([]);
      expect(problems).toEqual([]);
      await context.close();
      await other.stop(true);
    },
    LIMIT,
  );
});
