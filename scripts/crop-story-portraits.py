"""Cut the 3x2 expression sheets of the story characters into square dialogue portraits.

Usage: python scripts/crop-story-portraits.py <dir with <speaker>_faces.jpg> [public/assets/story]
Prompts for the sheets (panel order = MOODS): CHARACTER_PROMPTS.md in the project files.
"""
import sys
from pathlib import Path
from PIL import Image

# panel order: top row left to right, then bottom row
MOODS = {
    "thana": ["neutral", "command", "worried", "rage", "grief", "faint_smile"],
    "dao": ["neutral", "warm", "afraid", "hiding", "sorry", "resolve"],
    "sak": ["neutral", "laugh", "shout", "shocked", "worried", "determined"],
    "pakorn": ["neutral", "kind", "concerned", "cold", "annoyed", "triumph"],
    "pim": ["neutral", "whisper", "guilt", "panic", "urgent", "relief"],
}
# head crop inside a panel: left, top, size (fractions of the panel)
CROP = {
    "thana": (0.20, 0.03, 0.66),
    "dao": (0.21, 0.03, 0.66),
    "sak": (0.12, 0.03, 0.80),
    "pakorn": (0.17, 0.03, 0.70),
    "pim": (0.12, 0.03, 0.72),
}


def main() -> None:
    src = Path(sys.argv[1])
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "public/assets/story")
    out.mkdir(parents=True, exist_ok=True)
    for who, moods in MOODS.items():
        sheet = Image.open(src / f"{who}_faces.jpg").convert("RGB")
        pw, ph = sheet.width / 3, sheet.height / 2
        x, y, size = CROP[who]
        for i, mood in enumerate(moods):
            left = (i % 3 + x) * pw
            top = (i // 3 + y) * ph
            side = size * pw
            box = tuple(round(v) for v in (left, top, left + side, top + side))
            # The art is monochrome; dropping chroma removes the model's stray colour specks.
            sheet.crop(box).convert("L").convert("RGB").save(out / f"{who}-{mood}.webp", quality=90, method=6)


if __name__ == "__main__":
    main()
