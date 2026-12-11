> SUPERSEDED on December 11, 2026 by `docs/build-reports/android-fixes-1.md`. The bundle facts below (commit, version code, size, hash, permissions, known defects) describe an older bundle and are history, not the current build.

# SellerSeal Android build 1

Written December 5, 2026. Branch `claude/android-build-1`, pull request into `v1-build`.

## Where it stands

The Android code is done, checked on emulators, and **built into a signed bundle that passed its check** (`AAB CHECK: PASS`). Nothing has been uploaded to Play and nothing has run on a real phone. Check the upload key fingerprint (section 3) before it is recorded anywhere.

## Branch reconciliation

GitHub has one branch, `v1-build`, at `45c88d5`. The local commits that had diverged from it were never pushed, so they could not be seen from this session. This work starts from `45c88d5`. `v1-build` was not rewritten, pushed to, or force pushed.

## What changed

* Selling is on for Android. A purchase goes to Google Play in Google's shape, with the base plan offer token read from the store at the moment of purchase.
* **No lifetime product on Android** (Phil's ruling, December 5). Android asks for, shows, buys and honors monthly and yearly only. iPhone behavior is unchanged.
* Pending Play purchases are not granted. A paid purchase Play has not been told about is acknowledged again, since Play refunds it otherwise.
* Play sends the app no end date, so an active plan counts for one day from the last store check. That is the rule the code already had.
* Manage subscription opens the Play page for this app.
* The paywall names Google Play and links to the Play terms on Android.
* New Android wording that needs a yes: "Your first 30 stamps were free. Keep stamping with a plan. Everything else stays the same." The iPhone line still offers to buy it once.
* `android.versionCode` is 1 and versionName is 1.0.0.
* Removed from the Android manifest: broad photo read access, record audio, draw over other apps.
* Added the signed bundle workflow, the bundle verify script, and an emulator check that uses no secrets.

The yearly price is still open. The app hard codes no price and shows whatever Play returns.

## Acceptance evidence

### 1. Tests and typecheck

`npm test`: 120 passed in 8 files. `npm run typecheck`: clean. `npx expo lint`: clean.

`buy()` itself is not called in a test, because the store library is loaded in a way the test runner cannot replace. The request it builds for each platform is tested.

### 2. Bundle facts

From [run 47595520035](https://github.com/HydraCoreSystems/sellerstamp/actions/runs/47595520035), December 5, 2026, commit `c6ec284`. The app code in it is the same as at the head of this branch.

* File: `sellerseal-1.aab`, inside the run's `sellerseal-android-aab` artifact (kept 30 days)
* Package `com.gatheringmoss.sellerseal`, versionCode 1, versionName 1.0.0, not debuggable
* Size 114,783,439 bytes
* sha256 `92376f94d9c24a696b30d46fb842703aafab9c31bcba224151726af389ffcb8a`
* Permissions: see the full list below. The two storage permissions are limited to Android 12 and older.

### 3. Verify output

```
AAB:         sellerseal-1.aab
size:        114783439 bytes
sha256:      92376f94d9c24a696b30d46fb842703aafab9c31bcba224151726af389ffcb8a
package:     com.gatheringmoss.sellerseal
versionCode: 1
versionName: 1.0.0
debuggable=false
minSdk=24
targetSdk=36
--- permissions (full list)
android.permission.ACCESS_NETWORK_STATE
android.permission.CAMERA
android.permission.INTERNET
android.permission.READ_EXTERNAL_STORAGE
android.permission.USE_BIOMETRIC
android.permission.USE_FINGERPRINT
android.permission.VIBRATE
android.permission.WRITE_EXTERNAL_STORAGE
com.android.vending.BILLING
com.gatheringmoss.sellerseal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
billing:     permission present
--- production JS
bundle:      3863556 bytes, first bytes c61fbc03
--- signing
signature:   verified
Owner: CN=SellerSeal Android Upload, O=HydraCoreSystems
Valid from: Sun Dec 06 01:46:32 UTC 2026 until: Thu Apr 23 01:46:32 UTC 2054
  SHA1: 81:6A:8D:27:25:0C:3F:F9:FA:9F:FA:FA:13:F9:09:AD:49:F6:80:36
  SHA256: 0A:44:BE:EF:5F:09:4F:1F:3B:92:87:0D:25:25:15:3F:94:08:0B:FF:CB:F7:73:70:23:74:6C:58:A8:E6:4E:51
AAB CHECK: PASS
```

**Upload key fingerprint.** The key alias given for this build is `sellerseal-upload`. The bundle's certificate SHA1 is `81:6A:8D:27:25:0C:3F:F9:FA:9F:FA:FA:13:F9:09:AD:49:F6:80:36`. The value passed along after the keystore was made has 19 pairs where a SHA1 has 20: it is the same except that one `FA` is missing in the middle. It looks like a copying slip. Confirm it against the keystore on Phil's PC.

The first run, before the secrets were set, stopped at its first check and named all four as missing.

### 4. Settings, See plans, and the paywall on the free plan

Confirmed by driving a release build on emulators: Android 8.0, 9, 10, 12, 13, 14 (image with Play Store) and 16. Settings showed See plans with 30 stamps left, and the paywall opened with the Google Play lines, no lifetime offer and no Apple wording.

### 5. Stamp render and save

**All seven styles saved to Photos at full size on every emulator version tried.** Wax Seal, Bottom band, Top band, Across, Corner mark, Tiled and Badge.

| Android | API | How it was run | Permission |
|---|---|---|---|
| 8.0 | 26 | one photo per style | asked, denied, tried again, allowed |
| 9 | 28 | one photo per style | asked, denied, tried again, allowed |
| 10 | 29 | one photo per style | none seen |
| 12 | 32 | one photo per style | asked, denied, tried again, allowed |
| 13 | 33 | four photos at once, every style | none seen |
| 16 | 36 | four photos at once, every style | none seen |

Test photos were 4032x3024, 3000x4000, one rotated by its EXIF tag (shown and saved upright at 2992x4000) and 8160x6120 (50 megapixels). On Android 13 and 16 each of the four went through all seven styles. On the older versions the four took turns, so each style was checked with one of them.

Evidence: each saved file was pulled off the emulator, its pixel size read, and compared with its source to confirm a stamp was there. The share button opened the Android share sheet. No crash lines named the app. Preview and saved copy were compared by eye on Android 9, 10, 12 and 13: placement and scale matched. The runs are under "Android Check (emulator, no secrets)" in Actions, which prints a contact sheet into its log (runs 47585786724 for 13 and 16, 47589854239 for 9 and 12, 47592864998 for 8.0, 47595582180 for 10).

Choosing several photos at once is checked only on Android 13 and 16. The older picker would not take a multiple selection from the test script.

### 6. Billing

The app reached the Google Play billing library. The emulators have no Play account and the products do not exist yet, so billing answered that it is not supported or the product query failed, and the paywall showed "The store could not be reached" with Try again. **Loading real products, buying, restoring and managing are not verified.**

### 7. Not verified

* The signed bundle on a device, and Play accepting it. It was built and inspected, not installed.
* Anything on a real phone.
* Any real or test purchase.
* Take a photo (the camera).
* A logo on a stamp, and fonts other than the default.
* The paywall appearing by itself after the 30th stamp.
* Android 7 (API 24 and 25), although the app allows it. The API 24 emulator never finished starting.
* Android 11, 14 save and render, and 15. Android 14 was used only for the first run screens and the paywall.
* Arm processors. The emulators are x86_64.
* Choosing several photos at once on Android 12 and older.
* Very large batches, low memory phones and cloud only photos.

## Problems found that were not fixed

1. **HEIC photos cannot be stamped on Android.** Tested on Android 10, 12, 13 and 16: the preview says it could not make one, and the photo fails with "Could not read this photo". The drawing library has no HEIC reader on Android. Many phones can save HEIC. The likely fix is a small conversion to JPEG on Android before stamping, which needs a new Expo library (`expo-image-manipulator`). That needs a yes first. I recommend doing it before a public release.
2. From reading the code, not tested, and the same on iPhone: after a batch, going back, changing the style and tapping Stamp again shows the old results. "Stamp more photos" works correctly.
3. The paywall says "You have used your free stamps" even when opened from Settings with 30 left. Same on iPhone.
4. From reading the code: if Play answers with an empty product list, the paywall shows no plans and no message.
5. From reading the code: the eight font choices map to about six looks on Android.

## For the desk and Phil

* The four secrets are set. "Android Build (AAB)" can be started by hand on this branch; it was, with version_code 1.
* A later upload needs a higher `android.versionCode` in `app.config.js`.
* GitHub warns that the workflow's actions are on old versions (setup-java v4, Node 20). Not a failure.
* Create only the `.monthly` and `.annual` subscriptions in Play. No lifetime product. A free trial offer, if added later, would not be chosen by the app as it stands.
* Play needs a privacy policy address. `privacyUrl` in `src/core/brand.json` is blank.
* The two middle paywall legal lines describe Apple's 24 hour renewal rule and were left as written. Check them against Play before release.
* A paid Android subscriber who is offline for more than a day loses unlimited stamps until the next store check. Keeping that is Phil's call.
* The free stamp count probably resets if the app is reinstalled on Android. Not tested.
* The lifetime product is still in the iPhone code. iOS was out of bounds for this job.
