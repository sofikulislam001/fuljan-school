"""স্কুলের লোগো থেকে Android লঞ্চার আইকন তৈরি (cap add android-এর পরে চালাতে হয়)।"""
import os
import sys
from PIL import Image, ImageDraw

here = os.path.dirname(os.path.abspath(__file__))
res = os.path.join(here, '..', 'android', 'app', 'src', 'main', 'res')
if not os.path.isdir(res):
    sys.exit('android/app/src/main/res পাওয়া যায়নি — আগে `npx cap add android` চালান')

logo = Image.open(os.path.join(here, 'logo.jpg')).convert('RGB')
w, h = logo.size
s = min(w, h)
logo = logo.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2))

# dpi -> লঞ্চার আইকনের px, অ্যাডাপটিভ ফোরগ্রাউন্ডের px (108dp)
sizes = {'mdpi': (48, 108), 'hdpi': (72, 162), 'xhdpi': (96, 216), 'xxhdpi': (144, 324), 'xxxhdpi': (192, 432)}

def circle(img, size):
    img = img.resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out

for dpi, (icon, fg) in sizes.items():
    d = os.path.join(res, f'mipmap-{dpi}')
    os.makedirs(d, exist_ok=True)
    c = circle(logo, icon)
    c.save(os.path.join(d, 'ic_launcher.png'))
    c.save(os.path.join(d, 'ic_launcher_round.png'))
    # অ্যাডাপটিভ আইকন: মাঝের ~61% নিরাপদ এলাকা
    canvas = Image.new('RGBA', (fg, fg), (0, 0, 0, 0))
    inner = int(fg * 0.61)
    canvas.paste(circle(logo, inner), ((fg - inner) // 2, (fg - inner) // 2))
    canvas.save(os.path.join(d, 'ic_launcher_foreground.png'))

# অ্যাডাপটিভ আইকনের ব্যাকগ্রাউন্ড: সাদা
vals = os.path.join(res, 'values')
os.makedirs(vals, exist_ok=True)
with open(os.path.join(vals, 'ic_launcher_background.xml'), 'w', encoding='utf-8') as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n')
print('✔ আইকন তৈরি হয়েছে')
