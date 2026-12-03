"""Cut Tawan's thermal gun shots out of their backgrounds -> public/assets/weapons/<ID>.webp

Usage: python -I scripts/cutout-guns.py [src_dir] [out_dir]
Source files are named by weapon ID (e.g. addmodel/guns_src/M4.jpg).
Mask: bright-hot seed (the gun) grown into the warm halo connected to it, largest blob only,
so the grass/table behind never survives. Output is a transparent 3:1 canvas.
"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'addmodel/guns_src')
OUT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'public/assets/weapons')
OUT.mkdir(parents=True, exist_ok=True)
W, H = 900, 300
# per-gun grow threshold: guns photographed cooler (darker polymer) need a lower floor
GROW = {'G19': 96}

for f in sorted(SRC.glob('*.jpg')):
    im = Image.open(f).convert('L')
    L = np.asarray(im.filter(ImageFilter.MedianFilter(5)), dtype=np.float32)
    seed = L > 172
    seed = ndi.binary_opening(seed, iterations=2)
    lab, n = ndi.label(seed)
    if n == 0:
        print('skip', f.name); continue
    sizes = ndi.sum(seed, lab, range(1, n + 1))
    big = sizes.max()
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > big * 0.04])
    grow = ndi.binary_propagation(keep, mask=L > GROW.get(f.stem, 128))
    grow = ndi.binary_closing(grow, iterations=3)
    # drop any loose islands that survived the closing
    lab, n = ndi.label(grow)
    sizes = ndi.sum(grow, lab, range(1, n + 1))
    grow = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > sizes.max() * 0.03])
    # plug small pin-holes inside the body, but keep real openings (trigger guard, stock cut-outs)
    holes = ndi.binary_fill_holes(grow) & ~grow
    hl, hn = ndi.label(holes)
    if hn:
        hs = ndi.sum(holes, hl, range(1, hn + 1))
        grow = grow | np.isin(hl, [i + 1 for i, s in enumerate(hs) if s < grow.sum() * 0.004])
    soft = ndi.gaussian_filter(grow.astype(np.float32), 1.2)
    alpha = np.clip(soft * 1.6 - 0.3, 0, 1)

    ys, xs = np.where(grow)
    pad = 12
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad, L.shape[0])
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad, L.shape[1])
    rgb = np.asarray(Image.open(f).convert('L'), dtype=np.float32)
    lum = np.clip((rgb - 40) * 1.12, 0, 255)  # slight contrast lift so it pops on black
    rgba = np.dstack([lum, lum, lum, alpha * 255]).astype(np.uint8)[y0:y1, x0:x1]
    crop = Image.fromarray(rgba, 'RGBA')
    s = min((W - 20) / crop.width, (H - 16) / crop.height)
    crop = crop.resize((max(1, round(crop.width * s)), max(1, round(crop.height * s))), Image.LANCZOS)
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.paste(crop, ((W - crop.width) // 2, (H - crop.height) // 2))
    out = OUT / (f.stem + '.webp')
    canvas.save(out, 'WEBP', quality=84, method=6)
    print(f.stem, out.stat().st_size // 1024, 'KB')
