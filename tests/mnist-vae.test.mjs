import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const window = {};
runInNewContext(read('assets/mnist-model.js').toString(), {window});
const {create, sample} = window.MnistModel;
const size = 28 * 28;
const zeroWeights = new ArrayBuffer(4 * (
  785 * 256 + 257 * 128 + 129 * 4 + 3 * 128 + 129 * 256 + 257 * size
));

function close(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ' expected ' + expected + ', got ' + actual);
}

test('2D VAE uses the same epsilon for a replay and the posterior mean at zero', () => {
  const q = {mu: [1, -2], sigma: [.5, 2]};
  assert.deepEqual([...sample(q, [0, 0])], q.mu);
  assert.deepEqual([...sample(q, [-1, 2])], [.5, 2]);
  assert.deepEqual(sample(q, [.8, .4]), sample(q, [.8, .4]));
});

test('VAE loss sums 784 BCE terms and both analytic KL contributions, even for saturated predictions', () => {
  const model = create(zeroWeights);
  const x = new Float32Array(size);
  const q = model.encode(x);
  const decoded = model.decode([0, 0]);
  assert.deepEqual([...q.sigma], [1, 1]);
  assert.ok(decoded.pixels.every(v => v === .5));
  const prior = model.loss(x, q, decoded);
  assert.equal(prior.kl, 0);
  close(prior.total, size * Math.log(2), 1e-10, 'summed BCE');

  x[1] = 1;
  x[2] = .25;
  decoded.logits.set([1000, -1000, 100, -1000]);
  const loss = model.loss(x, {mu: [-2, 0], logvar: [0, Math.log(4)]}, decoded);
  assert.deepEqual([...loss.byPixel.slice(0, 4)], [1000, 1000, 75, 0]);
  close(loss.bce, 2075 + (size - 4) * Math.log(2), 1e-9, 'large logits');
  assert.equal(loss.byDim[0], 2);
  close(loss.byDim[1], (3 - Math.log(4)) / 2, 1e-12, 'KL along second axis');
  assert.equal(loss.total, loss.bce + loss.kl);
});

test('VAE rejects corrupt parameter data and invalid vectors', () => {
  assert.throws(() => create(zeroWeights.slice(0, -1)), /Truncated/);
  assert.throws(() => create(new ArrayBuffer(zeroWeights.byteLength + 1)), /extra/);
  const invalid = zeroWeights.slice(0);
  new DataView(invalid).setFloat32(0, NaN, true);
  assert.throws(() => create(invalid), /Invalid/);
  const model = create(zeroWeights);
  assert.throws(() => model.encode([1, 0]), /length/);
  assert.throws(() => model.encode(new Uint8Array(size).fill(255)), /pixels/);
  assert.throws(() => model.decode([0, NaN]), /finite/);
  assert.throws(() => sample({mu: [0, 1], sigma: [1, 1]}, [0]), /length/);
});

function loadExperiment() {
  const weights = read('assets/mnist-vae/model.f32');
  const model = create(weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.byteLength));
  const samples = read('assets/mnist-vae/samples.bin');
  return {model, samples, imageAt(index) {
    const image = samples.subarray(index * size, (index + 1) * size);
    return Float32Array.from(image, v => v / 255);
  }};
}

test('all 100 MNIST images reconstruct and overlapping test examples match their latent map', () => {
  const {model, samples, imageAt} = loadExperiment();
  const {indices, points} = JSON.parse(read('assets/mnist-vae/meta.json'));
  assert.equal(samples.length, 100 * size);
  assert.equal(indices.length, 100);
  assert.equal(new Set(indices).size, 100);
  let overlaps = 0;
  indices.forEach((id, index) => {
    const x = imageAt(index);
    const q = model.encode(x);
    const decoded = model.decode(q.mu);
    assert.ok(decoded.pixels.every(v => v >= 0 && v <= 1));
    assert.ok(Number.isFinite(model.loss(x, q, decoded).total));
    // The scatter plot stores the first 2,000 test examples in dataset order.
    if (id < points.length) {
      const [a, b, digit] = points[id];
      assert.equal(digit, Math.floor(index / 10));
      close(q.mu[0], a, 1e-5, 'map μ₁');
      close(q.mu[1], b, 1e-5, 'map μ₂');
      overlaps++;
    }
  });
  assert.ok(overlaps > 0);
});

test('MNIST browser inference matches PyTorch on held-out inputs and fixed epsilon draws', () => {
  const {model, imageAt} = loadExperiment();
  const references = JSON.parse(read('docs/mnist-vae/reference.json'));
  assert.ok(references.some(r => r.eps.every(v => v === 0)));
  assert.ok(references.some(r => r.eps.some(v => v !== 0)));
  for (const ref of references) {
    const x = imageAt(ref.index);
    const q = model.encode(x);
    const z = sample(q, ref.eps);
    const decoded = model.decode(z);
    const loss = model.loss(x, q, decoded);
    assert.deepEqual([q.h1.length, q.h2.length, decoded.h1.length, decoded.h2.length], [256, 128, 128, 256]);
    const values = {...q, z, ...decoded, ...loss};
    for (const name of ['mu', 'logvar', 'sigma', 'z', 'pixels', 'byPixel', 'byDim']) {
      const actual = values[name];
      assert.equal(actual.length, ref[name].length);
      const tol = name === 'byPixel' ? 1e-4 : 1e-5;
      actual.forEach((value, i) => close(value, ref[name][i], tol, name + '[' + i + ']'));
    }
    for (const name of ['bce', 'kl', 'total']) close(loss[name], ref[name], 2e-4, name);
  }
});
