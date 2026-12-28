import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const html = fs.readFileSync(new URL("../index.html", import.meta.url),"utf8");
const styles = fs.readFileSync(new URL("../src/components/Splash/Splash.css",import.meta.url),"utf8");
const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url),"utf8");
const head = html.match(/<!-- ab-intro-head -->[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
function run(pathname,reduced=false){
  const document={documentElement:{dataset:{}}};
  vm.runInNewContext(head,{location:{pathname},window:{matchMedia:()=>({matches:reduced})},document});
  return document.documentElement.dataset.abIntro;
}
assert.equal(run("/"),"active");
assert.equal(run("/"),"active"); // no session flag: reload starts a fresh intro.
for(const path of ["/menu","/contact","/cart","/food/123"]) assert.equal(run(path),undefined);
assert.equal(run("/",true),undefined);
assert.ok(html.indexOf('id="ab-startup-intro"') < html.indexOf('id="root"'));
assert.match(styles,/html\[data-ab-intro="active"\] #ab-startup-intro[\s\S]*?animation: splashOut 0\.35s 1\.65s/);
assert.match(styles,/\.splash \{[\s\S]*?display: none/);
assert.match(styles,/visibility: hidden/);
assert.match(html,/setTimeout\(cleanup, 2400\)/);
assert.doesNotMatch(app,/<Splash/);
assert.match(app,/<main className="app" id="main-content">/);
console.log("PASS: instant HTML intro before root, every homepage load, 2 seconds, no duplicate React splash, reduced motion and deep links excluded");
