import assert from "node:assert/strict";
import { shouldShowIntro, rememberIntro } from "../src/components/Splash/introSession.js";
import fs from "node:fs";
let seen = null;
const browser = {
  matchMedia: () => ({ matches: false }),
  sessionStorage: { getItem: () => seen, setItem: (key, value) => { assert.equal(key, "ab_intro"); seen = value; } },
};
assert.equal(shouldShowIntro("/", browser), true);
assert.equal(shouldShowIntro("/menu", browser), false);
assert.equal(shouldShowIntro("/contact", browser), false);
assert.equal(shouldShowIntro("/cart", browser), false);
assert.equal(shouldShowIntro("/", { ...browser, matchMedia: () => ({matches:true}) }), false);
rememberIntro(browser);
assert.equal(shouldShowIntro("/", browser), false);
assert.equal(shouldShowIntro("/", { get sessionStorage() { throw new Error("blocked"); } }), true);
rememberIntro({ get sessionStorage() { throw new Error("blocked"); } });
const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
const splash = fs.readFileSync(new URL("../src/components/Splash/Splash.jsx", import.meta.url), "utf8");
assert.match(app,/showSplash && pathname === "\/" && <Splash/);
assert.match(app,/<main className="app" id="main-content">/);
assert.match(splash,/setTimeout\(onDone, 1950\)/);
console.log("PASS: session, homepage-only, reduced motion, storage fallback, 1950ms intro, main remains mounted");
