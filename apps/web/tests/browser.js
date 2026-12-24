/**
 * Opens the built page in a real browser, for the tests.
 *
 * - Version: 1.3.0 (4 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 12:03 CST by Marek Babala (a small computer gets more time)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: what the four browser tests share: a small web server, Google Chrome, a clock that we turn ourselves,
 * a finger that swipes, and ways to measure a photo of the page: its colors, and how well words can be read over it.
 *
 * Inputs: the built site in dist/, and Google Chrome on this computer. Without Chrome the tests are skipped.
 *
 * Outputs: `openBrowser()`, and the helpers below it. Pictures go to screenshots/.
 *
 * Run: used by page.test.js, picture.test.js, picture-and-words.test.js and speed.test.js in tests/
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
 * what the tests expect.
 */
export const LIMIT = 60_000 * Math.max(1, 20 / availableParallelism());

/** Pictures and fonts are packed already. Everything else travels packed with gzip. */
export const PACKED = /\.(webp|woff2)$/;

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

/**
 * Starts the web server and Chrome for one test file, and puts both away at the end. Without a graphics card one
 * Chrome draws one page at a time, so two of them share the tests.
 */
export async function openBrowser() {
  const site = serve(`${HERE}/../dist`, '/');
  const start = () =>
    chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const chromes = await Promise.all([start(), start()]).catch(() => []);
  const [chrome] = chromes;
  if (!chrome) console.warn('SKIPPED: Google Chrome is not installed here, so nobody has tried the page in a browser.');
  afterAll(async () => {
    await Promise.all(chromes.map((one) => one.close()));
    await site.stop(true);
  }, LIMIT);
  let opened = 0;

  /**
   * Opens the page as somebody with this window and these wishes. `phone` is a screen for fingers, `without` an
   * address that does not answer, `prepare` gets the empty tab before the page is loaded, and `until` says how
   * long to wait for it.
   */
  async function open(wishes = {}) {
    const { size = [1440, 900], calm = true, script = true, phone = false, address, without, prepare, until } = wishes;
    const context = await chromes[opened++ % chromes.length].newContext({
      viewport: { width: size[0], height: size[1] },
      reducedMotion: calm ? 'reduce' : 'no-preference',
      javaScriptEnabled: script,
      hasTouch: phone,
      isMobile: phone,
    });
    context.setDefaultTimeout(LIMIT / 2);
    const page = await context.newPage();
    const [problems, loaded] = [[], []];
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('response', (answer) => {
      loaded.push(answer.url());
      if (answer.status() >= 400) problems.push(`${answer.status()} ${answer.url()}`);
    });
    if (without) await page.route(without, (route) => route.abort());
    await prepare?.(page);
    await page.goto(address ?? site.url.href, { waitUntil: until ?? 'load' });
    return { context, page, problems, loaded };
  }

  return { chrome, site, open };
}

/** Waits until the page has its picture, or knows that it will have none. */
export const picture = (page) => page.waitForSelector('html[data-picture]');

/**
 * Takes the clock of a page into our own hands: time passes in the picture only when we `turn` it. All other
 * timers run fifty times too fast, like in a browser that has stopped drawing a page. Without a graphics card
 * drawing takes long, so of all the pictures in one turn only the last is really drawn: the one at the end of the
 * turn, or the one with which the page comes to rest.
 */
export const ownClock = (page) =>
  page.addInitScript(() => {
    const [timer, step] = [globalThis.setTimeout.bind(globalThis), 0.1];
    let [now, waiting, blind] = [0, [], false];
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
      for (let left = Math.round(seconds / step); left > 0; left--) {
        now += 1000 * step;
        blind = left > 1;
        const drawing = waiting;
        waiting = [];
        for (const draw of drawing) draw(now);
        await new Promise((resolve) => timer(resolve, 0));
        if (!blind || waiting.length > 0) continue;
        blind = false;
        for (const draw of drawing) draw(now);
      }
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

/** Everything that is written over the picture. */
export const WORDS = [
  ...['h1', '.desk h2', '.dial label', '.dial small', '.score b', '.score .side', '.score .to', '.score .sum'],
  ...['#verdict', '#tipping', '#proud', '.town'],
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
          // The colored marks stand beside the words, not behind them.
          for (const mark of element.querySelectorAll('.mark')) mark.style.visibility = 'hidden';
          return { name, lines: visibility === 'hidden' ? [] : lines, color, least: large ? 3 : 4.5 };
        }),
      ),
    WORDS,
  );

/** Takes a photo of the window and lets `look` read its dots, in an empty tab next door. */
async function inPhoto(page, look, list) {
  const png = (await page.screenshot()).toString('base64');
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

/** Which of the lifted words are too hard to read now: too little contrast with the brightest spots behind them. */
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
        const brightest = behind[Math.floor(behind.length * 0.98)];
        const ratio = (light(color.match(/\d+/g).map(Number)) + 0.05) / (brightest + 0.05);
        return ratio < least ? [`${name} ${ratio.toFixed(1)}`] : [];
      });
    },
    words,
  );

/** The colors along upright lines through the window, from `top` down to `bottom`. A line is five dots wide. */
export const colorsAlong = (page, lines) =>
  inPhoto(
    page,
    (photo, list) =>
      list.map(({ x, top, bottom }) => {
        const { data: dots } = photo.getImageData(Math.round(x) - 2, top, 5, bottom - top);
        return Array.from({ length: bottom - top }, (_, row) =>
          [0, 1, 2].map((i) => [0, 1, 2, 3, 4].reduce((sum, dot) => sum + dots[20 * row + 4 * dot + i] / 5, 0)),
        );
      }),
    lines,
  );

/** Leaves a picture of the page in screenshots/, to look at (rule TEST-4). */
export const shot = (page, name, more) => page.screenshot({ path: `${HERE}/../screenshots/${name}.png`, ...more });
