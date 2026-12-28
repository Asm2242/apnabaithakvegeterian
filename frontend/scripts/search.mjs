import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { pages, site, metadata, social } from "../src/lib/searchPages.js";
import { discoverPages, matchesDiscovery } from "../src/lib/discoverPages.js";
import { dishPhotos } from "../src/lib/dishPhotos.js";

const template = readFileSync("dist/index.html","utf8");
// Only the homepage needs the first-paint intro; strip both blocks from deep links.
const withoutIntro = html => html
  .replace(/<!-- ab-intro-head -->[\s\S]*?<!-- \/ab-intro-head -->/g, "")
  .replace(/<!-- ab-intro-body -->[\s\S]*?<!-- \/ab-intro-body -->/g, "");
const deepTemplate = withoutIntro(template);
if (deepTemplate.includes('id="ab-startup-intro"') || deepTemplate.includes('id="ab-intro-styles"')) throw Error("Intro blocks were not removed from deep-link HTML");
const config = JSON.parse(readFileSync("vercel.json","utf8"));
const catalog=JSON.parse(readFileSync("src/lib/searchCatalog.json","utf8"));
if (catalog.length===0 || new Set(catalog.map(item=>item._id)).size!==catalog.length ||
    catalog.some(item=>!(/^[a-f0-9]{24}$/.test(item._id)) || !item.name || !item.category || !item.description))
  throw Error("Invalid public menu discovery snapshot");
const publicImage = item => {
  const raw=dishPhotos[item.image] || item.image;
  const u=new URL(raw,site);
  return u.protocol==="https:" && ["apnabaithak.com","res.cloudinary.com"].includes(u.hostname) ? raw : "";
};
const dishPages=catalog.map(item=>({
  path:"/food/"+item._id, label:item.name,
  title:item.name+" | Apna Baithak Menu, Eldeco City, Lucknow",
  description:(item.description.trim().replace(/[.!?]+$/,"")+". View current portions, prices and availability for "+item.name+" at Apna Baithak, Lucknow.").slice(0,200),
  images:publicImage(item)?[[item.name+(new URL(publicImage(item),site).pathname.startsWith("/dishes/")?" — illustrative menu photo":""),publicImage(item)]]:[],
  dish:item,
}));
const allPages=pages.concat(dishPages);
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
    const link = page.dish ? page.path : isDish ? "/menu?q="+encodeURIComponent(dish) : src;
    return '<a href="'+escape(link)+'"><img src="'+escape(src)+'" alt="'+escape(alt)+'" loading="'+(i?"lazy":"eager")+'" style="display:block;width:100%;height:auto;border-radius:14px;margin-bottom:6px">'+escape(dish||alt)+'</a>';
  }).join("");
  const dishList = list => '<ul>'+list.map(item=>'<li><a href="/food/'+item._id+'">'+escape(item.name)+'</a></li>').join("")+'</ul>';
  const category = discoverPages.find(p=>p.path===page.path);
  const menu = page.path === "/menu" ? discoverPages.filter(p=>!p.pattern).map(group=>'<h2><a href="'+group.path+'">'+escape(group.heading)+'</a></h2>'+dishList(catalog.filter(item=>matchesDiscovery(item,group)))).join("") : category ? dishList(catalog.filter(item=>matchesDiscovery(item,category))) : page.dish ? '<p><a href="/menu">Browse the full menu for current portions, prices and availability.</a></p><h2>More from '+escape(page.dish.category)+'</h2>'+dishList(catalog.filter(x=>x.category===page.dish.category && x._id!==page.dish._id).slice(0,5)) : "";
  return '<div id="root"><main class="app" style="padding-block:2rem;line-height:1.7"><nav>'+nav+'</nav><h1>'+escape(page.title)+'</h1><p>'+escape(page.description)+'</p>'+
    (photoGrid || page.dish && page.images.some(([,src])=>new URL(src,site).pathname.startsWith("/dishes/")) ? '<p>Food images are AI-generated illustrations. Actual presentation may vary.</p>' : "")+
    (category ? '<p>'+escape(category.guide)+'</p><p><a href="/menu">View the live full menu</a></p>' : "")+
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));max-width:'+(photoGrid?"100%":"560px")+';gap:16px;margin-block:20px">'+cards+'</div>'+menu+
    '<p>Shop LGF 11, Arcade 1, Eldeco City, IIM Road, Lucknow 226013 · Daily 7:30 AM–11 PM · <a href="tel:+919454999442">+91 94549 99442</a></p>'+profiles+'</main></div>';
}

writeFileSync("dist/app.html",deepTemplate.replace(titleTag,head(null)));
writeFileSync("dist/dish.html",deepTemplate);
const urls = allPages.map(page=>{
  const destination = config.rewrites.find(rule=>rule.source===page.path)?.destination;
  if (!destination) throw Error("Missing route for "+page.path);
  writeFileSync("dist"+destination,(page.path === "/" ? template : deepTemplate).replace(titleTag,head(page)).replace(rootTag,initial(page)));
  const imgs = page.images.map(([,src])=>{
    const imageUrl=new URL(src,site);
    if (imageUrl.origin===site && !existsSync("dist"+imageUrl.pathname)) throw Error("Missing photo "+src);
    return "<image:image><image:loc>"+escape(imageUrl.href)+"</image:loc></image:image>";
  });
  return "  <url><loc>"+site+page.path+"</loc>"+imgs.join("")+"</url>";
});
writeFileSync("dist/sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'+urls.join("\n")+'\n</urlset>\n');
