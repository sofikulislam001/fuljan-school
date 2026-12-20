"""স্কুলের লোগো থেকে Android লঞ্চার আইকন ও স্প্ল্যাশ তৈরি (cap add android-এর পরে চালাতে হয়)।
লোগোটি চারকোণা ছবি (ফিতের কোণা প্রান্তে লাগানো), তাই বৃত্তে না কেটে পুরো ছবিটাই রাখা হয়।"""
import glob
import os
import re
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

def rounded(img, size, radius_frac=0.22):
    img = img.resize((size, size), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=int(size * 4 * radius_frac), fill=255)
    img.putalpha(mask.resize((size, size), Image.LANCZOS))
    return img

def edge_color(img):
    px = img.load(); n = img.size[0]; pts = []
    for i in range(0, n, 4):
        pts += [px[i, 0], px[i, n - 1], px[0, i], px[n - 1, i]]
    return tuple(sum(p[k] for p in pts) // len(pts) for k in range(3))

bgc = edge_color(logo)
hexbg = '#%02X%02X%02X' % bgc

# dpi -> লঞ্চার আইকনের px, অ্যাডাপটিভ ফোরগ্রাউন্ডের px (108dp)
sizes = {'mdpi': (48, 108), 'hdpi': (72, 162), 'xhdpi': (96, 216), 'xxhdpi': (144, 324), 'xxxhdpi': (192, 432)}
for dpi, (icon, fg) in sizes.items():
    d = os.path.join(res, f'mipmap-{dpi}')
    os.makedirs(d, exist_ok=True)
    sq = rounded(logo, icon)
    sq.save(os.path.join(d, 'ic_launcher.png'))
    rnd = Image.new('RGBA', (icon, icon), (0, 0, 0, 0))
    m = Image.new('L', (icon * 4, icon * 4), 0); ImageDraw.Draw(m).ellipse((0, 0, icon * 4 - 1, icon * 4 - 1), fill=255)
    base = Image.new('RGBA', (icon, icon), bgc + (255,)); base.putalpha(m.resize((icon, icon), Image.LANCZOS))
    inner = int(icon * 0.74); base.alpha_composite(rounded(logo, inner, 0.18), ((icon - inner) // 2, (icon - inner) // 2))
    base.save(os.path.join(d, 'ic_launcher_round.png'))
    # অ্যাডাপটিভ আইকন: নিরাপদ এলাকা ~৬৬%, পুরো লোগো দেখা যায়
    canvas = Image.new('RGBA', (fg, fg), (0, 0, 0, 0))
    inner = int(fg * 0.64)
    canvas.alpha_composite(rounded(logo, inner, 0.16), ((fg - inner) // 2, (fg - inner) // 2))
    canvas.save(os.path.join(d, 'ic_launcher_foreground.png'))

vals = os.path.join(res, 'values')
os.makedirs(vals, exist_ok=True)
with open(os.path.join(vals, 'ic_launcher_background.xml'), 'w', encoding='utf-8') as f:
    f.write(f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{hexbg}</color>\n</resources>\n')

# লঞ্চ স্প্ল্যাশ (পুরনো অ্যান্ড্রয়েড): নীল গ্রেডিয়েন্ট + মাঝে পুরো লোগো
for sp in glob.glob(os.path.join(res, 'drawable*', 'splash.png')):
    W, H = Image.open(sp).size
    mask = Image.linear_gradient('L').resize((W, H))
    bg = Image.composite(Image.new('RGB', (W, H), (0x0a, 0x21, 0x66)), Image.new('RGB', (W, H), (0x2a, 0x63, 0xee)), mask).convert('RGBA')
    d = int(min(W, H) * 0.36)
    pad = max(4, d // 40)
    plate = Image.new('RGBA', (d + 2 * pad, d + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(plate).rounded_rectangle((0, 0, d + 2 * pad - 1, d + 2 * pad - 1), radius=int((d + 2 * pad) * 0.22), fill=(255, 255, 255, 255))
    bg.alpha_composite(plate, ((W - d - 2 * pad) // 2, (H - d - 2 * pad) // 2))
    bg.alpha_composite(rounded(logo, d), ((W - d) // 2, (H - d) // 2))
    bg.convert('RGB').save(sp)

# অ্যান্ড্রয়েড ১২+ স্প্ল্যাশ: আইকন গোল মাস্কে কাটা পড়ে, তাই লোগো বৃত্তের ভেতরে ধরে এমন মাপে (২৮৮dp ক্যানভাসে ~১৩৬dp)
icon_dir = os.path.join(res, 'drawable')
os.makedirs(icon_dir, exist_ok=True)
C = 960
si = Image.new('RGBA', (C, C), (0, 0, 0, 0))
si.alpha_composite(rounded(logo, 440, 0.2), ((C - 440) // 2, (C - 440) // 2))
si.save(os.path.join(icon_dir, 'splash_icon.png'))

for st in glob.glob(os.path.join(vals, 'styles.xml')):
    x = open(st, encoding='utf-8').read()
    m = re.search(r'(<style name="AppTheme\.NoActionBarLaunch"[^>]*>)(.*?)(</style>)', x, re.S)
    if m and 'windowSplashScreenBackground' not in x:
        add = '\n        <item name="windowSplashScreenBackground">#0E2F8F</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>\n    '
        x = x[:m.end(2)] + add + x[m.end(2):]
        open(st, 'w', encoding='utf-8').write(x)
        print('✔ স্প্ল্যাশ থিম সেট হয়েছে')
    else:
        print('⚠ স্প্ল্যাশ থিম খুঁজে পাওয়া যায়নি (বা আগে থেকেই সেট)')
print('✔ আইকন ও স্প্ল্যাশ তৈরি হয়েছে')
