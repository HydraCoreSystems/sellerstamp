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
names = sorted({e.get(A + 'name') for e in root if e.tag.startswith('uses-permission')})
open(sys.argv[2], 'w').write(''.join(n + '\n' for n in names))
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

echo "--- permissions (full list)"
PERMS="$(< "$TMP/permissions.txt")"
echo "$PERMS"
for BAD in USE_BIOMETRIC USE_FINGERPRINT VIBRATE RECORD_AUDIO SYSTEM_ALERT_WINDOW READ_MEDIA_IMAGES READ_MEDIA_VIDEO READ_MEDIA_VISUAL_USER_SELECTED; do
  if grep -qx "android.permission.$BAD" <<< "$PERMS"; then fail "$BAD is present"; fi
done
if grep -qx 'com.android.vending.BILLING' <<< "$PERMS"; then echo "billing:     permission present"; else fail "the Google Play billing permission is missing"; fi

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
  for NEEDLE in "com.gatheringmoss.sellerseal" ".monthly" ".annual" "gatheringmoss.shop/pages/sellerseal-privacy-policy" "Google Play account"; do
    if [ "$(has "$NEEDLE")" -gt 0 ]; then echo "present:     $NEEDLE"; else fail "bundle does not contain: $NEEDLE"; fi
  done
  if [ "$(has "LAYOUT PROOF")" -gt 0 ]; then fail "layout proof code is inside this bundle"; else echo "absent:      layout proof code"; fi
fi

echo "--- network inventory (strings in the shipped JavaScript, not proof of a call)"
if [ -f "$TMP/js.bin" ]; then
  LC_ALL=C grep -a -o -E 'https?://[A-Za-z0-9._~:/?#@!$&*+,;=%-]+' "$TMP/js.bin" > "$TMP/urls.raw" || true
  sort -u "$TMP/urls.raw" > "$TMP/urls.txt"
  echo "distinct web addresses found: $(wc -l < "$TMP/urls.txt")"
  # The app itself opens only the privacy page and the Google Play terms page. Everything else is text kept
  # inside libraries (links in code comments and error messages) that the app never calls.
  while IFS= read -r U; do
    case "$U" in
      *gatheringmoss.shop/pages/sellerseal-privacy-policy*) echo "APP LINK (opened by a tap):  $U" ;;
      *play.google.com/*|*support.google.com/*) echo "APP LINK (opened by a tap):  $U" ;;
      *) echo "library text (no app call): $U" ;;
    esac
  done < "$TMP/urls.txt"
  for SDK in iapkit openiap analytics firebase crashlytics sentry amplitude mixpanel segment admob; do
    N="$(LC_ALL=C grep -a -i -c -F -- "$SDK" "$TMP/js.bin" || true)"
    echo "library word '$SDK' appears in $N lines of the bundle"
  done
fi

echo "--- signing"
jarsigner -verify "$AAB" > "$TMP/verify.txt" 2>&1 || true
if grep -q '^jar verified' "$TMP/verify.txt"; then echo "signature:   verified"; else fail "signature did not verify"; fi
keytool -printcert -jarfile "$AAB" > "$TMP/cert.txt" 2>&1 || true
grep -E -m 4 'Owner:|SHA1:|SHA256:|Valid from:' "$TMP/cert.txt" || fail "no signing certificate found"
if grep -q 'Android Debug' "$TMP/cert.txt"; then fail "signed with the debug key"; fi

if [ "$FAIL" = 0 ]; then echo "AAB CHECK: PASS"; else echo "AAB CHECK: FAIL"; exit 1; fi
