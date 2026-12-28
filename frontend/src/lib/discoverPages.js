// One page per real menu group; no duplicated keyword/location variants.
const groups = [
 ["breakfast","Breakfast","Breakfast & morning snacks","Choose from breakfast dishes and snacks, with live prices and availability."],
 ["chai-coffee","Chai & Coffee","Chai & coffee","Browse hot chai, kulhad chai, coffee and cold coffee."],
 ["paratha-roti","Paratha & Roti","Paratha & roti","Explore stuffed parathas and rotis for your meal."],
 ["maggi","Maggi","Maggi noodles","Choose from the vegetarian Maggi preparations on our menu."],
 ["sandwich","Sandwich","Vegetarian sandwiches","Explore veg, paneer and cheese sandwiches."],
 ["burger","Burger","Vegetarian burgers","Compare the burger options available today."],
 ["pizza","Pizza","Vegetarian pizza","See onion and paneer pizza options and available sizes."],
 ["chinese","Chinese","Veg Chinese food","Browse noodles, fried rice, chilli dishes and vegetarian Chinese snacks."],
 ["snacks","Snacks","Vegetarian starters & snacks","Browse starters, chaap and momos with current portion options."],
 ["dal-sabzi","Dal & Sabzi","Dal, sabzi & paneer curries","Explore dal, vegetable dishes and paneer curries for lunch or dinner."],
 ["raita","Raita","Raita","Explore raita sides to accompany your meal."],
 ["thali","Thali","Vegetarian thalis","See our thalis and their current meal options."],
 ["combos","Combo","Meal combos","Explore meal combinations and their current contents."],
 ["dessert","Dessert","Desserts & sweets","Choose a sweet finish from the restaurant menu."],
 ["drinks-dairy","Drinks & Dairy","Drinks & dairy","See available drinks and dairy packs, including their current sizes."],
];
const toPage = ([slug,category,heading,guide], pattern) => ({
 path: "/menu/"+slug, label: heading, heading, category, pattern, guide,
 title: heading+" in Eldeco City, Lucknow | Apna Baithak",
 description: guide+" Order from Apna Baithak on IIM Road, Eldeco City, Lucknow.",
});
export const discoverPages = [
 ...groups.map(g=>toPage(g)),
 toPage(["momos","Snacks","Veg & paneer momos","Choose steamed, fried or Kurkure momos; see current portions."], /\bmomos?\b/i),
 toPage(["chaap","Snacks","Soya chaap","Explore Malai, Chatpata, KFC, Achari and Chilli chaap."], /\bchaap\b/i),
];
export const matchesDiscovery = (food,page) =>
 food.category === page.category && (!page.pattern || page.pattern.test(food.name || ""));
