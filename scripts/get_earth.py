"""Fetch NASA's pictures of the Earth at night and make them small enough for a web page.

Version:          1.0.1 (1 edit)
Created by:       Marek Babala
Created:          2026-12-24 02:45 CST
Created with:     Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
Last edited:      2026-12-24 03:04 CST by Marek Babala (written for Python 3.15 only)
Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max

Purpose:  the site opens above the real United States at night. This script makes those pictures
          again from NASA's own service, so nobody has to trust, or keep, a file of unknown origin.
Inputs:   NASA Global Imagery Browse Services (GIBS), layer VIIRS_Black_Marble. Public, no key.
Outputs:  apps/web/public/earth/night-us.webp    longitude -128 to -64, latitude 22 to 52, 4096 x 1920
          apps/web/public/earth/night-world.webp the whole Earth, 2048 x 1024
Run:      uv run scripts/get_earth.py
"""

import io
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

SERVICE = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
OUT = Path(__file__).resolve().parent.parent / "apps" / "web" / "public" / "earth"

# File name: (west, south, east, north), size to ask for, size to keep, WebP quality.
PICTURES = {
    "night-us.webp": ((-128, 22, -64, 52), (4096, 1920), (4096, 1920), 78),
    "night-world.webp": ((-180, -90, 180, 90), (4096, 2048), (2048, 1024), 72),
}


def fetch(box: tuple[int, int, int, int], size: tuple[int, int]) -> Image.Image:
    question = urllib.parse.urlencode(
        {
            "SERVICE": "WMS", "VERSION": "1.1.1", "REQUEST": "GetMap", "LAYERS": "VIIRS_Black_Marble",
            "STYLES": "", "SRS": "EPSG:4326", "FORMAT": "image/jpeg",
            "BBOX": ",".join(map(str, box)), "WIDTH": size[0], "HEIGHT": size[1],
        }
    )  # fmt: skip
    with urllib.request.urlopen(f"{SERVICE}?{question}", timeout=50) as answer:  # noqa: S310 (fixed https address)
        kind, body = answer.headers.get_content_type(), answer.read()
    if kind != "image/jpeg":
        raise ValueError(f"NASA answered with {kind} instead of a picture: {body[:200]!r}")
    picture = Image.open(io.BytesIO(body))
    if picture.size != size:
        raise ValueError(f"asked NASA for {size}, got {picture.size}")
    return picture.convert("RGB")


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (box, ask, keep, quality) in PICTURES.items():
        picture = fetch(box, ask)
        if keep != ask:
            picture = picture.resize(keep, Image.Resampling.LANCZOS)
        picture.save(OUT / name, "WEBP", quality=quality, method=6)
        print(f"{name}: {keep[0]} x {keep[1]}, {(OUT / name).stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
