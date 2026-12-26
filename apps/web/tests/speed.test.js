/**
 * Measures how soon the words are there on a slow phone, and whether anything jumps while the page loads.
 *
 * - Version: 1.1.1 (2 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-26 02:21 CST by Marek Babala (one page after the other, like a visitor)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: rule WEB-6 promises the main words within 2.5 seconds, and nothing that jumps. This is measured with a
 * watch, so it needs the computer for itself: `bun run test` runs it before all the others. It looks at the first view
 * of a visitor, the crowds at the top, and at the match, where a link to it leads.
 *
 * Inputs: the built site in dist/, through tests/browser.js, on a line as slow as a phone with a weak signal.
 *
 * Outputs: passed or failed, and the times it measured.
 *
 * Run: `bun run build && bun test speed`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { LIMIT, openBrowser, picture } from './browser.js';

const { chrome, open } = await openBrowser();
/** Milliseconds, from rule WEB-6. */
const SOON = 2500;
/** 1.6 megabits a second, and 150 milliseconds before every answer. */
const SLOW = { offline: false, downloadThroughput: 200_000, uploadThroughput: 94_000, latency: 150 };
const FAST = { offline: false, downloadThroughput: -1, uploadThroughput: -1, latency: 0 };

/** Writes down when the words come and how far things jump, from the very first moment. */
function takeNotes() {
  globalThis.seen = { jumps: 0, words: 0 };
  const watch = (type, tell) =>
    new PerformanceObserver((list) => list.getEntries().forEach(tell)).observe({ type, buffered: true });
  watch('layout-shift', ({ value }) => {
    globalThis.seen.jumps += value;
  });
  watch('largest-contentful-paint', ({ startTime }) => {
    globalThis.seen.words = startTime;
  });
}

describe.skipIf(!chrome)('on a slow phone connection the words are there within 2.5 seconds, and nothing jumps', () => {
  // The first view of a visitor is the crowds at the top. The match lies below, and somebody who follows a link to it
  // starts there. The words of both are due within the same time. One page after the other, because a visitor opens one:
  // four at once wait for each other, since a single program paints the pictures of all of them.
  test.each([
    ['laptop, at the top', [1440, 900], 'top'],
    ['phone, at the top', [390, 844], 'top'],
    ['laptop, at the match', [1440, 900], 'match'],
    ['phone, at the match', [390, 844], 'match'],
  ])(
    '%s',
    async (device, size, from) => {
      let line;
      const prepare = async (page) => {
        line = await page.context().newCDPSession(page);
        await line.send('Network.emulateNetworkConditions', SLOW);
        await page.addInitScript(takeNotes);
      };
      const { context, page } = await open({ size, calm: false, prepare, until: 'commit', from });
      // What comes after this moment is too late in any case, so the rest may come on a fast line.
      await page.waitForTimeout(SOON);
      await line.send('Network.emulateNetworkConditions', FAST);
      // At the top nobody is near the picture of the match, so the page is finished when the crowds are.
      await (from === 'top' ? page.waitForSelector('#crowds[data-people]') : picture(page));
      const { jumps, words } = await page.evaluate(() => globalThis.seen);
      console.log(`        ${device}: words after ${(words / 1000).toFixed(2)} seconds, jumps ${jumps.toFixed(3)}`);
      expect(jumps).toBeLessThan(0.05);
      expect(words).toBeGreaterThan(0);
      expect(words).toBeLessThan(SOON);
      await context.close();
    },
    LIMIT,
  );
});
