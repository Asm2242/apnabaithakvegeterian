import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { discoverPages, matchesDiscovery } from "../../frontend/src/lib/discoverPages.js";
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
    // Discovery pages have dedicated, flat generated filenames; the public
    // URL and canonical remain /menu/<slug>. Base pages keep original files.
    const destination=page.path==="/"?"/index.html":page.path.startsWith("/menu/")?"/search-menu-"+page.path.slice("/menu/".length)+".html":page.path+".html";
    assert.equal(rewrites.find(rule=>rule.source===page.path).destination,destination);
    for(const [alt,path] of page.images) {
      assert.ok(alt);
      assert.ok(existsSync(new URL("../../frontend/public"+path,import.meta.url)),path);
    }
    const graph=JSON.parse(tags.find(tag=>tag[0]==="script")[2])["@graph"];
    if(page.path==="/") {
      const restaurant=graph.find(n=>n["@type"]==="Restaurant");
      assert.deepEqual(restaurant.sameAs,Object.values(social));
      assert.equal(restaurant.openingHours,"Mo-Su 07:30-23:00");
    }
    if(page.path==="/photos") assert.equal(new Set(graph[0].image.map(img=>img.contentUrl)).size,44);
  }
  assert.match(metadata(null).tags[0][1].content,/noindex/);
});

test("every real category and dish has a distinct generated search destination",()=>{
  const {rewrites}=JSON.parse(readFileSync(new URL("../../frontend/vercel.json",import.meta.url)));
  const catalog=JSON.parse(readFileSync(new URL("../../frontend/src/lib/searchCatalog.json",import.meta.url)));
  const publicPaths=[...pages.map(p=>p.path),...catalog.map(d=>"/food/"+d._id)];
  assert.equal(new Set(publicPaths).size,publicPaths.length);
  assert.equal(new Set(rewrites.map(r=>r.source)).size,rewrites.length);
  const destinations=publicPaths.map(path=>{
    const rule=rewrites.find(r=>r.source===path);
    assert.ok(rule,path+" missing rewrite");
    return rule.destination;
  });
  assert.equal(new Set(destinations).size,destinations.length);
  for(const item of catalog) {
    assert.match(item._id,/^[a-f0-9]{24}$/);
    assert.equal(rewrites.find(r=>r.source==="/food/"+item._id).destination,
      "/search-dish-"+item._id+".html");
    assert.equal(discoverPages.filter(p=>!p.pattern&&matchesDiscovery(item,p)).length,1,item.name);
  }
  for(const page of discoverPages) {
    assert.ok(catalog.some(item=>matchesDiscovery(item,page)),page.path+" empty");
  }
  assert.equal(rewrites.find(r=>r.source==="/food/:id").destination,"/dish.html");
  assert.equal(rewrites.find(r=>r.source==="/(.*)").destination,"/app.html");
  assert.match(pages.find(p=>p.path==="/contact").description,/7:30 AM to 11 PM/);
});
