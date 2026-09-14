"""Render Held's 1200×630 Open Graph / WhatsApp link-card image.

Calendly-style composition adapted to Held:
  - soft pastel atmospheric ground (cream / peach / signal-blue mist)
  - Held. lockup + weekmark top-left
  - real HD portrait center-right (not AI)
  - floating product UI: deposit notification + booking page card

Portrait source: brand/og/portrait-hd.jpg (real Unsplash photograph).
"""

from __future__ import annotations

import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
FONT = HERE / "Syne.ttf"
PORTRAIT = HERE / "portrait-hd.jpg"
OUT = ROOT / "public" / "og" / "held-1200x630.png"

W, H = 1200, 630
NAVY = (7, 26, 49, 255)
SIGNAL = (11, 99, 246, 255)
DIM = (95, 109, 119, 255)
CREAM = (250, 249, 246, 255)
WHITE = (255, 255, 255, 255)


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


def blob(w: int, h: int, color: tuple[int, int, int, int], blur: int) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(img).ellipse((0, 0, w - 1, h - 1), fill=color)
    return img.filter(ImageFilter.GaussianBlur(blur))


def rounded(size: tuple[int, int], radius: int, fill: tuple[int, int, int, int]) -> Image.Image:
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=fill)
    return img


def paste_card(canvas: Image.Image, card: Image.Image, xy: tuple[int, int], radius: int = 20) -> None:
    pad = 36
    sh = Image.new("RGBA", (card.size[0] + pad * 2, card.size[1] + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        (pad, pad + 6, pad + card.size[0], pad + card.size[1] + 6),
        radius=radius,
        fill=(7, 26, 49, 30),
    )
    canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(16)), (xy[0] - pad, xy[1] - pad))
    canvas.alpha_composite(card, xy)


def atmosphere() -> Image.Image:
    base = Image.new("RGBA", (W, H), CREAM)
    base.alpha_composite(blob(900, 700, (186, 214, 242, 140), 90), (-200, -220))
    base.alpha_composite(blob(1000, 720, (242, 214, 198, 130), 95), (280, 160))
    base.alpha_composite(blob(800, 560, (255, 255, 255, 120), 100), (200, 40))
    base.alpha_composite(blob(480, 380, (150, 190, 255, 50), 80), (820, -100))
    base.alpha_composite(blob(1100, 400, (235, 200, 175, 70), 70), (50, 420))
    random.seed(9)
    grain = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gp = grain.load()
    for _ in range(22000):
        gp[random.randrange(W), random.randrange(H)] = (
            random.randint(50, 210),
            random.randint(50, 210),
            random.randint(50, 210),
            random.randint(4, 10),
        )
    return Image.alpha_composite(base, grain)


def place_portrait(canvas: Image.Image) -> None:
    src = Image.open(PORTRAIT).convert("RGB")
    sw, sh = src.size
    nw = int(sh * 0.70)
    left = max(0, int((sw - nw) * 0.45))
    person = src.crop((left, 0, left + nw, sh))
    target_h = 540
    tw = int(person.size[0] * target_h / person.size[1])
    person = person.resize((tw, target_h), Image.Resampling.LANCZOS)
    person = ImageEnhance.Sharpness(person).enhance(1.6)
    person = ImageEnhance.Contrast(person).enhance(1.07)
    person = ImageEnhance.Color(person).enhance(1.06)

    pr = person.convert("RGBA")
    mask = Image.new("L", pr.size, 255)
    mp = mask.load()
    for y in range(120):
        fade = (y / 120) ** 1.2
        yy = pr.size[1] - 1 - y
        for x in range(pr.size[0]):
            mp[x, yy] = int(255 * min(1.0, 0.05 + 0.95 * fade))
    for x in range(50):
        t = x / 50
        t = t * t * (3 - 2 * t)
        for y in range(pr.size[1]):
            mp[x, y] = int(mp[x, y] * (0.35 + 0.65 * t))
            mp[pr.size[0] - 1 - x, y] = int(mp[pr.size[0] - 1 - x, y] * (0.45 + 0.55 * t))
    pr.putalpha(mask)
    canvas.alpha_composite(pr, ((W - tw) // 2 + 70, H - target_h + 20))


def card_deposit() -> Image.Image:
    card = rounded((350, 172), 20, (255, 255, 255, 250))
    d = ImageDraw.Draw(card)
    d.ellipse((22, 24, 38, 40), fill=SIGNAL)
    d.text((48, 20), "Deposit paid", font=ui(15, True), fill=SIGNAL)
    d.text((22, 52), "You're all set — Bridal glam", font=ui(17, True), fill=NAVY)
    d.text((22, 78), "is held for Saturday, Aug 22.", font=ui(16), fill=DIM)
    d.rounded_rectangle((22, 120, 118, 150), 12, fill=(245, 243, 238, 255))
    d.text((44, 126), "Open", font=ui(14, True), fill=NAVY)
    d.rounded_rectangle((130, 120, 240, 150), 12, fill=(245, 243, 238, 255))
    d.text((150, 126), "Share", font=ui(14, True), fill=NAVY)
    return card


def card_page() -> Image.Image:
    card = rounded((310, 210), 20, (255, 255, 255, 252))
    d = ImageDraw.Draw(card)
    d.text((24, 20), "YOUR PAGE", font=ui(12, True), fill=SIGNAL)
    d.text((24, 46), "Kade", font=syne(32, 800), fill=NAVY)
    d.text((24, 92), "Sat · 10:00 – 18:00", font=ui(15), fill=DIM)
    d.text((24, 116), "Deposit holds the date.", font=ui(15), fill=DIM)
    d.rounded_rectangle((24, 154, 286, 188), 14, fill=SIGNAL)
    bbox = d.textbbox((0, 0), "Book", font=ui(16, True))
    tw = bbox[2] - bbox[0]
    d.text((24 + (262 - tw) / 2, 160), "Book", font=ui(16, True), fill=WHITE)
    return card


def brand(draw: ImageDraw.ImageDraw) -> None:
    for i in range(7):
        cx = 48 + i * 17
        fill = SIGNAL if i == 3 else (160, 168, 180, 255)
        rad = 7 if i == 3 else 5
        draw.ellipse((cx - rad, 38 - rad, cx + rad, 38 + rad), fill=fill)
    mark = syne(40, 800)
    draw.text((48, 54), "Held", font=mark, fill=NAVY)
    bb = draw.textbbox((48, 54), "Held", font=mark)
    draw.ellipse((bb[2] + 4, bb[3] - 22, bb[2] + 13, bb[3] - 13), fill=SIGNAL)


def main() -> None:
    if not PORTRAIT.exists():
        raise FileNotFoundError(f"Missing real HD portrait at {PORTRAIT}")
    canvas = atmosphere()
    place_portrait(canvas)
    paste_card(canvas, card_deposit(), (42, 180))
    paste_card(canvas, card_page(), (850, 290))
    brand(ImageDraw.Draw(canvas))
    rgb = ImageEnhance.Sharpness(canvas.convert("RGB")).enhance(1.14)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    rgb.save(OUT, "PNG", optimize=True)
    print("wrote", OUT, rgb.size)


if __name__ == "__main__":
    main()
