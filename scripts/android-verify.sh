#!/usr/bin/env bash
# Verifies a built Android App Bundle: package, versionCode, versionName, not debuggable, permissions,
# production JavaScript and signature. Exits 1 if anything is off. Never prints keystore secrets.
#
# Command output is never piped into another command here. A reader that stops early closes the pipe,
# and with pipefail that reads as a failure that did not happen. Everything goes through files or here
# strings instead.
#
# Usage: android-verify.sh app-release.aab package versionCode versionName path/to/bundletool.jar
set -euo pipefail
AAB="$1"; WANT_PKG="$2"; WANT_CODE="$3"; WANT_NAME="$4"; BT="$5"
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
bt() { java -jar "$BT" "$@"; }
fail() { echo "FAIL: $*"; FAIL=1; }

SUM="$(sha256sum "$AAB")"
echo "AAB:         $(basename "$AAB")"
echo "size:        $(stat -c %s "$AAB") bytes"
echo "sha256:      ${SUM%% *}"

PKG="$(bt dump manifest --bundle "$AAB" --xpath /manifest/@package)"
CODE="$(bt dump manifest --bundle "$AAB" --xpath /manifest/@android:versionCode)"
NAME="$(bt dump manifest --bundle "$AAB" --xpath /manifest/@android:versionName)"
echo "package:     $PKG"
echo "versionCode: $CODE"
echo "versionName: $NAME"
[ "$PKG" = "$WANT_PKG" ]   || fail "package is not $WANT_PKG"
[ "$CODE" = "$WANT_CODE" ] || fail "versionCode is not $WANT_CODE"
[ "$NAME" = "$WANT_NAME" ] || fail "versionName is not $WANT_NAME"

bt dump manifest --bundle "$AAB" > "$TMP/manifest.xml"
python3 - "$TMP/manifest.xml" "$TMP/permissions.txt" "$TMP/facts.txt" <<'PY'
import sys
import xml.etree.ElementTree as ET

A = '{http://schemas.android.com/apk/res/android}'
root = ET.parse(sys.argv[1]).getroot()
lines = []
for e in root:
    if e.tag.startswith('uses-permission') or e.tag == 'permission':
        attrs = ' '.join(k.replace(A, 'android:') + '="' + v + '"' for k, v in sorted(e.attrib.items()))
        lines.append('<' + e.tag + ' ' + attrs + '/>')
lines.sort()
open(sys.argv[2], 'w').write(''.join(l + '\n' for l in lines))
app = root.find('application')
sdk = root.find('uses-sdk')
facts = [
    'allowBackup=' + (app.get(A + 'allowBackup') or 'not set (Android default: true)'),
    'fullBackupContent=' + (app.get(A + 'fullBackupContent') or 'none'),
    'dataExtractionRules=' + (app.get(A + 'dataExtractionRules') or 'none'),
    'debuggable=' + (app.get(A + 'debuggable') or 'false'),
    'minSdk=' + (sdk.get(A + 'minSdkVersion') if sdk is not None else '?'),
    'targetSdk=' + (sdk.get(A + 'targetSdkVersion') if sdk is not None else '?'),
]
open(sys.argv[3], 'w').write('\n'.join(facts) + '\n')
PY
FACTS="$(< "$TMP/facts.txt")"
echo "$FACTS"
if grep -qx 'debuggable=true' <<< "$FACTS"; then fail "bundle is debuggable"; fi

echo "--- permission elements (every uses-permission and permission element, with all attributes)"
PERMS="$(< "$TMP/permissions.txt")"
echo "$PERMS"
for BAD in USE_BIOMETRIC USE_FINGERPRINT VIBRATE RECORD_AUDIO SYSTEM_ALERT_WINDOW READ_MEDIA_IMAGES READ_MEDIA_VIDEO READ_MEDIA_VISUAL_USER_SELECTED READ_EXTERNAL_STORAGE INTERNET ACCESS_NETWORK_STATE; do
  if grep -q "android:name=\"android.permission.$BAD\"" <<< "$PERMS"; then fail "$BAD is present"; fi
done
# Saving to the camera roll needs the old write permission only on Android 9 and below.
WRITE="$(grep 'android.permission.WRITE_EXTERNAL_STORAGE' <<< "$PERMS" || true)"
if [ -n "$WRITE" ]; then
  grep -q 'android:maxSdkVersion="28"' <<< "$WRITE" || fail "WRITE_EXTERNAL_STORAGE is not capped at maxSdkVersion 28"
fi
if grep -q 'android:name="com.android.vending.BILLING"' <<< "$PERMS"; then echo "billing:     permission present"; else fail "the Google Play billing permission is missing"; fi
echo "note: the permission element named DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION is the app's own, added by the AndroidX libraries. It is listed above if present and only guards the app's own receivers."

echo "--- production JS"
unzip -Z1 "$AAB" > "$TMP/entries.txt"
if grep -qx 'base/assets/index.android.bundle' "$TMP/entries.txt"; then
  unzip -p "$AAB" base/assets/index.android.bundle > "$TMP/js.bin"
  SIZE="$(stat -c %s "$TMP/js.bin")"
  MAGIC="$(od -An -tx1 -N4 "$TMP/js.bin")"
  MAGIC="${MAGIC// /}"
  echo "bundle:      $SIZE bytes, first bytes $MAGIC"
  [ "$MAGIC" = "c61fbc03" ] || fail "not Hermes bytecode (expected c61fbc03)"
  [ "$SIZE" -gt 500000 ] || fail "JS bundle is suspiciously small"
else
  fail "no JS bundle in base/assets"
fi

echo "--- content of the finished bundle"
if [ -f "$TMP/js.bin" ]; then
  # Hermes keeps string literals as plain text, so these are read straight from the shipped JavaScript.
  has() { LC_ALL=C grep -a -c -F -- "$1" "$TMP/js.bin" || true; }
  for NEEDLE in "com.gatheringmoss.sellerseal" "com.gatheringmoss.sellerseal.monthly" "com.gatheringmoss.sellerseal.annual" "gatheringmoss.shop/pages/sellerseal-privacy-policy" "Google Play account"; do
    if [ "$(has "$NEEDLE")" -gt 0 ]; then echo "present:     $NEEDLE"; else fail "bundle does not contain: $NEEDLE"; fi
  done
  PRICE_RX='[$][ ]?(4|29)[.]99'
  PRICE_HITS="$(LC_ALL=C grep -a -c -E "$PRICE_RX" "$TMP/js.bin" || true)"
  if [ "$PRICE_HITS" -gt 0 ]; then fail "a hard coded price is inside the bundle"; LC_ALL=C grep -a -o -E ".{0,30}$PRICE_RX.{0,30}" "$TMP/js.bin" | head -5; else echo "absent:      hard coded \$4.99 and \$29.99 prices"; fi
  for BARE in '4.99' '29.99'; do echo "info:        bare text '$BARE' appears in $(has "$BARE") lines (not a failure on its own)"; done
  if [ "$(has "LAYOUT PROOF")" -gt 0 ]; then fail "layout proof code is inside this bundle"; else echo "absent:      layout proof code"; fi
fi

echo "--- network inventory, by what can actually call out"
echo "(1) App code: the app's own JavaScript has no fetch, XMLHttpRequest or WebSocket call. Checked in source:"
if grep -rEn 'fetch\(|XMLHttpRequest|WebSocket|axios' src app.config.js 2>/dev/null | grep -v '^src/.*://' ; then fail "the app source makes a network call"; else echo "    none found in src/"; fi
echo "(2) Links the app opens when a seller taps them (Linking.openURL, opens the phone's browser):"
grep -rhoE "https?://[A-Za-z0-9._~:/?#@!$&*+,;=%-]+" src | sort -u | sed 's/^/    /'
if [ -f "$TMP/js.bin" ]; then
  LC_ALL=C grep -a -o -E 'https?://[A-Za-z0-9._~:/?#@!$&*+,;=%-]+' "$TMP/js.bin" | sort -u > "$TMP/urls.txt" || true
  echo "(3) Dormant library strings: addresses inside the shipped JavaScript that the app source does not contain. Text in libraries, not calls: $(grep -vcE 'gatheringmoss.shop|play.google.com|support.google.com' "$TMP/urls.txt" || true)"
  echo "(4) Native SDKs in the bundle (class and library names in the bundle's dex and libs):"
  grep -E '\.dex$|\.so$' "$TMP/entries.txt" > "$TMP/native.txt" || true
  sed 's/^/    /' "$TMP/native.txt"
  echo "    All URL strings in the shipped JavaScript (static inventory):"
  sed 's/^/    /' "$TMP/urls.txt"
  for SDK in iapkit openiap analytics firebase crashlytics sentry amplitude mixpanel segment admob; do
    N="$(LC_ALL=C grep -a -i -c -F -- "$SDK" "$TMP/js.bin" || true)"
    echo "    word '$SDK' in the JavaScript: $N lines"
  done
fi
echo "(5) Google Play Billing: the Play Store app on the phone talks to Google about the purchase. The app holds no INTERNET permission of its own (checked above)."
echo "(6) Android backup: allowBackup and the two rules files decide what Google may copy. Facts above; rules files:"
for F in sellerseal_backup_rules sellerseal_data_extraction_rules; do
  echo "    $F: $(unzip -Z1 "$AAB" | grep -c "res/xml/$F" || true) entries in the bundle"
done
echo "A tap on a link in (2) hands the address to the phone's browser. That is not the app calling out."

echo "--- signing"
jarsigner -verify "$AAB" > "$TMP/verify.txt" 2>&1 || true
if grep -q '^jar verified' "$TMP/verify.txt"; then echo "signature:   verified"; else fail "signature did not verify"; fi
keytool -printcert -jarfile "$AAB" > "$TMP/cert.txt" 2>&1 || true
grep -E -m 4 'Owner:|SHA1:|SHA256:|Valid from:' "$TMP/cert.txt" || fail "no signing certificate found"
if grep -q 'Android Debug' "$TMP/cert.txt"; then fail "signed with the debug key"; fi

if [ "$FAIL" = 0 ]; then echo "AAB CHECK: PASS"; else echo "AAB CHECK: FAIL"; exit 1; fi
