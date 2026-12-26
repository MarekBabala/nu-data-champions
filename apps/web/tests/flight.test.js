/**
 * Tries the way through the air from one crowd to another, and what the eye sees of the ground.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-26 01:01 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 * - Last edited: 2026-12-26 01:01 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: a flight that ends a little beside its goal, or a hand that pulls the ground faster than it moves, feels wrong,
 * and nobody can say why. Here it is measured, without a browser.
 *
 * Inputs: src/crowds/flight.js and src/crowds/people.js.
 *
 * Outputs: passed or failed.
 *
 * Run: `bun test flight`, in apps/web
 */
import { describe, expect, test } from 'bun:test';
import { wayBetween } from '../src/crowds/flight.js';
import { groundAt, homeHeight, LOW, seenAt } from '../src/crowds/people.js';

const STEP_IN_PIXELS = 0.245;
const low = LOW * STEP_IN_PIXELS;
const NORTHWESTERN = { x: 720, y: 460, high: low };
const UCLA = { x: 125, y: 546, high: low };
const MAP = { x: 720, y: 450, high: homeHeight(900) };

const near = (one, other, most) => {
  for (const part of ['x', 'y', 'high']) expect(Math.abs(one[part] - other[part])).toBeLessThan(most);
};

describe('the way through the air', () => {
  test('begins where the eye is and ends exactly at the goal, down, up, across and on the spot', () => {
    for (const [from, to] of [
      [NORTHWESTERN, UCLA],
      [MAP, NORTHWESTERN],
      [NORTHWESTERN, MAP],
      [UCLA, { ...UCLA, high: 400 }],
      [UCLA, { ...UCLA, x: UCLA.x + 0.01 }],
      [UCLA, UCLA],
    ]) {
      const way = wayBetween(from, to);
      expect(Number.isFinite(way.length) && way.length >= 0).toBe(true);
      near(way.at(0), from, 1e-4);
      near(way.at(1), to, 1e-4);
    }
  });

  test('from one crowd to another it rises until much of the map is in sight, and there and back are the same way', () => {
    const [there, back] = [wayBetween(NORTHWESTERN, UCLA), wayBetween(UCLA, NORTHWESTERN)];
    const top = there.at(0.5).high;
    expect(top).toBeGreaterThan(300);
    expect(top).toBeLessThan(MAP.high);
    expect(there.length).toBeCloseTo(back.length, 6);
    for (const share of [0.1, 0.3, 0.5, 0.8]) near(there.at(share), back.at(1 - share), 1e-3);
  });

  test('it never turns back: it rises, then it sinks, and comes nearer in every moment', () => {
    const way = wayBetween(NORTHWESTERN, UCLA);
    const places = Array.from({ length: 101 }, (_, i) => way.at(i / 100));
    for (let i = 1; i <= 100; i += 1) {
      expect(places[i].x).toBeLessThanOrEqual(places[i - 1].x);
      expect(i <= 50 ? places[i].high >= places[i - 1].high : places[i].high <= places[i - 1].high).toBe(true);
    }
  });
});

describe('how long the way is', () => {
  /** Nobody can say what a length of 10.9 means by itself, so two ways are pinned, within 5 in 100 of what they are. They
   * set the flying time of every flight from crowd to crowd, so whoever tunes the way on purpose moves them too. */
  const about = (length, wanted) => expect(Math.abs(length - wanted) / wanted).toBeLessThan(0.05);

  test('it is measured in views: from Northwestern to UCLA about 11 of them, and from the whole map down to Northwestern about 5.6', () => {
    about(wayBetween(NORTHWESTERN, UCLA).length, 10.9);
    about(wayBetween(MAP, NORTHWESTERN).length, 5.56);
    about(wayBetween(NORTHWESTERN, MAP).length, 5.56);
  });

  test('a way straight up or down is as long as one that ends a hair beside it, or the flying time would jump', () => {
    const up = { ...UCLA, high: 400 };
    const beside = { ...up, x: up.x + 0.01 };
    for (const [from, to, other] of [
      [UCLA, up, beside],
      [up, UCLA, { ...UCLA, x: UCLA.x + 0.01 }],
    ]) {
      const [straight, bent] = [wayBetween(from, to).length, wayBetween(from, other).length];
      expect(straight).toBeGreaterThan(1);
      expect(Math.abs(straight - bent) / straight).toBeLessThan(0.01);
    }
  });
});

describe('what the eye sees of the ground', () => {
  test('a spot in the picture and the spot on the ground lead to each other, at every height', () => {
    for (const height of [LOW, 30, 59, 61, 200, 1000, 5000])
      for (const [x, y] of [
        [0, 0],
        [-0.8, -0.9],
        [0.5, -0.2],
        [0.9, 0.05],
      ]) {
        const ground = groundAt(height, 1.6, x, y);
        const [across, up] = seenAt(height, 1.6, ...ground);
        expect(across).toBeCloseTo(x, 6);
        expect(up).toBeCloseTo(y, 6);
      }
  });

  test('from high up the picture is a map: the middle is the place below, and the upper edge lies as far as the lower', () => {
    const [across, ahead] = groundAt(5000, 1.6, 0, 0);
    expect([across, Math.abs(ahead) < 1e-6]).toEqual([0, true]);
    expect(groundAt(5000, 1.6, 0, 1)[1]).toBeCloseTo(-groundAt(5000, 1.6, 0, -1)[1], 6);
  });

  test('between the people the sky begins above the horizon, and there is no ground in it', () => {
    expect(groundAt(LOW, 1.6, 0, 0.9)).toBeNull();
    expect(groundAt(LOW, 1.6, 0, -0.5)).not.toBeNull();
  });
});
