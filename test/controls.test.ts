import { describe, expect, it } from 'vitest';
import { controlsFor } from '../src/core/controls';
import { STYLES, newDesign, type StampDesign, type StyleId } from '../src/core/design';
import { buildPlan, type Measure } from '../src/core/plan';
import { initials } from '../src/core/profile';
import { stampText } from '../src/core/text';

const profile = { sellerName: 'Fern Hollow', roomName: 'Hoya Hangout', sellerNumber: '@fern', secondLine: 'Ships Fridays' };
const make = (style: StyleId, patch: Partial<StampDesign> = {}): StampDesign => ({ ...newDesign('d', profile, style), ...patch });
const logo = { logoFile: 'logo.png', logoMode: 'beside' as const };

describe('controls follow the whole design, not only the style', () => {
  it('hides the date while the seller has their own line of words', () => {
    for (const style of ['bandBottom', 'bandTop', 'corner', 'across'] as StyleId[]) {
      expect(controlsFor(make(style), profile).date, style).toBe(true);
      expect(controlsFor(make(style, { customText: 'Spring sale' }), profile).date, style).toBe(false);
    }
  });

  it('hides words, font, date and bold when a logo stands alone in a band, corner or across stamp', () => {
    for (const style of ['bandBottom', 'bandTop', 'corner', 'across', 'tiled'] as StyleId[]) {
      const c = controlsFor(make(style, { ...logo, logoMode: 'alone' }), profile);
      expect(c.customText, style).toBe(false);
      expect(c.font, style).toBe(false);
      expect(c.date, style).toBe(false);
      expect(c.bold, style).toBe(false);
      expect(c.textColor, style).toBe(false);
      expect(c.size, style).toBe(true);
    }
  });

  it('shows the words controls again with the logo beside the words', () => {
    const c = controlsFor(make('bandBottom', logo), profile);
    expect(c.font && c.bold && c.customText && c.date).toBe(true);
  });

  it('offers logo modes only once a logo is chosen, and only modes that differ', () => {
    for (const style of STYLES) expect(controlsFor(make(style), profile).logoModes, style).toEqual([]);
    expect(controlsFor(make('bandBottom', logo), profile).logoModes).toEqual(['off', 'beside', 'alone']);
    // In the Wax Seal the logo is the emblem, so beside and alone look the same and only one is offered.
    expect(controlsFor(make('waxSeal', logo), profile).logoModes).toEqual(['off', 'beside']);
  });

  it('offers no logo in the badge style', () => {
    expect(controlsFor(make('badge'), profile).logo).toBe(false);
    expect(controlsFor(make('waxSeal'), profile).logo).toBe(true);
  });

  it('says where the seller number and second line appear', () => {
    const shows = (style: StyleId, patch: Partial<StampDesign> = {}) => {
      const c = controlsFor(make(style, patch), profile);
      return [c.sellerNumber, c.secondLine];
    };
    expect(shows('bandBottom')).toEqual([true, true]);
    expect(shows('corner')).toEqual([true, true]);
    expect(shows('across')).toEqual([true, false]);
    expect(shows('tiled')).toEqual([false, false]);
    expect(shows('badge')).toEqual([false, false]);
    expect(shows('waxSeal')).toEqual([false, false]);
    // Their own line of words replaces the number.
    expect(shows('bandBottom', { customText: 'Spring sale' })[0]).toBe(false);
  });

  it('shows the badge words only while a badge is on, or in the badge style', () => {
    expect(controlsFor(make('bandBottom'), profile).badgeWords).toBe(false);
    expect(controlsFor(make('bandBottom', { badge: { on: true, text: '', corner: 'br' } }), profile).badgeWords).toBe(true);
    expect(controlsFor(make('badge'), profile).badgeWords).toBe(true);
    expect(controlsFor(make('waxSeal'), profile).badgeSwitch).toBe(false);
  });

  it('keeps band color and strength out of across and tiled until a badge is on', () => {
    for (const style of ['across', 'tiled'] as StyleId[]) {
      expect(controlsFor(make(style), profile).strength).toBe(false);
      expect(controlsFor(make(style, { badge: { on: true, text: '', corner: 'br' } }), profile).strength).toBe(true);
    }
  });

  it('shows everything for a blank profile rather than hiding what it cannot judge', () => {
    const blank = { sellerName: '', roomName: '', sellerNumber: '', secondLine: '' };
    expect(controlsFor(make('bandBottom'), blank).font).toBe(true);
  });
});

describe('a hidden control really changes nothing, and a shown one really does', () => {
  const measure: Measure = (t, size) => t.length * size * 0.9; // a different width stand in than the one the controls use
  const plan = (d: StampDesign) =>
    JSON.stringify(buildPlan({ width: 1000, height: 1400, design: d, text: stampText({ ...profile, roomName: d.roomName || profile.roomName, customMain: d.customText, showDate: d.showDate, day: '2026-12-11' }), initials: initials(profile.sellerName), measure, logo: d.logoFile && d.logoMode !== 'off' ? { aspect: 1.5 } : null }));
  const changes: Record<string, (d: StampDesign) => StampDesign> = {
    customText: (d) => ({ ...d, customText: d.customText ? '' : 'Spring sale' }),
    date: (d) => ({ ...d, showDate: !d.showDate }),
    bold: (d) => ({ ...d, bold: !d.bold }),
    bandColor: (d) => ({ ...d, bandColor: '#123456' }),
    spacing: (d) => ({ ...d, spacing: d.spacing * 1.4 }),
    angle: (d) => ({ ...d, angle: d.angle + 25 }),
    textColor: (d) => ({ ...d, textColor: '#123456' }),
  };
  const states: [string, (s: StyleId) => StampDesign][] = [
    ['plain', (s) => make(s)],
    ['own words', (s) => make(s, { customText: 'Spring sale' })],
    ['logo beside', (s) => make(s, logo)],
    ['logo alone', (s) => make(s, { ...logo, logoMode: 'alone' })],
    ['badge on', (s) => make(s, { badge: { on: true, text: '', corner: 'br' } })],
  ];
  for (const style of STYLES) {
    for (const [label, build] of states) {
      it(`${style}, ${label}`, () => {
        const d = build(style);
        const c = controlsFor(d, profile);
        for (const [name, change] of Object.entries(changes)) {
          const differs = plan(d) !== plan(change(d));
          expect(c[name as keyof typeof c], `${style} ${label} ${name}`).toBe(differs);
        }
      });
    }
  }
});
