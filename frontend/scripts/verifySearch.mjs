// Verify actual generated artifacts, not just source config; a broken static
// route or sitemap generation must fail the same build used for deployment.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pages, site } from "../src/lib/searchPages.js";
import { discoverPages, matchesDiscovery } from "../src/lib/discoverPages.js";

const {rewrites}=JSON.parse(readFileSync("vercel.json","utf8"));
const catalog=JSON.parse(readFileSync("src/lib/searchCatalog.json","utf8"));
const expectedPaths=[...pages.map(page=>page.path),...catalog.map(item=>"/food/"+item._id)];
const sitemap=readFileSync("dist/sitemap.xml","utf8");
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.deepEqual(urls,expectedPaths.map(path=>site+path));
assert.equal(new Set(urls).size,urls.length);
for(const path of expectedPaths) {
  const rule=rewrites.find(r=>r.source===path);
  assert.ok(rule,path+" missing static destination");
  const html=readFileSync("dist"+rule.destination,"utf8");
  assert.ok(html.includes('rel="canonical" href="'+site+path+'"'),path+" canonical");
  assert.ok(html.includes('property="og:url" content="'+site+path+'"'),path+" OG URL");
  assert.ok(html.includes("Daily 7:30 AM–11 PM"),path+" hours");
  assert.doesNotMatch(html,/\b10(?::00)? PM\b/,path+" stale hours");
  if(path==="/")assert.ok(html.includes('"openingHours":"Mo-Su 07:30-23:00"'),"Restaurant schema closing time");
  const category=discoverPages.find(p=>p.path===path);
  if(category) {
    const expected=catalog.filter(item=>matchesDiscovery(item,category)).map(item=>"/food/"+item._id);
    const found=[...html.matchAll(/<a href="(\/food\/[a-f0-9]{24})">/g)].map(m=>m[1]);
    assert.deepEqual(found,expected,path+" category dish links");
    assert.ok(html.includes('href="/menu">View the live full menu'),path+" live menu link");
  }
  if(path.startsWith("/food/"))assert.ok(html.includes('href="/menu">Browse the full menu for current portions, prices and availability.'),path+" current menu link");
}
console.log("Verified "+urls.length+" generated search pages, "+discoverPages.length+" categories and "+catalog.length+" dish links, with canonical URLs and 11 PM closing.");
