# SellerSeal Android version code 7

The repair continues `claude/android-fixes-2` from `e778fc21618f5ce3646613cb401db3eb5d0eea4c`, whose parent is `7752682`. App version 1.0.0, package `com.gatheringmoss.sellersealapp`. This report supersedes the version code 4 build report. The build is held for independent review.

- Batch startup copies every picked source to app storage before it records the run and starts stamping. Boot cleanup keeps sources referenced by an open ledger, including working copies of earlier runs.
- Gallery save stops at the first refused batch record write. A retry in the same session uses the result of any completed gallery write. A restart after a refused completion write can show the in-progress item as possibly saved.
- Privacy copy names the profile, designs, logos, stamp count, plan state and batch record as eligible for Google backup or device transfer. The Android rules exclude stamped and working photo copies.
- The running paywall, storage banner and batch leave path use the tested decision functions. Google Play plan IDs remain full literals and the paywall explains the free stamps in present tense.
- Retrieved and opened the historical font sheet from run 48814464916. It lacks confirmed Bold switch states. Android offers Modern and Mono in a single weight. The updated emulator workflow checks the switch state for Clean, Classic and Display and publishes its contact sheet.
- Local tests exercise a kill before item two, a boot after the three-day cleanup cutoff, and refused ledger writes at startup and around gallery save. Typechecking and lint are run separately.

The signed build workflow records the exact bundle size, SHA-256, certificate, full permission elements and static network inventory in `android-verify.txt` beside the AAB. The inventory comes from source and bundle inspection. Backup behavior was read from the Android rules.
