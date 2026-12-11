// Every naming decision lives in src/core/brand.json. SellerSeal is a working name only.
// Phil coins the final name; renaming the app is an edit to that one file.
const brand = require('./src/core/brand.json');

module.exports = () => ({
  name: brand.name,
  slug: brand.slug,
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: '#1C0708',
  scheme: brand.scheme,
  android: {
    package: brand.androidPackage,
    versionCode: 7,
    // Photos are picked with the system picker and saving needs no read access, so the broad photo read
    // permissions are removed. Google Play restricts them. The app draws over no other app and records no sound.
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      // No feature asks for a fingerprint or a vibration, so the app does not request them.
      // No app code makes a network call, and saving a photo only adds one. Play Billing talks to the Play Store app.
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.INTERNET',
      'android.permission.ACCESS_NETWORK_STATE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.VIBRATE',
    ],
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#1C0708' },
  },
  web: { favicon: './assets/favicon.png' },
  ios: {
    supportsTablet: false,
    buildNumber: '3',
    bundleIdentifier: brand.bundleId,
    infoPlist: {
      NSCameraUsageDescription: 'Take a photo of what you are selling and stamp it on the spot.',
      NSPhotoLibraryUsageDescription: 'Pick the photos you want to stamp.',
      NSPhotoLibraryAddUsageDescription: 'Save your stamped photos so they are ready to post.',
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  plugins: [
    'expo-router',
    './plugins/withSellerSealAndroid',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 240, resizeMode: 'contain', backgroundColor: '#1C0708' }],
    'expo-sqlite',
    'expo-sharing',
    'expo-secure-store',
    'expo-iap',
    [
      'expo-image-picker',
      {
        photosPermission: 'Pick the photos you want to stamp.',
        cameraPermission: 'Take a photo of what you are selling and stamp it on the spot.',
        microphonePermission: false,
      },
    ],
    [
      'expo-media-library',
      {
        savePhotosPermission: 'Save your stamped photos so they are ready to post.',
        isAccessMediaLocationEnabled: false,
        granularPermissions: ['photo'],
      },
    ],
  ],
});
