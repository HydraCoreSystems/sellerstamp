import { describe, expect, it } from 'vitest';
import { STYLES, controlsFor, newDesign, type StampDesign, type StyleId } from '../src/core/design';
import { buildPlan, type Measure } from '../src/core/plan';
import { initials } from '../src/core/profile';
import { stampText } from '../src/core/text';

const measure: Measure = (t, size) => t.length * size * 0.55;
const profile = { sellerName: 'Fern Hollow', roomName: 'Hoya Hangout', sellerNumber: '', secondLine: '' };

function ops(d: StampDesign, withLogo = false) {
  const text = stampText({ ...profile, roomName: d.roomName || profile.roomName, customMain: d.customText, showDate: d.showDate, day: '2026-12-11' });
  return JSON.stringify(buildPlan({ width: 1200, height: 900, design: d, text, initials: initials(profile.sellerName), measure, logo: withLogo ? { aspect: 2 } : null }));
}

const CHANGES: Record<string, (d: StampDesign) => StampDesign> = {
  customText: (d) => ({ ...d, customText: 'Spring sale' }),
  date: (d) => ({ ...d, showDate: true }),
  bold: (d) => ({ ...d, bold: !d.bold }),
  strength: (d) => ({ ...d, strength: d.strength === 'strong' ? 'light' : 'strong' }),
  bandColor: (d) => ({ ...d, bandColor: '#123456' }),
  spacing: (d) => ({ ...d, spacing: 1.9 }),
  angle: (d) => ({ ...d, angle: d.angle + 25 }),
  corner: (d) => ({ ...d, corner: d.corner === 'bl' ? 'tr' : 'bl' }),
  logo: (d) => ({ ...d, logoFile: 'logo.png', logoMode: 'beside' }),
};

describe('every visible control changes the picture in its style, and a hidden one would not', () => {
  for (const style of STYLES as StyleId[]) {
    for (const badgeOn of [false, true]) {
      it(`${style}${badgeOn ? ' with a badge' : ''}`, () => {
        const d0: StampDesign = { ...newDesign('d', profile, style), badge: { on: badgeOn, text: '', corner: 'br' } };
        const shown = controlsFor(style, badgeOn);
        for (const [name, change] of Object.entries(CHANGES)) {
          const d1 = change(d0);
          const logo = name === 'logo';
          const differs = ops(d0, false) !== ops(d1, logo);
          const key = name === 'date' ? 'date' : (name as keyof typeof shown);
          expect(shown[key], `${style} ${name}`).toBe(differs);
        }
      });
    }
  }

  it('uses the profile room in the Wax Seal when the design has none', () => {
    const d = { ...newDesign('d', profile, 'waxSeal'), roomName: '' };
    const text = stampText({ ...profile, customMain: '', showDate: false, day: '2026-12-11' });
    const out = buildPlan({ width: 1200, height: 900, design: d, text, initials: 'FH', measure, logo: null });
    const letters = out.filter((o) => o.kind === 'text').map((o) => (o.kind === 'text' ? o.text : '')).join('');
    expect(letters).toContain('H');
    expect(letters.length).toBeGreaterThan('FERNHOLLOW'.length);
  });
});
