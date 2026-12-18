"""Prepare Tawan's raw attachment renders before scripts/cutout-attachments.py

Usage: python -I scripts/prep-attachment-src.py [raw_dir] [out_dir]
 - paints out brand markings (boxes in MARKS, in the raw 1344x756 render px) so the game ships no real logos
 - stands magazines up (renders come lying flat) and mirrors them so the curve sweeps forward
 - cuts the tall riser off the T2 so it sits low on slides and rails
"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import sys
SRC = sys.argv[1] if len(sys.argv) > 1 else 'addmodel/attachments_raw'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'addmodel/attachments_src'
os_ = __import__('os'); os_.makedirs(OUT, exist_ok=True)
# brand marks to paint out (original image px: x0,y0,x1,y1)
MARKS = {
 'socom_rc2': [(552,296,684,344)],
 'pmag40': [(1180,312,1215,482),(955,428,1045,482)],
 'eotech_exps3': [(442,320,490,390),(668,360,716,426),(932,441,970,479)],
 'g33_combo': [(1075,420,1113,460)],
}
ROTATE = {'pmag40': 90, 'surefire_60': 90}
def inpaint(rgb, mask, iters=400):
    out = rgb.astype(np.float32).copy()
    known = ~mask
    # start from blurred surroundings
    for c in range(3):
        ch = out[...,c]
        for _ in range(iters):
            avg = ndi.uniform_filter(ch, 3)
            ch[mask] = avg[mask]
        out[...,c] = ch
    # a little grain so the patch doesn't read as smooth plastic
    rng = np.random.default_rng(1)
    g = ndi.gaussian_filter(rng.normal(0, 6, mask.shape), 0.7)
    out[mask] += g[mask][:, None]
    return np.clip(out, 0, 255).astype(np.uint8)
import glob, os
for f in sorted(glob.glob(SRC+'/*.png')):
    n = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGBA')
    a = np.asarray(im).copy()
    if n in MARKS:
        m = np.zeros(a.shape[:2], bool)
        for x0,y0,x1,y1 in MARKS[n]: m[y0:y1, x0:x1] = True
        m &= a[...,3] > 200
        a[...,:3] = inpaint(a[...,:3], m)
    im = Image.fromarray(a)
    # T2: drop the tall riser so it sits low on a pistol slide / rifle rail (keep the sight + its base)
    if n == 't2_reddot': im = im.crop((0, 0, im.width, 345))
    if n in ROTATE:
        # lying flat with the feed end on the right: stand it up, then mirror so the curve sweeps forward (right)
        im = im.rotate(ROTATE[n], expand=True, resample=Image.BICUBIC).transpose(Image.FLIP_LEFT_RIGHT)
    im.save(f'{OUT}/{n}.png')
    print('ok', n, im.size)
