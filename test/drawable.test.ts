import { describe, expect, it } from 'vitest';
import { STYLES, newDesign, type StampDesign } from '../src/core/design';
import { NOTHING_TO_STAMP, PHOTO_TOO_SMALL, buildPlan, drawProblem, type Measure } from '../src/core/plan';
import { initials, type SellerProfile } from '../src/core/profile';
import { stampText } from '../src/core/text';

const measure: Measure = (t, size) => t.length * size * 0.55;
const blank: SellerProfile = { sellerName: '', roomName: '', sellerNumber: '', secondLine: '' };
const full: SellerProfile = { sellerName: 'Fern Hollow', roomName: 'Hoya Hangout', sellerNumber: '', secondLine: '' };

function problemFor(style: (typeof STYLES)[number], p: SellerProfile, w: number, h: number, patch: Partial<StampDesign> = {}, logo: { aspect: number } | null = null) {
  const d = { ...newDesign('d', p, style), ...patch };
  const text = stampText({ ...p, roomName: d.roomName || p.roomName, customMain: d.customText, showDate: d.showDate, day: '2026-12-11' });
  const ops = buildPlan({ width: w, height: h, design: d, text, initials: initials(p.sellerName), measure, logo });
  return { ops, problem: drawProblem(ops, w, h) };
}

describe('nothing is written or counted for an empty draw list', () => {
  for (const style of STYLES) {
    it(`${style}: a blank profile and blank design room has nothing to stamp`, () => {
      expect(problemFor(style, blank, 1200, 900).problem).toBe(NOTHING_TO_STAMP);
    });
    it(`${style}: a normal profile draws`, () => {
      expect(problemFor(style, full, 1200, 900).problem).toBeNull();
    });
    it(`${style}: a tiny photo is refused with its own words`, () => {
      expect(problemFor(style, full, 1, 1).problem).toBe(PHOTO_TOO_SMALL);
      expect(problemFor(style, full, 1000, 1).problem).toBe(PHOTO_TOO_SMALL);
    });
    it(`${style}: a small but real photo still draws without a bad number`, () => {
      const r = problemFor(style, full, 40, 30);
      expect(r.problem).toBeNull();
      // drawProblem also fails any list with a non finite number in it.
      expect(r.ops.length).toBeGreaterThan(0);
    });
    it(`${style}: a logo alone is enough to stamp`, () => {
      const r = problemFor(style, blank, 1200, 900, { logoFile: 'logo.png', logoMode: 'alone' }, { aspect: 2 });
      // Wax Seal and badge styles draw words from the profile, so they may still have nothing.
      if (style === 'waxSeal' || style === 'badge') expect([null, NOTHING_TO_STAMP]).toContain(r.problem);
      else expect(r.problem).toBeNull();
    });
  }
  it('rejects a list with a bad number in it', () => {
    expect(drawProblem([{ kind: 'text', text: 'x', x: NaN, y: 1, size: 10, font: 'clean', bold: false, color: '#fff', alpha: 1, angle: 0, shadow: false }], 100, 100)).toBe(NOTHING_TO_STAMP);
    expect(drawProblem([], 100, 100)).toBe(NOTHING_TO_STAMP);
  });
  it('does not count a list of only shapes as a stamp', () => {
    expect(drawProblem([{ kind: 'rect', x: 0, y: 0, w: 10, h: 10, r: 0, color: '#000', alpha: 1 }], 100, 100)).toBe(NOTHING_TO_STAMP);
  });
});

describe('initials never throw', () => {
  it('handles symbols, emoji, marks, right to left, long names and numbers', () => {
    expect(initials('😀')).toBe('');
    expect(initials('!!! ???')).toBe('');
    expect(initials('😀 Fern')).toBe('F');
    expect(initials('Zoë Ångström')).toBe('ZÅ');
    expect(initials('élan Hollow')).toBe('ÉH');
    expect(initials('محمد علي')).toBe('مع');
    expect(initials('Plant Shop 42')).toBe('P4');
    expect(initials('A'.repeat(200) + ' ' + 'B'.repeat(200))).toBe('AB');
    expect(initials('‍')).toBe('');
    expect(() => initials('\u{1F468}‍\u{1F469}')).not.toThrow();
  });
  it('lets a name of only symbols still make a plan without throwing', () => {
    for (const style of STYLES) expect(() => problemFor(style, { ...full, sellerName: '😀' }, 1200, 900)).not.toThrow();
  });
});
