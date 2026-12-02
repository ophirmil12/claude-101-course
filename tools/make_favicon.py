# Builds the site favicon: the Grouchko mark + a Claude-coloured spark in its empty top-right corner.
# Usage: python make_favicon.py <logo.png> <out_dir>
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw

logo_path, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
S = 2048                      # work large, then downscale (antialiasing)
CORAL = (217, 119, 87, 255)   # Claude's terracotta/coral

canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))

# White rounded tile so it reads on light and dark browser tabs
tile = ImageDraw.Draw(canvas)
tile.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=(255, 255, 255, 255))

# Grouchko mark, a bit left/down to leave room for the spark top-right
logo = Image.open(logo_path).convert("RGBA")
h = int(S * 0.80)
w = int(logo.width * h / logo.height)
logo = logo.resize((w, h), Image.LANCZOS)
lx, ly = int(S * 0.08), int(S * 0.13)
canvas.alpha_composite(logo, (lx, ly))

# Spark: rays of varying length with rounded ends, sitting in the logo's empty top-right
spark = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(spark)
cx, cy = int(S * 0.75), int(S * 0.235)
R = S * 0.145
width = int(S * 0.042)
rays = 10
for i in range(rays):
    a = -math.pi / 2 + i * 2 * math.pi / rays
    r = R * (1.0 if i % 2 == 0 else 0.72)
    x, y = cx + r * math.cos(a), cy + r * math.sin(a)
    d.line([(cx, cy), (x, y)], fill=CORAL, width=width)
    d.ellipse([x - width / 2, y - width / 2, x + width / 2, y + width / 2], fill=CORAL)
d.ellipse([cx - width, cy - width, cx + width, cy + width], fill=CORAL)
canvas.alpha_composite(spark)

out_dir.mkdir(parents=True, exist_ok=True)
canvas.resize((512, 512), Image.LANCZOS).save(out_dir / "favicon-512.png")
canvas.resize((180, 180), Image.LANCZOS).save(out_dir / "apple-touch-icon.png")
canvas.resize((32, 32), Image.LANCZOS).save(out_dir / "favicon-32.png")
canvas.resize((256, 256), Image.LANCZOS).save(out_dir / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("done")
