# MNIST VAE

The Playground runs a trained, unconditional variational autoencoder in the browser.
Only the 784 normalized grayscale pixels enter the encoder. Class labels organize the
picker and identify points on the latent map.

## Reproduce locally

The recorded run used Python 3.12.2, PyTorch 2.3.1 and NumPy 2.0.0 on an Apple
Silicon CPU with two threads. From the repository root, in an environment with those
dependencies, run the following commands.

```sh
mkdir -p ../mnist-vae-training
curl -fL https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz -o ../mnist-vae-training/mnist.npz
python3 docs/mnist-vae/train.py ../mnist-vae-training/mnist.npz ../mnist-vae-training/mnist-vae.pt
node --test tests/mnist-vae.test.mjs
```

The script checks the archive against the SHA-256 in the [Keras MNIST loader](https://github.com/keras-team/keras/blob/master/keras/src/datasets/mnist.py).
Use `--export-only` on the training command to regenerate the browser data from the
final checkpoint. The checkpoint contains the model state, seed, epoch and per-epoch
training losses. It stays outside the site. Different PyTorch builds and hardware
can produce different numerical results.

## Model and objective

- Divide each pixel by 255 and flatten the image in row-major order.
- Encode with dense ReLU layers of widths 256 and 128. Two separate linear heads
  give the mean and log variance of a diagonal Gaussian in two dimensions.
- Draw independent standard normal noise and compute
  `z = μ + exp(0.5 logvar) ⊙ ε`.
- Decode through dense ReLU layers of widths 128 and 256 and a final linear layer
  with 784 logits. The image shows the sigmoid of each logit.
- Sum binary cross-entropy over the 784 grayscale targets using the logits.
  Add `0.5 × Σ(μ² + exp(logvar) − 1 − logvar)` across the two dimensions.
  This uses soft grayscale targets and a standard normal prior. Each forward pass
  uses one latent draw for the reconstruction term and exact Gaussian KL.

The training run shuffled all 60,000 training images each epoch for 35 epochs,
with seed 2741, mini-batches of 256 and Adam with a cosine learning rate schedule
from 0.002 to 0.00025. The mean training objective fell from 195.4391 in epoch 1
to 137.8108 in epoch 35. On all 10,000 test images, a single draw per example
with RNG seed 2742 gave 134.1008 BCE + 6.7002 KL ≈ 140.8009 nats per image.
This test average includes difficult examples regardless of the picker selection.

## Browser data

- `assets/mnist-vae/model.f32` stores 469,268 little-endian float32 parameters.
  Each of enc1, enc2, mu, logvar, dec1, dec2 and out contributes the weight matrix
  in output-by-input row-major order followed by the bias vector.
- `assets/mnist-vae/samples.bin` contains 100 unmodified 28 × 28 grayscale byte
  arrays, 10 per digit in ascending class order. For each class, the first example
  minimizes squared reconstruction error at the posterior mean divided by total
  ink among examples in the 35th to 85th percentile of ink. The other nine
  are drawn uniformly without replacement from the remaining class examples.
- `assets/mnist-vae/meta.json` records the zero-based test indices, experiment
  settings, metrics and the posterior means of the first 2,000 test examples
  rounded to five decimal places with their labels.
- `docs/mnist-vae/reference.json` contains four PyTorch forward passes for
  the JavaScript parity tests. Each index refers to a position in `samples.bin`.
  The fixtures include pixelwise BCE and per-dimension KL.

## Data credits

[MNIST](https://keras.io/api/datasets/mnist/) by Yann LeCun and Corinna Cortes
derives from NIST data and is available under
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
The selected test images and derived latent coordinates are shared under the
same license. The coordinates come from the trained encoder described above.
