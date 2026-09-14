"""Render the 1200x630 Open Graph image for WhatsApp / link previews.

Uses a real HD portrait (not AI), Held cream mist, Syne wordmark, weekmark.
Place a landscape-friendly portrait at brand/og/portrait-hd.jpg (or portrait.png).
"""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONT = Path(__file__).resolve().parent / "Syne.ttf"
PORTRAIT_CANDIDATES = [
    Path(__file__).resolve().parent / "portrait-hd.jpg",
    Path(__file__).resolve().parent / "portrait.png",
]
OUT_PUBLIC = ROOT / "public" / "og" / "held-1200x630.png"

W, H = 1200, 630
NAVY = (7, 26, 49)
SIGNAL = (11, 99, 246)
DIM = (95, 109, 119)
CREAM = (252, 251, 248)


def syne(size: int, weight: int = 800) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(FONT), size)
    try:
        face.set_variation_by_axes([weight])
    except Exception:
        pass
    return face


def ui(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    cands = [
        ROOT
        / "node_modules/next/dist/compiled/@vercel/og"
        / ("Geist-Bold.ttf" if bold else "Geist-Regular.ttf"),
        Path("/usr/share/fonts/truetype/dejavu")
        / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"),
    ]
    for p in cands:
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def load_portrait() -> Image.Image:
    for p in PORTRAIT_CANDIDATES:
        if p.exists():
            return Image.open(p).convert("RGB")
    raise FileNotFoundError(
        "Missing brand/og/portrait-hd.jpg (or portrait.png). "
        "Use a real HD photograph — not an AI-generated face."
    )


def cover_crop(src: Image.Image) -> Image.Image:
    sw, sh = src.size
    scale = max(W / sw, H / sh) * 1.15
    nw, nh = int(sw * scale), int(sh * scale)
    src = src.resize((nw, nh), Image.Resampling.LANCZOS)
    left = int((nw - W) * 0.02)
    top = int((nh - H) * 0.22)
    left = max(0, min(left, nw - W))
    top = max(0, min(top, nh - H))
    photo = src.crop((left, top, left + W, top + H))
    photo = ImageEnhance.Color(photo).enhance(1.12)
    photo = ImageEnhance.Contrast(photo).enhance(1.06)
    photo = ImageEnhance.Sharpness(photo).enhance(1.28)
    return photo


def diagonal_cream_wedge() -> Image.Image:
    wedge = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = wedge.load()
    for x in range(W):
        for y in range(H):
            edge_x = 0.52 * W + (0.28 * W - 0.52 * W) * (y / H)
            dist = edge_x - x
            t = dist / 90.0
            if t <= 0:
                a = 0
            elif t >= 1:
                a = 228
            else:
                s = t * t * (3 - 2 * t)
                a = int(228 * s)
            if a:
                px[x, y] = (*CREAM, a)
    return wedge.filter(ImageFilter.GaussianBlur(10))


def weekmark(draw: ImageDraw.ImageDraw, x: int, y: int) -> None:
    gap = 22
    for i in range(7):
        cx = x + i * gap
        fill = SIGNAL if i == 3 else (154, 163, 178)
        rad = 10 if i == 3 else 7
        draw.ellipse((cx - rad, y - rad, cx + rad, y + rad), fill=(*fill, 255))


def main() -> None:
    photo = cover_crop(load_portrait()).convert("RGBA")
    composed = Image.alpha_composite(photo, diagonal_cream_wedge())

    bloom = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bp = bloom.load()
    for x in range(0, 520):
        for y in range(0, 220):
            dx = (x - 120) / 280
            dy = (y - 80) / 160
            r = math.hypot(dx, dy)
            if r < 1:
                bp[x, y] = (*SIGNAL, int((1 - r) ** 2 * 28))
    composed = Image.alpha_composite(composed, bloom.filter(ImageFilter.GaussianBlur(30)))

    random.seed(11)
    grain = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gp = grain.load()
    for _ in range(30000):
        gp[random.randrange(W), random.randrange(H)] = (
            random.randint(40, 220),
            random.randint(40, 220),
            random.randint(40, 220),
            random.randint(6, 14),
        )
    composed = Image.alpha_composite(composed, grain)

    draw = ImageDraw.Draw(composed)
    weekmark(draw, 72, 78)

    mark = syne(100, 800)
    draw.text((72, 112), "Held", font=mark, fill=(*NAVY, 255))
    bb = draw.textbbox((72, 112), "Held", font=mark)
    dot = 16
    draw.ellipse(
        (bb[2] + 7, bb[3] - 38, bb[2] + 7 + dot, bb[3] - 38 + dot),
        fill=(*SIGNAL, 255),
    )

    draw.text((72, 242), "Hold the date.", font=syne(50, 700), fill=(*NAVY, 255))
    draw.text((72, 316), "Pay a deposit. The day is booked.", font=ui(24), fill=(*DIM, 255))
    draw.text((72, 400), "DEPOSIT PAID", font=ui(13, True), fill=(*SIGNAL, 255))
    draw.text((72, 424), "The date is held.", font=syne(28, 800), fill=(*NAVY, 255))
    draw.text((72, 560), "bookheld.app", font=ui(22, True), fill=(*NAVY, 255))

    rgb = ImageEnhance.Sharpness(composed.convert("RGB")).enhance(1.12)
    OUT_PUBLIC.parent.mkdir(parents=True, exist_ok=True)
    rgb.save(OUT_PUBLIC, "PNG", optimize=True)
    print("wrote", OUT_PUBLIC, rgb.size)


if __name__ == "__main__":
    main()
