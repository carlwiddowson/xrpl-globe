#!/usr/bin/env python3
"""Generate public/land-mask.png (2048x1024 equirectangular grayscale land mask).

Source: Natural Earth 1:50m "Land" (public domain, https://www.naturalearthdata.com/).
Download ne_50m_land.geojson from
https://github.com/nvkelso/natural-earth-vector/tree/master/geojson and run:

    python3 scripts/make-land-mask.py path/to/ne_50m_land.geojson public/land-mask.png

Requires Pillow and numpy.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw

src = sys.argv[1] if len(sys.argv) > 1 else "ne_50m_land.geojson"
dst = sys.argv[2] if len(sys.argv) > 2 else "public/land-mask.png"
W, H, SS = 2048, 1024, 4  # supersample 4x for antialiased coastlines

data = json.load(open(src))
img = Image.new("L", (W * SS, H * SS), 0)
draw = ImageDraw.Draw(img)


def project(ring):
    return [((lon + 180.0) / 360.0 * W * SS, (90.0 - lat) / 180.0 * H * SS) for lon, lat, *_ in ring]


def polygons(geom):
    if geom["type"] == "Polygon":
        yield geom["coordinates"]
    elif geom["type"] == "MultiPolygon":
        yield from geom["coordinates"]


count = 0
for feature in data["features"]:
    for poly in polygons(feature["geometry"]):
        draw.polygon(project(poly[0]), fill=255)
        for hole in poly[1:]:
            draw.polygon(project(hole), fill=0)
        count += 1

img = img.resize((W, H), Image.LANCZOS)
arr = np.asarray(img)
img.save(dst, optimize=True)
print(f"wrote {dst}: {count} polygons, land fraction {(arr > 127).mean():.3f}")
