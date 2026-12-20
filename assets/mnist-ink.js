// Convert alpha coverage on a transparent drawing surface to row-major MNIST pixels.
window.MnistInk = (() => {
  'use strict';

  function normalize(alpha, side) {
    if (!Number.isInteger(side) || side < 1 || alpha?.length !== side * side) {
      throw new RangeError('Expected one alpha byte per pixel on a square canvas');
    }
    let left = side, top = side, right = 0, bottom = 0;
    let mass = 0, mx = 0, my = 0;
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const a = alpha[y * side + x];
        if (!a) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
        mass += a;
        mx += a * (x + 0.5);
        my += a * (y + 0.5);
      }
    }
    if (!mass) return null;

    // Fit the ink in 20 × 20. Align its centroid with the center between pixels
    // 13 and 14, limiting translation only when a stroke would be cut off.
    const scale = 20 / Math.max(right - left, bottom - top);
    const origin = (low, high, moment) => Math.min(28 - (high - low) * scale,
      Math.max(0, 14 - (moment / mass - low) * scale));
    const x0 = origin(left, right, mx), y0 = origin(top, bottom, my);
    const pixels = new Float32Array(28 * 28);

    // Distribute each source pixel by its exact area of overlap with output cells.
    for (let y = top; y < bottom; y++) {
      const v = y0 + (y - top) * scale;
      for (let x = left; x < right; x++) {
        const value = alpha[y * side + x] / 255;
        if (!value) continue;
        const u = x0 + (x - left) * scale;
        for (let j = Math.floor(v); j < Math.min(28, v + scale); j++) {
          const height = Math.min(v + scale, j + 1) - Math.max(v, j);
          for (let i = Math.floor(u); i < Math.min(28, u + scale); i++) {
            const width = Math.min(u + scale, i + 1) - Math.max(u, i);
            const k = j * 28 + i;
            pixels[k] = Math.min(1, pixels[k] + value * width * height);
          }
        }
      }
    }
    return pixels;
  }
  return { normalize };
})();
