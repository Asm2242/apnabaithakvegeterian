import { RESTAURANT_DIRECTIONS_URL } from "../../lib/restaurantLocation.js";

export function menuPromos(foods, activeOrder, canReorder, new20, gift) {
  const has = pattern => foods.some(food => food.available !== false && pattern.test(food.name));
  const slides = [
    new20 && { id:"new20", label:"First order offer", name:"20% OFF", accent:"up to ₹500", text:"Use NEW20 on your first eligible order. Food subtotal ₹100 minimum. Terms apply.", cta:"Explore menu", to:"/menu" },
    !new20 && gift && { id:"gifts", label:"Available rewards", name:"Free food", accent:"with your order.", text:`${gift.code} unlocks a gift when your food subtotal reaches ₹${gift.minOrder}. Select the item in your cart.`, cta:"View gifts", to:"/cart", art:"/campaign/reorder.webp" },
    { id:"delivery", label:"Home delivery", name:"Eldeco City se,", accent:"aapke ghar tak.", text:"Follow your order from our kitchen to your door.",
      cta:activeOrder ? "Track order" : "Order now", to:activeOrder ? "/track/"+activeOrder._id : "/menu" },
    has(/\bchaaps?\b/i) && { id:"chaap", label:"Soya chaap", name:"Chaap ka", accent:"chatkara!", text:"Find your favourite, from creamy to chatpati.", cta:"Explore chaap", to:"/menu?q=chaap" },
    { id:"pickup", label:"Takeaway", name:"Order ahead,", accent:"pick it up.", text:"Choose takeaway at checkout and collect at Eldeco City.", cta:"Browse menu", to:"/menu" },
    has(/\bmomos?\b/i) && { id:"momos", label:"Momo break", name:"Momos aur", accent:"teekhi chutney.", text:"Discover our vegetarian momo selection.", cta:"Explore momos", to:"/menu?q=momos" },
    { id:"wallet", label:"Baithak Wallet", name:"Your balance,", accent:"at a glance.", text:"See every credit and payment in your wallet history.", cta:"Open wallet", to:"/profile#wallet" },
    canReorder && { id:"reorder", label:"Order again", name:"Wahi wala", accent:"phir se?", text:"Pick a past order and review your favourites before checkout.", cta:"My orders", to:"/myorders" },
    { id:"visit", label:"Eldeco City", name:"Milte hain", accent:"Apna Baithak par.", text:"Find us at Shop LGF 11, Arcade 1, Eldeco City.", cta:"Get directions", to:RESTAURANT_DIRECTIONS_URL, external:true, art:"/apna-baithak-storefront.webp?v=2" },
  ];
  return slides.filter(Boolean);
}
