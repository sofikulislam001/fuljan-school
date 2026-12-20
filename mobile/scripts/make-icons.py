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

# লঞ্চ স্প্ল্যাশ (অ্যাপ খোলার প্রথম মুহূর্ত): নীল গ্রেডিয়েন্ট + মাঝে লোগো; ডিফল্ট Capacitor স্প্ল্যাশের জায়গায়
import glob
for sp in glob.glob(os.path.join(res, 'drawable*', 'splash.png')):
    W, H = Image.open(sp).size
    mask = Image.linear_gradient('L').resize((W, H))          # ওপর (কালো) → নিচ (সাদা)
    bg = Image.composite(Image.new('RGB', (W, H), (0x0a, 0x21, 0x66)), Image.new('RGB', (W, H), (0x2a, 0x63, 0xee)), mask)
    d = int(min(W, H) * 0.34)
    lg = circle(logo, d)
    ring = Image.new('RGBA', (d + 12, d + 12), (255, 255, 255, 0))
    ImageDraw.Draw(ring).ellipse((0, 0, d + 11, d + 11), fill=(255, 255, 255, 255))
    bg.paste(ring, ((W - d - 12) // 2, (H - d - 12) // 2), ring)
    bg.paste(lg, ((W - d) // 2, (H - d) // 2), lg)
    bg.save(sp)
print('✔ আইকন ও স্প্ল্যাশ তৈরি হয়েছে')
