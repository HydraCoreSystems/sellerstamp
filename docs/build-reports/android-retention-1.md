> SUPERSEDED on December 11, 2026 by `docs/build-reports/android-fixes-1.md`. The bundle facts below (commit, version code, size, hash, permissions, known defects) describe an older bundle and are history, not the current build.

# SellerSeal Android retention 1, Wave 1

Written December 10, 2026. Branch `claude/android-retention-1`, cut from `d93d878` (the version code 2 line). SellerSeal is in review. It is not live. Nothing here was submitted, and no console was touched.

## Where it stands

Wave 1 code and checks are done. No real phone was available to this builder, so every real phone item below is owed, with a script for it. Emulator passes are not counted as done.

## The version code 2 line

* `0af35ab` package change to com.gatheringmoss.sellersealapp, then `d93d878` privacy link and version code 2, then this branch.
* iOS bundle id stays com.gatheringmoss.sellerseal. Product ids stay com.gatheringmoss.sellerseal.monthly and com.gatheringmoss.sellerseal.annual.
* This branch raises android.versionCode to 3, because version code 2 is the build already in review and a changed bundle cannot reuse it. versionName stays 1.0.0.

## What changed

1. The paywall heading said "You have used your free stamps" even when a seller opened it from Settings with free stamps left. It now says "Choose a plan" while any free stamps remain, and keeps the old line when none are left. This was the one wrong sentence found in the sweep.
2. A paywall photo mode for layout checks only. A build made with EXPO_PUBLIC_LAYOUT_PROOF set to 1 shows placeholder prices under a red label. The shipped build is made without it. The bundle check now fails if that code is inside a bundle.
3. The bundle check reads the finished bundle for the package, the product id parts, the privacy link, the Google Play wording, and the absence of the layout proof code.
4. A workflow and script that photograph the paywall on an emulator (`android-paywall-frame.yml`, `scripts/emulator/paywall_frame.py`).
5. Six tests added.

Files: app.config.js, src/core/copy.ts, src/app/paywall.tsx, src/lib/iap.ts, scripts/android-verify.sh, scripts/emulator/paywall_frame.py, .github/workflows/android-paywall-frame.yml, test/android.test.ts, and this report.

## Word sweep

* Style count: no screen says a number of styles. The app lists seven (Wax Seal, Bottom band, Top band, Across, Corner mark, Tiled, Badge). A test now fails if any app word says a number of styles. The old "six" lives only in copy used to rebuild the Play listing, which is desk work.
* Apple wording on Android: the Android paywall lines name the Google Play account and link to Play terms. A test fails on Apple, App Store, lifetime, pay once or 24 hours in any Android paywall line.
* Lifetime on Play: Android asks for, shows and honors monthly and yearly only. The lifetime wording exists in code for iPhone only.
* Protection promise: every screen uses the one honest line, that a stamp discourages casual copying and does not make copying impossible. The existing copy test enforces it.
* Not changed: the word "Photos" in the save buttons. It reads fine on Android, and the album wording belongs to Wave 2.

## The cash register, read in code

What the code does, read in src/lib/iap.ts, src/core/entitlement.ts and src/core/purchase.ts:

* Android sells the monthly and annual plans. It builds a Google Play request with the plan's own base offer token, read fresh from Play. It refuses a plan with no token.
* A purchase only counts once finished. A paid purchase is acknowledged to Play. Paid purchases Play still waits to hear about are acknowledged again at the next check, which matters because Play refunds a purchase that is not acknowledged.
* After a purchase the app asks Play what is active, lifts the count, and the paywall closes by itself.
* Restore asks Play for earlier purchases, then checks. The same check runs when the app opens and each time it comes back to the front, so a reinstall restores without a tap.
* Manage subscription opens the Play page for com.gatheringmoss.sellersealapp.
* A plan Play lists as active counts for one day from the last time Play was asked.

Limits found by reading, not by testing:

* A paid seller who stays offline more than a day, with the app opened in that time, loses the lifted count until the app reaches Play again. Stamps already made and saved are untouched.
* A purchase the seller cancels or Play declines shows nothing on screen by design. A purchase that cannot start shows "The store could not be reached."
* A seller can only reach the plans while on the free count, so buying a second plan on top of the first is not a path in the app.

Tests that cover it: 136 pass in 9 files (130 before this wave). They cover the request shape, the offer token choice, reading Play's answer, acknowledgement, no lifetime on Android, and the store wording. The store itself is not called in any test.

## The tester route the desk must use

Written from Google's billing test guide. The desk must confirm each point in the console. This builder did not open it.

1. In Play Console, Settings, License testing, add the Google accounts that will test. Testers pay nothing and get test payment methods, including an approves always card.
2. The package name must match: com.gatheringmoss.sellersealapp. The build must be uploaded to a Play test track, usually internal testing, and installed from Play through the tester's opt in link. A sideloaded file cannot run the store.
3. The monthly and annual subscriptions must exist and be active in that app, at $4.99 and $29.99.
4. Test subscriptions renew fast (a month in about five minutes) and stop after six renewals, so renewal and cancel can be watched in one sitting.
5. A tester's purchase that the app does not acknowledge is refunded after about three minutes. That is a useful check that acknowledgement works.

Whether an internal test upload is allowed while the production review is open is a console decision for the desk. Until that route exists, these cannot be proven: real store prices, a purchase, restore after reinstall, manage subscription, and acknowledgement.

## Real phone acceptance pass (owed)

Run on one real Android phone, ideally two Android versions. Install the version code 3 file from the held draft release, or the Play test track build once it exists. Fill in the table as you go. Record exact words of any failure.

1. Cold install. Remove any old copy first. Record phone, Android version, and the install source.
2. First run. Enter a name and a room. Confirm the sample stamp shows before any photo access is asked.
3. Pick a real batch of 10 or more photos from the camera roll, including at least one portrait and one large photo. Record the batch size.
4. Take one photo with the camera from the home screen. Confirm the camera asks once, takes the photo, and the studio opens with it.
5. In the studio, pick each of the seven styles in turn and stamp that style on a photo. For each, record seconds from tapping Stamp these photos to the last row reading Done.
6. Tap Save all to Photos. Open the phone gallery. Confirm every copy is there at full size. Compare the pixel size of one saved copy with its original in the file info.
7. Confirm the originals are unchanged: same size, same date, no stamp.
8. Make one photo fail on purpose if you can (for example a photo moved away during the run). Tap Try again on that row. Record the exact words shown.
9. If the phone can supply a HEIC photo, stamp one. Record the result and exact failure words.
10. Close the app from recent apps, open it again. Confirm the designs, the count of free stamps left, and the profile are all as they were.
11. Free count: note the number left before and after the batch. It should drop by one per stamp made.

| Step | Phone | Android | Batch | Seconds | Result | Exact words if it failed |
|---|---|---|---|---|---|---|

## Purchase pass on the tester route (owed)

On the same phone with a license tester account, installed from Play:

1. Open Settings, See plans. Record the two prices exactly as shown. Expected $4.99 a month and $29.99 a year.
2. Buy the monthly plan with the approves always card. Expect the paywall to close and Settings to say the plan is active.
3. Open Settings, Manage subscription. Expect the Play subscription page for this app.
4. Wait for a test renewal. Expect the plan to stay active.
5. Cancel in Play. Expect the plan to end after its period and the count to return.
6. Uninstall, reinstall from Play, open the app. Expect the plan to come back with no tap. Also tap Restore purchases once.
7. Throughout, confirm the designs and the count of stamps used are intact in every state.
8. Repeat steps 2 to 7 once with the annual plan.

## The paywall frames

Taken on an Android 13 emulator from the finished code, run 48572795540 (job logs hold the frames).

* `paywall_REAL_store_unreachable_top.jpg` is the build that ships. An emulator has no Play connection, so it shows no prices and the honest "store could not be reached" message. Heading "Choose a plan", the full first sentence, Google Play account wording, no Apple words, no lifetime.
* `paywall_LAYOUT_PROOF_top.jpg` and `paywall_LAYOUT_PROOF_bottom.jpg` come from a build made with the layout flag. The prices $29.99 and $4.99 on them are placeholders typed in for the picture, and a red line on the frame says so. They show layout only: the full first sentence, both plans, Google Play wording, the terms link and the Privacy Policy link. They are not store prices and must not be presented as real.

A frame with store prices needs the tester route above.

## Not done

* Wave 2 and Wave 3. Phil asked for Wave 1.
* Any real phone step, any real purchase, any console work.
* Price shape proposals, which belong to Wave 3 and are Phil's call.
