"""Train the Studio digit CVAE and export only its decoder for local inference."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

import torch
from torch import nn
from torch.nn import functional as F

HERE = Path(__file__).resolve().parent
SHA256 = "0d7b054fea010270e9b3f06411c654c5e59547732ad626381980baffe0a23fb0"
LATENT = 8
CONDITION = 3


def training_set(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Expected the original UCI Optdigits ZIP. See README.md.")
    images, labels = [], []
    with zipfile.ZipFile(path) as archive:
        for split in ("tra", "cv", "wdep"):
            data = archive.read(f"optdigits-orig.{split}.Z")
            lines = subprocess.check_output(["gzip", "-dc"], input=data).splitlines()
            start = next(i for i, line in enumerate(lines) if len(line) == 32 and set(line) <= {48, 49})
            for i in range(start, len(lines), 33):
                images.append(list(b"".join(lines[i:i + 32])))
                labels.append(int(lines[i + 32]))
    assert len(labels) == 3823
    return torch.tensor(images, dtype=torch.float32) - 48, F.one_hot(torch.tensor(labels), 10) * CONDITION


def train(images, labels):
    encoder = nn.Sequential(nn.Linear(1034, 192), nn.ReLU(), nn.Linear(192, 96),
                            nn.ReLU(), nn.Linear(96, LATENT * 2))
    decoder = nn.Sequential(nn.Linear(LATENT + 10, 64), nn.ReLU(),
                            nn.Linear(64, 128), nn.ReLU(), nn.Linear(128, 1024))
    optimizer = torch.optim.Adam([*encoder.parameters(), *decoder.parameters()], lr=0.002)
    for epoch in range(100):
        if epoch == 75:
            optimizer.param_groups[0]["lr"] = 0.0006
        loss_sum = 0
        for batch in torch.randperm(len(images)).split(96):
            x, y = images[batch], labels[batch]
            mu, logvar = encoder(torch.cat([x, y], dim=1)).chunk(2, dim=1)
            z = mu + torch.randn_like(mu) * (0.5 * logvar).exp()
            logits = decoder(torch.cat([z, y], dim=1))
            reconstruction = F.binary_cross_entropy_with_logits(logits, x, reduction="sum")
            kl = 0.5 * (mu.square() + logvar.exp() - 1 - logvar).sum()
            loss = (reconstruction + kl) / len(batch)
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
            loss_sum += loss.item() * len(batch)
        if (epoch + 1) % 10 == 0:
            print(epoch + 1, "train negative ELBO", round(loss_sum / len(images), 3), flush=True)
    return decoder


def export(decoder):
    layers = []
    for layer in decoder:
        if isinstance(layer, nn.Linear):
            weights = torch.cat([layer.weight, layer.bias[:, None]], dim=1).detach()
            scale = weights.abs().max().item() / 127
            values = (weights / scale).round().to(torch.int8).numpy().tobytes()
            layers.append([scale, base64.b64encode(values).decode("ascii")])
    output = HERE.parents[1] / "assets/digit-model.js"
    template = (HERE / "decoder.js.in").read_text()
    output.write_text(template.replace("/* LAYERS */", json.dumps(layers))
                      .replace("/* LATENT */", str(LATENT)).replace("/* CONDITION */", str(CONDITION)))


if __name__ == "__main__":
    torch.manual_seed(4242)
    torch.set_num_threads(1)
    export(train(*training_set(Path(sys.argv[1]))))
