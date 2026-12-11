"""
Photographs every font choice the Android build offers, regular and bold, on an emulator, in the Bottom
band style on the sample plant photo. Prints a contact sheet into the job log as base64.

Usage: font_frames.py app.apk out_dir
"""
import os
import re
import sys
import time

APK, OUT = sys.argv[1:3]
sys.argv = ['drive.py', APK, '/tmp/none', OUT]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drive  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

FONTS = ['Clean', 'Classic', 'Modern', 'Display', 'Mono']


def preview_crop(name):
    nodes = drive.dump()
    pic = [n for n in drive.match(nodes, 'Your stamp') if n.box[3] - n.box[1] > 100]
    path = drive.shot(name)
    img = Image.open(path).convert('RGB')
    if pic:
        x0, y0, x1, y1 = pic[0].box
        return img.crop((x0, y0, x1, y1))
    return img.crop((0, 0, img.size[0], img.size[1] // 3))


def main():
    drive.SDK = int(drive.shell('getprop ro.build.version.sdk').strip())
    print(f'Android {drive.shell("getprop ro.build.version.release").strip()} API {drive.SDK}')
    for k in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'):
        drive.shell(f'settings put global {k} 0')
    for ime in drive.shell('ime list -s').split():
        drive.shell(f'ime disable {ime}')
    drive.adb('install', '-r', APK, check=True, timeout=600)
    drive.onboard()
    drive.tap(drive.scroll_to('Change how your stamp looks'))
    drive.wait_for('Your stamp', 60)
    drive.tap(drive.scroll_to('Bottom band'))
    time.sleep(3)
    shown = []
    for font in FONTS:
        node = drive.scroll_to(rf'^{font}$', tries=20)
        drive.tap(node)
        time.sleep(3)
        regular = preview_crop(f'font_{font}_regular')
        bold = drive.scroll_to(r'^Bold$', tries=6)
        drive.tap(bold)
        time.sleep(3)
        heavy = preview_crop(f'font_{font}_toggled')
        drive.tap(drive.scroll_to(r'^Bold$', tries=6))
        time.sleep(1)
        shown.append((font, regular, heavy))
        print(f'photographed {font}')
    w = max(max(a.size[0], b.size[0]) for _, a, b in shown)
    h = max(max(a.size[1], b.size[1]) for _, a, b in shown)
    scale = min(1.0, 520 / w)
    cw, ch = int(w * scale), int(h * scale)
    sheet = Image.new('RGB', (cw * 2 + 20, (ch + 24) * len(shown)), 'white')
    d = ImageDraw.Draw(sheet)
    for i, (font, a, b) in enumerate(shown):
        y = i * (ch + 24)
        d.text((4, y + 4), f'{font}: left = as saved, right = Bold switch flipped', fill='black')
        sheet.paste(a.resize((cw, ch)), (0, y + 20))
        sheet.paste(b.resize((cw, ch)), (cw + 20, y + 20))
    sheet.save(f'{OUT}/font_sheet.jpg', quality=80)
    drive.emit('font_sheet', sheet, 80)
    print('=================== SUMMARY')
    print(f'SUMMARY fonts photographed: {[f for f, _, _ in shown]}')


if __name__ == '__main__':
    drive.adb('wait-for-device')
    main()
