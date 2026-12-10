"""
Photographs the paywall of a release build on an emulator, first run included, and prints the frames
into the job log as base64 so they can be read without downloading anything.

Usage: paywall_frame.py app.apk out_dir label
label is "real" for the shipped build, which has no store on an emulator, or "proof" for the layout
proof build, whose prices are placeholders. The frames carry that label in their names.
"""
import io
import os
import re
import sys
import time

APK, OUT, LABEL = sys.argv[1:4]
sys.argv = ['drive.py', APK, '/tmp/none', OUT]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drive  # noqa: E402
from PIL import Image  # noqa: E402


def texts():
    return [n.text for n in drive.dump() if n.text]


def main():
    drive.SDK = int(drive.shell('getprop ro.build.version.sdk').strip())
    print(f'Android {drive.shell("getprop ro.build.version.release").strip()} API {drive.SDK} label={LABEL}')
    for k in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'):
        drive.shell(f'settings put global {k} 0')
    for ime in drive.shell('ime list -s').split():
        drive.shell(f'ime disable {ime}')
    drive.adb('install', '-r', APK, check=True, timeout=600)
    drive.onboard()
    drive.tap(drive.scroll_to('Settings|Settings.*Profile, plan, and privacy'))
    drive.tap(drive.scroll_to('See plans'))
    # Give the store its time. The real build never gets a price on an emulator, so it settles on the
    # "could not be reached" message. The proof build shows its placeholder prices at once.
    want = r'.*\$29\.99.*' if LABEL == 'proof' else r'.*could not be reached.*'
    drive.wait_for(want, 90)
    time.sleep(2)
    frames = []
    seen = []
    for i in range(4):
        p = drive.shot(f'paywall_{LABEL}_{i}')
        frames.append(p)
        page = texts()
        seen.append(page)
        print(f'--- frame {i} text')
        for t in page:
            print('    ' + t)
        joined = ' | '.join(sum(seen, []))
        if re.search(r'privacy policy', joined, re.I) and i > 0:
            break
        drive.swipe()
        time.sleep(1)
    for i, p in enumerate(frames):
        img = Image.open(p).convert('RGB')
        print(f'frame {i}: {img.size[0]}x{img.size[1]}')
        drive.emit(f'paywall_{LABEL}_{i}', img, 82)
    joined = ' | '.join(sum(seen, []))
    print('=================== SUMMARY')
    for line in (
        f'label: {LABEL}',
        f'title shown: {[t for t in sum(seen, []) if t in ("Choose a plan", "You have used your free stamps")][:1]}',
        f'prices on screen: {sorted(set(re.findall(r"[$]\d+(?:\.\d\d)? a (?:month|year)", joined)))}',
        f'names Google Play account: {"Google Play account" in joined}',
        f'names Apple or App Store: {bool(re.search(r"apple|app store", joined, re.I))}',
        f'mentions lifetime or once: {bool(re.search(r"lifetime|pay once|buy it once", joined, re.I))}',
        f'privacy link shown: {bool(re.search(r"Privacy Policy", joined))}',
        f'terms link shown: {"Terms of use" in joined}',
        f'store unreachable message shown: {"could not be reached" in joined.lower()}',
    ):
        print('SUMMARY ' + line)


if __name__ == '__main__':
    drive.adb('wait-for-device')
    main()
