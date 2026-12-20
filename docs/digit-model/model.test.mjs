import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = {};
const path = new URL('../../assets/digit-model.js', import.meta.url);
runInNewContext(readFileSync(path, 'utf8'), { window, atob, Float32Array });
const model = window.DigitModel;

test('all ten classes return distinct 32×32 probability maps', () => {
  const prototypes = new Set();
  for (let label = 0; label < 10; label++) {
    const x = model.sample(label, 0, 0);
    assert.equal(x.length, 1024);
    assert.ok(x.every(v => v >= 0 && v <= 1));
    assert.ok(x.some(v => v > .95) && x.some(v => v < .05));
    assert.deepEqual(x, model.sample(label, 728, 0));
    prototypes.add(x.toString());
  }
  assert.equal(prototypes.size, 10);
});

test('seed replay is deterministic and interpolation preserves both endpoints', () => {
  const a = model.sample(3, 4);
  const b = model.sample(8, 0);
  assert.deepEqual(a, model.sample(3, 4));
  assert.notDeepEqual(a, model.sample(3, 5));
  assert.deepEqual(a, model.interpolate(3, 4, 8, 0, 0));
  assert.deepEqual(b, model.interpolate(3, 4, 8, 0, 1));
  const middle = model.interpolate(3, 4, 8, 0, .5);
  assert.deepEqual(middle, model.interpolate(8, 0, 3, 4, .5));
  assert.notDeepEqual(middle, a);
  assert.notDeepEqual(middle, b);
});
