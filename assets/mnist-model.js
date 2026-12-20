// Matches the PyTorch forward pass in docs/mnist-vae/train.py.
window.MnistModel = (() => {
  'use strict';
  const size = 28 * 28;

  function vector(x, n) {
    if (x?.length !== n) throw new RangeError('Expected a vector of length ' + n);
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(x[i])) throw new RangeError('Expected finite coordinates');
    }
  }

  function image(x) {
    vector(x, size);
    for (const p of x) if (p < 0 || p > 1) throw new RangeError('Expected pixels in [0, 1]');
  }

  // Epsilon is explicit so a sample can be replayed or moved by the reader.
  function sample({mu, sigma}, eps) {
    vector(mu, 2);
    vector(sigma, 2);
    vector(eps, 2);
    return Float32Array.of(mu[0] + sigma[0] * eps[0], mu[1] + sigma[1] * eps[1]);
  }

  function loss(x, {mu, logvar}, {logits}) {
    image(x);
    vector(mu, 2);
    vector(logvar, 2);
    vector(logits, size);
    const byPixel = new Float64Array(size);
    const byDim = new Float64Array(2);
    let bce = 0;
    for (let i = 0; i < size; i++) {
      // Compute BCE from the logits even when sigmoid rounds to exactly 0 or 1.
      const a = logits[i];
      byPixel[i] = Math.max(a, 0) - x[i] * a + Math.log1p(Math.exp(-Math.abs(a)));
      bce += byPixel[i];
    }
    for (let i = 0; i < 2; i++) {
      byDim[i] = (mu[i] ** 2 + Math.expm1(logvar[i]) - logvar[i]) / 2;
    }
    const kl = byDim[0] + byDim[1];
    return {bce, kl, total: bce + kl, byPixel, byDim};
  }

  function create(buffer) {
    // Each torch.nn.Linear is a row-major matrix followed by its bias vector.
    const data = new DataView(buffer);
    let offset = 0;
    function linear(inputs, outputs, relu = false) {
      const count = (inputs + 1) * outputs;
      if (offset + 4 * count > data.byteLength) throw new RangeError('Truncated VAE weights');
      const params = new Float32Array(count);
      for (let i = 0; i < count; i++, offset += 4) {
        params[i] = data.getFloat32(offset, true);
        if (!Number.isFinite(params[i])) throw new RangeError('Invalid VAE weights');
      }
      return input => {
        const out = new Float32Array(outputs);
        let k = 0;
        for (let i = 0; i < outputs; i++) {
          let sum = params[inputs * outputs + i];
          for (let j = 0; j < inputs; j++) sum += params[k++] * input[j];
          out[i] = relu ? Math.max(sum, 0) : sum;
        }
        return out;
      };
    }

    const enc1 = linear(size, 256, true), enc2 = linear(256, 128, true);
    const mean = linear(128, 2), logVariance = linear(128, 2);
    const dec1 = linear(2, 128, true), dec2 = linear(128, 256, true);
    const output = linear(256, size);
    if (offset !== data.byteLength) throw new RangeError('Unexpected extra VAE weights');

    function encode(x) {
      image(x);
      const h1 = enc1(x), h2 = enc2(h1);
      const mu = mean(h2), logvar = logVariance(h2);
      const sigma = logvar.map(v => Math.exp(v / 2));
      return {mu, logvar, sigma, h1, h2};
    }

    function decode(z) {
      vector(z, 2);
      const h1 = dec1(z), h2 = dec2(h1);
      const logits = output(h2);
      const pixels = logits.map(a => 1 / (1 + Math.exp(-a)));
      return {pixels, logits, h1, h2};
    }

    return {encode, decode, loss};
  }

  return {create, sample};
})();
