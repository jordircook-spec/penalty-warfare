"""The two pictures people tap to watch: a moment of each film with a play sign. poster.py <seconds>   (writes docs/readme/trailer-phone.jpg and trailer-pc.jpg)"""
import subprocess, sys
from PIL import Image, ImageDraw, ImageFilter

at = sys.argv[1] if len(sys.argv) > 1 else '84.6'
for shape, wide, r, y in (('phone', 540, 58, .66), ('pc', 1280, 62, .70)):
    out = f'docs/readme/trailer-{shape}.jpg'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', at, '-i', f'promo/mythara-trailer-{shape}.mp4', '-frames:v', '1', '-vf', f'scale={wide}:-2', '-q:v', '2', out], check=True)
    a = Image.open(out).convert('RGB'); w, h = a.size; cx, cy = w // 2, int(h * y); k = 4; q = r * k
    def cut(draw):
        m = Image.new('L', (q * 2, q * 2)); draw(ImageDraw.Draw(m)); return m.resize((r * 2, r * 2), Image.LANCZOS)
    dim = Image.new('L', (w, h)); ImageDraw.Draw(dim).ellipse((cx - r - 6, cy - r - 2, cx + r + 6, cy + r + 10), fill=150)
    a = Image.composite(Image.new('RGB', (w, h)), a, dim.filter(ImageFilter.GaussianBlur(12)))
    a.paste((233, 198, 119), (cx - r, cy - r), cut(lambda d: d.ellipse((8, 8, q * 2 - 8, q * 2 - 8), fill=255)))
    a.paste((28, 18, 6), (cx - r, cy - r), cut(lambda d: d.polygon([(q * .7, q * .52), (q * .7, q * 1.48), (q * 1.52, q)], fill=255)))
    a.save(out, quality=88)
