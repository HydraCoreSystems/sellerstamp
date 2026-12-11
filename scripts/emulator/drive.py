"""
Drives a release build on an Android emulator through the screens a seller uses, and checks the files
it saves. No secrets and no account. Everything it finds is printed to the job log, ending with a
SUMMARY block, and a small contact sheet is printed as base64 so it can be looked at from the log.

Usage: drive.py app.apk photo_dir out_dir
"""
import base64
import io
import json
import os
import re
import subprocess
import sys
import time
import traceback
import xml.etree.ElementTree as ET

from PIL import Image, ImageChops, ImageDraw, ImageOps, ImageStat

APK, PHOTOS, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
PKG = json.load(open('src/core/brand.json'))['androidPackage']
STYLES = ['Wax Seal', 'Bottom band', 'Top band', 'Across', 'Corner mark', 'Tiled', 'Badge']
SOURCES = {  # name: (file, size the stamped copy must have)
    'A': ('a_landscape.jpg', (4032, 3024)),
    'B': ('b_portrait.jpg', (3000, 4000)),
    'C': ('c_exif_rotated.jpg', (2992, 4000)),
    'D': ('d_50mp.jpg', (8160, 6120)),
}
SUMMARY = []
# On Android 12 and older the system picker cannot be driven into selecting several files with injected
# taps, so there each style stamps one photo, taking the four in turn.
ONE_AT_A_TIME_UP_TO = 32


def note(line):
    print(line, flush=True)
    SUMMARY.append(line)


def adb(*args, check=False, binary=False, timeout=120):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=timeout)
    if check and r.returncode:
        raise RuntimeError(f'adb {args}: {r.stderr.decode(errors="replace")}')
    return r.stdout if binary else r.stdout.decode(errors='replace')


def shell(cmd, **kw):
    return adb('shell', cmd, **kw)


SDK = 0


class Node:
    def __init__(self, e):
        self.text = e.get('text', '')
        self.desc = e.get('content-desc', '')
        self.rid = e.get('resource-id', '')
        self.cls = e.get('class', '')
        self.pkg = e.get('package', '')
        self.checkable = e.get('checkable') == 'true'
        self.checked = e.get('checked') == 'true'
        self.enabled = e.get('enabled') == 'true'
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', e.get('bounds', '[0,0][0,0]')))
        self.box = (x1, y1, x2, y2)
        self.center = ((x1 + x2) // 2, (y1 + y2) // 2)


def dump():
    for _ in range(6):
        shell('rm -f /sdcard/ui.xml')
        shell('uiautomator dump /sdcard/ui.xml')
        xml = shell('cat /sdcard/ui.xml')
        if xml.startswith('<?xml'):
            return [Node(e) for e in ET.fromstring(xml.encode()).iter('node')]
        time.sleep(2)
    return []


def show_tree(nodes, title):
    print(f'--- screen: {title}')
    for n in nodes:
        if n.text or n.desc:
            print(f'    text={n.text!r} desc={n.desc!r} id={n.rid!r} box={n.box}')
    sys.stdout.flush()


def match(nodes, pattern):
    rx = re.compile(pattern, re.I | re.S)
    return [n for n in nodes if rx.fullmatch(n.text or '') or rx.fullmatch(n.desc or '')]


def dismiss_system_dialogs(nodes):
    """A slow emulator sometimes says a system app is not responding. Waiting is the answer."""
    if any("isn't responding" in n.text for n in nodes):
        wait = match(nodes, 'Wait')
        if wait:
            tap(wait[0])
            return True
    return False


def wait_for(pattern, timeout=60):
    end = time.time() + timeout
    nodes = []
    while time.time() < end:
        nodes = dump()
        if dismiss_system_dialogs(nodes):
            continue
        found = match(nodes, pattern)
        if found:
            return found[0]
        time.sleep(1.5)
    show_tree(nodes, f'waiting for {pattern}')
    shot(f'failed_{len(os.listdir(OUT))}')
    raise RuntimeError(f'never saw {pattern!r}')


def tap(node_or_xy):
    x, y = node_or_xy.center if isinstance(node_or_xy, Node) else node_or_xy
    shell(f'input tap {x} {y}')
    time.sleep(1.2)


def screen_size():
    w, h = map(int, re.findall(r'(\d+)x(\d+)', shell('wm size'))[-1])
    return w, h


def swipe(up=True):
    w, h = screen_size()
    a, b = (0.55, 0.30) if up else (0.30, 0.55)
    shell(f'input swipe {w // 2} {int(h * a)} {w // 2} {int(h * b)} 400')
    time.sleep(1)


def scroll_to(pattern, tries=14, up=True):
    nodes = []
    for _ in range(tries):
        nodes = dump()
        found = [n for n in match(nodes, pattern) if n.box[3] - n.box[1] > 8]
        if found:
            return found[0]
        swipe(up)
    show_tree(nodes, f'scrolling for {pattern}')
    raise RuntimeError(f'never found {pattern!r}')


def shot(name):
    png = adb('exec-out', 'screencap', '-p', binary=True)
    path = f'{OUT}/{name}.png'
    open(path, 'wb').write(png)
    return path


def launch():
    shell(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1')


def onboard():
    # No on screen keyboard (set in main), so the buttons stay where they are. Pressing Back to close a
    # keyboard that is not there leaves the app.
    launch()
    wait_for('Your name or shop name', 180)
    tap(wait_for('Your name or shop name'))
    shell('input text Fern%sHollow%sPlants')
    time.sleep(1)
    tap(scroll_to('Next'))
    tap(wait_for('The room or shop you sell in'))
    shell('input text Hoya%sHangout')
    time.sleep(1)
    tap(scroll_to('Next'))
    time.sleep(5)
    shot('01_sample_stamp')
    tap(scroll_to('Looks good'))
    wait_for('Pick photos')
    shot('02_home')


def home_texts():
    return [n.text for n in dump() if n.text]


def paywall_check():
    note(f'home count line: {[t for t in home_texts() if "free" in t.lower() or "stamp" in t.lower()][:1]}')
    adb('logcat', '-c')
    tap(scroll_to('Settings|Settings.*Profile, plan, and privacy'))
    tap(scroll_to('See plans'))
    note('Settings shows See plans on the free plan: yes')
    time.sleep(12)
    seen = []
    shot('03_paywall_top')
    for i in range(6):
        for n in dump():
            if n.text and n.text not in seen:
                seen.append(n.text)
        if any('terms of use' == t.lower() for t in seen) and i > 0:
            break
        swipe()
    shot('04_paywall_bottom')
    print('--- paywall text')
    for t in seen:
        print('    ' + t)
    joined = ' | '.join(seen)
    note(f'paywall rendered: {"you have used your free stamps" in joined.lower()}')
    note(f'paywall says store unreachable: {"could not be reached" in joined.lower()}')
    note(f'paywall names Google Play: {"Google Play account" in joined}; names Apple: {"Apple" in joined}')
    note(f'paywall mentions a lifetime or one time purchase: {bool(re.search(r"lifetime|pay once|buy it once", joined, re.I))}')
    note(f'paywall shows a price: {bool(re.search(r"[$]\d", joined))}')
    log = adb('logcat', '-d')
    hits = [l for l in log.splitlines() if re.search(r'BillingClient|OpenIap|ExpoIap|Billing(Service|Manager|Helper)', l, re.I)]
    note(f'billing log lines after opening the paywall: {len(hits)}')
    for l in hits[:25]:
        print('    ' + l[:300])
    shell('input keyevent 4')
    time.sleep(1.5)
    shell('input keyevent 4')
    wait_for('Pick photos')


# Where test photos go. main() changes it for Android 10.
PHOTO_DIR = '/sdcard/Pictures/sstest'


def push(files):
    shell(f'mkdir -p {PHOTO_DIR}')
    for f in files:
        dest = f'{PHOTO_DIR}/{f}'
        adb('push', f'{PHOTOS}/{f}', dest, check=True)
        shell(f'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://{dest}')
        time.sleep(1)
    wait_for_media(files)


def wait_for_media(files):
    """Waits until the gallery index lists the files, scanning again if needed."""
    listed = ''
    for _ in range(20):
        listed = shell('content query --uri content://media/external/images/media --projection _display_name:mime_type:_size:width')
        missing = [f for f in files if f not in listed]
        if not missing:
            print(f'gallery index: {listed[:900]}')
            time.sleep(3)
            return
        for f in missing:
            shell(f'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://{PHOTO_DIR}/{f}')
        time.sleep(3)
    print(f'gallery index never listed {files}: {listed[:600]}')


def remove(name):
    shell(f'rm -f {PHOTO_DIR}/{name}')
    shell(f'content delete --uri content://media/external/images/media --where "_display_name=\'{name}\'"')
    time.sleep(2)


def choose_in_picker(count, label):
    """Selects `count` pictures in whichever system picker this Android version opens."""
    time.sleep(5)
    nodes = dump()
    top = shell('dumpsys activity activities')
    picker = re.findall(r'(?:mResumedActivity|topResumedActivity)[^\n]*', top)
    print(f'picker activity: {picker[:1]}')
    show_tree(nodes, f'picker ({label})')
    shot(f'picker_{label}')

    def thumbs(ns):
        found = [n for n in ns if re.match(r'(Photo|Image|Media) taken', n.desc, re.I)]
        if not found:
            # The documents picker names each file.
            found = [n for n in ns if re.search(r'\.(jpe?g|heic|png)\b', n.text or n.desc, re.I) and 'stamped_' not in (n.text + n.desc)]
        return sorted(found, key=lambda n: (n.box[1], n.box[0]))

    items = thumbs(nodes)
    if not items:
        # The documents picker can open on an empty list. Browse to Images from its menu.
        for step in ('Show roots', 'Images|Downloads', 'sstest|Pictures', 'sstest'):
            found = match(dump(), step)
            if found:
                tap(found[0])
                time.sleep(2)
            items = thumbs(dump())
            if items:
                break
        show_tree(dump(), f'picker after browsing ({label})')
    documents = bool(items) and not re.match(r'(Photo|Image|Media) taken', items[0].desc, re.I)
    selected = 0
    if documents and count > 1:
        to_list = match(dump(), 'List view')
        if to_list:
            tap(to_list[0])
            time.sleep(2)
        nodes = dump()
        show_tree(nodes, f'documents list view ({label})')
        rows = thumbs(nodes)[:count]
        for n in rows:
            # In list view the icon at the left edge of a row toggles its selection.
            tap((int(screen_size()[0] * 0.08), n.center[1]))
            selected += 1
        show_tree(dump(), f'after selecting ({label})')
        shot(f'selected_{label}')
    else:
        for n in items[:count]:
            tap(n)
            selected += 1
    note(f'picker ({label}): {"documents list" if documents else "photo grid"}, tapped {selected} of {count}')
    done = match(dump(), r'(Add|Done|Open|Select)( \(\d+\))?')
    done += [n for n in dump() if n.rid.endswith(('action_menu_open', 'action_menu_select', 'button_add'))]
    if done:
        tap(done[0])
    else:
        show_tree(dump(), f'picker with no confirm button ({label})')
    time.sleep(4)


def permission_button(kind, timeout=6):
    end = time.time() + timeout
    while time.time() < end:
        for n in dump():
            if n.rid.endswith(f'permission_{kind}_button'):
                return n
        time.sleep(1)
    return None


def top_activity():
    found = re.findall(r'(?:mResumedActivity|topResumedActivity)[^\n]*', shell('dumpsys activity activities'))
    return found[0].strip() if found else ''


def saved_files():
    out = shell('ls /sdcard/DCIM /sdcard/DCIM/* 2>/dev/null')
    paths, folder = [], '/sdcard/DCIM'
    for line in out.split('\n'):
        line = line.strip()
        if line.endswith(':'):
            folder = line[:-1]
        elif line.startswith('stamped_'):
            paths.append(f'{folder}/{line}')
    return sorted(set(paths))


def clear_saved():
    for p in saved_files():
        shell(f'rm -f {p}')
    shell('content delete --uri content://media/external/images/media --where "_display_name LIKE \'stamped_%\'"')
    time.sleep(2)


def stamp_difference(saved, name):
    """How much of the saved copy differs from its source. JPEG noise alone stays far below the line."""
    src = 'c_upright_reference.png' if name == 'C' else SOURCES[name][0]
    a = Image.open(f'{PHOTOS}/{src}').convert('RGB').resize((600, 600))
    b = saved.convert('RGB').resize((600, 600))
    diff = ImageChops.difference(a, b).convert('L')
    changed = sum(diff.point(lambda v: 255 if v > 24 else 0).histogram()[255:]) / (600 * 600)
    return changed, ImageStat.Stat(diff).mean[0]


def run_style(index, style, sheet):
    wanted = dict(SOURCES)
    if SDK <= ONE_AT_A_TIME_UP_TO:
        name = list(SOURCES)[index % len(SOURCES)]
        wanted = {name: SOURCES[name]}
        push([SOURCES[name][0]])
    count = len(wanted)
    tap(wait_for('Pick photos'))
    choose_in_picker(count, f's{index}')
    wait_for('Your stamp|Stamp these photos.*', 60)
    button = [n.text for n in dump() if re.match(r'Stamp these photos', n.text, re.I)]
    note(f'{style}: the studio received: {button[:1]}')
    tap(scroll_to(re.escape(style)))
    time.sleep(7)
    preview = shot(f'preview_{index}')
    tap(wait_for(r'Stamp these photos \(\d+\)'))
    wait_for('Save all to Photos', 60)
    started = time.time()
    while time.time() < started + 420:
        nodes = dump()
        if match(nodes, rf'{count} of {count} .*') or match(nodes, 'Failed'):
            break
        time.sleep(3)
    note(f'{style}: batch of {count} finished within {time.time() - started:.0f} seconds of the first check')
    nodes = dump()
    show_tree(nodes, f'batch ({style})')
    note(f'{style}: rows done {len(match(nodes, "Done"))}, rows failed {len(match(nodes, "Failed"))}')
    shot(f'batch_{index}')

    tap(wait_for('Save all to Photos'))
    if index == 0:
        deny = permission_button('deny')
        if deny:
            tap(deny)
            denied = match(dump(), 'Try saving again')
            note(f'permission asked on first save: yes; after Deny the app offers to try again: {bool(denied)}')
            shot('permission_denied')
            tap(wait_for('Try saving again'))
            allow = permission_button('allow')
            if allow:
                tap(allow)
                note('permission asked again and allowed')
            else:
                note('permission was not asked a second time')
        else:
            note('permission asked on first save: no')
    else:
        allow = permission_button('allow', 2)
        if allow:
            tap(allow)
    wait_for('Saved to your photos', 120)
    time.sleep(3)

    if index == 0:
        shares = match(dump(), 'Share')
        if shares:
            tap(shares[0])
            time.sleep(4)
            activity = top_activity()
            shot('share_sheet')
            show_tree(dump(), 'share sheet')
            note(f'share opens the system sheet: {bool(re.search("Chooser|Resolver|intentresolver", activity))} ({activity[-90:]})')
            shell('input keyevent 4')
            time.sleep(2)
        else:
            note('no Share button found on a finished row')

    paths = saved_files()
    got = {}
    for p in paths:
        local = f'{OUT}/{index}_{os.path.basename(p)}'
        adb('pull', p, local, check=True)
        img = Image.open(local)
        shown = ImageOps.exif_transpose(img)
        for name, (_, size) in wanted.items():
            if shown.size == size:
                got[name] = shown
                changed, mean = stamp_difference(shown, name)
                note(f'{style}: saved {name} {shown.size[0]}x{shown.size[1]} {img.format} {os.path.getsize(local)} bytes, '
                     f'pixels changed {changed:.1%}, mean difference {mean:.1f}, stamp present {changed > 0.004}')
                break
        else:
            note(f'{style}: saved a file of unexpected size {shown.size}: {p}')
    missing = [n for n in wanted if n not in got]
    note(f'{style}: {len(paths)} files in DCIM, missing {missing or "none"}')
    sheet.append((style, preview, got))
    clear_saved()
    if SDK <= ONE_AT_A_TIME_UP_TO:
        for file, _ in wanted.values():
            remove(file)
    tap(wait_for('Stamp more photos'))
    wait_for('Pick photos')


HEIC_SOURCES = [  # (label, file, reference, size the stamped copy must have)
    ('HEIC plain', 'h_heic.heic', 'h_heic_reference.png', (4032, 3024)),
    ('HEIC rotated', 'r_heic_rotated.heic', 'r_heic_reference.png', (2992, 4000)),
]
HEIC_SHEET = []


def heic_check(index):
    """Stamps one HEIC photo, saves it, and checks the saved file's size and which way up it is."""
    label, file, reference, size = HEIC_SOURCES[index]
    clear_saved()
    push([file])
    tap(wait_for('Pick photos'))
    choose_in_picker(1, f'heic{index}')
    wait_for('Your stamp|Stamp these photos.*', 60)
    time.sleep(12)
    nodes = dump()
    show_tree(nodes, f'studio ({label})')
    note(f'{label}: preview failed message shown: {bool(match(nodes, "Could not make a preview of this photo."))}')
    preview = shot(f'heic_studio_{index}')
    tap(wait_for(r'Stamp these photos \(\d+\)'))
    wait_for('Save all to Photos', 60)
    started = time.time()
    while time.time() < started + 180:
        nodes = dump()
        if match(nodes, r'1 of 1 .*') or match(nodes, 'Failed'):
            break
        time.sleep(3)
    nodes = dump()
    show_tree(nodes, f'batch ({label})')
    shot(f'heic_batch_{index}')
    done, failed = len(match(nodes, 'Done')), len(match(nodes, 'Failed'))
    note(f'{label}: rows done {done}, rows failed {failed}')
    if failed or SDK == 33:
        wanted = re.compile(r'hei[fc]|Glide|ImageDecoder|HeifDecoder|skia|codec|manipulat|ExpoModules|ReactNativeJS|OutOfMemory', re.I)
        lines = [l for l in adb('logcat', '-d', '-t', '6000').splitlines() if wanted.search(l)]
        print(f'--- log lines about decoding ({label})')
        print('\n'.join(l[:300] for l in lines[-90:]))
    saved = None
    if done:
        tap(wait_for('Save all to Photos'))
        allow = permission_button('allow', 4)
        if allow:
            tap(allow)
        wait_for('Saved to your photos', 120)
        time.sleep(3)
        for p in saved_files():
            local = f'{OUT}/heic{index}_{os.path.basename(p)}'
            adb('pull', p, local, check=True)
            img = Image.open(local)
            shown = ImageOps.exif_transpose(img)
            a = Image.open(f'{PHOTOS}/{reference}').convert('RGB').resize((600, 600))
            diff = ImageChops.difference(a, shown.convert('RGB').resize((600, 600))).convert('L')
            changed = sum(diff.point(lambda v: 255 if v > 24 else 0).histogram()[255:]) / (600 * 600)
            note(f'{label}: saved {shown.size[0]}x{shown.size[1]} {img.format} {os.path.getsize(local)} bytes, '
                 f'expected {size[0]}x{size[1]}, size right {shown.size == size}, pixels changed {changed:.1%}, '
                 f'upright and stamped {0.004 < changed < 0.03}')
            saved = shown
    HEIC_SHEET.append((label, preview, saved))
    clear_saved()
    remove(file)
    tap(wait_for('Stamp more photos'))
    wait_for('Pick photos')


def heic_sheet():
    if not HEIC_SHEET:
        return
    cell = 300
    img = Image.new('RGB', (cell * 2, (cell + 18) * len(HEIC_SHEET)), (40, 40, 40))
    d = ImageDraw.Draw(img)
    for row, (label, preview, saved) in enumerate(HEIC_SHEET):
        y = row * (cell + 18)
        d.text((4, y + 3), f'{label}: preview, then the saved file (API {SDK})', fill=(255, 255, 255))
        screen = Image.open(preview).convert('RGB')
        top = screen.crop((0, 0, screen.width, int(screen.height * 0.45)))
        top.thumbnail((cell - 4, cell - 4))
        img.paste(top, (0, y + 18))
        if saved:
            t = saved.convert('RGB')
            t.thumbnail((cell - 4, cell - 4))
            img.paste(t, (cell, y + 18))
    emit('heic_sheet', img, 70)


def contact_sheet(sheet):
    cell = 230
    names = list(SOURCES)
    img = Image.new('RGB', (cell * (len(names) + 1), (cell + 18) * len(sheet)), (40, 40, 40))
    d = ImageDraw.Draw(img)
    for row, (style, preview, got) in enumerate(sheet):
        y = row * (cell + 18)
        d.text((4, y + 3), f'{style} (first column is the on screen preview, API {SDK})', fill=(255, 255, 255))
        screen = Image.open(preview).convert('RGB')
        top = screen.crop((0, 0, screen.width, int(screen.height * 0.45)))
        top.thumbnail((cell - 4, cell - 4))
        img.paste(top, (0, y + 18))
        for i, n in enumerate(names):
            if n in got:
                t = got[n].convert('RGB')
                t.thumbnail((cell - 4, cell - 4))
                img.paste(t, ((i + 1) * cell, y + 18))
    img.save(f'{OUT}/contact_sheet.jpg', quality=70)
    emit('contact_sheet', img, 60)


def emit(name, img, quality):
    buf = io.BytesIO()
    img.save(buf, 'JPEG', quality=quality)
    data = base64.b64encode(buf.getvalue()).decode()
    print(f'BEGIN-IMAGE {name}')
    for i in range(0, len(data), 400):
        print('IMG ' + data[i:i + 400])
    print(f'END-IMAGE {name}', flush=True)


def screens_sheet():
    names = ['01_sample_stamp', '02_home', '03_paywall_top', '04_paywall_bottom', 'batch_0', 'permission_denied', 'share_sheet', 'heic_batch_0']
    names += sorted(n[:-4] for n in os.listdir(OUT) if n.startswith(('failed_', 'picker_s0', 'selected_s0', 'heic_studio')))[:12]
    shots = [(n, Image.open(f'{OUT}/{n}.png').convert('RGB')) for n in names if os.path.exists(f'{OUT}/{n}.png')]
    if not shots:
        return
    w, h = 270, 600
    img = Image.new('RGB', (w * min(4, len(shots)), (h + 16) * ((len(shots) + 3) // 4)), (90, 90, 90))
    d = ImageDraw.Draw(img)
    for i, (n, s) in enumerate(shots):
        s.thumbnail((w - 6, h))
        x, y = (i % 4) * w, (i // 4) * (h + 16)
        d.text((x + 4, y + 2), n, fill=(255, 255, 255))
        img.paste(s, (x, y + 16))
    emit('screens', img, 60)


def main():
    global SDK, PHOTO_DIR
    SDK = int(shell('getprop ro.build.version.sdk').strip())
    if SDK == 29:
        # This image's picker shows an empty Recent list and offers only Downloads.
        PHOTO_DIR = '/sdcard/Download'
    note(f'Android {shell("getprop ro.build.version.release").strip()} (API {SDK}), emulator {shell("getprop ro.product.model").strip()}')
    shell('settings put global window_animation_scale 0')
    shell('settings put global transition_animation_scale 0')
    shell('settings put global animator_duration_scale 0')
    # No on screen keyboard at all: older ones put tips over the buttons. Text is typed through adb.
    for ime in shell('ime list -s').split():
        shell(f'ime disable {ime}')
    adb('install', '-r', APK, check=True, timeout=600)
    requested = shell(f'dumpsys package {PKG}')
    note('installed permissions: ' + ', '.join(sorted(set(re.findall(r'(?:android\.permission|com\.android\.vending)\.[A-Z_]+', requested)))))
    sheet = []
    steps = [('onboarding', onboard), ('paywall', paywall_check)]
    mode = os.environ.get('MODE', 'full')
    if mode == 'full':
        if SDK > ONE_AT_A_TIME_UP_TO:
            steps.append(('photos', lambda: push([f for f, _ in SOURCES.values()])))
        steps += [(s, lambda i=i, s=s: run_style(i, s, sheet)) for i, s in enumerate(STYLES)]
        # HEIC comes last, so the first save above still meets the permission question. The JPEGs are taken
        # away first, so the picker cannot hand over one of them instead.
        # A style step that failed can leave its JPEG behind, so this runs on every version.
        steps.append(('remove jpegs', lambda: [remove(f) for f, _ in SOURCES.values()]))
        steps += [(label, lambda i=i: heic_check(i)) for i, (label, *_) in enumerate(HEIC_SOURCES)]
    failed = False
    for name, step in steps:
        print(f'=================== {name} {time.strftime("%H:%M:%S")}', flush=True)
        try:
            step()
        except Exception as e:  # keep going where it makes sense, and say what broke
            failed = True
            note(f'STEP FAILED {name}: {e}')
            traceback.print_exc()
            shot(f'failed_{len(os.listdir(OUT))}')
            if name in ('onboarding', 'photos'):
                break
            # Start the app again from home. Photos and counts are kept.
            shell(f'am force-stop {PKG}')
            launch()
            time.sleep(8)
            if name in STYLES:
                clear_saved()

    crashes = [l for l in adb('logcat', '-d', '-b', 'crash').splitlines() if PKG in l or 'FATAL' in l]
    note(f'crash log lines naming the app: {len(crashes)}')
    if crashes:
        print('--- crash log')
        print('\n'.join(l[:300] for l in adb('logcat', '-d', '-b', 'crash').splitlines()[:90]))
    if sheet:
        contact_sheet(sheet)
    heic_sheet()
    screens_sheet()
    print('=================== SUMMARY')
    for line in SUMMARY:
        print(f'SUMMARY {line}')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    adb('wait-for-device')
    main()
