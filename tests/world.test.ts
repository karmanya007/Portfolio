import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EFFECTS, knobs, turnKnob } from '../lib/world/effects.ts';
import { boundLoops } from '../lib/world/guard.ts';
import { clockLabel, contrast, CREAM, hourInIndia, paletteAt } from '../lib/world/palette.ts';

const body = (s: string) => boundLoops(s).replace(/^.*?return \+\+_steps < \d+; \} /, '');

test('text on paper is readable at every hour', () => {
  for (let m = 0; m < 24 * 60; m += 5) {
    const ratio = contrast(CREAM, paletteAt(m / 60).near);
    assert.ok(ratio >= 4.5, `${clockLabel(m / 60)}: ${ratio.toFixed(2)}`);
  }
});

test('the day joins up at midnight', () => {
  assert.deepEqual(paletteAt(0), paletteAt(24));
  assert.deepEqual(paletteAt(-1), paletteAt(23));
});

test('the clock is set to India', () => {
  assert.equal(clockLabel(hourInIndia(Date.UTC(2026, 0, 1, 18, 30))), '00:00');
  assert.equal(clockLabel(hourInIndia(Date.UTC(2026, 0, 1, 6, 30))), '12:00');
});

test('loops get a budget', () => {
  assert.equal(body('for (int i = 0; i < 4; i++) x();'), 'for (int i = 0;( i < 4) && _step(); i++) x();');
  assert.equal(body('for (;;) {}'), 'for (; _step();) {}');
  assert.equal(body('while (f(a, (b))) {}'), 'while ((f(a, (b))) && _step()) {}');
  assert.equal(body('do { x(); } while (true);'), 'do { x(); } while ((true) && _step());');
});

test('nested loops are each bounded', () => {
  assert.equal(body('for (;;) { while (true) {} }').match(/_step\(\)/g)?.length, 2);
});

test('a comment cannot hide the end of a condition', () => {
  assert.equal(body('while (true // forever\n) {}').includes('//'), false);
  assert.equal(body('// for (;;)\nx();'), '// for (;;)\nx();');
});

test('line numbers survive, so compiler errors point at the right line', () => {
  for (const { code } of EFFECTS) assert.equal(boundLoops(code).split('\n').length, code.split('\n').length);
});

test('unfinished code does not throw', () => {
  for (const s of ['for (', 'while (a', 'for (int i = 0)', '/* open', '']) assert.doesNotThrow(() => boundLoops(s));
});

test('sliders read and write the code', () => {
  const { code } = EFFECTS[0];
  assert.deepEqual(knobs(code)[0], { name: 'SHORE', value: 0.42, min: 0.1, max: 0.7 });
  const next = turnKnob(code, 'SHORE', 0.6);
  assert.equal(knobs(next)[0].value, 0.6);
  assert.equal(next.split('\n').length, code.split('\n').length);
  for (const e of EFFECTS) assert.ok(knobs(e.code).length >= 2, e.name);
});
