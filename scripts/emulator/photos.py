"""Makes the test photos the emulator check stamps. Each is a different size, so a saved copy can be
matched back to its source. C is stored sideways with an EXIF orientation tag, as phone cameras do."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)


def scene(w, h, letter, base):
    img = Image.new('RGB', (w, h), base)
    d = ImageDraw.Draw(img)
    step = max(1, h // 200)
    for y in range(0, h, step):
        t = y / h
        d.rectangle([0, y, w, y + step], fill=tuple(int(c * (1 - 0.5 * t)) for c in base))
    d.ellipse([w * 0.3, h * 0.3, w * 0.7, h * 0.6], fill=(62, 122, 75))
    d.rectangle([w * 0.38, h * 0.55, w * 0.62, h * 0.8], fill=(188, 98, 66))
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', min(w, h) // 8)
    d.text((w * 0.05, h * 0.12), f'{letter} TOP', font=font, fill=(20, 20, 20))
    return img


scene(4032, 3024, 'A', (220, 233, 220)).save(f'{OUT}/a_landscape.jpg', quality=92)
scene(3000, 4000, 'B', (210, 220, 240)).save(f'{OUT}/b_portrait.jpg', quality=92)
upright = scene(2992, 4000, 'C', (240, 228, 205))
exif = Image.Exif()
exif[0x0112] = 6  # shown by turning a quarter turn clockwise
upright.transpose(Image.Transpose.ROTATE_90).save(f'{OUT}/c_exif_rotated.jpg', quality=92, exif=exif.tobytes())
upright.save(f'{OUT}/c_upright_reference.png')
scene(8160, 6120, 'D', (235, 215, 220)).save(f'{OUT}/d_50mp.jpg', quality=90)

import pillow_heif

pillow_heif.register_heif_opener()
plain = scene(4032, 3024, 'H', (225, 225, 200))
plain.save(f'{OUT}/h_heic.heic', quality=80)
plain.save(f'{OUT}/h_heic_reference.png')
# R is built the way an iPhone stores a portrait: pixels sideways, a rotation box (irot) and an EXIF
# orientation tag that both say how to turn it. A reader that applies both would turn it twice.
tall = scene(2992, 4000, 'R', (205, 230, 235))
tall.transpose(Image.Transpose.ROTATE_90).save(f'{OUT}/r_heic_rotated.heic', quality=80, exif=exif.tobytes())
tall.save(f'{OUT}/r_heic_reference.png')
with open(f'{OUT}/r_heic_rotated.heic', 'rb') as fh:
    data = fh.read()
assert b'irot' in data and b'Exif' in data, 'the rotated HEIC is missing its rotation box or EXIF'
