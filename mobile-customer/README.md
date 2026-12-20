# Apna Baithak Customer Android App

The Capacitor app packages the customer storefront from `frontend` and connects to the same production API. The app ID is `com.apnabaithak.customer`. The Android target is API 36.

## Build artifacts

The **Build Android apps** GitHub Actions workflow produces:

- A debug APK for installing on an Android test device.
- An unsigned release AAB. Sign it with the upload key registered in Play Console for this app before uploading.

For a local build, install JDK 21 and Android SDK 36, then run from this directory:

```sh
npm ci --prefix ../frontend
npm ci
VITE_API_URL=https://apnabaithak.onrender.com npm run build:web
npx cap add android
npm run open
```

The GitHub Actions build also generates the Android launcher assets from the restaurant logo and adds foreground location permissions. For a signed local build, use Android Studio's **Generate Signed App Bundle** on the release variant. Keep upload keys and passwords outside the repository. Increment the Android version code for each subsequent Play Console upload.

## Release checks

Use a real Android device to verify Firebase phone sign-in, location permissions, checkout and order tracking. Phone verification from the Android WebView needs separate validation even when SMS login works in a desktop browser. Configure Firebase Phone sign-in and India SMS settings for the production project. If WebView phone sign-in cannot complete Firebase's app verification, integrate Firebase's native Android phone authentication before release.

The Play Console listing needs the signed bundle, store graphics, privacy policy, Data safety details, account deletion options and app-access instructions for review. Start with internal testing.

## Website download

The site serves the signed universal APK at `/downloads/Apna-Baithak.apk`. Vercel copies `frontend/downloads` after the web build so future Capacitor builds cannot embed an older installer. For an update, increment the Android version code, build a release bundle and use bundletool in universal mode with the same private website signing key. Verify with apksigner and replace only the public APK. Keep signing material out of Git. GitHub Actions debug packages use a different signature.
