#!/usr/bin/env python3
"""Cuts the black sky out of the six flyby photos.

Downloads the originals from NASA's image library and writes src/photos/*.webp, smaller
copies for phones in src/photos/small, and src/data/photos.json. Run with: python3 scripts/cut-photos.py (needs Pillow and numpy)

The outlines below were fitted to each planet's lit edge, in pixels of the original. The cut
follows that shape and not the brightness, so the planet's own dark side stays in the picture.
"""
import io
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
# Longest side of the copies for phones, in pixels.
SMALL = 680
POLICY = 'https://www.jpl.nasa.gov/jpl-image-use-policy'

# Ring radii in units of Saturn's equatorial radius (60,268 km).
RING_IN, B_RING_IN, RING_OUT = 74658 / 60268, 91975 / 60268, 136775 / 60268

# globe: centre x, centre y, equatorial radius. squash: apparent height / width along the pole.
# pole, sun: direction in the photo, degrees counter-clockwise from "right"; one of them sets the photo's turn.
# rings: centre x, centre y, radius of the planet they belong to, tilt of the north pole towards the camera.
# million_km: distance to the planet as NASA's caption gives it (Neptune: 4.4 million miles). PIA01324 has none.
# fade: how far in from each cut-off side the picture fades, in pixels.
# pool: centre x, centre y, half width, half height of a soft round patch, for a photo cut off on three sides.
# black: level of the empty sky.
PHOTOS = [
    dict(probe='voyager1', planet='Jupiter', id='PIA01324', page='jupiter-2', taken='1979-03-24',
         credit='NASA/JPL-Caltech', globe=(98.5, 497, 439.2), squash=0.935, pole=88.8, fade=dict(left=230)),
    dict(probe='voyager2', planet='Jupiter', id='PIA01370', million_km=9, page='jupiters-great-red-spot-2', taken='1979-06-29',
         credit='NASA/JPL', globe=(-277.3, 365.4, 953.9), squash=0.937, pole=118, fade=dict(left=320, top=230, bottom=230),
         fill=dict(tilt=7, sun=18, phase=33), size=1200),
    dict(probe='voyager1', planet='Saturn', id='PIA00335', million_km=5.3, taken='1980-11-16',
         page='full-disk-color-image-of-crescent-saturn-with-rings-and-ring-shadows',
         credit='NASA/JPL/USGS', globe=(400, 283.5, 165), squash=0.923, pole=69.1, rings=(396.2, 285.1, 164, 24.96), black=15),
    dict(probe='voyager2', planet='Saturn', id='PIA01364', million_km=21, page='saturn-taken-from-voyager-2', taken='1981-08-04',
         credit='NASA/JPL', globe=(518.3, 724.1, 362.4), squash=0.905, pole=31.5, rings=(518.3, 724.1, 362.4, 10.63), black=5),
    dict(probe='voyager2', planet='Uranus', id='PIA00143', million_km=1, page='uranus-final-image', taken='1986-01-25',
         credit='NASA/JPL', globe=(679.5, 361.8, 433.3), squash=0.99, pole=0, sun=192, fade=dict(right=260, top=150), black=4),
    dict(probe='voyager2', planet='Neptune', id='PIA01492', million_km=7.1, page='neptune-full-disk-view', taken='1989-08-20',
         credit='NASA/JPL', globe=(1101, 1126, 977.6), squash=0.987, pole=76, size=1200, black=2),
]


def inside(shape, cx, cy, across, along, pole):
    """1 inside the ellipse, 0 outside, with a one-pixel soft edge."""
    y, x = np.mgrid[0:shape[0], 0:shape[1]] + 0.5
    t = math.radians(pole)
    dx, dy = x - cx, cy - y
    m, n = dx * math.cos(t) + dy * math.sin(t), dy * math.cos(t) - dx * math.sin(t)
    q = np.sqrt((n / across) ** 2 + (m / along) ** 2) + 1e-9
    return np.clip(0.5 - (q - 1) * np.hypot(dx, dy) / q, 0, 1)


def smooth(v):
    v = np.clip(v, 0, 1)
    return v * v * (3 - 2 * v)


def fill(rgb, sharp, photo):
    """Continues the cloud bands of the photo around the whole globe, without detail.

    Takes the mean color of every latitude in the photo, with the shading taken out, and puts the shading of a
    sphere back on. Latitudes that the photo doesn't show get the colors of the same latitude in the other half.
    Returns the picture on a larger canvas that holds the whole globe, and where the photo's corner is on it.
    """
    height, width = rgb.shape[:2]
    cx, cy, radius = photo['globe']
    tilt, sun, phase = (math.radians(photo['fill'][key]) for key in ('tilt', 'sun', 'phase'))
    pole = math.radians(photo['pole'])
    left, top = math.floor(min(0, cx - radius)), math.floor(min(0, cy - radius))
    right, bottom = math.ceil(max(width, cx + radius)), math.ceil(max(height, cy + radius))
    y, x = np.mgrid[top:bottom, left:right] + 0.5
    dx, dy = (x - cx) / radius, (cy - y) / radius
    # On the globe stretched to a sphere: along the pole, across it, and towards the camera.
    along = (dx * math.cos(pole) + dy * math.sin(pole)) / photo['squash']
    across = dy * math.cos(pole) - dx * math.sin(pole)
    up = np.sqrt(np.clip(1 - along**2 - across**2, 0.0004, 1))
    latitude = np.degrees(np.arcsin(np.clip(along * math.cos(tilt) + up * math.sin(tilt), -1, 1)))
    lit = dx * math.cos(sun) * math.sin(phase) + dy * math.sin(sun) * math.sin(phase) + up * math.cos(phase)
    lit = np.clip(lit, 0.0004, 1)

    here = np.s_[-top : height - top, -left : width - left]
    inside_globe = (along**2 + across**2)[here] < 0.985
    use = (sharp > 0.5) & inside_globe
    bands = np.arange(-90, 91)
    band = np.clip(np.round(latitude), -90, 90).astype(int) + 90
    linear = (rgb / 255) ** 2.2

    def shade(k):
        return lit**k * up ** (k - 1)

    def profile(k):
        """Mean unshaded color per degree of latitude, from the photo."""
        total, weight = np.zeros((181, 3)), np.zeros(181)
        np.add.at(total, band[here][use], linear[use] * shade(k)[here][use][:, None])
        np.add.at(weight, band[here][use], shade(k)[here][use] ** 2)
        seen = weight > 150
        colors = np.stack([np.interp(bands, bands[seen], (total[:, c] / np.maximum(weight, 1e-9))[seen]) for c in range(3)], 1)
        low, high = bands[seen].min(), bands[seen].max()
        mirrored = colors[::-1]
        share = smooth((bands - (high - 8)) / 8)[:, None]
        colors = colors * (1 - share) + mirrored * share
        soft = np.exp(-0.5 * (np.arange(-6, 7) / 1.8) ** 2)
        padded = np.pad(colors, ((6, 6), (0, 0)), 'edge')
        return np.stack([np.convolve(padded[:, c], soft / soft.sum(), 'valid') for c in range(3)], 1), (low, high)

    def error(k):
        guess = profile(k)[0][band[here][use]] * shade(k)[here][use][:, None]
        return float(((guess - linear[use]) ** 2).mean())

    # Minnaert's law for how a planet's clouds darken towards the edge; the photo decides how strongly.
    k = min(np.arange(0.6, 1.81, 0.15), key=error)
    colors, seen = profile(k)
    print(f"  {photo['id']}: shading {k:.2f}, latitudes {seen[0]} to {seen[1]} in the photo")
    smoothed = np.stack([np.interp(latitude, bands, colors[:, c]) for c in range(3)], 2)
    # Softer than the law at the very edge, where the sphere turns away, and where the night begins.
    picture = smoothed * (shade(k) * smooth(up / 0.35) ** 0.35 * smooth(lit / 0.45))[:, :, None]
    picture[here] = picture[here] * (1 - sharp[:, :, None]) + linear * sharp[:, :, None]
    return np.clip(picture, 0, 1) ** (1 / 2.2) * 255, (-left, -top)


def cut(photo):
    url = f"https://images-assets.nasa.gov/image/{photo['id']}/{photo['id']}~orig.jpg"
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})) as response:
        rgb = np.asarray(Image.open(io.BytesIO(response.read())).convert('RGB')).astype(float)
    height, width = rgb.shape[:2]
    cx, cy, radius = photo['globe']
    pole = photo['pole']
    # One pixel in from the fitted edge, so that no sky comes along.
    alpha = inside((height, width), cx, cy, radius - 1, radius * photo['squash'] - 1, pole)
    if 'rings' in photo:
        rx, ry, r, tilt = photo['rings']
        ring = lambda k: inside((height, width), rx, ry, r * k, r * k * math.sin(math.radians(tilt)), pole)
        # The innermost ring is see-through in reality too.
        rings = ring(RING_OUT) * (0.6 * (1 - ring(RING_IN)) + 0.4 * (1 - ring(B_RING_IN)))
        alpha = np.maximum(alpha, rings)
    y, x = np.mgrid[0:height, 0:width] + 0.5
    distance = dict(left=x, right=width - x, top=y, bottom=height - y)
    for side, reach in photo.get('fade', {}).items():
        alpha = alpha * smooth(distance[side] / reach)

    if 'fill' in photo:
        rgb, (dx, dy) = fill(rgb, alpha, photo)
        cx, cy = cx + dx, cy + dy
        height, width = rgb.shape[:2]
        alpha = inside((height, width), cx, cy, radius - 1, radius * photo['squash'] - 1, pole)

    black = photo.get('black', 0)
    rgb = np.clip((rgb - black) * 255 / (255 - black), 0, 255)
    rgb[alpha == 0] = 0
    ys, xs = np.nonzero(alpha > 0)
    left, top, right, bottom = max(xs.min() - 2, 0), max(ys.min() - 2, 0), xs.max() + 3, ys.max() + 3
    image = Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype('uint8')[top:bottom, left:right], 'RGBA')
    scale = min(1, photo.get('size', 1500) / max(image.size))
    image = image.resize([round(v * scale) for v in image.size], Image.LANCZOS)
    name = f"{photo['probe']}-{photo['planet'].lower()}.webp"
    (ROOT / 'src/photos/small').mkdir(parents=True, exist_ok=True)
    image.save(ROOT / 'src/photos' / name, quality=88, alpha_quality=95, method=6)
    small = image.copy()
    small.thumbnail((SMALL, SMALL), Image.LANCZOS)
    small.save(ROOT / 'src/photos/small' / name, quality=84, alpha_quality=90, method=6)

    place = lambda px, py: [round(float(px - left) * scale, 1), round(float(py - top) * scale, 1)]
    result = dict(
        probe=photo['probe'], planet=photo['planet'], file=name, id=photo['id'], taken=photo['taken'],
        page=f"https://science.nasa.gov/photojournal/{photo['page']}/", credit=photo['credit'],
        width=image.width, height=image.height, centre=place(cx, cy), radius=round(radius * scale, 1), squash=photo['squash'],
        **({'millionKm': photo['million_km']} if 'million_km' in photo else {}),
        **({'filled': True} if 'fill' in photo else {}),
        **({'sun': photo['sun']} if 'sun' in photo else {'pole': pole}),
    )
    if 'rings' in photo:
        result['ringTilt'] = photo['rings'][3]
    print(name, image.size, (ROOT / 'src/photos' / name).stat().st_size // 1024, 'kB')
    return result


data = dict(library='https://images.nasa.gov/', policy=POLICY, photos=[cut(photo) for photo in PHOTOS])
(ROOT / 'src/data/photos.json').write_text(json.dumps(data, indent=2) + '\n')
