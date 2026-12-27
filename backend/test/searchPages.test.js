import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { pages, metadata, site, social } from "../../frontend/src/lib/searchPages.js";

test("public restaurant pages have unique canonical URLs, previews and working destinations", () => {
  const { rewrites } = JSON.parse(readFileSync(new URL("../../frontend/vercel.json",import.meta.url)));
  assert.equal(new Set(pages.map(page=>page.title)).size,pages.length);
  for(const page of pages) {
    const {tags}=metadata(page);
    const attrs=tags.map(tag=>tag[1]);
    assert.equal(attrs.find(a=>a.rel==="canonical").href,site+page.path);
    assert.equal(attrs.find(a=>a.property==="og:url").content,site+page.path);
    assert.match(attrs.find(a=>a.name==="robots").content,/max-image-preview:large/);
    const destination=page.path==="/"?"/index.html":page.path+".html";
    assert.equal(rewrites.find(rule=>rule.source===page.path).destination,destination);
    for(const [alt,path] of page.images) {
      assert.ok(alt);
      assert.ok(existsSync(new URL("../../frontend/public"+path,import.meta.url)),path);
    }
    const graph=JSON.parse(tags.find(tag=>tag[0]==="script")[2])["@graph"];
    if(page.path==="/") assert.deepEqual(graph.find(n=>n["@type"]==="Restaurant").sameAs,Object.values(social));
    if(page.path==="/photos") assert.equal(new Set(graph[0].image.map(img=>img.contentUrl)).size,44);
  }
  assert.match(metadata(null).tags[0][1].content,/noindex/);
});
