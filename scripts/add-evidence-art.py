"""Put Tawan's evidence pictures into the game: <id>.png/.jpg -> public/assets/evidence/<id>.webp (3:2, greyscale).

Usage: python -I scripts/add-evidence-art.py <folder with pictures>   (ids: docs/EVIDENCE_ART_PROMPTS.md)
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

root = Path(__file__).resolve().parent.parent
known = set(re.findall(r"id: '([a-z0-9_]+)', kind: 'photo'", (root / "src/game/evidence.ts").read_text("utf8")))
manifest = root / "src/config/evidenceArt.json"
listed = set(json.loads(manifest.read_text("utf8")))
out = root / "public/assets/evidence"
out.mkdir(parents=True, exist_ok=True)
for f in sorted(Path(sys.argv[1]).iterdir()):
    if f.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
        continue
    if f.stem not in known:
        print("skipped, unknown id:", f.name)
        continue
    im = ImageOps.exif_transpose(Image.open(f)).convert("L")
    ImageOps.fit(im, (1200, 800), Image.LANCZOS).save(out / f"{f.stem}.webp", quality=86)
    listed.add(f.stem)
    print("added", f.stem)
manifest.write_text(json.dumps(sorted(listed), indent=2) + "\n", "utf8")
