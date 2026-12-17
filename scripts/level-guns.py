"""Level gun photos that were shot at a tilt (bipod guns etc.) -> public/assets/weapons/<ID>.webp in place.

Usage: python -I scripts/level-guns.py
Rotates each listed photo so the bore line is horizontal, refits it on the 900x300 canvas the same way
cutout-guns.py does, and moves that gun's hand-measured mount points (CAL in scripts/gun-mounts.py) with it.
Run scripts/gun-mounts.py afterwards to rebuild src/config/gunMounts.json. Each gun is levelled once:
it is removed from TILT here after the run (edit the list for new photos).
"""
import math, pathlib, re
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H = 900, 300
# measured bore-line angle in the photo (degrees, negative = muzzle rises to the right)
# levelled 2026-12-17: M249 -8.5, RPK -6.0, PKM -5.2, M82 -3.0, M79 -3.0
TILT: dict[str, float] = {}

mounts_py = ROOT / 'scripts/gun-mounts.py'
src = mounts_py.read_text(encoding='utf-8')
for gid, tilt in TILT.items():
    f = ROOT / f'public/assets/weapons/{gid}.webp'
    im = Image.open(f).convert('RGBA')
    # muzzle rises by |tilt| (tilt < 0): turn the photo clockwise by the same amount (PIL: + = counter-clockwise)
    th = math.radians(tilt)
    rot = im.rotate(tilt, resample=Image.BICUBIC, expand=True)
    cx, cy = W / 2, H / 2
    rx, ry = rot.width / 2, rot.height / 2
    box = rot.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    crop = rot.crop(box)
    s = min((W - 20) / crop.width, (H - 16) / crop.height)
    crop = crop.resize((max(1, round(crop.width * s)), max(1, round(crop.height * s))), Image.LANCZOS)
    ox, oy = (W - crop.width) // 2, (H - crop.height) // 2
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.paste(crop, (ox, oy))
    canvas.save(f, 'WEBP', quality=90, method=6)

    # move its mount points the same way: visual CCW by th in y-down coords
    def move(x, y):
        dx, dy = x - cx, y - cy
        nx = dx * math.cos(th) + dy * math.sin(th) + rx
        ny = -dx * math.sin(th) + dy * math.cos(th) + ry
        return round((nx - box[0]) * s + ox), round((ny - box[1]) * s + oy)

    m = re.search(rf"    '{gid}': dict\((.*?)\),\n", src)
    pts = re.findall(r"(\w+)=\((\d+), (\d+)\)", m.group(1))
    new = ', '.join(f'{k}=({move(int(x), int(y))[0]}, {move(int(x), int(y))[1]})' for k, x, y in pts)
    src = src.replace(m.group(0), f"    '{gid}': dict({new}),\n")
    print(gid, f'levelled {tilt:+.1f}°, scale {s:.3f}')
mounts_py.write_text(src, encoding='utf-8')
