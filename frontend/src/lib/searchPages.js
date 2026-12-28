import { RESTAURANT_MAP_URL, RESTAURANT_DIRECTIONS_URL } from "./restaurantLocation.js";
import { discoverPages } from "./discoverPages.js";
import { collections } from "../pages/Photos/collections.js";

export const site = "https://apnabaithak.com";
export const social = {
  Instagram: "https://www.instagram.com/apna_baithak_restaurant/",
  Facebook: "https://www.facebook.com/profile.php?id=61598066223577",
};
export const storefront = "/apna-baithak-storefront.webp?v=2";
const shop = ["Apna Baithak Vegetarian Restaurant storefront in Eldeco City, Lucknow.", storefront];
const owner = ["Abhay Singh, owner of Apna Baithak", "/abhay-singh.webp"];
const foodImages = collections.flatMap(group => group.items.map(([name, src]) =>
  [name + " at Apna Baithak, Lucknow — AI-generated menu illustration", src]));
export const pages = [
  ["/","Home","Apna Baithak | Pure Veg Restaurant in Eldeco City, Lucknow",
    "Order pure vegetarian food from Apna Baithak on IIM Road. Get 20% off your first online order with NEW20. Minimum ₹100, maximum ₹500 off.", [shop]],
  ["/menu","Menu","Apna Baithak Menu & Prices | Order Veg Food in Lucknow",
    "Browse current prices for thalis, parathas, paneer curries, chaap, momos and more. Order online for delivery or pickup in Eldeco City.", [foodImages[0]]],
  ["/photos","Photos","Apna Baithak Photos & Food Gallery | Eldeco City, Lucknow",
    "See the restaurant entrance at Arcade 1, meet owner Abhay Singh and explore our illustrated vegetarian menu, from idli sambar to paneer butter masala.", [shop,owner,...foodImages]],
  ["/about","About","About Apna Baithak | Our Vegetarian Kitchen in Lucknow",
    "Meet Abhay Singh and get to know Apna Baithak, a neighbourhood pure-veg restaurant serving snacks, momos and thalis in Eldeco City, Lucknow.", [shop,owner]],
  ["/contact","Contact","Apna Baithak Contact, Hours & Directions | IIM Road, Lucknow",
    "Find Shop LGF 11, Arcade 1, Eldeco City, IIM Road, Lucknow 226013. Open daily from 7:30 AM to 11 PM. Call +91 94549 99442 for directions or takeaway.", [shop]],
  ["/reviews","Dish reviews","Apna Baithak Dish Reviews | Eldeco City, Lucknow",
    "Read customer reviews of vegetarian dishes at Apna Baithak to help choose your next meal in Eldeco City.", []],
  ["/feedback","Feedback","Customer Feedback | Apna Baithak Lucknow",
    "Read feedback about Apna Baithak and share your experience of the food, delivery or service at our Eldeco City restaurant.", []],
].map(([path,label,title,description,images]) => ({path,label,title,description,images})).concat(discoverPages.map(page=>({...page,images:[]})));

const [latitude,longitude] = new URL(RESTAURANT_DIRECTIONS_URL).searchParams.get("destination").split(",").map(Number);
const business = {
  "@type":"Restaurant", "@id":site+"/#restaurant", name:"Apna Baithak",
  alternateName:["Apna Baithak Vegetarian Restaurant","अपना बैठक"],
  url:site+"/", logo:site+"/apna-brand-512.png", image:site+storefront,
  hasMenu:site+"/menu", hasMap:RESTAURANT_MAP_URL, sameAs:Object.values(social),
  telephone:"+919454999442", servesCuisine:["Vegetarian","Indian"],
  openingHours:"Mo-Su 07:30-23:00",
  address:{"@type":"PostalAddress", streetAddress:"Shop LGF 11, Arcade 1, Eldeco City, IIM Road",
    addressLocality:"Lucknow", postalCode:"226013", addressRegion:"Uttar Pradesh", addressCountry:"IN"},
  geo:{"@type":"GeoCoordinates",latitude,longitude},
};

export function metadata(page) {
  if (!page) return {title:"Apna Baithak", tags:[["meta",{name:"robots",content:"noindex,follow"}]]};
  const {path,title,description,images} = page;
  const url=site+path;
  const [alt,image] = images[0] || shop;
  const graph = [{
    "@type":({"/photos":"ImageGallery","/about":"AboutPage","/contact":"ContactPage"})[path] || "WebPage",
    "@id":url+"#page", url, name:title, description, about:{"@id":business["@id"]},
    image:images.map(([caption,src])=>({"@type":"ImageObject",contentUrl:new URL(src,site).href,caption})),
  }];
  if (path === "/") graph.push(business,{"@type":"WebSite",url:site+"/",name:"Apna Baithak",publisher:{"@id":business["@id"]}});
  else graph.push({"@type":"BreadcrumbList",itemListElement:[
    {"@type":"ListItem",position:1,name:"Apna Baithak",item:site+"/"},
    {"@type":"ListItem",position:2,name:page.label,item:url},
  ]});
  return {title, tags:[
    ["link",{rel:"canonical",href:url}],
    ["meta",{name:"description",content:description}],
    ["meta",{name:"robots",content:"index,follow,max-image-preview:large"}],
    ["meta",{name:"twitter:card",content:"summary_large_image"}],
    ...Object.entries({type:"website",site_name:"Apna Baithak",url,title,description,
      image:new URL(image,site).href,"image:alt":alt,locale:"en_IN"})
      .map(([key,content])=>["meta",{property:"og:"+key,content}]),
    ["script",{type:"application/ld+json"},JSON.stringify({"@context":"https://schema.org","@graph":graph}).replaceAll("<","\\u003c")],
  ]};
}
