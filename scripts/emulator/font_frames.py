"""
Photographs every font choice the Android build offers, regular and bold, on an emulator, in the Bottom
band style on the sample plant photo. Prints a contact sheet into the job log as base64.

Usage: font_frames.py app.apk out_dir
"""
import os
import sys
import time

APK, OUT = sys.argv[1:3]
sys.argv = ['drive.py', APK, '/tmp/none', OUT]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drive  # noqa: E402
from PIL import Image, ImageChops, ImageDraw  # noqa: E402

FONTS = ['Clean', 'Classic', 'Modern', 'Display', 'Mono']


def preview_crop(name):
    drive.scroll_to('Your stamp', tries=16, up=False)
    nodes = drive.dump()
    pic = [n for n in drive.match(nodes, 'Your stamp') if n.box[3] - n.box[1] > 100]
    if not pic:
        raise RuntimeError('stamp preview was not in frame')
    img = Image.open(drive.shot(name)).convert('RGB')
    return img.crop(pic[0].box)


def font_chip(name):
    pattern = rf'^{name}$'
    width, height = drive.screen_size()
    for _ in range(15):
        nodes = drive.dump()
        for node in drive.match(nodes, pattern):
            if node.desc and node.box[3] - node.box[1] > 30:
                return node
        # The stamp preview is fixed above the scroll view. Start lower than that preview.
        x = int(width * 0.9)
        drive.shell(f'input swipe {x} {int(height * 0.53)} {x} {int(height * 0.73)} 400')
        time.sleep(1)
    drive.show_tree(nodes, f'finding {name}')
    raise RuntimeError(f'font chip {name} was not visible')


def bold_switch():
    for _ in range(10):
        for node in drive.match(drive.dump(), 'Bold'):
            if node.checkable and node.box[3] - node.box[1] > 8:
                return node
        drive.swipe()
    raise RuntimeError('Bold switch was not found')


def set_bold(want):
    node = bold_switch()
    if node.checked != want:
        drive.tap(node)
    if bold_switch().checked != want:
        raise RuntimeError(f'Bold did not change to {want}')
    time.sleep(3)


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
    drive.scroll_to(r'^Clean$', tries=20)
    for font in FONTS:
        drive.tap(font_chip(font))
        time.sleep(3)
        single = font in ('Modern', 'Mono')
        if not single:
            set_bold(False)
        regular = preview_crop(f'font_{font}_regular')
        if single:
            drive.scroll_to('Size', tries=20)
            if any(n.checkable for n in drive.match(drive.dump(), 'Bold')):
                raise RuntimeError(f'{font} unexpectedly offers Bold')
            heavy = regular
        else:
            set_bold(True)
            heavy = preview_crop(f'font_{font}_bold')
            if regular.size == heavy.size and ImageChops.difference(regular, heavy).getbbox() is None:
                raise RuntimeError(f'{font} regular and bold look identical')
        shown.append((font, regular, heavy, single))
        print(f'photographed {font}, single weight={single}')
    w = max(max(a.size[0], b.size[0]) for _, a, b, _ in shown)
    h = max(max(a.size[1], b.size[1]) for _, a, b, _ in shown)
    scale = min(1.0, 520 / w)
    cw, ch = int(w * scale), int(h * scale)
    sheet = Image.new('RGB', (cw * 2 + 20, (ch + 24) * len(shown)), 'white')
    d = ImageDraw.Draw(sheet)
    for i, (font, a, b, single) in enumerate(shown):
        y = i * (ch + 24)
        d.text((4, y + 4), f'{font}: regular only' if single else f'{font}: left = Bold off, right = Bold on', fill='black')
        sheet.paste(a.resize((cw, ch)), (0, y + 20))
        if not single:
            sheet.paste(b.resize((cw, ch)), (cw + 20, y + 20))
    sheet.save(f'{OUT}/font_sheet.jpg', quality=80)
    drive.emit('font_sheet', sheet, 80)
    print('=================== SUMMARY')
    print(f'SUMMARY fonts photographed: {[f for f, _, _, _ in shown]}')


if __name__ == '__main__':
    drive.adb('wait-for-device')
    main()
