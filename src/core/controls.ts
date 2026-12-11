/**
 * Which controls change the picture for this exact design and profile. Each answer comes from building the
 * stamp twice, with and without the change, and comparing the draw lists, so a control is shown only when it
 * does something right now. A custom line hides the date, a logo on its own hides the words, and so on.
 */
import { CORNERS, STRENGTHS, type LogoMode, type StampDesign } from './design';
import { buildPlan, type Measure } from './plan';
import { initials, type SellerProfile } from './profile';
import { stampText } from './text';

export interface Controls {
  font: boolean;
  textColor: boolean;
  size: boolean;
  opacity: boolean;
  customText: boolean;
  date: boolean;
  bold: boolean;
  strength: boolean;
  bandColor: boolean;
  spacing: boolean;
  angle: boolean;
  corner: boolean;
  /** Whether this style can show a logo at all. */
  logo: boolean;
  /** The logo modes worth offering with the logo now chosen. Empty when there is no logo yet. */
  logoModes: LogoMode[];
  badgeSwitch: boolean;
  badgeWords: boolean;
  /** Whether the seller number and the second line, which live in the profile, appear in this stamp. */
  sellerNumber: boolean;
  secondLine: boolean;
}

// A fixed stand in for text width. Whether a control changes anything does not depend on the width.
const measure: Measure = (t, size) => t.length * size * 0.55;
const W = 1200;
const H = 900;

const ALL_ON: Controls = {
  font: true, textColor: true, size: true, opacity: true, customText: true, date: true, bold: true, strength: true, bandColor: true,
  spacing: true, angle: true, corner: true, logo: true, logoModes: ['off', 'beside', 'alone'], badgeSwitch: true, badgeWords: true, sellerNumber: true, secondLine: true,
};

export function controlsFor(design: StampDesign, profile: SellerProfile): Controls {
  // A sample profile that has every field, so a field the seller left empty is still judged on what it would do.
  const full: SellerProfile = { sellerName: profile.sellerName || 'Fern Hollow', roomName: profile.roomName || 'Hoya Hangout', sellerNumber: profile.sellerNumber || '@fern', secondLine: profile.secondLine || 'Ships Fridays' };
  const day = '2026-12-11';
  const plan = (d: StampDesign, p: SellerProfile = full, logo = !!d.logoFile && d.logoMode !== 'off') =>
    JSON.stringify(
      buildPlan({
        width: W,
        height: H,
        design: d,
        text: stampText({ ...p, roomName: d.roomName || p.roomName, customMain: d.customText, showDate: d.showDate, day }),
        initials: initials(p.sellerName),
        measure,
        logo: logo ? { aspect: 2 } : null,
      }),
    );
  const base = plan(design);
  if (base === '[]') return ALL_ON;
  const moves = (d: StampDesign) => plan(d) !== base;
  const withLogo = (mode: LogoMode): StampDesign => ({ ...design, logoFile: design.logoFile ?? 'logo.png', logoMode: mode });
  const noLogo: StampDesign = { ...design, logoFile: null, logoMode: 'off' };
  const nextOf = <T,>(list: readonly T[], v: T): T => list[(list.indexOf(v) + 1) % list.length];
  const logoMoves = plan(withLogo('beside')) !== plan(noLogo, full, false);
  const hasFile = !!design.logoFile;
  const logoModes: LogoMode[] = !hasFile ? [] : ['off', 'beside', ...(plan(withLogo('alone')) !== plan(withLogo('beside')) ? (['alone'] as LogoMode[]) : [])];
  const badgeSwitch = plan({ ...design, badge: { ...design.badge, on: !design.badge.on } }) !== base;
  return {
    font: moves({ ...design, font: nextOf(['clean', 'classic', 'book', 'modern', 'display', 'typewriter', 'friendly', 'mono'] as const, design.font) }),
    textColor: moves({ ...design, textColor: design.textColor === '#123456' ? '#654321' : '#123456' }),
    size: moves({ ...design, size: design.size * 1.3 }),
    opacity: moves({ ...design, opacity: design.opacity * 0.7 }),
    customText: moves({ ...design, customText: design.customText ? '' : 'Spring sale' }),
    date: moves({ ...design, showDate: !design.showDate }),
    bold: moves({ ...design, bold: !design.bold }),
    strength: moves({ ...design, strength: nextOf(STRENGTHS, design.strength) }),
    bandColor: moves({ ...design, bandColor: design.bandColor === '#123456' ? '#654321' : '#123456' }),
    spacing: moves({ ...design, spacing: design.spacing * 1.4 }),
    angle: moves({ ...design, angle: design.angle + 25 }),
    corner: moves({ ...design, corner: nextOf(CORNERS, design.corner) }),
    logo: logoMoves,
    logoModes,
    badgeSwitch,
    badgeWords: design.style === 'badge' || (design.badge.on && badgeSwitch),
    sellerNumber: plan(design, { ...full, sellerNumber: full.sellerNumber === 'zz9' ? 'yy8' : 'zz9' }) !== plan(design, full),
    secondLine: plan(design, { ...full, secondLine: full.secondLine === 'zz9' ? 'yy8' : 'zz9' }) !== plan(design, full),
  };
}

/** The plain names of controls that do nothing in this design, in the order the screen lists them. */
export function inertNames(c: Controls, names: Record<'font' | 'textColor' | 'customText' | 'date' | 'bold' | 'strength' | 'bandColor' | 'spacing' | 'angle' | 'corner' | 'logo', string>): string[] {
  const keys = ['font', 'textColor', 'customText', 'date', 'bold', 'strength', 'bandColor', 'spacing', 'angle', 'corner', 'logo'] as const;
  return keys.filter((k) => !c[k]).map((k) => names[k].toLowerCase());
}
