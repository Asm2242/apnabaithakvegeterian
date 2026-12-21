// Run after verifying the signed APK with apksigner, before the website deploy.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const dir = new URL("../frontend/downloads/", import.meta.url);
const apk = new URL("Apna-Baithak.apk", dir);
const release = JSON.parse(readFileSync(new URL("../src/lib/androidRelease.json", dir)));
const info = execFileSync(process.env.AAPT || "aapt", ["dump","badging", fileURLToPath(apk)], {encoding:"utf8"});
if (!info.startsWith(`package: name='${release.packageId}' versionCode='${release.versionCode}' versionName='${release.versionName}'`) ||
    info.includes("application-debuggable")) throw new Error("Expected a matching release APK");
writeFileSync(new URL("update.json", dir), JSON.stringify({...release, bytes:statSync(apk).size},null,2)+"\n");
