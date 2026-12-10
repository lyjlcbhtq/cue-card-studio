"""Render the studio's two-card geometric app mark at the public manifest sizes."""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "assets"
for size in (192, 512):
    icon = Image.new("RGB", (1024, 1024), "#f8f7ee")
    for box, angle, fill in [
        ((285, 242, 657, 738), 12, "#f8d474"),
        ((365, 295, 737, 791), -8, "#184e43"),
    ]:
        layer = Image.new("RGBA", icon.size)
        draw = ImageDraw.Draw(layer)
        draw.rounded_rectangle(box, radius=45, fill=fill, outline="#184e43", width=21)
        if angle < 0:
            for y in (447, 510, 573):
                draw.rounded_rectangle(
                    (430, y, 667 if y < 573 else 575, y + 20), radius=9, fill="#fff9dd"
                )
        layer = layer.rotate(angle, resample=Image.Resampling.BICUBIC)
        icon.paste(layer, mask=layer.getchannel("A"))
    icon.resize((size, size), Image.Resampling.LANCZOS).save(ROOT / f"icon-{size}.png")
