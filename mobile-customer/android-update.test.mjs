import { test } from "node:test";
import assert from "node:assert/strict";
import { newerRelease, apkUrl } from "../frontend/src/lib/androidUpdate.js";

const installed = {packageId:"com.apnabaithak.customer", versionCode:3, versionName:"1.2"};
test("only a strictly newer Android build prompts, even across multi-digit versions", () => {
  assert.equal(newerRelease(installed,installed),null);
  assert.equal(newerRelease(installed,{...installed,versionCode:2}),null);
  const release = newerRelease(installed,{...installed,versionCode:11,versionName:"1.10",bytes:13000000,url:"https://example.invalid"});
  assert.deepEqual(release, {versionName:"1.10",notes:"",size:"13.0 MB"});
  assert.equal(apkUrl,"https://apnabaithak.com/downloads/Apna-Baithak.apk");
});

test("ignore malformed metadata and releases from other apps", () => {
  for (const bad of [null,{}, {...installed,versionCode:"4"}, {...installed,versionCode:4.1},
    {...installed,packageId:"another.app"}, {...installed,versionName:""}]) {
    assert.throws(()=>newerRelease(installed,bad));
  }
});
