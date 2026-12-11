# SellerSeal Android fixes 1

Superseded by the [version code 7 build report](android-vc7.md). This report records the historical version code 4 bundle.

Written December 11, 2026. SellerSeal is in review. It is not live. Nothing here was submitted. No console and no Play listing was touched. The desk owns the listing and the audit. The builder does not grade this fix.

The App Building Bible was never attached to any job. Only the fix list and the builder preamble were. This report says so rather than claiming its checks.

## The bundle

* Branch `claude/android-fixes-1`, built from commit `bd238cf40fea526b07ae0302b6e904b17222b721`. It sits on `cb2b7c6`, the unsubmitted version code 3 line. Later commits on the branch change documents only.
* Workflow run 48798866455, Android Build (AAB), signed with the upload key.
* File `sellerseal-4.aab`, 114,822,672 bytes, sha256 `372b0426f920b440a0815cb46fc279a0701a45d60037dc8ad25e4d293142673b`.
* Package com.gatheringmoss.sellersealapp, version 1.0.0, version code 4. The earlier versions on GitHub are 1, 2 and the held 3, so 4 is above all of them. Any bundle uploaded to Play outside GitHub is unknown to the builder and the desk must check that against 4.
* Signing certificate SHA256 0A:44:BE:EF:5F:09:4F:1F:3B:92:87:0D:25:25:15:3F:94:08:0B:FF:CB:F7:73:70:23:74:6C:58:A8:E6:4E:51, the same as the earlier bundles.
* Held as the DRAFT release `sellerseal-android-1.0.0-vc4-held`. The one off publish branch `claude/publish-aab-tmp` still exists. GitHub refuses branch deletion from this session, so Phil or the desk can delete it.
* Bundle check: AAB CHECK PASS. Not debuggable, minSdk 24, targetSdk 36, Hermes bytecode, signature verified, privacy address and Google Play words present, layout proof code absent.
* Permissions in the finished bundle: ACCESS_NETWORK_STATE, CAMERA, INTERNET, READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE, com.android.vending.BILLING. USE_BIOMETRIC, USE_FINGERPRINT and VIBRATE are gone, and the check now fails if they come back. READ and WRITE_EXTERNAL_STORAGE remain because the media library needs them to save a photo on Android 9 and older. They are not requested on Android 10 and newer (the API 33 emulator listed none of them).

## Tests

226 tests in 13 files, all passing, plus typecheck and lint clean. They ran in CI style on the builder machine, not on a phone. New files: offline.test.ts, ledger.test.ts, drawable.test.ts, controls.test.ts. Changed tests that asserted the one day expiry and the lenient paid and base offer rules were updated on purpose.

## Grade 1

1. Durable stamps. Stamped copies are written to the app's own files, not the cache. After every photo the batch record is saved first, and only then is the stamp counted, by photo id, so a repeat never counts twice. A stamp is not counted while its record write is failing, and the next good write counts everything done so far. On the next start any recorded but uncounted stamp is counted once. A photo that was mid stamp when the app died goes back to waiting and is never counted. A done photo whose file vanished becomes failed with a plain message. The seller sees "Continue your last batch" on Home, and leaving or replacing a batch with unsaved stamps asks first. Unreferenced files are removed only when older than three days, so a copy whose record failed is not swept. Proof: ledger.test.ts drives the real batch runner through kill points (mid photo, between record and count, mid batch), retry, partial and failed writes, and the free limit.
2. Paid offline access. A Google Play plan is open from the last clear active answer and stays open offline for any length of time or clock setting. Only a clear answer that nothing is active removes it. A connection that cannot be opened or a failed call changes nothing. An older saved answer from earlier builds (a one day guess) is read as open, so existing buyers are grandfathered. Settings shows when the plan was last checked. Tradeoff: a buyer who cancels or is refunded keeps access until the app next gets a clear answer from Play, which happens on start, on coming back to the app and on Restore. A phone kept offline forever keeps access. The builder chose protecting paying buyers over closing that gap. Proof: offline.test.ts.
3. Empty draw lists are rejected before any file is written or counted: blank profile, blank design room, tiny photo, a chosen logo that cannot be read, and non finite numbers, across all seven styles. Proof: drawable.test.ts.
4. An empty or unusable store list is a store failure with Try again. Cases covered: empty, one product, wrong product, duplicate, no price. A plan with no base offer says it cannot be bought right now.
5. Only the matched base offer is bought. Only the purchased state is paid on Google Play (Apple keeps its old rule, so an iPhone buyer is never locked out by an unknown state word). Canceled, declined, pending (also from the update listener), already owned and nothing to restore each show their own words, not the store failure message.
6. Retracted item, no work done, as instructed.
7. Data safety evidence is in the next section.

## Evidence for the desk, data safety and privacy (builder facts)

Read from the source and the finished bundle. Nothing here was tested against a network capture.

* Photos, logos, seller text, designs and the stamp counter are read and written on the phone only. The app code contains no fetch, no web socket and no upload call. The only web addresses the app opens are the privacy page and Google Play terms and subscriptions pages, each by a tap.
* There is no developer analytics, crash reporter, advertising or tracking library in the dependencies. The bundle scan found no firebase, crashlytics, sentry, amplitude, mixpanel or admob strings.
* Sharing a photo opens the Android share sheet only when the seller taps Share. The seller chooses the destination.
* Google Play Billing runs through the expo-iap library. Purchases and subscription status are exchanged between the phone and Google Play. The app keeps the plan state on the phone and sends nothing to the developer. The library contains optional IAPKit verification strings. The app never calls verification, so no purchase data goes to that service. Card details are handled by Google Play and are not collected by the developer.
* The bundle check prints a network inventory of every web address in the shipped code, labelled as an app link or library text. It is strings only, not proof of calls.
* The desk must capture the encryption declaration fresh. The builder does not answer it.

## Facts for the privacy page (the desk edits the shop page)

* Counter storage on Android: the free stamp count is kept in two places on the phone, Android's encrypted store and the app's own database. It is not promised to survive a reinstall.
* Backup. The finished manifest has allowBackup true, with the secure store backup and extraction rules that exclude the encrypted copy. The app database (profile, designs, counter copy, plan state, batch record) and the app's files (logos, stamped copies not yet discarded) are therefore eligible for Google cloud backup and device to device transfer if the seller has them on. This was read from the manifest and was not tested on a device. Photos already saved to the camera roll are not part of the app's backup.
* Reinstall: with backup on, the count and designs can come back. With backup off, or cleared data, the app starts fresh with 30 free stamps. A paid plan is restored from Google Play with Restore purchases.
* Play end dates: Google Play gives the app no end date. The app trusts the last clear Play answer, as described under item 2.
* No export and import was built. The desk has not ruled a route, so the builder reports what backup covers and stops there.

## Grade 2

* Safe initials: emoji, symbols, combining marks, right to left, long and numeric names never throw. Proof in drawable.test.ts. An all symbol name draws no badge words rather than a broken mark.
* Fresh runs: starting a batch always makes a new run with the design as it is then, and a retry uses that run's own design. Old rows never pose as the new design. The batch screen cannot be left while a run is active.
* Controls style by style: each control is shown only where it changes the picture, and a line says which controls the style does not use. A test compares the draw list with and without each control for every style and fails if the screen and the picture disagree. Wax Seal now uses the profile room when the design has none.
* Fonts: Android offers five looks that really differ (clean, classic, modern, display, mono) instead of eight. Designs saved with the other three draw exactly as before. These were NOT photographed on an Android phone or emulator, so whether the five are visibly distinct is owed.
* The 20 design limit shows a clear message on add and on duplicate. Remove asks first.
* Save lock: a second tap while saving does nothing, and saved copies are recorded once.
* Logos are read back at pick time. HEIC is converted. A logo that cannot be read or saved is refused with a message. A chosen logo that cannot be read never turns into a silent stamp without it.
* Storage failures: a banner shows while the phone refuses a write. Each kind of write (profile, designs, counter, plan, batch record) is tracked on its own, so a good write of one does not hide a failed write of another. A failed discard also shows it.
* Permissions: biometric, fingerprint and vibrate removed. No feature uses them.
* Privacy link stays in Settings and on the paywall.

## Grade 3

* Welcome back title for a seller who already has a name on the phone, and a plain message when the sample cannot be made.
* This report replaces the older reports, which now carry a superseded note.
* Not done: large text, small phone, tablet and dark setting checks, long translated prices, and Wax Seal shaping on real Android fonts. These need a phone.

## What ran versus what was only read

Ran:
* 226 unit tests, typecheck and lint, on the builder machine.
* The signed bundle build and bundle check in CI (run 48798866455).
* The emulator check (run 48798870124). API 33 passed. API 26 failed the two HEIC steps (plain and rotated), the same two that failed on earlier bundles, and all stamping, saving and share steps passed there. The emulator has no Google Play, so the paywall showed the store unreachable message and no prices.

Only read, not run:
* The new Home resume card, discard prompts, design limit and delete prompts, welcome back text, logo error dialogs, storage banner and Android font list. They are covered by logic tests where the logic is plain code, and by the type checker, but no one saw them on a screen.
* Backup behavior, the network inventory meaning, and the Play Billing paths.

Not proved, owed to a phone and the desk's tester route:
* Install of this exact bundle through a Play test track on a real Android phone, and a full real phone pass.
* License tester purchase pass: monthly, annual, acknowledgement, restore after reinstall, manage, cancel, renewal, pending and offline paid use.
* Kill and reopen of the real app, denied and partial gallery save on a real phone.
* Font look on Android, accessibility and device size checks.
* No claim is made about why Google held version code 2.
