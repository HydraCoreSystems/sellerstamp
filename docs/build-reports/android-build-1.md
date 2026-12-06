# SellerSeal Android build 1

Written December 5, 2026, updated the same night after the HEIC fix. Branch `claude/android-build-1`, pull request into `v1-build`.

## Where it stands

The Android code is done, checked on emulators, and **built into a signed bundle that passed its check** (`AAB CHECK: PASS`). HEIC photos now work on Android. Nothing has been uploaded to Play and nothing has run on a real phone.

## Branch reconciliation

GitHub has one branch, `v1-build`, at `45c88d5`. The local commits that had diverged from it were never pushed, so they could not be seen from this session. This work starts from `45c88d5`. `v1-build` was not rewritten, pushed to, or force pushed.

## What changed

* Selling is on for Android. A purchase goes to Google Play in Google's shape, with the base plan offer token read from the store at the moment of purchase.
* **No lifetime product on Android** (Phil's ruling, December 5). Android asks for, shows, buys and honors monthly and yearly only. iPhone behavior is unchanged.
* Pending Play purchases are not granted. A paid purchase Play has not been told about is acknowledged again, since Play refunds it otherwise.
* Play sends the app no end date, so an active plan counts for one day from the last store check. That is the rule the code already had.
* Manage subscription opens the Play page for this app.
* The paywall names Google Play and links to the Play terms on Android.
* **HEIC photos are converted to JPEG on Android** before they are stamped, at the photo's full pixel size and right way up (desk approval, December 5). It uses `expo-image-manipulator` 58.0.16, which adds no permissions. Each photo is converted once, the copy is deleted when the photos are done with, and the original is only read. iPhone does not take this path.
* Paywall wording on Android, **approved by Phil exactly as written**: "Your first 30 stamps were free. Keep stamping with a plan. Everything else stays the same." The iPhone line still offers to buy it once.
* The two renewal lines under the plans were Apple's 24 hour rule. They now describe Google Play, which charges when the next period starts. Android reads: "A subscription renews automatically until you cancel it. Cancel before your next billing period starts to avoid the next charge." and "Your account is charged for renewal at the start of each billing period." Source: Google Play Help, "Subscribe to services or content" and "Cancel, pause, or change a subscription on Google Play". The iPhone lines are unchanged.
* `android.versionCode` is 1 and versionName is 1.0.0.
* Removed from the Android manifest: broad photo read access, record audio, draw over other apps.
* Added the signed bundle workflow, the bundle verify script, and an emulator check that uses no secrets.

**Rulings recorded.** No lifetime product (December 5). Annual price: Phil ruled the Play annual product will be created at $29.99, not $39.99. Prices live in Play, not in the app, so there is no code change. The app hard codes no price and shows whatever Play returns.

## Acceptance evidence

### 1. Tests and typecheck

`npm test`: 130 passed in 9 files. `npm run typecheck`: clean. `npx expo lint`: clean.

The HEIC tests cover how a HEIC file is recognized, that each photo is converted once, that iPhone never takes the path, and that a failed conversion falls back to the usual message. The conversion itself ran only on emulators (section 5).

`buy()` itself is not called in a test, because the store library is loaded in a way the test runner cannot replace. The request it builds for each platform is tested.

### 2. Bundle facts

From [run 47604753507](https://github.com/HydraCoreSystems/sellerstamp/actions/runs/47604753507), December 5, 2026, commit `79a495c`, which includes the HEIC fix. Only documents and test scripts changed after it. An earlier bundle, run 47595520035, was built before the HEIC fix and should not be used.

* File: `sellerseal-1.aab`, inside the run's `sellerseal-android-aab` artifact (kept 30 days, to January 4, 2027)
* Package `com.gatheringmoss.sellerseal`, versionCode 1, versionName 1.0.0, not debuggable
* Size 114,812,784 bytes
* sha256 `b19fd6ccef7338802114a3246b5ab324d2910b4050a16402cd3730166be33004`
* Permissions: see the full list below. The two storage permissions are limited to Android 12 and older.

### 3. Verify output

```
AAB:         sellerseal-1.aab
size:        114812784 bytes
sha256:      b19fd6ccef7338802114a3246b5ab324d2910b4050a16402cd3730166be33004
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
bundle:      3874860 bytes, first bytes c61fbc03
--- signing
signature:   verified
Owner: CN=SellerSeal Android Upload, O=HydraCoreSystems
Valid from: Sun Dec 06 01:46:32 UTC 2026 until: Thu Apr 23 01:46:32 UTC 2054
  SHA1: 81:6A:8D:27:25:0C:3F:F9:FA:9F:FA:FA:13:F9:09:AD:49:F6:80:36
  SHA256: 0A:44:BE:EF:5F:09:4F:1F:3B:92:87:0D:25:25:15:3F:94:08:0B:FF:CB:F7:73:70:23:74:6C:58:A8:E6:4E:51
AAB CHECK: PASS
```

**Upload key fingerprint, settled.** The SHA1 above, `81:6A:8D:27:25:0C:3F:F9:FA:9F:FA:FA:13:F9:09:AD:49:F6:80:36`, is the true upload key fingerprint (alias `sellerseal-upload`). An earlier pasted copy had one `FA` missing. Use the 20 pair value.

The first signed run, before the secrets were set, stopped at its first check and named all four as missing.

### 4. Settings, See plans, and the paywall on the free plan

Confirmed by driving a release build on emulators: Android 8.0, 9, 10, 12, 13, 14 (image with Play Store) and 16, again after the HEIC fix. Settings showed See plans with 30 stamps left, and the paywall opened with the Google Play lines, no lifetime offer and no Apple wording.

### 5. Stamp render and save

**All seven styles saved to Photos at full size on every emulator version tried.** Wax Seal, Bottom band, Top band, Across, Corner mark, Tiled and Badge.

| Android | API | How it was run | Permission |
|---|---|---|---|
| 8.0 | 26 | one photo per style | asked, denied, tried again, allowed |
| 9 | 28 | one photo per style | asked, denied, tried again, allowed |
| 10 | 29 | one photo per style | asked, denied, tried again, allowed |
| 12 | 32 | one photo per style | asked, denied, tried again, allowed |
| 13 | 33 | four photos at once, every style | none seen |
| 16 | 36 | four photos at once, every style | none seen |

Test photos were 4032x3024, 3000x4000, one rotated by its EXIF tag (shown and saved upright at 2992x4000) and 8160x6120 (50 megapixels). On Android 13 and 16 each of the four went through all seven styles. On the older versions the four took turns, so each style was checked with one of them.

Evidence: each saved file was pulled off the emulator, its pixel size read, and compared with its source to confirm a stamp was there. The share button opened the Android share sheet. No crash lines named the app. Preview and saved copy were compared by eye on Android 9, 10, 12 and 13: placement and scale matched. The runs are under "Android Check (emulator, no secrets)" in Actions, which prints a contact sheet into its log (runs 47585786724 for 13 and 16, 47589854239 for 9 and 12, 47592864998 for 8.0, 47595582180 for 10).

After the HEIC fix every version above was run again, and the seven styles still saved at full size with a stamp present (Android 8.0 needed a second run, see below).

**HEIC photos.** Two test files were made: a plain 4032x3024 HEIC, and one stored sideways the way an iPhone stores a portrait, with both a rotation box and an EXIF orientation tag that say how to turn it (a reader that applies both turns it twice). Each was picked, stamped and saved, and the saved file's size and which way up it is were checked against the source.

| Android | Plain HEIC | Sideways HEIC |
|---|---|---|
| 9 (API 28) | 4032x3024, stamped | 2992x4000 upright, stamped |
| 10 (API 29) | 4032x3024, stamped | 2992x4000 upright, stamped |
| 12 (API 32) | 4032x3024, stamped | 2992x4000 upright, stamped |
| 16 (API 36) | 4032x3024, stamped | 2992x4000 upright, stamped |
| 13 (API 33) | fails | fails |
| 8.0 (API 26) | not testable | not testable |

* **Android 13 emulator:** the phone's own decoder could not read the file. Its log says "HeifDecoderImpl: getSize: not supported!" and its video frame fallback reports that all codecs failed. That is the system image, not the app: the same files pass on Android 12 and 16. I could not confirm this on a real Android 13 phone. If a phone has no HEVC decoder it cannot read HEIC, the stamp fails the way it did before, and the seller sees "Could not read this photo."
* **Android 8.0:** the system does not index HEIC files, so the picker never showed the test file. Android 8 does not support the format at all, and its phones did not save HEIC from the camera.
* The test files come from a library, not an iPhone. A real iPhone HEIC (tiled, possibly 10 bit or Display P3) was not available. Color profile handling on a converted wide color photo is unchecked.

Run 47599643679 has the HEIC and style results for 9, 10, 12, 13 and 16, and run 47602172641 the Android 13 decoder log and the clean Android 8.0 rerun.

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
* HEIC on a real phone, on a real iPhone file, and on an Android 13 phone. See the table above.
* A logo picked as a HEIC image. Only photos are converted.
* One unexplained crash: in one Android 8.0 run (47599643679) a fatal exception was logged during the Tiled step, before the picker opened, and that run's log did not keep its stack. Two other Android 8.0 runs and the rerun with crash logging on were clean. It could be the emulator or the app, and I cannot say which.
* Android 7 (API 24 and 25), although the app allows it. The API 24 emulator never finished starting.
* Android 11, 14 save and render, and 15. Android 14 was used only for the first run screens and the paywall.
* Arm processors. The emulators are x86_64.
* Choosing several photos at once on Android 12 and older.
* Very large batches, low memory phones and cloud only photos.

## Problems found that were not fixed

1. HEIC on Android is fixed except where the phone itself cannot read the format. See section 5.
2. From reading the code, not tested, and the same on iPhone: after a batch, going back, changing the style and tapping Stamp again shows the old results. "Stamp more photos" works correctly.
3. The paywall says "You have used your free stamps" even when opened from Settings with 30 left. Same on iPhone.
4. From reading the code: if Play answers with an empty product list, the paywall shows no plans and no message.
5. From reading the code: the eight font choices map to about six looks on Android.

## For the desk and Phil

* The four secrets are set. "Android Build (AAB)" can be started by hand on this branch; it was, with version_code 1.
* A later upload needs a higher `android.versionCode` in `app.config.js`.
* GitHub warns that the workflow's actions are on old versions (setup-java v4, Node 20). Not a failure.
* Create only the `.monthly` and `.annual` subscriptions in Play, with the annual at $29.99 (Phil's ruling). No lifetime product. A free trial offer, if added later, would not be chosen by the app as it stands.
* Play needs a privacy policy address. It is a Play listing item, not app code: https://gatheringmoss.shop/pages/sellerseal-privacy-policy is live, and the desk will use it at listing time. `privacyUrl` in `src/core/brand.json` is still blank.
* `expo-image-manipulator` is now a dependency of the whole app, so the next iPhone build will also link it, though iPhone never calls it. Nothing else on the iPhone side changed.
* A paid Android subscriber who is offline for more than a day loses unlimited stamps until the next store check. Keeping that is Phil's call.
* The free stamp count probably resets if the app is reinstalled on Android. Not tested.
* The lifetime product is still in the iPhone code. iOS was out of bounds for this job.
