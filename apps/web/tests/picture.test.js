/**
 * Tries the 3D picture in a real browser: the flight, the falls, and what happens when something goes wrong.
 *
 * - Version: 1.5.2 (11 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (a higher window, because of the bar)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: the picture must never contradict the words, hide them, or weigh too much (rules VIZ-1, A11Y-3,
 * WEB-4, WEB-5 and WEB-6).
 *
 * Inputs: the built site in dist/, through tests/browser.js.
 *
 * Outputs: passed or failed, and how many megabytes a first visit takes: at the top, and all the way to the match.
 *
 * Run: `bun run build && bun test picture`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import {
  choose,
  colorsAlong,
  inPhoto,
  LIMIT,
  lift,
  openBrowser,
  ownClock,
  PACKED,
  picture,
  score,
  serve,
  steady,
  toMatch,
  tooFaint,
  turn,
  turnToPicture,
  turnToRest,
} from './browser.js';

const HERE = import.meta.dir;
const { chrome, site, open } = await openBrowser();
/** The key that plays the match says one of these two. */
const [PLAY, SKIP] = ['Play the match', 'Skip the match'];
const button = (page) => page.evaluate(() => document.querySelector('#play').textContent);

/** A phone that is so long that the towers are in sight from the start. */
const PHONE = { calm: false, size: [360, 1100], prepare: ownClock };

/** Gives the window another width, and waits until the picture has heard of it. */
async function resize(page, [width, height]) {
  const wide = () => page.evaluate(() => document.querySelector('#stage').width);
  const before = await wide();
  await page.setViewportSize({ width, height });
  while ((await wide()) === before) await page.waitForTimeout(20);
}

/** All colors in a part of the page, dot after dot: the towers, or the globe with its signs. */
const photo = async (page, part) =>
  inPhoto(
    page,
    (picture, { x, y, width, height }) => [...picture.getImageData(x, y, width, height).data],
    await page.locator(part).boundingBox(),
  );
const towers = (page) => photo(page, '#view');

/**
 * How far two photos are apart, in steps of 255, at the dot where they differ most. A busy Chrome does not always draw
 * the silver behind the towers in the same way: now and then a dot is one step brighter, which nobody can see. So two
 * photos show the same if this is at most 1.
 */
const apart = (one, other) =>
  one.length === other.length ? one.reduce((most, color, i) => Math.max(most, Math.abs(color - other[i])), 0) : 255;

/** How many bytes a visitor has loaded, as the visitor has them: pictures and fonts as they are, the rest packed. */
async function weigh(loaded) {
  let bytes = 0;
  for (const url of new Set(loaded)) {
    const content = await (await fetch(url)).bytes();
    bytes += PACKED.test(url) ? content.length : Bun.gzipSync(content).length;
  }
  return bytes;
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
      const words = await lift(page);
      for (const time of [1.5, 0.6, 0.6, 0.6, 0.6]) {
        await turn(page, time);
        expect(await tooFaint(page, words)).toEqual([]);
      }
      await context.close();
    },
    LIMIT,
  );

  // From two schools in the middle of the country to the East Coast, and from there to Los Angeles. Each flight has a
  // test of its own: all photos in one test took nearly as long as a test may take.
  const [EAST, WEST] = [
    ['Rutgers', 'Maryland'],
    ['UCLA', 'USC'],
  ];
  for (const [schools, before] of [
    [EAST, null],
    [WEST, EAST],
  ]) {
    test.concurrent(
      `the words stay readable on the flight to ${schools.join(' and ')}`,
      async () => {
        const { context, page } = await open({ calm: false, size: [1200, 700], prepare: ownClock });
        await turnToPicture(page);
        await turn(page, 3.9);
        if (before) {
          await choose(page, ...before);
          await turn(page, 4.5);
        }
        await choose(page, ...schools);
        await turn(page, 0.2); // The first picture of the flight takes the names of the towns away.
        const words = await lift(page);
        for (const time of [0, 0.7, 0.7, 0.7, 0.7, 1.5]) {
          await turn(page, time);
          expect(await tooFaint(page, words)).toEqual([]);
        }
        // The names of the towns come back once the flight is over.
        expect(await page.locator('.town .name:visible').count()).toBe(2);
        expect(await tooFaint(page, await lift(page))).toEqual([]);
        await context.close();
      },
      LIMIT,
    );
  }

  test.concurrent(
    'a tower that fell stands again, also when nobody looked for a while',
    async () => {
      const { context, page, problems } = await open(PHONE);
      const zero = page.getByRole('button', { name: 'All at zero' });
      await turnToPicture(page);
      await page.locator('#play').click(); // It says SKIP now, and ends the flight and the first match.
      await zero.click();
      await turnToRest(page);
      const before = await towers(page);
      await setFader(page, 6, 11);
      await turn(page, 1.6);
      expect(apart(await towers(page), before)).toBeGreaterThan(60);
      await page.waitForTimeout(300); // Fifteen seconds for every timer, and not one picture.
      await zero.click();
      await turnToRest(page);
      expect(apart(await towers(page), before)).toBeLessThan(2);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'on a phone the match waits until the towers are in sight, and the key that plays it brings them there',
    async () => {
      const { context, page, problems, loaded } = await open({ calm: false, size: [390, 844], prepare: ownClock });
      const below = () =>
        page.evaluate(() => Math.round(document.querySelector('#view').getBoundingClientRect().bottom - innerHeight));
      await turnToPicture(page);
      await turn(page, 8); // The flight takes 4.5 seconds, and the match would be well under way.
      expect(await below()).toBeGreaterThan(50);
      expect(await button(page)).toBe(PLAY);
      expect(loaded.filter((url) => url.includes('tumbler'))).toEqual([]); // Nothing falls yet, so nobody needs physics.
      await page.evaluate(() => scrollBy(0, 200));
      while ((await button(page)) !== SKIP) await page.waitForTimeout(20);
      while ((await button(page)) === SKIP) await turn(page, 0.5);
      expect(loaded.filter((url) => url.includes('tumbler'))).not.toEqual([]);

      await toMatch(page);
      await page.getByRole('button', { name: 'Know my teachers' }).click();
      await turn(page, 2);
      expect([await button(page), (await below()) > 50]).toEqual([PLAY, true]);
      await page.locator('#play').click();
      while ((await below()) > 0) await page.waitForTimeout(20);
      while ((await button(page)) !== SKIP) await page.waitForTimeout(20);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  // A window of 1280 by 720 at 400% zoom. The bar with the score takes a third of it, so the towers never fill it.
  test.concurrent(
    'the key plays the match also where the window is lower than the towers',
    async () => {
      const { context, page, problems } = await open({ calm: false, size: [320, 180], prepare: ownClock });
      await turnToPicture(page);
      await turn(page, 5);
      expect(await button(page)).toBe(PLAY);
      await page.locator('#play').click();
      while ((await button(page)) !== SKIP) await page.waitForTimeout(20);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a window that gets another size ends the match, because its towers are new ones',
    async () => {
      const { context, page, problems } = await open(PHONE);
      await turnToPicture(page);
      await turn(page, 0.3);
      expect(await button(page)).toBe(SKIP);
      await resize(page, [844, 390]);
      await turn(page, 0.2);
      expect(await button(page)).toBe(PLAY);
      expect(await score(page)).toEqual(['8', '11']);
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
      await turn(page, 0.3);
      expect(await button(page)).toBe(SKIP);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      while ((await button(page)) === SKIP) await page.waitForTimeout(20); // Until the page has heard of it.
      expect(await score(page)).toEqual(['8', '11']);
      await turn(page, 0.2);
      expect(await page.locator('.town .name:visible').count()).toBe(2); // They show once the flight is over.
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
      const { context, page } = await open({ calm: false, size: PHONE.size });
      await picture(page);
      while ((await button(page)) !== SKIP) await page.waitForTimeout(20);
      await page.waitForTimeout(500);
      // Counts the pictures in which the match goes on although the wish is known. No matter how slow the computer is,
      // the flight alone takes fifty.
      const late = page.evaluate(
        (skip) =>
          new Promise((resolve) => {
            let pictures = 0;
            requestAnimationFrame(function look() {
              if (document.querySelector('#play').textContent !== skip) return resolve(pictures);
              if (matchMedia('(prefers-reduced-motion: reduce)').matches) pictures += 1;
              requestAnimationFrame(look);
            });
          }),
        SKIP,
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await late).toBeLessThan(5);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a slow computer draws fewer dots, then does without the flight, and only in the end without the falls',
    async () => {
      const { context, page, problems } = await open({ calm: false, size: [1200, 700], prepare: ownClock });
      const pace = (seconds) =>
        page.evaluate((time) => {
          globalThis.step = time;
        }, seconds);
      const state = () =>
        page.evaluate(() => ({
          dots: Number((document.querySelector('#stage').width / innerWidth).toFixed(1)),
          landed: document.querySelector('.town').hidden === false,
          picture: document.documentElement.dataset.picture,
          button: document.querySelector('#play').textContent,
        }));
      await pace(0.02); // Fifty pictures a second while the page looks how fast this screen is.
      await turnToPicture(page);
      await turn(page, 1);
      expect(await state()).toEqual({ dots: 1, landed: false, picture: 'on', button: SKIP });
      await pace(0.1); // Now it takes five times as long for each. A second later the page has noticed.
      await turn(page, 1.1);
      expect(await state()).toEqual({ dots: 0.7, landed: false, picture: 'on', button: SKIP });
      await turn(page, 1.3); // The whole flight takes 4.5 seconds. This one ends here, and the globe is sharp again.
      expect(await state()).toEqual({ dots: 1, landed: true, picture: 'on', button: SKIP });
      await turn(page, 1.9);
      // The falls begin now, once the physics is here. It comes in its own time, and until then no picture is drawn.
      while (await page.evaluate(() => globalThis.resting())) await page.waitForTimeout(20);
      await turn(page, 0.1);
      expect(await state()).toEqual({ dots: 0.7, landed: true, picture: 'on', button: SKIP });
      await turn(page, 0.6);
      expect(await state()).toEqual({ dots: 1, landed: true, picture: 'still', button: PLAY });
      // Everything stands, the words are the same, and nothing offers to play any more.
      await turnToRest(page);
      expect(await page.locator('#play:visible, #goat:visible').count()).toBe(0);
      expect(await score(page)).toEqual(['8', '11']);
      const before = await towers(page);
      await page.getByRole('button', { name: 'All at zero' }).click();
      await turnToRest(page);
      await page.getByRole('button', { name: 'Money matters' }).click();
      await turnToRest(page);
      expect(apart(await towers(page), before)).toBeLessThan(2);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a computer that is quick only with fewer dots plays the whole match with them, and what rests is sharp again',
    async () => {
      const { context, page, problems } = await open({ ...PHONE, dots: 2, prepare: ownClock });
      const dots = () => page.evaluate(() => document.querySelector('#stage').width / innerWidth);
      await page.evaluate(() => {
        const picture = document.querySelector('#stage');
        // Fifty pictures a second with one dot for each pixel, and ten with more than that.
        Object.defineProperty(globalThis, 'step', { get: () => (picture.width > innerWidth ? 0.1 : 0.02) });
      });
      await turnToPicture(page);
      const seen = new Set();
      while ((await button(page)) === SKIP) {
        await turn(page, 0.2);
        seen.add((await dots()).toFixed(1));
      }
      expect(await page.evaluate(() => document.documentElement.dataset.picture)).toBe('on');
      expect([...seen].sort()).toEqual(['1.0', '1.4', '2.0']);
      await turnToRest(page);
      expect(await dots()).toBe(2);
      // It remembers what is quick enough, so the fall of a single tower is not slow at first. For that the picture changes
      // its sharpness twice, and not whenever one motion ends and the next one begins.
      await page.evaluate(() => {
        globalThis.changes = [];
        const picture = document.querySelector('#stage');
        new MutationObserver(() => globalThis.changes.push(picture.width / innerWidth)).observe(picture, {
          attributeFilter: ['width'],
        });
      });
      await setFader(page, 6, 9);
      await turnToRest(page);
      expect(await page.evaluate(() => globalThis.changes)).toEqual([1, 2]);
      expect(problems).toEqual([]);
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
      expect(await button(page)).toBe(PLAY);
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
      await page.locator('#play').click(); // SKIP
      await page.getByRole('button', { name: 'All at zero' }).click();
      await setFader(page, 6, 11); // A match of a single lane is a short one.
      await page.locator('#play').dblclick(); // The second half of a double click does not call off what the first began.
      expect(await button(page)).toBe(SKIP);
      while ((await button(page)) === SKIP) await turn(page, 0.5);
      expect(await button(page)).toBe(PLAY);
      expect(await score(page)).toEqual(['0', '11']);
      expect(asked).toBe(1);
      // A file that does not come is not asked for again: not at every move, and not in a window of another size.
      await resize(page, [844, 390]);
      await setFader(page, 6, 10);
      await turnToRest(page);
      expect(asked).toBe(1);
      await resize(page, PHONE.size);

      await turnToRest(page);
      const parts = async () => [await photo(page, '#globe'), await photo(page, '#view')].flat();
      const before = await parts();
      await page.evaluate(() => {
        const canvas = document.querySelector('#stage');
        globalThis.card = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        document.addEventListener('webglcontextlost', () => canvas.setAttribute('data-lost', ''), true);
        document.addEventListener('webglcontextrestored', () => canvas.setAttribute('data-back', ''), true);
        globalThis.card.loseContext();
      });
      await page.waitForSelector('#stage[data-lost]'); // The page has to hear of the loss before the card can come back.
      await page.evaluate(() => globalThis.card.restoreContext());
      await page.waitForSelector('#stage[data-back]');
      expect(apart(await parts(), before)).toBeLessThan(2);
      // The next picture draws only what changes, and leaves the globe alone.
      await setFader(page, 6, 9);
      await setFader(page, 6, 10);
      await turnToRest(page);
      expect(apart(await parts(), before)).toBeLessThan(2);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'when the words above it need more room, the globe moves down with everything that belongs to it',
    async () => {
      // So high that the towers are in the window before and after, with the bar above them.
      const { context, page, problems } = await open({ size: [390, 1090], prepare: steady });
      await picture(page);
      /** Where the globe, its two poles and the towers are, and the colors along three lines down through each of them. */
      const see = async () => {
        const boxes = await Promise.all(
          ['#globe', '#view', '.town.first .pole', '.town.second .pole'].map((part) =>
            page.locator(part).boundingBox(),
          ),
        );
        const lines = boxes.slice(0, 2).flatMap(({ y, width, height }) =>
          [0.2, 0.5, 0.8].map((part) => {
            const top = Math.round(y);
            return { x: part * width, top, bottom: top + Math.floor(height), wide: 2 };
          }),
        );
        return { tops: boxes.map(({ y }) => Math.round(y)), colors: (await colorsAlong(page, lines)).flat(2) };
      };
      const before = await see();
      await page.evaluate(() => {
        const story = document.querySelector('.story');
        story.style.paddingTop = `${Number.parseFloat(getComputedStyle(story).paddingTop) + 60}px`;
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      const after = await see();
      expect(after.tops).toEqual(before.tops.map((top) => top + 60));
      expect(after.colors.length).toBe(before.colors.length);
      expect(Math.max(...after.colors.map((color, i) => Math.abs(color - before.colors[i])))).toBeLessThan(12);
      expect(problems).toEqual([]);
      await context.close();
    },
    LIMIT,
  );

  test.concurrent(
    'a first visit that goes all the way to the match loads everything from our own address, and less than 3 MB',
    async () => {
      const { context, page, problems, loaded } = await open(PHONE);
      await turnToPicture(page);
      while (!loaded.some((url) => url.includes('tumbler_bg'))) await turn(page, 0.1);
      expect(problems).toEqual([]);
      expect(loaded.filter((url) => !url.startsWith(site.url.href))).toEqual([]);
      const bytes = await weigh(loaded);
      console.log(`        a first visit, with the physics: ${(bytes / 1e6).toFixed(2)} MB in ${loaded.length} files`);
      expect(bytes).toBeLessThan(3e6);
      await context.close();
    },
    LIMIT,
  );

  // What nobody has come to, nobody has to load: the first view is the crowds, and the 3D picture belongs to the match.
  test.concurrent.each([
    ['laptop', [1440, 900]],
    ['phone', [390, 844]],
  ])(
    '%s: the first view at the top loads neither the stage nor the pictures of the Earth, until somebody comes near the match',
    async (_, size) => {
      const { context, page, problems, loaded } = await open({ size, from: 'top' });
      await page.waitForSelector('#crowds[data-people]');
      await page.waitForSelector('[data-preset]:enabled'); // The faders work. All that is left to wait for is the picture.
      await page.waitForTimeout(1500);
      const later = (url) => /\/stage\.|\/earth\/|tumbler/.test(url);
      expect(loaded.filter(later)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.dataset.picture)).toBeUndefined();
      expect(problems).toEqual([]);
      expect(loaded.filter((url) => !url.startsWith(site.url.href))).toEqual([]);
      const first = await weigh(loaded);
      console.log(
        `        the first view at the top, ${size[0]} wide: ${(first / 1e6).toFixed(2)} MB in ${loaded.length} files`,
      );
      expect(first).toBeLessThan(3e6);

      await toMatch(page);
      await picture(page);
      expect(await page.evaluate(() => document.documentElement.dataset.picture)).toBe('on');
      for (const name of ['/stage.', '/earth/day-america.avif', '/earth/day-world.avif', '/earth/state-lines.json'])
        expect([name, loaded.some((url) => url.includes(name))]).toEqual([name, true]);
      // The physics waits for the first match.
      expect(loaded.filter((url) => url.includes('tumbler'))).toEqual([]);
      expect(problems).toEqual([]);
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
      const licences = await page.locator('footer a[href$="notices.txt"]').evaluate((link) => link.href);
      expect([licences.startsWith(address), (await fetch(licences)).status]).toEqual([true, 200]);
      expect(problems).toEqual([]);
      await context.close();
      await other.stop(true);
    },
    LIMIT,
  );
});
