# Handwritten digits in Generative Model Studio

The browser runs the decoder of a small conditional variational autoencoder (CVAE) trained locally for the Studio. Model weights live in `assets/digit-model.js`. No external service, runtime ML framework, downloaded examples, or random selection of stored images is involved at inference time.

## Data and attribution

E. Alpaydin & C. Kaynak (1998). [Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49). UCI Machine Learning Repository. [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The archive includes both the raw bitmaps and a reduced 8 × 8 version. The script uses the original 32 × 32 bitmaps from `tra`, `cv` and `wdep`, the same 3,823 examples grouped as training data in the authors' reduced version. The 1,797 writer-independent examples are excluded.

The model learns parameters from these labeled binary images and stores a quantized decoder. The raw images are not distributed with the site. This is a separate model from the PixelCNN experiments on MNIST in the research article.

## Reproduction

From the repository root, on a machine with Python 3.12, PyTorch 2.3.1, NumPy 2.0.0 and gzip supporting Unix compress files, run the following. The script verifies the input archive hash and rewrites the generated JavaScript using `decoder.js.in`. Training is on one CPU thread with seed 4242. Different hardware and numerical libraries can yield different weights.

```sh
curl -fLsS 'https://archive.ics.uci.edu/static/public/80/optical+recognition+of+handwritten+digits.zip' -o /tmp/optdigits.zip
python3 docs/digit-model/train.py /tmp/optdigits.zip
node --test docs/digit-model/model.test.mjs
node scripts/build.mjs
```

The encoder conditions on a digit label and estimates the mean and log variance of eight independent Gaussian latent coordinates. The decoder takes eight latent coordinates and a scaled one-hot label, applies two ReLU layers (64 and 128 units), and predicts 1,024 Bernoulli ink probabilities. Training minimizes binary cross-entropy summed over pixels plus the KL divergence to a standard Gaussian. Export stores one scaling factor per layer and signed 8-bit weights and biases.

## Inference

- `DigitModel.sample(digit, seed, strength = 1)` uses a deterministic 32-bit seed and Box–Muller draws. At strength 1 the latent vector follows the trained model's standard normal prior. At 0 the decoder uses the latent origin for the selected label.
- `DigitModel.interpolate(digitA, seedA, digitB, seedB, t, strength = 1)` linearly interpolates both the sampled latent vectors and label vectors before decoding. Intermediate soft labels are exploratory. The model only saw hard labels in training.
- Both return 32 × 32 row-major probabilities in a `Float32Array` where 0 is blank and 1 is full ink. Using these probabilities directly yields continuous shades. They are conditional expectations given the sampled latent and label. The UI does not need to resample pixels.
