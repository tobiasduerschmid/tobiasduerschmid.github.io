"""Join numbered pictures name.0.jpg, name.1.jpg ... into name.jpg: python3 strip.py name.jpg"""
import sys
from pathlib import Path
from PIL import Image
out = Path(sys.argv[1])
shots = [Image.open(p) for p in sorted(out.parent.glob(out.stem+'.[0-9]*.jpg'), key=lambda p: int(p.suffixes[-2][1:]))]
page = Image.new('RGB', (sum(s.width for s in shots), shots[0].height))
x = 0
for s in shots:
    page.paste(s, (x, 0)); x += s.width
page.save(out, quality=92)
