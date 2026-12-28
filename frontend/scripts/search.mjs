import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { pages, site, metadata, social } from "../src/lib/searchPages.js";
import { collections } from "../src/pages/Photos/collections.js";

const template = readFileSync("dist/index.html","utf8");
const config = JSON.parse(readFileSync("vercel.json","utf8"));
const escape = value => value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const nav = pages.map(p=>'<a href="'+p.path+'">'+escape(p.label)+'</a>').join(" · ");
const profiles = '<nav aria-label="Apna Baithak social profiles"><h2>Follow Apna Baithak</h2>'+Object.entries(social).map(([name,url])=>'<a rel="me" href="'+escape(url)+'">Apna Baithak on '+escape(name)+'</a>').join(" · ")+'</nav>';
const titleTag = "<title>Apna Baithak</title>";
const rootTag = '<div id="root"></div>';
if (!template.includes(titleTag) || !template.includes(rootTag)) throw Error("Review search HTML template");

function head(page) {
  const {title,tags} = metadata(page);
  return "<title>"+escape(title)+"</title>\n"+tags.map(([tag,attributes,content])=>{
    const attrs = Object.entries(attributes).map(([k,v])=>k+'="'+escape(v)+'"').join(" ");
    return "<"+tag+" data-search "+attrs+">"+(content ? content+"</"+tag+">" : "");
  }).join("\n");
}

// Provide actual links, text and images before JavaScript loads. React then
// mounts the interactive menu with current pricing, availability and reviews.
function initial(page) {
  const photoGrid = page.path === "/photos";
  const cards = page.images.map(([alt,src],i)=>{
    const isDish = src.startsWith("/dishes/");
    const dish = isDish ? alt.split(" at Apna Baithak")[0] : "";
    const link = isDish ? "/menu?q="+encodeURIComponent(dish) : src;
    return '<a href="'+escape(link)+'"><img src="'+escape(src)+'" alt="'+escape(alt)+'" loading="'+(i?"lazy":"eager")+'" style="display:block;width:100%;height:auto;border-radius:14px;margin-bottom:6px">'+escape(dish||alt)+'</a>';
  }).join("");
  const menu = page.path === "/menu" ? collections.map(group=>"<h2>"+escape(group.name)+"</h2><p>"+escape(group.items.map(([name])=>name).join(" · "))+"</p>").join("") : "";
  return '<div id="root"><main class="app" style="padding-block:2rem;line-height:1.7"><nav>'+nav+'</nav><h1>'+escape(page.title)+'</h1><p>'+escape(page.description)+'</p>'+
    (photoGrid ? '<p>Food images are AI-generated illustrations. Actual presentation may vary.</p>' : "")+
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));max-width:'+(photoGrid?"100%":"560px")+';gap:16px;margin-block:20px">'+cards+'</div>'+menu+
    '<p>Shop LGF 11, Arcade 1, Eldeco City, IIM Road, Lucknow 226013 · Daily 7:30 AM–11 PM · <a href="tel:+919454999442">+91 94549 99442</a></p>'+profiles+'</main></div>';
}

writeFileSync("dist/app.html",template.replace(titleTag,head(null)));
writeFileSync("dist/dish.html",template);
const urls = pages.map(page=>{
  const destination = config.rewrites.find(rule=>rule.source===page.path)?.destination;
  if (!destination) throw Error("Missing route for "+page.path);
  writeFileSync("dist"+destination,template.replace(titleTag,head(page)).replace(rootTag,initial(page)));
  const imgs = page.images.map(([,src])=>{
    if (!existsSync("dist"+new URL(src,site).pathname)) throw Error("Missing photo "+src);
    return "<image:image><image:loc>"+escape(site+src)+"</image:loc></image:image>";
  });
  return "  <url><loc>"+site+page.path+"</loc>"+imgs.join("")+"</url>";
});
writeFileSync("dist/sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'+urls.join("\n")+'\n</urlset>\n');
