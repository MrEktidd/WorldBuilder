"""Build the signed, periodic terrain detail texture from local elevation tiles.

Download the input tiles listed in docs/materials.md into a directory, then
run this with that directory as the first argument. Requires numpy, Pillow
and SciPy. The shipped file is ready to use without Python.
"""

import argparse
import gzip
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


SIZE = 768
PATCH_SIZE = 496
APRON = (PATCH_SIZE - SIZE // 2) // 2
ALPINE = ("cascades", "sierra", "sawatch", "tetons")
HILLS = ("smokies", "adirondacks", "bitterroot", "blueridge")


def detail_patch(path, alpine):
    elevation = np.asarray(Image.open(path), dtype=np.float64)
    fine = gaussian_filter(elevation, 1.15 if alpine else 2.3)
    longwave = gaussian_filter(elevation, 60 if alpine else 44)
    detail = fine - longwave
    scale = max(1, np.percentile(np.abs(detail), 93))
    return np.tanh(detail[:PATCH_SIZE, :PATCH_SIZE] / scale * .88)


def make_tile(source, names, alpine):
    tile = np.zeros((SIZE, SIZE), dtype=np.float64)
    summed_weights = np.zeros_like(tile)
    distance = np.minimum(np.arange(PATCH_SIZE), PATCH_SIZE - 1 - np.arange(PATCH_SIZE))
    taper = .5 - .5 * np.cos(np.pi * np.clip(distance / (2 * APRON), 0, 1))
    weight = np.outer(taper, taper)

    for i, name in enumerate(names):
        patch = detail_patch(source / f"{name}.tif", alpine)
        patch = np.rot90(patch, [0, 1, 3, 2][i])
        x = (np.arange(PATCH_SIZE) + i % 2 * SIZE // 2 - APRON) % SIZE
        y = (np.arange(PATCH_SIZE) + i // 2 * SIZE // 2 - APRON) % SIZE
        tile[np.ix_(y, x)] += weight * patch
        summed_weights[np.ix_(y, x)] += weight

    detail = tile / summed_weights
    return np.round((np.clip(detail, -1, 1) * .5 + .5) * 4095).astype(np.uint16) << 4


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    alpine = make_tile(args.source, ALPINE, True)
    hills = make_tile(args.source, HILLS, False)
    packed = np.stack((alpine >> 8, alpine & 255, hills >> 8, hills & 255), axis=-1).astype(np.uint8)
    args.output.write_bytes(gzip.compress(packed.tobytes(), compresslevel=9, mtime=0))


if __name__ == "__main__":
    main()
