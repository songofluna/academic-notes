import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const window = {};
runInNewContext(read('assets/mnist-ink.js').toString(), {window, Float32Array});
const {normalize} = window.MnistInk;
const side = 280;
const blank = () => new Uint8ClampedArray(side * side);
function fill(ink, x, y, w, h, alpha = 255) {
  for (let j = y; j < y + h; j++) ink.fill(alpha, j * side + x, j * side + x + w);
  return ink;
}
const sum = values => values.reduce((a, b) => a + b, 0);

test('an empty drawing has no VAE input, and RGBA is not mistaken for alpha', () => {
  assert.equal(normalize(blank(), side), null);
  assert.throws(() => normalize(new Uint8ClampedArray(side * side * 4), side), /one alpha/);
});

test('ink is translation and scale invariant, preserving grayscale, aspect ratio and orientation', () => {
  const pixels = normalize(fill(blank(), 0, 0, 50, 200, 128), side);
  const other = normalize(fill(blank(), 255, 180, 25, 100, 128), side);
  assert.ok(pixels instanceof Float32Array);
  assert.equal(pixels.length, 784);
  pixels.forEach((p, i) => {
    const row = Math.floor(i / 28), col = i % 28;
    // A centered 5 × 20 stroke covers four columns fully and two by half.
    const coverage = row < 4 || row >= 24 || col < 11 || col > 16 ? 0 :
      col === 11 || col === 16 ? 0.5 : 1;
    assert.ok(Math.abs(p - coverage * 128 / 255) < 1e-6);
    assert.ok(Math.abs(p - other[i]) < 1e-6);
  });
});

test('ink centroid follows asymmetric strokes and an extreme edge stroke is retained', () => {
  const ink = fill(blank(), 20, 20, 100, 25);
  fill(ink, 20, 45, 25, 75);
  const pixels = normalize(ink, side);
  const center = axis => pixels.reduce((v, p, i) => v + p * axis(i), 0) / sum(pixels);
  assert.ok(Math.abs(center(i => i % 28) - 13.5) < 0.02);
  assert.ok(Math.abs(center(i => Math.floor(i / 28)) - 13.5) < 0.02);
  const extreme = fill(blank(), 0, 0, 28, 28);
  extreme[side * side - 1] = 255;
  const edge = normalize(extreme, side);
  assert.ok(edge[783] > 0);
  assert.ok(Math.abs(sum(edge) - 785 * (20 / side) ** 2) < 1e-5);
});

test('a drawn input passes through the trained VAE and drives its pixelwise loss', () => {
  runInNewContext(read('assets/mnist-model.js').toString(), {window});
  const weights = read('assets/mnist-vae/model.f32');
  const model = window.MnistModel.create(weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.length));
  const ink = fill(blank(), 60, 40, 160, 24);
  for (let y = 64; y < 230; y++) fill(ink, 196 - Math.floor((y - 64) / 2), y, 24, 1);
  const x = normalize(ink, side);
  assert.ok(x.every(v => v >= 0 && v <= 1));
  const q = model.encode(x);
  const z = window.MnistModel.sample(q, [.25, -.75]);
  const decoded = model.decode(z);
  const loss = model.loss(x, q, decoded);
  assert.ok(Number.isFinite(loss.total) && loss.total > 0);
  assert.equal(loss.total, sum(loss.byPixel) + sum(loss.byDim));
  assert.notEqual(loss.bce, model.loss(new Float32Array(784), q, decoded).bce);
});
