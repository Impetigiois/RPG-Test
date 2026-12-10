#!/usr/bin/env python3
"""
Generate atmospheric placeholder art so a scene has something to show
before you have real art for it.

    python3 tools/make-placeholder.py ossuary "The Necromancer's Ossuary"
    python3 tools/make-placeholder.py --all

Output lands in art/scenes/<name>.webp at 1600x700. The images are
deterministic: the same name always produces the same picture, so a
scene's placeholder doesn't change under you between runs.

These are scaffolding, not art. Replace them as you make or find the
real thing — the story JSON doesn't change, only the file behind it.
"""

import hashlib
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

W, H = 1600, 700
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "art" / "scenes"

# Everything is generated near-monochrome; the page's CSS filter does
# the final colour grading, so art from any source matches.
IDEAS = ["vault", "wall", "horizon", "forest"]


def seeded(name):
    h = hashlib.sha256(name.encode()).digest()
    return random.Random(int.from_bytes(h[:8], "big"))


def base(rng):
    """Vertical gradient from near-black to a faint grey."""
    img = Image.new("L", (1, H))
    top, bottom = rng.randint(8, 22), rng.randint(34, 62)
    for y in range(H):
        t = (y / H) ** 1.4
        img.putpixel((0, y), int(top + (bottom - top) * t))
    return img.resize((W, H))


def fog(img, rng):
    """Low-frequency cloud, built by upscaling noise."""
    small = Image.new("L", (24, 12))
    small.putdata([rng.randint(0, 255) for _ in range(24 * 12)])
    cloud = small.resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
    return Image.blend(img, cloud, 0.22)


def vault(d, rng):
    """Receding arches: the Ossuary, the Barrow, anything underground."""
    cx, cy = W // 2, int(H * 0.62)
    for i in range(rng.randint(5, 8), 0, -1):
        s = i / 8
        w, h = int(W * 0.78 * s), int(H * 0.95 * s)
        v = int(16 + (8 - i) * 9)
        d.arc([cx - w // 2, cy - h, cx + w // 2, cy + h], 180, 360, fill=v, width=3)
        d.line([cx - w // 2, cy, cx - w // 2, H], fill=v, width=3)
        d.line([cx + w // 2, cy, cx + w // 2, H], fill=v, width=3)


def wall(d, rng):
    """Courses of stone — or bone."""
    y, row = int(H * 0.18), 0
    while y < H:
        bh = rng.randint(26, 44)
        off = (row % 2) * rng.randint(20, 60)
        x = -off
        while x < W:
            bw = rng.randint(70, 150)
            v = rng.randint(18, 44)
            d.rectangle([x + 2, y + 2, x + bw - 2, y + bh - 2], fill=v)
            x += bw
        y += bh
        row += 1


def horizon(d, rng):
    """A flat dead plain with something standing on it."""
    hy = int(H * rng.uniform(0.58, 0.72))
    d.rectangle([0, hy, W, H], fill=rng.randint(10, 18))
    d.line([0, hy, W, hy], fill=rng.randint(40, 70), width=2)
    for _ in range(rng.randint(3, 9)):
        x = rng.randint(0, W)
        th = rng.randint(30, 150)
        d.line([x, hy, x + rng.randint(-14, 14), hy - th],
               fill=rng.randint(8, 20), width=rng.randint(3, 9))


def forest(d, rng):
    """Trunks. For the Screaming Forest, when you get there."""
    for _ in range(rng.randint(16, 30)):
        x = rng.randint(-40, W + 40)
        tw = rng.randint(8, 34)
        v = rng.randint(8, 30)
        top = rng.randint(-120, int(H * 0.25))
        d.polygon([(x, H), (x + tw, H),
                   (x + tw + rng.randint(-10, 10), top),
                   (x + rng.randint(-10, 10), top)], fill=v)


def vignette(img):
    mask = Image.new("L", (W, H), 0)
    m = ImageDraw.Draw(mask)
    m.ellipse([-W * 0.25, -H * 0.5, W * 1.25, H * 1.5], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(160))
    return Image.composite(img, Image.new("L", (W, H), 0), mask)


def grain(img, rng):
    n = Image.new("L", (W, H))
    n.putdata([rng.randint(104, 150) for _ in range(W * H)])
    return Image.blend(img, n, 0.055)


def make(name, idea=None):
    rng = seeded(name)
    idea = idea or IDEAS[seeded(name).randrange(len(IDEAS))]

    img = fog(base(rng), rng)
    layer = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(layer)
    {"vault": vault, "wall": wall, "horizon": horizon, "forest": forest}[idea](d, rng)
    layer = layer.filter(ImageFilter.GaussianBlur(1.4))

    img = Image.composite(layer, img, layer.point(lambda v: 255 if v > 0 else 0))
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    img = grain(vignette(img), rng)

    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    img.convert("RGB").save(path, "WEBP", quality=72, method=6)
    print(f"  {path.relative_to(ROOT)}  ({path.stat().st_size // 1024} KB, {idea})")
    return path


DEMO = [("ossuary", "vault"), ("mourncross", "wall"),
        ("the-plain", "horizon"), ("carnival", "horizon")]

if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args[0] == "--all":
        print("Generating placeholder art:")
        for n, i in DEMO:
            make(n, i)
    else:
        make(args[0], args[1] if len(args) > 1 else None)
