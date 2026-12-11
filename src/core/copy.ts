/**
 * Every word the app says to a seller. One file, so the honesty rule can be checked in one place.
 *
 * The rule: a stamp discourages copying and puts the seller's name on a photo wherever it travels. It
 * does not make copying impossible, and nothing here may say otherwise. A band can be cropped off. An
 * across mark can be painted over by someone willing to work at it.
 *
 * The working name is read from brand.json. Nothing here treats it as settled.
 */
import brand from './brand.json';
import { FREE_STAMPS } from './counter';
import type { StyleId } from './design';

export const APP_NAME = brand.name;

export const HONESTY =
  'A stamp discourages casual copying, and it puts your name on the photo wherever it travels. It does not make copying impossible.';

export const STYLE_NAMES: Record<StyleId, string> = {
  waxSeal: 'Wax Seal',
  bandBottom: 'Bottom band',
  bandTop: 'Top band',
  across: 'Across',
  corner: 'Corner mark',
  tiled: 'Tiled',
  badge: 'Badge',
};

/** What each style does, said plainly, including what a crop can do to it. */
export const STYLE_NOTES: Record<StyleId, string> = {
  waxSeal: 'A round wax seal with your name around the rim and your room along the bottom. It stands out and is easy to spot. A crop can remove it, and someone willing to work at it can paint it over.',
  bandBottom: 'A slim band along the bottom edge. It reads clearly and stays clear of your goods. A crop can cut it off.',
  bandTop: 'The same band along the top edge. A crop can cut it off.',
  across: 'Your name repeated in rows across the whole photo. A crop leaves marks behind. Someone willing to work at it can still paint it over.',
  corner: 'A small plate in one corner. Quiet on the photo, and easy to crop out.',
  tiled: 'Small marks all over the photo. A crop keeps some of them. Someone willing to work at it can still paint them over.',
  badge: 'A round mark in one corner with your own words or initials. A crop can remove it.',
};

export const FONT_NAMES = {
  clean: 'Clean',
  classic: 'Classic',
  book: 'Book',
  modern: 'Modern',
  display: 'Display',
  typewriter: 'Typewriter',
  friendly: 'Friendly',
  mono: 'Mono',
} as const;

export const STRENGTH_NAMES = { light: 'Light', medium: 'Medium', strong: 'Strong' } as const;

export const CORNER_NAMES = { tl: 'Top left', tr: 'Top right', bl: 'Bottom left', br: 'Bottom right' } as const;

export const HOME = {
  title: APP_NAME,
  pick: 'Pick photos',
  camera: 'Take a photo',
  pickHint: 'Choose a whole sale at once. Your originals are never touched.',
  designs: 'Your designs',
  editDesign: 'Change how your stamp looks',
  settings: 'Settings',
  settingsHint: 'Profile, plan, and privacy',
};

export const FIRST_RUN = {
  back: 'Back',
  backTitle: 'Welcome back',
  backBody: 'Your name and room are kept on this phone. Check them, then carry on.',
  sampleFailed: 'The sample could not be made. You can still finish. Your stamps will work on your own photos.',
  welcomeTitle: 'Stamp your photos in a minute',
  welcomeBody: 'Put your name and your room or shop on every photo of a sale, all at once, ready to post.',
  nameLabel: 'Your name or shop name',
  namePlaceholder: 'Fern Hollow Plants',
  roomLabel: 'The room or shop you sell in',
  roomPlaceholder: 'Hoya Hangout',
  sampleTitle: 'Here is your stamp',
  sampleBody: 'This is a sample photo. You can change how the stamp looks any time.',
  next: 'Next',
  roomHint: 'You can make a different design for each room or shop later.',
  done: 'Looks good',
};

export const STUDIO = {
  numberNotShown: 'Your seller number is not shown by this design.',
  secondNotShown: 'Your second line is not shown by this design.',
  dateHidden: 'The date is not shown while you have your own line of words.',
  logoNone: 'Choose a logo to place it on your stamps.',
  logoErrorTitle: 'Logo not changed',
  limitTitle: 'That is the most designs you can keep',
  limitBody: (n: number) => `You can keep ${n} designs. Remove one you no longer use to make room.`,
  removeTitle: (name: string) => `Remove "${name || 'this design'}"?`,
  removeBody: 'The design is deleted from this phone. Photos you already stamped are not changed.',
  removeKeep: 'Keep it',
  removeConfirm: 'Remove',
  wordsFromProfile: 'This style uses the words from your profile.',
  title: 'Your stamp',
  designs: 'Your designs',
  sliders: 'Size and feel',
  photoOf: (n: number, total: number) => `Photo ${n} of ${total}`,
  left: 'Left',
  right: 'Right',
  up: 'Up',
  down: 'Down',
  smaller: 'Smaller',
  larger: 'Larger',
  style: 'Style',
  words: 'Words',
  customText: 'Your own main line',
  customHint: 'Leave blank to use your name and room.',
  showDate: 'Show the date',
  look: 'Look',
  font: 'Font',
  bold: 'Bold',
  textColor: 'Text color',
  bandColor: 'Band color',
  strength: 'Band strength',
  size: 'Size',
  spacing: 'Spacing',
  opacity: 'Opacity',
  angle: 'Angle',
  logo: 'Your logo',
  logoOff: 'No logo',
  logoBeside: 'Beside the words',
  logoAlone: 'Logo only',
  logoChoose: 'Choose a logo image',
  logoRemove: 'Remove logo',
  badge: 'Badge',
  badgeOn: 'Add a badge',
  badgeWords: 'Badge words',
  badgeHint: 'Blank uses your initials.',
  corner: 'Corner',
  thisPhoto: 'This photo only',
  thisPhotoHint: 'Move or resize the stamp on just this photo. Your design stays as it is.',
  reset: 'Reset this photo',
  previous: 'Previous',
  next: 'Next',
  start: 'Stamp these photos',
  saveDesign: 'Save design',
  newDesign: 'New design',
  duplicate: 'Duplicate',
  remove: 'Delete design',
  designName: 'Design name',
  roomForDesign: 'Room or shop for this design',
  previewMaking: 'Making the preview',
  previewFailed: 'Could not make a preview of this photo.',
};

export const BATCH = {
  maybeSaved: (n: number) => (n === 1 ? '1 photo may already be in your camera roll from before the app closed. Check there before saving again.' : `${n} photos may already be in your camera roll from before the app closed. Check there before saving again.`),
  leaveTitle: (n: number) => (n === 1 ? '1 stamped photo is not saved yet' : `${n} stamped photos are not saved yet`),
  leaveBody: 'If you leave now they are thrown away. Photos already saved to your camera roll stay there.',
  leaveKeep: 'Stay and save',
  leaveDiscard: 'Throw them away',
  resume: 'Continue your last batch',
  resumeHint: (n: number) => (n === 1 ? '1 stamped photo is waiting to be saved.' : `${n} stamped photos are waiting to be saved.`),
  title: 'Stamping',
  waiting: 'Waiting',
  working: 'Stamping',
  done: 'Done',
  failed: 'Failed',
  blocked: 'Waiting for more stamps',
  retry: 'Try again',
  saveAll: 'Save all to Photos',
  saveAgain: 'Try saving again',
  share: 'Share',
  stampAnother: 'Stamp more photos',
  continue: 'Continue stamping',
  seePlans: 'See plans',
  failedCount: (n: number) => (n === 1 ? '1 photo failed. You can try it again.' : `${n} photos failed. You can try each again.`),
  blockedBody: (n: number) =>
    n === 1 ? '1 photo is waiting for more stamps. Everything already stamped is safe and ready to save.' : `${n} photos are waiting for more stamps. Everything already stamped is safe and ready to save.`,
  sourceUnavailable: 'Could not keep a working copy of every photo. Try again or pick the photos again.',
  saveStorage: 'The batch record could not be saved. Saving stopped. Try again after checking your storage.',
  partial: 'Some photos could not be saved. Nothing is lost. Try saving again.',
  saved: 'Saved to your photos',
  progress: (done: number, total: number) => `${done} of ${total} stamped`,
  permissionTitle: 'Photos needs your OK to save',
  permissionBody: 'Your stamped photos are kept safe here. Allow saving in Settings, then tap try again. Nothing is lost.',
  openSettings: 'Open Settings',
  noPhotosTitle: 'Photos could not be opened',
  noPhotosBody: 'Allow access to your photos in Settings, then pick again.',
  shareUnavailable: 'Sharing is not available on this phone.',
};

export const SETTINGS = {
  title: 'Settings',
  defaultDesign: 'Default stamp',
  defaultHint: 'The design, style, strength and corner used when you start a batch.',
  moreOptions: 'More ways to change it',
  lifetimeOwned: 'You have the lifetime unlock. There is no limit on stamps.',
  planActive: 'Your plan is active. There is no limit on stamps.',
  planChecked: 'Plan last checked with Google Play',
  planNeverChecked: 'Plan not checked with Google Play yet',
  planNone: 'No plan. Your free stamps are counted above.',
  seePlans: 'See plans',
  storeDown: 'The store could not be reached. Try again in a moment.',
  privacyLink: 'Privacy Policy',
  honestyTitle: 'What a stamp does',
  profile: 'About you',
  sellerName: 'Your name or shop name',
  roomName: 'Room or shop',
  sellerNumber: 'Seller number or handle (optional)',
  secondLine: 'Second line (optional)',
  secondHint: 'A few words of your own, such as where to find you.',
  stamps: 'Stamps used',
  subscription: 'Subscription',
  manage: 'Manage subscription',
  restore: 'Restore purchases',
  restored: 'Your purchases are back.',
  nothingToRestore: 'No earlier purchases were found.',
  privacy: 'Privacy',
  privacyBody: 'Your photos, designs and stamp count are kept on this phone, and there is no account. The app sends your photos nowhere. Google Play handles your purchase. Google backup or device transfer may copy your profile, designs, logos, stamp count, plan state and batch record. SellerSeal excludes stamped and working photo copies from its backup and transfer.',
  honesty: HONESTY,
  version: 'Version',
};

export const stampsLine = (used: number, unlimited: boolean): string =>
  unlimited ? `${used} stamps made. No limit.` : `${Math.min(used, FREE_STAMPS)} of ${FREE_STAMPS} free stamps used`;

export const leftLine = (left: number): string => (left === Infinity ? 'No limit' : `${left} free ${left === 1 ? 'stamp' : 'stamps'} left`);

export const PAYWALL = {
  title: 'You have used your free stamps',
  titleOpen: 'Choose a plan',
  body: `Your first ${FREE_STAMPS} stamps were free. Keep stamping with a plan, or buy it once. Everything else stays the same.`,
  payOnce: 'Pay once',
  everything: 'Every style, setting and save works the same, free or not.',
  kept: 'Photos you already stamped are safe. You can still save them.',
  monthly: 'Monthly',
  annual: 'Yearly',
  lifetime: 'Lifetime',
  buy: 'Choose',
  notNow: 'Not now',
  storeDown: 'The store could not be reached. Your stamps are safe. Try again in a moment.',
  canceled: 'The purchase was canceled. You were not charged.',
  declined: 'Google Play did not complete the purchase. You were not charged.',
  pending: 'Your payment is pending. Stamps unlock as soon as Google Play confirms it.',
  owned: 'Google Play says you already have this plan. Tap Restore purchases.',
  noOffer: 'This plan cannot be bought right now. Try again later.',
  unconfirmed: 'Google Play has not confirmed this purchase. If you were charged, tap Restore purchases in a moment.',
  nothingToRestore: 'No earlier purchases were found on this Google Play account.',
  restored: 'Your purchases are back.',
  tryAgain: 'Try again',
  termsLink: 'Terms of use',
  privacyLink: 'Privacy Policy',
  restore: 'Restore purchases',
};

/** The store the seller pays through, named as that store names things. Anything not Android reads as Apple. */
const STORES = {
  apple: { account: 'Apple Account', terms: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/' },
  google: { account: 'Google Play account', terms: 'https://play.google.com/about/play-terms/' },
} as const;

const store = (platform: string) => (platform === 'android' ? STORES.google : STORES.apple);

/** The paywall heading. The free stamps are only called used when none are left. */
export const paywallTitle = (left: number): string => (left > 0 ? PAYWALL.titleOpen : PAYWALL.title);

/** The line above the plans. Google Play sells no one time purchase, so Android does not offer one. */
export const paywallBody = (platform: string): string =>
  platform === 'android' ? `Your first ${FREE_STAMPS} stamps are free. Keep stamping with a plan. Everything else stays the same.` : PAYWALL.body;

/**
 * How each store renews. Apple charges in the 24 hours before a period ends. Google Play charges when the
 * next period starts, and a plan can be canceled any time before that.
 */
const renewalLines = (platform: string): string[] =>
  platform === 'android'
    ? [
        'A subscription renews automatically until you cancel it. Cancel before your next billing period starts to avoid the next charge.',
        'Your account is charged for renewal at the start of each billing period.',
      ]
    : [
        'A subscription renews automatically unless it is turned off at least 24 hours before the end of the current period.',
        'Your account is charged for renewal within 24 hours before the end of the current period.',
      ];

/** The legal lines under the paywall. */
export const paywallTerms = (platform: string): string[] => [
  `Payment is charged to your ${store(platform).account} at confirmation of purchase.`,
  ...renewalLines(platform),
  `Manage or cancel any time in your ${store(platform).account} settings.`,
];

/** Where the terms of use link lands. */
export const termsUrl = (platform: string): string => store(platform).terms;

export const ERRORS = {
  photo: 'Could not read this photo.',
  copy: 'Could not make the stamped copy.',
  save: 'Could not save this photo.',
};

/** Every string in this file, flattened, so tests can check all of it. */
export function allCopy(): string[] {
  const out: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.push(v);
    else if (typeof v === 'function') out.push(String(v(1, 2)), String(v(2, 3)));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  [HONESTY, STYLE_NAMES, STYLE_NOTES, FONT_NAMES, STRENGTH_NAMES, CORNER_NAMES, HOME, FIRST_RUN, STUDIO, BATCH, SETTINGS, PAYWALL, ERRORS].forEach(walk);
  out.push(stampsLine(3, false), stampsLine(3, true), leftLine(1), leftLine(5), ...paywallTerms('ios'), ...paywallTerms('android'), paywallBody('android'));
  return out;
}

/** Shown across the top while the phone refuses a write. */
export const STORAGE_PROBLEM = 'This phone would not save your latest changes. Free up some storage, then change something again to try once more.';

/** Names the controls a style does not use, which are hidden. */
export const notUsedLine = (names: string[]): string => `This style does not use: ${names.join(', ')}.`;
