// The WebView and the installed Android package must compare the same version.
import { readFileSync, writeFileSync } from "node:fs";
const { versionCode, versionName } = JSON.parse(readFileSync(new URL("../frontend/src/lib/androidRelease.json", import.meta.url)));
if (!Number.isSafeInteger(versionCode) || versionCode < 1 || !/^\d+(\.\d+){1,3}$/.test(versionName)) {
  throw new Error("Check Android version metadata");
}
const file = new URL("./android/app/build.gradle", import.meta.url);
const input = readFileSync(file, "utf8");
if (!/versionCode \d+/.test(input) || !/versionName "[^"]+"/.test(input)) throw new Error("Unexpected Android project template");
writeFileSync(file, input.replace(/versionCode \d+/, "versionCode " + versionCode)
  .replace(/versionName "[^"]+"/, 'versionName "' + versionName + '"'));
