"""Tawan's attachment cut-outs -> public/assets/attachments/<id>.webp + src/config/attachmentArt.json

Usage: python -I scripts/cutout-attachments.py [src_dir] [out_dir]
Source files are named by attachment id (e.g. addmodel/attachments_src/t2_reddot.png), drawn per
docs/ATTACHMENT_ART_SPEC.md (90 deg side view, front facing right, 3 px/mm).
 - PNG with transparency: used as is. JPG / PNG on black: alpha from brightness (black = clear).
 - Trimmed to the part, then scaled so its main axis is exactly (real mm x 3) px.
 - Card-only parts (polish_trig, geissele, m855, tungsten_ap, mk318) are fitted into 512x512.
The id list goes to src/config/attachmentArt.json, which art/mountedGun.tsx reads, so new art
shows up on the guns with no code change.
"""
import sys, json, pathlib
import numpy as np
from PIL import Image, ImageFilter

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'addmodel/attachments_src')
OUT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'public/assets/attachments')
LIST = pathlib.Path('src/config/attachmentArt.json')
OUT.mkdir(parents=True, exist_ok=True)
PX_PER_MM = 3
# keep in step with ATTACHMENT_ART in src/art/mountedGun.tsx
ON_GUN = {
    't2_reddot': (70, 'w'), 'eotech_exps3': (100, 'w'), 'g33_combo': (230, 'w'), 'lpvo': (260, 'w'),
    'xm157': (210, 'w'), 'a2_comp': (57, 'w'), 'warcomp': (60, 'w'), 'socom_rc2': (160, 'w'),
    'hyperion': (180, 'w'), 'peq15': (110, 'w'), 'm600': (140, 'w'), 'vfg': (100, 'h'),
    'pmag40': (250, 'h'), 'surefire_60': (210, 'h'),
}
CARD_ONLY = {'polish_trig', 'geissele', 'm855', 'tungsten_ap', 'mk318'}

done = set(json.loads(LIST.read_text())) if LIST.exists() else set()
for f in sorted([*SRC.glob('*.png'), *SRC.glob('*.jpg'), *SRC.glob('*.webp')]):
    pid = f.stem
    if pid not in ON_GUN and pid not in CARD_ONLY:
        print('skip (unknown id)', f.name); continue
    im = Image.open(f)
    if im.mode in ('RGBA', 'LA') and np.asarray(im.getchannel('A')).min() < 250:
        rgba = im.convert('RGBA')
    else:  # on black: brightness is the alpha
        L = im.convert('L').filter(ImageFilter.MedianFilter(3))
        a = np.clip((np.asarray(L, dtype=np.float32) - 18) * 3.0, 0, 255).astype(np.uint8)
        rgba = im.convert('RGB').convert('RGBA'); rgba.putalpha(Image.fromarray(a))
    box = rgba.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if not box:
        print('skip (empty)', f.name); continue
    rgba = rgba.crop(box)
    w, h = rgba.size
    if pid in ON_GUN:
        mm, axis = ON_GUN[pid]
        s = mm * PX_PER_MM / (w if axis == 'w' else h)
        rgba = rgba.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    else:
        rgba.thumbnail((512, 512), Image.LANCZOS)
    rgba.save(OUT / f'{pid}.webp', 'WEBP', quality=90, method=6)
    done.add(pid)
    print('ok', pid, rgba.size)

LIST.write_text(json.dumps(sorted(done), indent=2) + '\n')
print(f'{len(done)} parts listed in {LIST}')
