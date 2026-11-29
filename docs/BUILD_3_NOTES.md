# SellerSeal build 3 notes: launch crash fix (Guideline 2.1.0)

## Cause
Build 2 shipped react-native 0.88.0, which removed the class RCTStatusBarAppearance. The shipped
ExpoModulesCore binary still referenced _OBJC_CLASS_$_RCTStatusBarAppearance, so the system loader killed the
app at launch (DYLD, symbol missing). react-native 0.88.1 carries the class again.

## Versions (package-lock.json, resolved November 29, 2026)
- react-native 0.88.0 to 0.88.1 (the only direct dependency changed; package.json now pins "0.88.1")
- expo-modules-core 58.0.30 (unchanged)
- expo 58.0.23, expo-status-bar 58.0.4, react 19.3.0 (unchanged)
- Moved with react-native: the @react-native/* packages (0.88.1), hermes-compiler 260318099.0.4 to .5, and one
  transitive babel plugin (@babel/plugin-transform-regenerator 7.29.8 to 7.29.16).
- ios.buildNumber is "3". Version stays 1.0.0.

## Source level results (this session)
- npm install resolved cleanly. Typecheck clean. Lint clean. Tests: 108 passed of 108 (7 files).
- `expo install --check` could not reach the Expo API from the build workspace, so the SDK alignment was held
  to the existing ~58.0.x pins and the single react-native move. Run `npx expo install --check` once where the
  network is open.

## Not done in this session (needs the Actions and App Store Connect access)
- The workflow run, the IPA symbol check output, the App Store Connect attach, the Resolution Center reply and the
  resubmission. A build is not clear until the symbol check below passes on the built IPA.

## The artifact check
`scripts/check_ipa_symbols.py` unzips the IPA and, for every Mach-O binary in the app, lists strong undefined
symbols (`nm -m -u`) and requires each to be defined by the dylib it names, by another shipped binary, or by the
iOS SDK stubs. It prints a line for RCTStatusBarAppearance and exits nonzero on anything unresolved.
The workflow runs it before the upload step, so a failing check stops the upload. It writes symbol-check.txt into
the artifact sellerseal-build-3-report. Paste that output under this heading when the run completes:

### Symbol check output (pending the run)
