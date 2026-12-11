// Android manifest and backup rules the app needs, set in one place.
//  * (app.config.js blocks) READ_EXTERNAL_STORAGE is removed: photos come from the system picker and saving only adds a photo.
//  * WRITE_EXTERNAL_STORAGE is kept only up to Android 9 (API 28), where saving a photo needs it.
//  * INTERNET and ACCESS_NETWORK_STATE are removed: no app code makes a network call. Google Play Billing
//    talks to the Play Store app on the phone, which has its own access.
//  * Backup: the profile, designs, logos and the plain copy of the count go to Google backup and device
//    transfer. The encrypted copy of the count cannot be restored on another phone, so it is left out, and
//    so are stamped copies and working copies of photos, which are large and not worth restoring.
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const RULES = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  <exclude domain="sharedpref" path="SecureStore.xml"/>
  <exclude domain="file" path="stamped/"/>
  <exclude domain="file" path="sources/"/>
</full-backup-content>
`;

const EXTRACTION = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="sharedpref" path="SecureStore.xml"/>
    <exclude domain="file" path="stamped/"/>
    <exclude domain="file" path="sources/"/>
  </cloud-backup>
  <device-transfer>
    <exclude domain="sharedpref" path="SecureStore.xml"/>
    <exclude domain="file" path="stamped/"/>
    <exclude domain="file" path="sources/"/>
  </device-transfer>
</data-extraction-rules>
`;

// The three removals are in app.config.js blockedPermissions. Only the API 28 cap on WRITE is set here.
const REMOVE = [];

module.exports = function withSellerSealAndroid(config) {
  config = withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    m.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const perms = (m['uses-permission'] ||= []).filter((p) => !REMOVE.includes(p.$['android:name']) && p.$['android:name'] !== 'android.permission.WRITE_EXTERNAL_STORAGE');
    for (const name of REMOVE) perms.push({ $: { 'android:name': name, 'tools:node': 'remove' } });
    perms.push({ $: { 'android:name': 'android.permission.WRITE_EXTERNAL_STORAGE', 'android:maxSdkVersion': '28', 'tools:replace': 'android:maxSdkVersion' } });
    m['uses-permission'] = perms;
    const app = m.application[0];
    app.$['android:allowBackup'] = 'true';
    app.$['android:fullBackupContent'] = '@xml/sellerseal_backup_rules';
    app.$['android:dataExtractionRules'] = '@xml/sellerseal_data_extraction_rules';
    app.$['tools:replace'] = [app.$['tools:replace'], 'android:fullBackupContent', 'android:dataExtractionRules'].filter(Boolean).join(',');
    return c;
  });
  config = withDangerousMod(config, [
    'android',
    (c) => {
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'sellerseal_backup_rules.xml'), RULES);
      fs.writeFileSync(path.join(dir, 'sellerseal_data_extraction_rules.xml'), EXTRACTION);
      return c;
    },
  ]);
  return config;
};
