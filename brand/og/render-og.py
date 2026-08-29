"""Render the 1200x630 Open Graph image for WhatsApp / link previews."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONT = Path(__file__).resolve().parent / "Syne.ttf"
PORTRAIT = Path(__file__).resolve().parent / "portrait.png"
OUT_PUBLIC = ROOT / "public" / "og" / "held-1200x630.png"

W, H = 1200, 630
NAVY = (7, 26, 49, 255)
SIGNAL = (11, 99, 246, 255)
DIM = (95, 109, 119, 255)
CREAM = (252, 251, 248, 255)
WHITE = (255, 255, 255, 255)
LINE = (7, 26, 49, 28)


def font(size: int, weight: int = 800) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(FONT), size)
    face.set_variation_by_axes([weight])
    return face


def ui_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    name = "calibrib.ttf" if bold else "calibri.ttf"
    return ImageFont.truetype(str(Path(r"C:\Windows\Fonts") / name), size)


def rounded(size: tuple[int, int], radius: int, fill: tuple[int, int, int, int]) -> Image.Image:
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=fill)
    return img


def shadow(size: tuple[int, int], radius: int, blur: int = 18) -> Image.Image:
    pad = blur * 2
    base = Image.new("RGBA", (size[0] + pad * 2, size[1] + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(base)
    draw.rounded_rectangle(
        (pad, pad + 6, pad + size[0], pad + size[1] + 6),
        radius=radius,
        fill=(7, 26, 49, 38),
    )
    return base.filter(ImageFilter.GaussianBlur(blur))


def paste_card(canvas: Image.Image, card: Image.Image, xy: tuple[int, int], radius: int) -> None:
    sh = shadow(card.size, radius)
    canvas.alpha_composite(sh, (xy[0] - 36, xy[1] - 42))
    canvas.alpha_composite(card, xy)


def crop_portrait() -> Image.Image:
    src = Image.open(PORTRAIT).convert("RGB")
    sw, sh = src.size
    target = W / H
    if sw / sh > target:
        nw = int(sh * target)
        left = sw - nw  # keep the person on the right
        src = src.crop((left, 0, sw, sh))
    else:
        nh = int(sw / target)
        top = max(0, (sh - nh) // 5)
        src = src.crop((0, top, sw, top + nh))
    return src.resize((W, H), Image.Resampling.LANCZOS)


def weekmark(draw: ImageDraw.ImageDraw, x: int, y: int) -> None:
    gap = 22
    for i in range(7):
        cx = x + i * gap
        fill = SIGNAL if i == 3 else (154, 163, 178, 255)
        rad = 10 if i == 3 else 7
        draw.ellipse((cx - rad, y - rad, cx + rad, y + rad), fill=fill)


def card_held() -> Image.Image:
    card = rounded((420, 188), 22, WHITE)
    d = ImageDraw.Draw(card)
    d.text((28, 22), "DEPOSIT PAID", font=ui_font(15, True), fill=SIGNAL)
    d.text((28, 52), "The date is held.", font=font(32, 800), fill=NAVY)
    d.text((28, 102), "Bridal glam  ·  Sat 22 Aug  ·  10:00", font=ui_font(18), fill=DIM)
    d.rounded_rectangle((28, 140, 168, 168), 14, fill=NAVY)
    d.text((48, 145), "Open page", font=ui_font(15, True), fill=WHITE)
    return card


def card_page() -> Image.Image:
    card = rounded((300, 210), 22, WHITE)
    d = ImageDraw.Draw(card)
    d.text((24, 20), "YOUR PAGE", font=ui_font(13, True), fill=SIGNAL)
    d.text((24, 44), "Kade", font=font(28, 800), fill=NAVY)
    d.text((24, 86), "Sat  ·  10:00 to 18:00", font=ui_font(17), fill=DIM)
    d.text((24, 114), "Deposit holds the date.", font=ui_font(17), fill=DIM)
    d.rounded_rectangle((24, 154, 276, 186), 16, fill=SIGNAL)
    bbox = d.textbbox((0, 0), "Book", font=ui_font(16, True))
    tw = bbox[2] - bbox[0]
    d.text((24 + (252 - tw) / 2, 160), "Book", font=ui_font(16, True), fill=WHITE)
    return card


def main() -> None:
    base = crop_portrait().convert("RGBA")
    # Soft cream wash on the left so the wordmark stays readable.
    wash = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wash)
    for i in range(520):
        alpha = int(46 * (1 - i / 520))
        wd.line((i, 0, i, H), fill=(252, 251, 248, alpha))
    base.alpha_composite(wash)

    draw = ImageDraw.Draw(base)
    weekmark(draw, 56, 56)
    mark = font(54, 800)
    draw.text((56, 78), "Held", font=mark, fill=NAVY)
    held_w = draw.textbbox((56, 78), "Held", font=mark)[2]
    dot = 11
    draw.ellipse((held_w + 4, 112, held_w + 4 + dot, 112 + dot), fill=SIGNAL)

    paste_card(base, card_held(), (52, 360), 22)
    paste_card(base, card_page(), (820, 300), 22)

    rgb = base.convert("RGB")
    OUT_PUBLIC.parent.mkdir(parents=True, exist_ok=True)
    rgb.save(OUT_PUBLIC, "PNG", optimize=True)
    print("wrote", OUT_PUBLIC, rgb.size)


if __name__ == "__main__":
    main()
