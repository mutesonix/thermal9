"""Measure attachment mount points on the thermal gun photos -> src/config/gunMounts.json

Usage: python -I scripts/gun-mounts.py
Reads public/assets/weapons/<ID>.webp (900x300 transparent) and the real-proportion part layout in
src/art/weaponSvg.tsx (SPECS: overall length L, receiver, handguard, grip, magwell, rail, in metres).
The gun's alpha bounding box spans L, so metres map to pixels; heights come from the photo's own
silhouette (top / bottom profile at that x). Output per gun, in canvas fractions (0..1):
  mmPerPx  real millimetres per canvas pixel (attachment art is 3 px/mm, scaled by this)
  slots    {slot: {x, y, edge}} edge = which side of the art sits on the point (bottom/top/left)
Hand fixes go in src/config/gunMounts.overrides.json (merged at runtime, never overwritten).
"""
import json, pathlib, re
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H = 900, 300
src = (ROOT / 'src/art/weaponSvg.tsx').read_text(encoding='utf-8')
specs = {}
for m in re.finditer(r"^\s{2}([A-Z0-9]+): \{ (L: .*?) \},?$", src, re.M):
    body = m.group(2)
    def num(k, d=None):
        mm = re.search(rf"\b{k}: ([0-9.]+)", body)
        return float(mm.group(1)) if mm else d
    def pair(k):
        mm = re.search(rf"\b{k}: \[([0-9.]+), ([0-9.]+)\]", body)
        return (float(mm.group(1)), float(mm.group(2))) if mm else None
    specs[m.group(1)] = dict(L=num('L'), stockLen=num('stockLen', 0), recv=pair('recv'), recvH=num('recvH', 0.05), grip=num('grip', 0),
                             magX=num('magX', 0), magLen=num('magLen', 0), hg=pair('hg'), rail=pair('rail'), slide='slide: true' in body)


# Hand-measured mount points (canvas px on the 900x300 photo), checked on a grid sheet.
# Auto-detection below is only the fallback for a new photo; add a line here once you've measured it.
CAL = {
    'AK74': dict(muzzle=(880, 76), optic=(340, 33), rail=(580, 36), underbarrel=(565, 100), magazine=(410, 105), trigger=(350, 115), ammo=(440, 60), stock=(90, 100)),
    'BEN': dict(muzzle=(880, 85), optic=(330, 68), rail=(700, 72), trigger=(355, 140), ammo=(400, 90), stock=(60, 160)),
    'CG84': dict(optic=(600, 55), rail=(720, 55)),
    'G19': dict(muzzle=(643, 57), optic=(380, 22), rail=(578, 100), trigger=(430, 138), ammo=(450, 45)),
    'H416': dict(muzzle=(782, 86), optic=(420, 55), rail=(640, 55), underbarrel=(610, 110), magazine=(465, 162), trigger=(395, 150), ammo=(440, 90), stock=(190, 120)),
    'SAK357': dict(muzzle=(678, 57), optic=(400, 30), rail=(560, 88), trigger=(371, 135), ammo=(400, 70)),
    'M2': dict(muzzle=(880, 87), optic=(230, 45), rail=(420, 62), ammo=(340, 150)),
    'M249': dict(muzzle=(836, 56), optic=(380, 78), rail=(600, 92), ammo=(400, 150), stock=(120, 170)),
    'M32': dict(optic=(560, 52), rail=(700, 48)),
    'M4': dict(muzzle=(867, 89), optic=(360, 52), rail=(600, 60), underbarrel=(575, 115), magazine=(420, 160), trigger=(345, 160), ammo=(400, 90), stock=(100, 105)),
    'M79': dict(optic=(520, 68), rail=(720, 48)),
    'M82': dict(muzzle=(880, 65), optic=(420, 56), rail=(600, 55), trigger=(285, 145), ammo=(350, 100), stock=(80, 120)),
    'M870': dict(optic=(250, 24), rail=(650, 25), trigger=(195, 130), ammo=(300, 60)),
    'M9A4': dict(muzzle=(650, 47), optic=(430, 35), rail=(560, 100), trigger=(420, 140), ammo=(470, 55)),
    'MP5': dict(muzzle=(770, 76), optic=(430, 45), rail=(620, 52), underbarrel=(580, 98), magazine=(535, 135), trigger=(450, 160), ammo=(480, 75), stock=(200, 95)),
    'PKM': dict(muzzle=(858, 57), optic=(330, 80), rail=(620, 95), ammo=(440, 215), stock=(100, 140)),
    'RPK': dict(muzzle=(845, 50), optic=(300, 85), rail=(580, 58), ammo=(330, 110), stock=(100, 175)),
    'SPEAR': dict(muzzle=(880, 100), optic=(380, 57), rail=(650, 62), underbarrel=(600, 103), magazine=(418, 170), trigger=(340, 165), ammo=(400, 90), stock=(100, 100)),
    'SR25': dict(muzzle=(880, 80), optic=(390, 42), rail=(630, 46), underbarrel=(600, 108), magazine=(402, 152), trigger=(335, 145), ammo=(380, 80), stock=(80, 110)),
    'VEC': dict(muzzle=(765, 75), optic=(480, 25), rail=(590, 24), underbarrel=(580, 100), magazine=(455, 182), trigger=(385, 95), ammo=(470, 60), stock=(165, 95)),
}
EDGE = dict(muzzle='left', optic='bottom', rail='bottom', underbarrel='top', magazine='top', trigger='center', ammo='center', stock='center')
# launchers have no part layout in weaponSvg: real overall length in metres for the mm scale
LEN = {'CG84': 1.07, 'M32': 0.81, 'M79': 0.73}

out = {}
for f in sorted((ROOT / 'public/assets/weapons').glob('*.webp')):
    gid = f.stem
    sp = specs.get(gid)
    a = np.asarray(Image.open(f).convert('RGBA'))[:, :, 3] > 110
    ys, xs = np.where(a)
    x0, x1 = xs.min(), xs.max()
    if not sp:
        if gid not in CAL or gid not in LEN:
            print('no spec', gid); continue
        mm = LEN[gid] * 1000 / (x1 - x0)
        out[gid] = {'mmPerPx': round(mm, 4), 'slots': {k: {'x': round(v[0] / W, 4), 'y': round(v[1] / H, 4), 'edge': EDGE[k]} for k, v in CAL[gid].items()}}
        print(gid, f'{mm:.3f} mm/px (calibrated)')
        continue
    L = sp['L']
    px_per_m = (x1 - x0) / L
    mm_per_px = 1000 / px_per_m
    X = lambda m: int(round(x0 + m * px_per_m))
    def col(x):
        x = int(min(max(x, x0), x1))
        c = np.where(a[:, max(x - 2, 0):x + 3].any(axis=1))[0]
        return (c.min(), c.max()) if len(c) else (H // 2, H // 2)
    def top(x): return col(x)[0]
    def bot(x): return col(x)[1]
    w = x1 - x0
    topp = np.array([top(x) for x in range(W)])
    botp = np.array([bot(x) for x in range(W)])
    def med(arr, x, r=18):
        x = int(x)
        seg = arr[max(x0, x - r):min(x1, x + r) + 1]
        return float(np.median(seg)) if len(seg) else float(arr[x])
    # muzzle: right-most columns, vertical centre of the bore
    rc = np.where(a[:, x1 - 6:x1 + 1].any(axis=1))[0]
    slots = {'muzzle': {'x': x1 - 2, 'y': float(rc.mean()), 'edge': 'left'}}
    # body baseline = typical underside of receiver / handguard in the middle of the gun
    mid = botp[x0 + int(w * 0.3):x0 + int(w * 0.75)]
    base = float(np.percentile(mid, 20))
    # downward protrusions (pistol grip, magazine, trigger guard) below that baseline
    deep = botp > base + 0.12 * H
    runs, cur = [], None
    for x in range(x0, x1 + 1):
        if deep[x] and cur is None:
            cur = x
        if (not deep[x] or x == x1) and cur is not None:
            if x - cur > 12:
                runs.append((cur, x))
            cur = None
    runs = [r for r in runs if x0 + w * 0.15 < (r[0] + r[1]) / 2 < x0 + w * 0.8]
    if sp['slide']:  # handguns: optic on the slide, light under the dust-cover rail
        ox = x0 + w * 0.40
        slots['optic'] = {'x': ox, 'y': med(topp, ox, 8), 'edge': 'bottom'}
        rx = x0 + w * 0.80
        slots['rail'] = {'x': rx, 'y': med(botp, rx, 6), 'edge': 'top'}
        gx = x0 + w * 0.52
        slots['trigger'] = {'x': gx, 'y': med(topp, gx) + (base - med(topp, gx)) * 0.9, 'edge': 'center'}
        slots['ammo'] = {'x': x0 + w * 0.62, 'y': med(topp, x0 + w * 0.62) + 10, 'edge': 'center'}
    else:
        grip = runs[0] if runs else (x0 + int(w * 0.3), x0 + int(w * 0.36))
        mag = runs[-1] if len(runs) > 1 else (grip[1] + int(w * 0.08), grip[1] + int(w * 0.16))
        magx = (mag[0] + mag[1]) / 2
        if sp['magLen']:
            slots['magazine'] = {'x': magx, 'y': base, 'edge': 'top'}
        front = magx + (x1 - magx) * 0.18
        ox = (grip[1] + magx) / 2 + w * 0.02
        slots['optic'] = {'x': ox, 'y': med(topp, ox, 14), 'edge': 'bottom'}
        rx = magx + (x1 - magx) * 0.5
        slots['rail'] = {'x': rx, 'y': med(topp, rx, 30), 'edge': 'bottom'}
        ux = magx + (x1 - magx) * 0.36
        slots['underbarrel'] = {'x': ux, 'y': med(botp, ux, 20), 'edge': 'top'}
        if sp['stockLen']:
            sx = x0 + w * 0.09
            slots['stock'] = {'x': sx, 'y': (med(topp, sx) + med(botp, sx)) / 2, 'edge': 'center'}
        gx = (grip[1] + mag[0]) / 2
        slots['trigger'] = {'x': gx, 'y': base + 6, 'edge': 'center'}
        ex = (ox + magx) / 2
        slots['ammo'] = {'x': ex, 'y': med(topp, ex) + (base - med(topp, ex)) * 0.4, 'edge': 'center'}
    if gid in CAL:  # measured by hand: use those points
        slots = {k: {'x': v[0], 'y': v[1], 'edge': EDGE[k] if not (sp['slide'] and k == 'rail') else 'top'} for k, v in CAL[gid].items()}
    out[gid] = {
        'mmPerPx': round(mm_per_px, 4),
        'slots': {k: {'x': round(float(v['x']) / W, 4), 'y': round(float(v['y']) / H, 4), 'edge': v['edge']} for k, v in slots.items()},
    }
    print(gid, f'{mm_per_px:.3f} mm/px', ' '.join(f"{k}@{int(v['x'])},{int(v['y'])}" for k, v in slots.items()))

p = ROOT / 'src/config/gunMounts.json'
# photos shot at a tilt: parts are rotated to match (degrees, + = clockwise)
ANGLE = {'M249': -8.5}
for gid, a in ANGLE.items():
    if gid in out:
        out[gid]['angle'] = a
p.write_text(json.dumps(out, indent=1) + '\n', encoding='utf-8')
print('wrote', p, len(out), 'guns')
