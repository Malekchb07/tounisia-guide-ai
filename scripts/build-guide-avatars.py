"""Build the animated guide avatar layers from the two source illustrations.

Usage:
    python scripts/build-guide-avatars.py <women.jpeg> <man.jpeg>

For each guide it writes three transparent WebP layers to public/avatars/,
all sharing the same frame (a crop of the upper body, hat to waist):

    <id>-base.webp  the figure, white background removed, raised forearm cut out
    <id>-arm.webp   the raised forearm + hand alone (rotated while speaking)
    <id>-jaw.webp   the lower lip / chin alone (dropped to open the mouth)

Feature coordinates (mouth corners, eyes, arm cut) were measured on the
1728x2304 sources. If the illustrations change, re-measure them and update
GUIDES below, then mirror the printed config into src/lib/guides.ts.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "avatars"

# Upper-body frame in source pixels (x0, y0, x1, y1) and output scale.
CROP = (320, 150, 1240, 1300)
SCALE = 0.6

# Raised forearm: region removed from the base layer (above the sleeve cuff),
# and a slightly larger region kept in the arm layer so rotation leaves no gap.
ARM_CUT = [(300, 540), (625, 540), (588, 728), (572, 752), (490, 772), (300, 772)]
ARM_KEEP = [(300, 540), (625, 540), (590, 740), (585, 800), (480, 810), (300, 800)]
ARM_PIVOT = (532, 792)

GUIDES = {
    "yasmine": {
        "mouth": {"left": (866, 467), "right": (949, 465), "center_y": 481, "chin_y": 532},
        "eyes": [(861, 395), (955, 395)],
    },
    "youssef": {
        "mouth": {"left": (869, 467), "right": (949, 465), "center_y": 479, "chin_y": 548},
        "eyes": [(866, 392), (952, 392)],
    },
}


def remove_background(rgb: np.ndarray) -> np.ndarray:
    """Alpha mask: 0 on the white background connected to the image border."""
    mn = rgb.min(axis=2).astype(int)
    chroma = rgb.max(axis=2).astype(int) - mn
    white = (mn >= 246) & (chroma <= 6)
    labels, _ = ndimage.label(white)
    border = np.unique(
        np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]])
    )
    bg = np.isin(labels, border[border > 0])
    # Soft edge: fade the 1-2 px ring next to the background by its whiteness.
    near = ndimage.binary_dilation(bg, iterations=2) & ~bg
    alpha = np.where(bg, 0.0, 1.0)
    alpha[near] = np.clip((255 - mn[near]) / 40.0, 0.25, 1.0)
    return alpha


def polygon_mask(shape, pts) -> np.ndarray:
    img = Image.new("L", (shape[1], shape[0]), 0)
    ImageDraw.Draw(img).polygon(pts, fill=255)
    return np.asarray(img) > 0


def quad(p0, c, p1, n=24):
    return [
        (
            (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1],
        )
        for t in np.linspace(0, 1, n)
    ]


def jaw_mask(shape, m) -> np.ndarray:
    """Lower lip + chin region, hard along the lip line, feathered elsewhere."""
    (lx, ly), (rx, ry) = m["left"], m["right"]
    cx = (lx + rx) / 2
    cy = 2 * m["center_y"] - (ly + ry) / 2  # quadratic control point
    w = rx - lx
    chin = m["chin_y"]
    top = quad((lx, ly), (cx, cy), (rx, ry))
    outline = top + [
        (rx + w * 0.35, (ry + chin) / 2),
        (rx + w * 0.05, chin + 6),
        (cx, chin + 14),
        (lx - w * 0.05, chin + 6),
        (lx - w * 0.35, (ly + chin) / 2),
    ]
    hard = polygon_mask(shape, outline)
    soft = ndimage.gaussian_filter(hard.astype(float), 5)
    # Keep the mouth opening itself crisp so no dark interior leaks at rest.
    lip_zone = polygon_mask(
        shape, top + [(rx, m["center_y"] + 18), (lx, m["center_y"] + 18)]
    )
    soft[lip_zone & hard] = 1.0
    return soft


def save_layer(rgb, alpha, name):
    x0, y0, x1, y1 = CROP
    rgba = np.dstack([rgb, (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])
    img = Image.fromarray(rgba, "RGBA").crop(CROP)
    size = (round((x1 - x0) * SCALE), round((y1 - y0) * SCALE))
    img = img.resize(size, Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    img.save(path, "WEBP", quality=88, method=6)
    print(f"  {path.relative_to(ROOT)}  {path.stat().st_size // 1024} KB")


def to_frame(p):
    return [round(p[0] - CROP[0], 1), round(p[1] - CROP[1], 1)]


def build(guide_id, src):
    print(guide_id)
    rgb = np.asarray(Image.open(src).convert("RGB"))
    alpha = remove_background(rgb)
    shape = alpha.shape

    cut = polygon_mask(shape, ARM_CUT)
    keep = polygon_mask(shape, ARM_KEEP)
    save_layer(rgb, np.where(cut, 0.0, alpha), f"{guide_id}-base")
    save_layer(rgb, np.where(keep, alpha, 0.0), f"{guide_id}-arm")

    g = GUIDES[guide_id]
    save_layer(rgb, jaw_mask(shape, g["mouth"]) * alpha, f"{guide_id}-jaw")

    # Skin tone just above each eye, for the blinking eyelids.
    lids = []
    for ex, ey in g["eyes"]:
        patch = rgb[ey - 26 : ey - 20, ex - 6 : ex + 6].reshape(-1, 3)
        lids.append("#%02x%02x%02x" % tuple(int(v) for v in np.median(patch, axis=0)))

    m = g["mouth"]
    return {
        "frame": [CROP[2] - CROP[0], CROP[3] - CROP[1]],
        "mouth": {
            "left": to_frame(m["left"]),
            "right": to_frame(m["right"]),
            "centerY": m["center_y"] - CROP[1],
        },
        "eyes": [to_frame(e) for e in g["eyes"]],
        "lidColors": lids,
        "armPivot": to_frame(ARM_PIVOT),
    }


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    config = {
        "yasmine": build("yasmine", sys.argv[1]),
        "youssef": build("youssef", sys.argv[2]),
    }
    print(json.dumps(config, indent=2))
