/**
 * Opens the built page in a real browser, for the tests.
 *
 * - Version: 1.6.3 (10 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (the match is measured below the bar)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: what the five browser tests share: a small web server, a browser, a clock that we turn ourselves,
 * a finger that swipes, and ways to measure a photo of the page: its colors, and how well words can be read over it.
 *
 * Inputs: the built site in dist/, and Google Chrome on this computer, or another browser that a test asks for. Without
 * it the tests are skipped, and say so.
 *
 * Outputs: `openBrowser()`, and the helpers below it. Pictures go to screenshots/. A page is opened at the match, the
 * part with the faders, unless a test says `from: 'top'`: then it is the first view of a visitor, with the crowds
 * that draw their people. At the match they stay plain circles.
 *
 * Run: used by page.test.js, picture.test.js, picture-and-words.test.js, speed.test.js and other-browsers.test.js in
 * tests/
 *
 * Chrome draws without a graphics card here, so this says nothing about speed on a real screen.
 */
import { afterAll } from 'bun:test';
import { availableParallelism } from 'node:os';
import { chromium } from 'playwright-core';

const HERE = import.meta.dir;
/**
 * How long one test may take, in milliseconds. Without a graphics card the processor draws every picture, so a small
 * computer, like the ones that GitHub lends us, needs several times as long. Only the waiting depends on this, never
 * what the tests expect. For the same reason only three test files run at the same time (`test` in package.json). With all
 * of them at once the slowest test took twice as long, and what depends on time failed now and then.
 */
export const LIMIT = 60_000 * Math.max(1, 20 / availableParallelism());

/** The end of the address that leads to the match, where the faders are. */
const MATCH = '#match';

/** The part of the page that holds the table of the match. The crowds have a table too, and another one, shut. */
export const MATCH_TABLE = '[aria-labelledby="table-title"]';

/** Pictures and fonts are packed already. Everything else travels packed with gzip. */
export const PACKED = /\.(avif|woff2)$/;

/** A web server as plain as GitHub Pages: files, packed for the trip, and nothing else. */
export function serve(folder, base) {
  return Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const { pathname } = new URL(request.url);
      const file = Bun.file(`${folder}/${pathname.slice(base.length) || 'index.html'}`);
      if (!pathname.startsWith(base) || !(await file.exists())) return new Response('Nothing here', { status: 404 });
      if (PACKED.test(pathname)) return new Response(file);
      const headers = { 'content-type': file.type, 'content-encoding': 'gzip' };
      return new Response(Bun.gzipSync(await file.bytes()), { headers });
    },
  });
}

const CHROME = {
  name: 'Google Chrome',
  start: () => chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
};

/**
 * Starts the web server and a browser for one test file, and puts both away at the end. Without a graphics card one
 * browser draws one page at a time, so two of them share the tests. `mobile` says that it can also play a phone, with a
 * page that has the width of the screen.
 */
export async function openBrowser({ name, start, mobile = true } = CHROME) {
  const site = serve(`${HERE}/../dist`, '/');
  const browsers = await Promise.all([start(), start()]).catch(() => []);
  const [chrome] = browsers;
  if (!chrome) console.warn(`SKIPPED: ${name} is not installed here, so nobody has tried the page in it.`);
  afterAll(async () => {
    await Promise.all(browsers.map((one) => one.close()));
    await site.stop(true);
  }, LIMIT);
  let opened = 0;

  /**
   * Opens the page as somebody with this window and these wishes. `phone` is a screen for fingers, `dots` how many of
   * them the screen has for each pixel, `without` an address that does not answer, `prepare` gets the empty tab before the
   * page is loaded, and `until` says how long to wait for it. The page begins with the crowds, and the match with its faders
   * and its picture lies below them. So the page opens at the match, as if somebody had followed a link to `#match`, which
   * works without a script too, and its upper edge is the upper edge of the window. Whoever tests the first view says
   * `from: 'top'`. Only there do the crowds draw their people: without a graphics card that takes seconds of every test,
   * and the one graphics process of a browser serves all its tabs. Whoever wants the people anyway says `crowds: true`.
   */
  async function open(wishes = {}) {
    const { size = [1440, 900], dots = 1, calm = true, script = true, phone = false, from = 'match' } = wishes;
    const { crowds = from === 'top' } = wishes;
    const { address, without, prepare, until } = wishes;
    const context = await browsers[opened++ % browsers.length].newContext({
      viewport: { width: size[0], height: size[1] },
      deviceScaleFactor: dots,
      reducedMotion: calm ? 'reduce' : 'no-preference',
      javaScriptEnabled: script,
      hasTouch: phone,
      isMobile: phone && mobile,
    });
    context.setDefaultTimeout(LIMIT / 2);
    const page = await context.newPage();
    const [problems, loaded] = [[], []];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${message.text()} ${message.location().url}`);
    });
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('response', (answer) => {
      loaded.push(answer.url());
      if (answer.status() >= 400) problems.push(`${answer.status()} ${answer.url()}`);
    });
    if (without) await page.route(without, (route) => route.abort());
    if (!crowds) await plainCrowds(page);
    await prepare?.(page);
    await page.goto(`${address ?? site.url.href}${from === 'top' ? '' : MATCH}`, { waitUntil: until ?? 'load' });
    // In a narrow window the page keeps 4rem free above what a link leads to (scroll-padding-top in page.css), for the
    // score that stays in sight. The measurements of the tests begin at the upper edge, so the match is moved there.
    if (from !== 'top' && until !== 'commit') await toMatch(page);
    return { context, page, problems, loaded };
  }

  return { chrome, site, open };
}

/** The crowds at the top of the page find no graphics card for their people, and stay what the page makes of them for
 * somebody without one: plain circles. The picture of the match has its own canvas, and is not touched. */
export const plainCrowds = (page) =>
  page.addInitScript(() => {
    const open = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...more) {
      return this.classList.contains('people') ? null : open.call(this, type, ...more);
    };
  });

/** The page does everything as always, but its picture stays empty. For tests that only ask where things are: without a
 * graphics card drawing takes most of the time. */
export const undrawn = (page) =>
  page.addInitScript(() => {
    for (const name of ['drawArrays', 'drawElements', 'drawElementsInstanced', 'clear'])
      WebGL2RenderingContext.prototype[name] = () => {};
  });

/** The page believes that each picture comes a sixtieth of a second after the one before. Otherwise a computer that is
 * busy with other tests looks like a slow one, and the page draws simpler pictures for it. */
export const steady = (page) =>
  page.addInitScript(() => {
    const ask = globalThis.requestAnimationFrame.bind(globalThis);
    let [last, now] = [null, 0];
    globalThis.requestAnimationFrame = (draw) =>
      ask((time) => {
        if (time !== last) now += 1000 / 60;
        last = time;
        draw(now);
      });
  });

/** Waits until the page has its picture, or knows that it will have none. The picture comes only when somebody is near the
 * match. So a page that was opened at the top never has one. */
export const picture = (page) => page.waitForSelector('html[data-picture]');

/** Scrolls until the match begins right below the bar at the top of the window. */
export const toMatch = (page) =>
  page.locator('.arena').evaluate((arena) => {
    const bar = document.querySelector('.top-bar').getBoundingClientRect();
    scrollBy({ top: arena.getBoundingClientRect().top - Math.max(0, bar.bottom), behavior: 'instant' });
  });

/** How many dots the match lies below the bar at the top of the window. This is 0 when it begins there. */
export const matchTop = (page) =>
  page.locator('.arena').evaluate((arena) => {
    const bar = document.querySelector('.top-bar').getBoundingClientRect();
    return Math.round(arena.getBoundingClientRect().top - Math.max(0, bar.bottom));
  });

/**
 * Takes the clock of a page into our own hands: time passes in the picture only when we `turn` it. All other
 * timers run fifty times too fast, like in a browser that has stopped drawing a page. Without a graphics card
 * drawing takes long, so the pictures in between are skipped, and only the one at the end of a turn is really drawn. The
 * page does not know that some were skipped, and draws only what has changed since the last one. So at the end it is told
 * that the graphics card was away for a while, and draws everything anew. A test that sets `globalThis.step`, the seconds
 * from one picture to the next, plays a faster or a slower computer.
 */
export const ownClock = (page) =>
  page.addInitScript(() => {
    const timer = globalThis.setTimeout.bind(globalThis);
    globalThis.step = 0.1;
    let [now, waiting, blind, drawAnew] = [0, [], false, () => {}];
    const listen = EventTarget.prototype.addEventListener;
    HTMLCanvasElement.prototype.addEventListener = function (name, tell, ...more) {
      listen.call(this, name, tell, ...more);
      // Our own stage is the last one that listens. three.js was first, and would load everything again. The crowds at the
      // top of the page have a canvas of their own, and draw themselves.
      if (name === 'webglcontextrestored' && this.id === 'stage') drawAnew = tell;
    };
    globalThis.requestAnimationFrame = (draw) => waiting.push(draw);
    globalThis.setTimeout = (run, time = 0) => timer(run, time / 50);
    const card = WebGL2RenderingContext.prototype;
    for (const name of ['drawArrays', 'drawElements', 'drawElementsInstanced', 'blitFramebuffer', 'clear']) {
      const order = card[name];
      card[name] = function (...what) {
        if (!blind) order.apply(this, what);
      };
    }
    globalThis.resting = () => waiting.length === 0;
    globalThis.turn = async (seconds) => {
      blind = true;
      for (let left = Math.round(seconds / globalThis.step); left > 0; left--) {
        now += 1000 * globalThis.step;
        const drawing = waiting;
        waiting = [];
        for (const draw of drawing) draw(now);
        await new Promise((resolve) => timer(resolve, 0));
      }
      blind = false;
      drawAnew();
    };
  });
export const turn = (page, seconds) => page.evaluate((time) => globalThis.turn(time), seconds);

/** Turns the clock until the picture is there. */
export async function turnToPicture(page) {
  while (!(await page.evaluate(() => document.documentElement.dataset.picture))) await turn(page, 0.1);
}

/** Turns the clock until nothing moves any more. A page that never rests runs into the time limit. */
export async function turnToRest(page) {
  do await turn(page, 0.5);
  while (!(await page.evaluate(() => globalThis.resting())));
}

/** Puts a finger on a spot of the window, moves it so many pixels to the right and down, and lifts it. */
export async function swipe(page, [x, y], right, down) {
  const hand = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => hand.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', { x, y });
  for (let part = 0.1; part < 1.05; part += 0.1) {
    await page.evaluate(() => new Promise(requestAnimationFrame));
    await touch('touchMove', { x: x + right * part, y: y + down * part });
  }
  // A finger that lifts while it still moves throws the page, which then runs on by itself. So this one rests first.
  await page.waitForTimeout(150);
  await touch('touchEnd');
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

/** Chooses two schools by their names. */
export async function choose(page, first, second) {
  await page.locator('[data-choose="first"]').selectOption({ label: first });
  await page.locator('[data-choose="second"]').selectOption({ label: second });
}

export const text = (page, selector) => page.locator(selector).innerText();
export const score = (page) => page.locator('.score [data-score]').allInnerTexts();

/** Everything that is written over the picture, or over the front plate, which axe-core cannot judge either. */
export const WORDS = [
  ...['.headline', '.score b', '.score [data-choose]', '.score .sum', '#verdict', '#tipping', '#proud', '.town .name'],
  ...[
    '.desk h2',
    '.asking p',
    '.dial label',
    '.dial small',
    '.band h3',
    '.band .values',
    '.band small',
    '.band .wish > *',
  ],
];

/**
 * Says where the words are, line by line, and which color they have. Then takes the letters away and leaves
 * what is behind them, their shadow included.
 */
export const lift = (page) =>
  page.evaluate(
    (names) =>
      names.flatMap((name) =>
        [...document.querySelectorAll(name)].map((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const lines = [...range.getClientRects()].map(({ x, y, width, height }) => [x, y, width, height]);
          const { color, fontSize, fontWeight, visibility } = getComputedStyle(element);
          const large = Number.parseFloat(fontSize) >= (Number(fontWeight) >= 700 ? 18.66 : 24);
          element.style.webkitTextFillColor = 'transparent';
          // The colored marks stand beside the words, not behind them. The one below a fader is part of its number.
          for (const mark of element.querySelectorAll('.mark')) mark.style.visibility = 'hidden';
          element.closest('.band')?.removeAttribute('data-winner');
          return { name, lines: visibility === 'hidden' ? [] : lines, color, least: large ? 3 : 4.5 };
        }),
      ),
    WORDS,
  );

/** Takes a photo of the window, one dot for each pixel on every screen, and lets `look` read it in an empty tab next door. */
export async function inPhoto(page, look, list) {
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  const blank = await page.context().newPage();
  const answer = await blank.evaluate(
    async ([code, data, given]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const photo = new OffscreenCanvas(image.width, image.height).getContext('2d');
      photo.drawImage(image, 0, 0);
      return new Function(`return ${code}`)()(photo, given);
    },
    [`${look}`, png, list],
  );
  await blank.close();
  return answer;
}

/** Which of the lifted words are too hard to read now: too little contrast with the brightest or the darkest spots behind
 * them. */
export const tooFaint = (page, words) =>
  inPhoto(
    page,
    (photo, list) => {
      const light = (color) => {
        const [r, g, b] = color.map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return list.flatMap(({ name, lines, color, least }) => {
        const behind = [];
        for (const [x, y, width, height] of lines) {
          if (width < 1 || height < 1 || y < 0 || y + height > photo.canvas.height) continue;
          const { data: dots } = photo.getImageData(x, y, width, height);
          for (let i = 0; i < dots.length; i += 4) behind.push(light([...dots.slice(i, i + 3)]));
        }
        if (behind.length === 0) return [];
        behind.sort((a, b) => a - b);
        const letters = light(color.match(/\d+/g).map(Number)) + 0.05;
        const ratio = Math.min(
          ...[0.02, 0.98].map((part) => {
            const ground = behind[Math.floor(behind.length * part)] + 0.05;
            return Math.max(letters, ground) / Math.min(letters, ground);
          }),
        );
        return ratio < least ? [`${name} ${ratio.toFixed(1)}`] : [];
      });
    },
    words,
  );

/** The colors along upright lines through the window, `wide` dots wide, from `top` down to `bottom`. */
export const colorsAlong = (page, lines) =>
  inPhoto(
    page,
    (photo, list) =>
      list.map(({ x, top, bottom, wide }) => {
        const { data: dots } = photo.getImageData(Math.round(x - wide / 2), top, wide, bottom - top);
        const across = Array.from({ length: wide }, (_, dot) => 4 * dot);
        return Array.from({ length: bottom - top }, (_, row) =>
          [0, 1, 2].map((i) => across.reduce((sum, dot) => sum + dots[4 * wide * row + dot + i] / wide, 0)),
        );
      }),
    lines,
  );

/** Leaves a picture of the page in screenshots/, to look at (rule TEST-4). */
export const shot = (page, name, more) => page.screenshot({ path: `${HERE}/../screenshots/${name}.png`, ...more });
