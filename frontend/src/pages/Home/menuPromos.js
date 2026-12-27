import { dishPhotos } from "../../lib/dishPhotos.js";
import { RESTAURANT_DIRECTIONS_URL } from "../../lib/restaurantLocation.js";

export const services = [
  { id:"ro-purifier", label:"RO water purifier", name:"RO water", accent:"purifiers",
    options:["New", "Second-hand", "Rent", "Service"] },
  { id:"cctv-camera", label:"CCTV camera", name:"CCTV", accent:"cameras",
    options:["New", "Second-hand", "Service"] },
].map(s => ({ ...s, to:"/#" + s.id, art:"/campaign/" + s.id + ".svg",
  kicker:"Eldeco City", text:s.options.join(" · "), cta:"Send Enquiry" }));

export function menuPromos(foods, activeOrder, canReorder, coupons = []) {
  const has = pattern => foods.some(food => food.available !== false && pattern.test(food.name));
  const kebab = foods.find(food => food.available !== false && /^k[ae]bab paratha$/i.test(food.name) && food._id);
  const firstOrder = coupons.find(c => c.active && c.firstOrderOnly && c.type === "percent" && Number(c.value) === 20 && c.code === "NEW20" && (!c.expiresAt || Date.parse(c.expiresAt) > Date.now()));
  const gift = !firstOrder && coupons.filter(c => c.active && c.type === "gift").sort((a,b) => a.minOrder-b.minOrder)[0];
  const terms = firstOrder && [
    firstOrder.minOrder > 0 ? "Order ₹" + firstOrder.minOrder + "+" : "",
    firstOrder.maxDiscount > 0 ? "Max ₹" + firstOrder.maxDiscount + " off" : "",
  ].filter(Boolean).join(" · ");
  const slides = [
    firstOrder && { id:"first-order", label:"Use " + firstOrder.code, name:"20% OFF", accent:"Your first order!", text:terms || "First order only.", cta:"Order now", to:"/menu", art:"/dishes/special-thali.webp" },
    gift && { id:"gifts", label:"Available rewards", name:"Free food", accent:"with your order.", text:`${gift.code} unlocks a gift when your food subtotal reaches ₹${gift.minOrder}. Select the item in your cart.`, cta:"View gifts", to:"/cart", art:"/campaign/reorder.webp" },
    { id:"delivery", label:"Home delivery", name:"Eldeco City se,", accent:"aapke ghar tak.", text:"Follow your order from our kitchen to your door.",
      cta:activeOrder ? "Track order" : "Order now", to:activeOrder ? "/track/"+activeOrder._id : "/menu" },
    has(/\bchaaps?\b/i) && { id:"chaap", label:"Soya chaap", name:"Chaap ka", accent:"chatkara!", text:"Find your favourite, from creamy to chatpati.", cta:"Explore chaap", to:"/menu?q=chaap" },
    kebab && { id:"kebab", label:"Lucknow favourite", name:"Kebab", accent:"Paratha!", text:"Veg kebab with paratha. A delicious snack any time.", cta:"Order now", to:"/food/"+kebab._id, art:dishPhotos[kebab.image] || "/dishes/kebab-paratha.webp" },
    services[0],
    { id:"pickup", label:"Takeaway", name:"Order ahead,", accent:"pick it up.", text:"Choose takeaway at checkout and collect at Eldeco City.", cta:"Browse menu", to:"/menu" },
    has(/\bmomos?\b/i) && { id:"momos", label:"Momo break", name:"Momos aur", accent:"teekhi chutney.", text:"Discover our vegetarian momo selection.", cta:"Explore momos", to:"/menu?q=momos" },
    services[1],
    { id:"wallet", label:"Baithak Wallet", name:"Your balance,", accent:"at a glance.", text:"See every credit and payment in your wallet history.", cta:"Open wallet", to:"/profile#wallet" },
    canReorder && { id:"reorder", label:"Order again", name:"Wahi wala", accent:"phir se?", text:"Pick a past order and review your favourites before checkout.", cta:"My orders", to:"/myorders" },
    { id:"visit", label:"Eldeco City", name:"Milte hain", accent:"Apna Baithak par.", text:"Find us at Shop LGF 11, Arcade 1, Eldeco City.", cta:"Get directions", to:RESTAURANT_DIRECTIONS_URL, external:true, art:"/apna-baithak-storefront.webp?v=2" },
  ];
  return slides.filter(Boolean);
}
