/**
 * Looks for arithmetic in the shaders that some graphics cards cannot do.
 *
 * - Version: 1.0.0 (0 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 04:56 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-24 04:56 CST by Marek Babala (created)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 *
 * Purpose: a root or a power of a number below zero has no answer. One graphics card shows a black dot there,
 * the next one does not, so looking at our own screen is not enough. Firefox and Safari's engine had two such
 * dots on the horizon while Chrome had none.
 *
 * Inputs: the program text in src/stage/.
 *
 * Outputs: passed or failed, with the file and the piece of code.
 *
 * Run: cd apps/web && bun test shaders
 */
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

const FOLDER = `${import.meta.dir}/../src/stage/`;
const SHADERS = readdirSync(FOLDER).map((name) => ({ name, code: readFileSync(FOLDER + name, 'utf8') }));

/** Every place where a shader calls this function. `Math.sqrt` and its like belong to JavaScript. */
const calls = (name, before = '') =>
  SHADERS.flatMap((file) =>
    [...file.code.matchAll(new RegExp(`${before}(?<![.\\w])${name}\\(.*`, 'g'))].map(
      ([found]) => `${file.name}: ${found}`,
    ),
  );

test('no root and no power of a number that can drop below zero', () => {
  const found = [...calls('sqrt'), ...calls('pow')];
  expect(found.length).toBeGreaterThan(3); // The search itself still works.
  expect(found.filter((call) => !/(sqrt|pow)\((max\(0\.0, |abs\()/.test(call))).toEqual([]);
});

test('no soft edge that is zero pixels wide', () => {
  const found = calls('fwidth', '.*');
  expect(found.length).toBeGreaterThan(0);
  expect(found.filter((call) => !/max\(fwidth\(/.test(call))).toEqual([]);
});
