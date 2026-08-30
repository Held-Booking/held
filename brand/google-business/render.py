"""Google Business Profile images. Sizes match Google's current logo/cover rules."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
OG = HERE.parent / "og"
FONT = OG / "Syne.ttf"
PORTRAIT = OG / "portrait.png"

NAVY = (7, 26, 49, 255)
SIGNAL = (11, 99, 246, 255)
DIM = (95, 109, 119, 255)
CREAM = (252, 251, 248, 255)
WHITE = (255, 255, 255, 255)
SIDE = (154, 163, 178, 255)


def font(size: int, weight: int = 800) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(FONT), size)
    face.set_variation_by_axes([weight])
    return face


def ui_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    name = "calibrib.ttf" if bold else "calibri.ttf"
    return ImageFont.truetype(str(Path(r"C:\Windows\Fonts") / name), size)


def save(img: Image.Image, name: str, jpeg: bool = False) -> None:
    path = HERE / name
    rgb = img.convert("RGB")
    if jpeg:
        rgb.save(path, "JPEG", quality=90, optimize=True, subsampling=0)
    else:
        rgb.save(path, "PNG", compress_level=1)
    n = path.stat().st_size
    if n < 10 * 1024:
        rgb.save(path, "PNG", compress_level=0)
        n = path.stat().st_size
    print(f"{path.name} {rgb.size[0]}x{rgb.size[1]} {round(n / 1024, 1)}KB")


def weekmark(draw: ImageDraw.ImageDraw, x: float, y: float, gap: float, r_side: float, r_mid: float) -> None:
    for i in range(7):
        cx = x + i * gap
        rad = r_mid if i == 3 else r_side
        fill = SIGNAL if i == 3 else SIDE
        draw.ellipse((cx - rad, y - rad, cx + rad, y + rad), fill=fill)


def wordmark(draw: ImageDraw.ImageDraw, x: int, y: int, size: int) -> None:
    mark = font(size)
    draw.text((x, y), "Held", font=mark, fill=NAVY)
    box = draw.textbbox((x, y), "Held", font=mark)
    dot = max(8, int(size * 0.18))
    dx = box[2] + int(size * 0.04)
    dy = y + int(size * 0.62)
    draw.ellipse((dx, dy, dx + dot, dy + dot), fill=SIGNAL)


def crop_to(src: Image.Image, w: int, h: int, bias: str = "right") -> Image.Image:
    sw, sh = src.size
    target = w / h
    if sw / sh > target:
        nw = int(sh * target)
        left = sw - nw if bias == "right" else max(0, (sw - nw) // 2)
        src = src.crop((left, 0, left + nw, sh))
    else:
        nh = int(sw / target)
        top = max(0, (sh - nh) // 5)
        src = src.crop((0, top, sw, top + nh))
    return src.resize((w, h), Image.Resampling.LANCZOS)


def cream_wash(base: Image.Image, width: int) -> None:
    wash = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(wash)
    h = base.size[1]
    for i in range(width):
        alpha = int(72 * (1 - i / width))
        draw.line((i, 0, i, h), fill=(252, 251, 248, alpha))
    base.alpha_composite(wash)


def logo(size: int) -> Image.Image:
    scale = 4
    canvas = size * scale
    img = Image.new("RGB", (canvas, canvas), CREAM[:3])
    draw = ImageDraw.Draw(img)
    # Same geometry as brand/zoom-marketplace/icon-light.svg, scaled to the square.
    svg_scale = 1.96923
    tx, ty = 28.8, 64.892
    to = canvas / 160
    cy = (ty + 7 * svg_scale) * to
    dots = [10.2528, 14.9344, 19.616, 26.0, 32.384, 37.0656, 41.7472]
    for i, cx in enumerate(dots):
        r = (3.08 if i == 3 else 1.52) * svg_scale * to
        x = (tx + cx * svg_scale) * to
        fill = SIGNAL[:3] if i == 3 else SIDE[:3]
        draw.ellipse((x - r, cy - r, x + r, cy + r), fill=fill)
    return img.resize((size, size), Image.Resampling.LANCZOS)


def cover_photo(w: int, h: int) -> Image.Image:
    src = Image.open(PORTRAIT).convert("RGB")
    base = crop_to(src, w, h, "right").convert("RGBA")
    cream_wash(base, int(w * 0.58))
    draw = ImageDraw.Draw(base)
    left = int(w * 0.07)
    weekmark(draw, left + 10, int(h * 0.22), gap=int(w * 0.018), r_side=int(h * 0.012), r_mid=int(h * 0.02))
    wordmark(draw, left, int(h * 0.28), size=int(h * 0.13))
    draw.text((left, int(h * 0.52)), "Hold the date.", font=font(int(h * 0.07), 700), fill=NAVY)
    draw.text(
        (left, int(h * 0.66)),
        "Booking software for professionals.",
        font=ui_font(int(h * 0.038)),
        fill=DIM,
    )
    return base


def cover_brand(w: int, h: int) -> Image.Image:
    img = Image.new("RGBA", (w, h), CREAM)
    draw = ImageDraw.Draw(img)
    # Soft signal wash, same family as the site stage.
    blob = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(blob)
    bd.ellipse((-int(w * 0.12), -int(h * 0.4), int(w * 0.42), int(h * 0.7)), fill=(11, 99, 246, 28))
    bd.ellipse((int(w * 0.62), int(h * 0.35), int(w * 1.15), int(h * 1.35)), fill=(126, 180, 255, 36))
    img.alpha_composite(blob.filter(ImageFilter.GaussianBlur(48)))
    draw = ImageDraw.Draw(img)
    left = int(w * 0.08)
    weekmark(draw, left + 12, int(h * 0.28), gap=int(w * 0.02), r_side=int(h * 0.014), r_mid=int(h * 0.024))
    wordmark(draw, left, int(h * 0.34), size=int(h * 0.16))
    draw.text((left, int(h * 0.58)), "Hold the date.", font=font(int(h * 0.08), 700), fill=NAVY)
    draw.text(
        (left, int(h * 0.74)),
        "Clients pick a time and pay a deposit. The date is actually booked.",
        font=ui_font(int(h * 0.04)),
        fill=DIM,
    )
    return img


def rounded(size: tuple[int, int], radius: int, fill: tuple[int, int, int, int]) -> Image.Image:
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=fill)
    return img


def post_hold(w: int, h: int) -> Image.Image:
    img = Image.new("RGBA", (w, h), CREAM)
    draw = ImageDraw.Draw(img)
    blob = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(blob).ellipse((int(w * 0.45), -int(h * 0.2), int(w * 1.2), int(h * 0.7)), fill=(11, 99, 246, 22))
    img.alpha_composite(blob.filter(ImageFilter.GaussianBlur(40)))
    draw = ImageDraw.Draw(img)
    weekmark(draw, int(w * 0.1), int(h * 0.22), gap=28, r_side=8, r_mid=14)
    wordmark(draw, int(w * 0.08), int(h * 0.28), 72)
    draw.text((int(w * 0.08), int(h * 0.48)), "Hold the date.", font=font(64, 700), fill=NAVY)
    draw.text(
        (int(w * 0.08), int(h * 0.64)),
        "A reply in chat is not a booking.\nThe deposit turns the maybe into a booking.",
        font=ui_font(28),
        fill=DIM,
    )
    card = rounded((420, 168), 24, WHITE)
    cd = ImageDraw.Draw(card)
    cd.text((28, 22), "DEPOSIT PAID", font=ui_font(16, True), fill=SIGNAL)
    cd.text((28, 52), "The date is held.", font=font(30), fill=NAVY)
    cd.text((28, 104), "bookheld.app", font=ui_font(20), fill=DIM)
    img.alpha_composite(card, (int(w * 0.08), int(h * 0.76)))
    return img


def photo_square(size: int) -> Image.Image:
    src = Image.open(PORTRAIT).convert("RGB")
    sw, sh = src.size
    side = min(sw, sh)
    left = sw - side
    top = max(0, int(sh * 0.08))
    if top + side > sh:
        top = sh - side
    return src.crop((left, top, left + side, top + side)).resize((size, size), Image.Resampling.LANCZOS)


def photo_brand(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), CREAM)
    blob = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(blob).ellipse(
        (int(size * 0.18), int(size * 0.08), int(size * 0.88), int(size * 0.72)),
        fill=(11, 99, 246, 20),
    )
    img.alpha_composite(blob.filter(ImageFilter.GaussianBlur(42)))
    draw = ImageDraw.Draw(img)
    gap = size * 0.07
    left = (size - 6 * gap) / 2
    weekmark(draw, left, size * 0.38, gap=gap, r_side=size * 0.018, r_mid=size * 0.032)
    box = draw.textbbox((0, 0), "Held", font=font(int(size * 0.14)))
    wordmark(draw, int((size - (box[2] - box[0])) / 2 - size * 0.02), int(size * 0.46), int(size * 0.14))
    return img


def main() -> None:
    save(logo(250), "held-logo-250.png")
    save(logo(720), "held-logo-720.png")
    save(cover_photo(1080, 608), "held-cover-1080x608.jpg", jpeg=True)
    save(cover_brand(1080, 608), "held-cover-brand-1080x608.jpg", jpeg=True)
    save(photo_square(720), "held-photo-720.jpg", jpeg=True)
    save(photo_brand(720), "held-photo-brand-720.jpg", jpeg=True)
    save(post_hold(1200, 900), "held-post-1200x900.jpg", jpeg=True)


if __name__ == "__main__":
    main()
