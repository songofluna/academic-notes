"""Train a two-dimensional MNIST VAE on CPU and export browser inference assets."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F


HERE = Path(__file__).resolve().parent
EXPORT = HERE.parents[1] / "assets/mnist-vae"
SHA256 = "731c5ac602752760c8e48fbffcf8c3b850d9dc2a2aedcf2cc48468fc17b673d1"
SEED = 2741
EPOCHS = 35
BATCH = 256


class VAE(nn.Module):
    def __init__(self):
        super().__init__()
        self.enc1 = nn.Linear(784, 256)
        self.enc2 = nn.Linear(256, 128)
        self.mu = nn.Linear(128, 2)
        self.logvar = nn.Linear(128, 2)
        self.dec1 = nn.Linear(2, 128)
        self.dec2 = nn.Linear(128, 256)
        self.out = nn.Linear(256, 784)

    def encode(self, x):
        h = F.relu(self.enc2(F.relu(self.enc1(x))))
        return self.mu(h), self.logvar(h)

    def decode(self, z):
        h = F.relu(self.dec2(F.relu(self.dec1(z))))
        return self.out(h)


def forward_loss(model, x, eps):
    mu, logvar = model.encode(x)
    sigma = torch.exp(0.5 * logvar)
    z = mu + sigma * eps
    logits = model.decode(z)
    by_pixel = F.binary_cross_entropy_with_logits(logits, x, reduction="none")
    by_dim = 0.5 * (mu.square() + logvar.exp() - 1 - logvar)
    return mu, logvar, sigma, z, logits, by_pixel, by_dim


def train(x_train, checkpoint):
    model = VAE()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.002)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, EPOCHS, eta_min=0.00025)
    history = []
    for epoch in range(1, EPOCHS + 1):
        total = 0.
        for indices in torch.randperm(len(x_train)).split(BATCH):
            x = x_train[indices]
            *_, by_pixel, by_dim = forward_loss(model, x, torch.randn(len(x), 2))
            loss = (by_pixel.sum() + by_dim.sum()) / len(x)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()
            total += loss.item() * len(x)
        scheduler.step()
        history.append(total / len(x_train))
        print(f"Epoch {epoch:2d}/{EPOCHS}   train BCE + KL = {history[-1]:.4f}", flush=True)
        if epoch % 5 == 0:
            torch.save({"epoch": epoch, "seed": SEED, "state_dict": model.state_dict(),
                        "train_loss": history}, checkpoint)
    return model


def images(arr):
    return torch.from_numpy(arr).reshape(-1, 784).float() / 255


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mnist", type=Path, help="Keras mnist.npz")
    parser.add_argument("checkpoint", type=Path, help="Local PyTorch checkpoint")
    parser.add_argument("--export-only", action="store_true")
    args = parser.parse_args()
    if hashlib.sha256(args.mnist.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Expected the Keras mnist.npz archive. See README.md.")
    torch.manual_seed(SEED)
    torch.set_num_threads(2)
    torch.use_deterministic_algorithms(True)
    with np.load(args.mnist, allow_pickle=False) as data:
        if args.export_only:
            checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
            if checkpoint["epoch"] != EPOCHS or checkpoint["seed"] != SEED:
                raise ValueError("Expecting a complete training run with the configured seed.")
            model = VAE()
            model.load_state_dict(checkpoint["state_dict"])
        else:
            args.checkpoint.parent.mkdir(parents=True, exist_ok=True)
            model = train(images(data["x_train"]), args.checkpoint)
        export(model.eval(), data["x_test"], data["y_test"])


def select_samples(x, labels, reconstructed):
    # Lead each row with a clear reconstruction of a typical-width stroke.
    # Nine other examples per class are random, independent of model fit.
    rng = np.random.default_rng(SEED)
    mass = x.sum(1)
    error = (reconstructed - x).square().sum(1) / mass
    indices = []
    for label in range(10):
        group = np.flatnonzero(labels == label)
        lo, hi = np.quantile(mass[group].numpy(), [0.35, 0.85])
        candidates = group[((mass[group] >= lo) & (mass[group] <= hi)).numpy()]
        first = int(candidates[error[candidates].argmin()])
        indices.append(first)
        indices.extend(rng.choice(group[group != first], size=9, replace=False).tolist())
    return indices


def references(model, samples):
    records = []
    for index, noise in [(0, [0., 0.]), (30, [-1., .75]), (73, [.37, -1.23]), (99, [1.5, .2])]:
        eps = torch.tensor(noise)
        mu, logvar, sigma, z, logits, by_pixel, by_dim = forward_loss(model, samples[index], eps)
        bce, kl = by_pixel.sum(), by_dim.sum()
        records.append({
            "index": index, "eps": noise, "mu": mu.tolist(), "logvar": logvar.tolist(),
            "sigma": sigma.tolist(), "z": z.tolist(), "pixels": logits.sigmoid().tolist(),
            "bce": bce.item(), "kl": kl.item(), "total": (bce + kl).item(),
            "byDim": by_dim.tolist(), "byPixel": by_pixel.tolist(),
        })
    return records


def save_json(path, obj):
    path.write_text(json.dumps(obj, allow_nan=False, separators=(",", ":")) + "\n")


@torch.inference_mode()
def export(model, x_test, labels):
    EXPORT.mkdir(exist_ok=True, parents=True)
    layers = (model.enc1, model.enc2, model.mu, model.logvar, model.dec1, model.dec2, model.out)
    with (EXPORT / "model.f32").open("wb") as f:
        for layer in layers:
            for tensor in (layer.weight, layer.bias):
                f.write(tensor.numpy().astype("<f4", copy=False).tobytes())

    x = images(x_test)
    eps = torch.randn(len(x), 2, generator=torch.Generator().manual_seed(SEED + 1))
    mu, _, _, _, _, by_pixel, by_dim = forward_loss(model, x, eps)
    bce, kl = by_pixel.sum(1).mean().item(), by_dim.sum(1).mean().item()
    metrics = {"bce": bce, "kl": kl, "total": bce + kl}
    print("Test, nats/image:", metrics, flush=True)

    indices = select_samples(x, labels, model.decode(mu).sigmoid())
    (EXPORT / "samples.bin").write_bytes(x_test[indices].tobytes())
    points = [[round(a, 5), round(b, 5), int(label)]
              for (a, b), label in zip(mu[:2000].tolist(), labels)]
    save_json(EXPORT / "meta.json", {
        "architecture": {"encoder": [784, 256, 128, 2], "decoder": [2, 128, 256, 784]},
        "seed": SEED, "epochs": EPOCHS, "trainSize": 60000, "testSize": len(x),
        "metrics": metrics, "indices": indices, "points": points,
    })
    save_json(HERE / "reference.json", references(model, x[indices]))


if __name__ == "__main__":
    main()
