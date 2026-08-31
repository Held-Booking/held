"""LinkedIn Company Page images. Upload sizes match LinkedIn's 2026 Page specs."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
OG = HERE.parent / "og"
FONT = OG / "Syne.ttf"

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
        rgb.save(path, "JPEG", quality=92, optimize=True, subsampling=0)
    else:
        rgb.save(path, "PNG", compress_level=1)
    n = path.stat().st_size
    print(f"{path.name} {rgb.size[0]}x{rgb.size[1]} {round(n / 1024, 1)}KB")


def weekmark(draw: ImageDraw.ImageDraw, x: float, y: float, gap: float, r_side: float, r_mid: float) -> None:
    for i in range(7):
        cx = x + i * gap
        rad = r_mid if i == 3 else r_side
        fill = SIGNAL if i == 3 else SIDE
        draw.ellipse((cx - rad, y - rad, cx + rad, y + rad), fill=fill)


def wordmark(draw: ImageDraw.ImageDraw, x: int, y: int, size: int) -> int:
    mark = font(size)
    draw.text((x, y), "Held", font=mark, fill=NAVY)
    box = draw.textbbox((x, y), "Held", font=mark)
    dot = max(8, int(size * 0.18))
    dx = box[2] + int(size * 0.04)
    dy = y + int(size * 0.62)
    draw.ellipse((dx, dy, dx + dot, dy + dot), fill=SIGNAL)
    return box[2]


def logo(size: int) -> Image.Image:
    scale = 4
    canvas = size * scale
    img = Image.new("RGB", (canvas, canvas), CREAM[:3])
    draw = ImageDraw.Draw(img)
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


def wash(w: int, h: int) -> Image.Image:
    img = Image.new("RGBA", (w, h), CREAM)
    blob = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(blob)
    bd.ellipse((-int(w * 0.08), -int(h * 0.9), int(w * 0.38), int(h * 1.4)), fill=(11, 99, 246, 26))
    bd.ellipse((int(w * 0.68), -int(h * 0.5), int(w * 1.12), int(h * 1.6)), fill=(126, 180, 255, 32))
    img.alpha_composite(blob.filter(ImageFilter.GaussianBlur(max(24, h // 8))))
    return img


def cover(w: int, h: int) -> Image.Image:
    """4200x700 upload. LinkedIn shows a ~1128x191 strip. Keep type in the vertical middle."""
    img = wash(w, h)
    draw = ImageDraw.Draw(img)
    # Safe zone is the centre ~80%. Keep the whole cluster here so mobile crop does not drop the URL.
    left = int(w * 0.16)
    mark_size = int(h * 0.34)
    tag_size = int(h * 0.16)
    weekmark(draw, left + 8, int(h * 0.28), gap=int(h * 0.09), r_side=int(h * 0.028), r_mid=int(h * 0.048))
    held_right = wordmark(draw, left, int(h * 0.34), mark_size)
    tag_x = held_right + int(h * 0.22)
    rule_x = tag_x - int(h * 0.10)
    draw.line((rule_x, int(h * 0.40), rule_x, int(h * 0.72)), fill=SIDE, width=max(2, h // 180))
    draw.text((tag_x, int(h * 0.42)), "Hold the date.", font=font(tag_size, 700), fill=NAVY)
    tag_box = draw.textbbox((tag_x, int(h * 0.42)), "Hold the date.", font=font(tag_size, 700))
    url = ui_font(int(h * 0.07))
    draw.text((tag_box[2] + int(h * 0.16), int(h * 0.48)), "bookheld.app", font=url, fill=DIM)
    return img


def rounded(size: tuple[int, int], radius: int, fill: tuple[int, int, int, int]) -> Image.Image:
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=fill)
    return img


def featured_base() -> tuple[Image.Image, ImageDraw.ImageDraw, int]:
    """1200×627 Featured / link thumbnail. Type stays inside the centre 80%."""
    w, h = 1200, 627
    img = wash(w, h)
    draw = ImageDraw.Draw(img)
    left = 96
    weekmark(draw, left + 8, 72, gap=26, r_side=7, r_mid=12)
    return img, draw, left


def featured_home() -> Image.Image:
    img, draw, left = featured_base()
    draw.text((left, 92), "HELD", font=ui_font(16, True), fill=SIGNAL)
    wordmark(draw, left, 128, 72)
    draw.text((left, 248), "Hold the date.", font=font(52, 700), fill=NAVY)
    draw.text(
        (left, 328),
        "Clients pick a time and pay a deposit.\nThe date is actually booked.",
        font=ui_font(26),
        fill=DIM,
    )
    card = rounded((420, 88), 20, WHITE)
    cd = ImageDraw.Draw(card)
    cd.text((28, 16), "BOOKHELD.APP", font=ui_font(13, True), fill=SIGNAL)
    cd.text((28, 42), "Get a booking page", font=font(24), fill=NAVY)
    img.alpha_composite(card, (left, 470))
    return img


def featured_how() -> Image.Image:
    img, draw, left = featured_base()
    draw.text((left, 92), "HOW IT WORKS", font=ui_font(16, True), fill=SIGNAL)
    draw.text((left, 128), "Share. Choose. Pay. Held.", font=font(44, 700), fill=NAVY)
    draw.text(
        (left, 210),
        "A reply in chat is not a booking.",
        font=ui_font(26),
        fill=DIM,
    )
    steps = [
        ("1", "Share"),
        ("2", "Choose"),
        ("3", "Pay"),
        ("4", "Work"),
    ]
    x = left
    for num, label in steps:
        card = rounded((230, 120), 20, WHITE)
        cd = ImageDraw.Draw(card)
        cd.text((22, 18), num, font=ui_font(15, True), fill=SIGNAL)
        cd.text((22, 48), label, font=font(32), fill=NAVY)
        img.alpha_composite(card, (x, 420))
        x += 250
    return img


def featured_about() -> Image.Image:
    img, draw, left = featured_base()
    draw.text((left, 92), "ABOUT", font=ui_font(16, True), fill=SIGNAL)
    draw.text((left, 128), "Why Held exists.", font=font(52, 700), fill=NAVY)
    draw.text(
        (left, 228),
        "A yes in chat still was not a booking.\nHeld Software Limited builds the page\nthat turns a maybe into a date.",
        font=ui_font(26),
        fill=DIM,
    )
    card = rounded((520, 88), 20, WHITE)
    cd = ImageDraw.Draw(card)
    cd.text((28, 16), "COMPANY", font=ui_font(13, True), fill=SIGNAL)
    cd.text((28, 42), "RC 9797907  ·  Ilorin, Nigeria", font=ui_font(22, True), fill=NAVY)
    img.alpha_composite(card, (left, 470))
    return img


def featured_company() -> Image.Image:
    img, draw, left = featured_base()
    draw.text((left, 92), "LINKEDIN PAGE", font=ui_font(16, True), fill=SIGNAL)
    draw.text((left, 128), "Held Software Limited", font=font(44, 700), fill=NAVY)
    draw.text(
        (left, 214),
        "The company that makes Held.\nRegistered in Nigeria.",
        font=ui_font(26),
        fill=DIM,
    )
    card = rounded((380, 88), 20, WHITE)
    cd = ImageDraw.Draw(card)
    cd.text((28, 16), "PRODUCT", font=ui_font(13, True), fill=SIGNAL)
    cd.text((28, 42), "bookheld.app", font=font(26), fill=NAVY)
    img.alpha_composite(card, (left, 470))
    return img


def post(w: int, h: int) -> Image.Image:
    img = wash(w, h)
    draw = ImageDraw.Draw(img)
    left = int(w * 0.08)
    weekmark(draw, left + 10, int(h * 0.18), gap=28, r_side=8, r_mid=14)
    wordmark(draw, left, int(h * 0.24), 72)
    draw.text((left, int(h * 0.42)), "Hold the date.", font=font(56, 700), fill=NAVY)
    draw.text(
        (left, int(h * 0.56)),
        "Clients pick a time and pay a deposit.\nThe date is actually booked.",
        font=ui_font(28),
        fill=DIM,
    )
    card = Image.new("RGBA", (440, 96), (0, 0, 0, 0))
    ImageDraw.Draw(card).rounded_rectangle((0, 0, 439, 95), radius=22, fill=WHITE)
    cd = ImageDraw.Draw(card)
    cd.text((28, 18), "HELD", font=ui_font(14, True), fill=SIGNAL)
    cd.text((28, 44), "bookheld.app", font=font(28), fill=NAVY)
    sh = Image.new("RGBA", (440 + 48, 96 + 48), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((24, 30, 24 + 440, 30 + 96), radius=22, fill=(7, 26, 49, 36))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(16)), (left - 24, int(h * 0.74) - 24))
    img.alpha_composite(card, (left, int(h * 0.74)))
    return img


def first_post_square() -> Image.Image:
    """Native LinkedIn image post. 1:1, 1200×1200 — the size that fills the feed."""
    w, h = 1200, 1200
    img = wash(w, h)
    draw = ImageDraw.Draw(img)
    left = 88
    weekmark(draw, left + 8, 88, gap=28, r_side=8, r_mid=14)
    wordmark(draw, left, 120, 76)
    draw.text((left, 260), "Hold the date.", font=font(64, 700), fill=NAVY)
    draw.text(
        (left, 360),
        "Chat is the conversation.\nCheckout is the commitment.",
        font=ui_font(30),
        fill=DIM,
    )
    pairs = (("CHAT", "The conversation"), ("CHECKOUT", "The commitment"))
    x = left
    for kicker, line in pairs:
        card = rounded((488, 148), 24, WHITE)
        cd = ImageDraw.Draw(card)
        cd.text((28, 24), kicker, font=ui_font(15, True), fill=SIGNAL)
        cd.text((28, 62), line, font=font(30), fill=NAVY)
        img.alpha_composite(card, (x, 520))
        x += 512
    held = rounded((1000, 200), 28, WHITE)
    hd = ImageDraw.Draw(held)
    hd.text((36, 28), "DEPOSIT PAID", font=ui_font(16, True), fill=SIGNAL)
    hd.text((36, 68), "The date is held.", font=font(42), fill=NAVY)
    hd.text((36, 138), "bookheld.app", font=ui_font(24), fill=DIM)
    img.alpha_composite(held, (left, 820))
    return img


def first_post_landscape() -> Image.Image:
    """Same post, 1.91:1, 1200×627 — use only if you attach a landscape image."""
    img, draw, left = featured_base()
    draw.text((left, 88), "HELD", font=ui_font(16, True), fill=SIGNAL)
    wordmark(draw, left, 118, 64)
    draw.text((left, 220), "Hold the date.", font=font(48, 700), fill=NAVY)
    draw.text(
        (left, 292),
        "Chat is the conversation. Checkout is the commitment.",
        font=ui_font(24),
        fill=DIM,
    )
    pairs = (("CHAT", "The conversation"), ("CHECKOUT", "The commitment"))
    x = left
    for kicker, line in pairs:
        card = rounded((360, 112), 20, WHITE)
        cd = ImageDraw.Draw(card)
        cd.text((22, 16), kicker, font=ui_font(13, True), fill=SIGNAL)
        cd.text((22, 48), line, font=font(24), fill=NAVY)
        img.alpha_composite(card, (x, 430))
        x += 380
    paid = rounded((280, 112), 20, WHITE)
    pd = ImageDraw.Draw(paid)
    pd.text((22, 16), "DEPOSIT PAID", font=ui_font(13, True), fill=SIGNAL)
    pd.text((22, 48), "Held.", font=font(28), fill=NAVY)
    img.alpha_composite(paid, (x, 430))
    return img


def personal_banner(w: int, h: int) -> Image.Image:
    """1584x396. LinkedIn photo covers the left, so type sits on the right."""
    img = wash(w, h)
    draw = ImageDraw.Draw(img)
    left = int(w * 0.42)
    weekmark(draw, left + 6, int(h * 0.30), gap=int(h * 0.08), r_side=int(h * 0.026), r_mid=int(h * 0.044))
    wordmark(draw, left, int(h * 0.36), int(h * 0.28))
    draw.text((left, int(h * 0.68)), "Hold the date.", font=font(int(h * 0.12), 700), fill=NAVY)
    return img
    """1584x396. LinkedIn photo covers the left, so type sits on the right."""
    img = wash(w, h)
    draw = ImageDraw.Draw(img)
    left = int(w * 0.42)
    weekmark(draw, left + 6, int(h * 0.30), gap=int(h * 0.08), r_side=int(h * 0.026), r_mid=int(h * 0.044))
    wordmark(draw, left, int(h * 0.36), int(h * 0.28))
    draw.text((left, int(h * 0.68)), "Hold the date.", font=font(int(h * 0.12), 700), fill=NAVY)
    return img


def main() -> None:
    save(logo(400), "held-linkedin-logo-400.png")
    save(logo(720), "held-linkedin-logo-720.png")
    save(cover(4200, 700), "held-linkedin-cover-4200x700.png")
    save(cover(1128, 191), "held-linkedin-cover-1128x191.png")
    save(post(1200, 627), "held-linkedin-post-1200x627.jpg", jpeg=True)
    save(first_post_square(), "held-first-post-1200x1200.jpg", jpeg=True)
    save(first_post_landscape(), "held-first-post-1200x627.jpg", jpeg=True)
    save(personal_banner(1584, 396), "ayatullahi-banner-1584x396.png")
    featured = HERE / "featured"
    featured.mkdir(exist_ok=True)

    def save_featured(img: Image.Image, name: str) -> None:
        path = featured / name
        rgb = img.convert("RGB")
        rgb.save(path, "JPEG", quality=92, optimize=True, subsampling=0)
        n = path.stat().st_size
        print(f"featured/{path.name} {rgb.size[0]}x{rgb.size[1]} {round(n / 1024, 1)}KB")

    save_featured(featured_home(), "1-held-home-1200x627.jpg")
    save_featured(featured_how(), "2-how-it-works-1200x627.jpg")
    save_featured(featured_about(), "3-about-1200x627.jpg")
    save_featured(featured_company(), "4-company-page-1200x627.jpg")


if __name__ == "__main__":
    main()
