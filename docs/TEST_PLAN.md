# SellerSeal test plan (Android, versionCode 5)

This replaces the older iOS device plan. Anything marked RUN was run by the builder in CI or in the
sandbox, and the output is in the build report. Anything marked NOT RUN needs a person with a phone.

## RUN by the builder

- Unit and logic tests: `npm test` (vitest). Includes the screen seam controllers in `test/seams.test.ts`.
  The screens themselves are not drawn in tests, because no React Native renderer is installed.
- Type check: `npm run typecheck`. Lint: `npx expo lint`. Both run in the build workflow.
- Release bundle check: `scripts/android-verify.sh` (package, versionCode, permission elements with
  maxSdkVersion, Hermes bytecode, product ids, no hard coded prices, network inventory, signing).
- Emulator drive, API 33 (`android-check.yml`): onboarding, stamping, Studio, paywall with no Play connection.
- Emulator font photographs, API 33 (`android-font-frames.yml`): every Android font choice, regular and Bold flipped.

## NOT RUN (needs hardware or a Play account)

- Install from a Play test track on a real phone.
- A real license tester purchase, restore, cancel, refund, and the paywall with live store prices.
- Whether removing INTERNET and ACCESS_NETWORK_STATE changes Play Billing on a real phone (an emulator has no Play).
- HEIC photos on Android 8 to 10 on a real phone (the app now says plainly that this phone cannot read them).
- Large text, small phone, tablet, dark mode.
- Real Android font look and Wax Seal shaping on real fonts beyond the emulator frames.
- Restore from Google backup on a second phone.
