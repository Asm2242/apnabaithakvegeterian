// First word is the spelling used by the menu, followed by common aliases.
const FOOD_TERMS = [
  "paneer पनीर पनिर panir paner",
  "aloo आलू आलु alu aalu potato potatoes",
  "gobi गोभी गोबी gobhi cauliflower",
  "besan बेसन",
  "idli इडली idly",
  "sambar सांभर साम्भर sambhar sambharam सांबर",
  "makhani मखनी मखानी makhni",
  "tadka तड़का तड़का तडका tarka",
  "dum दम",
  "kashmiri कश्मीरी",
  "banarasi बनारसी",
  "lababdar लबाबदार लबाबदर",
  "pasanda पसंदा पसन्दा",
  "kali काली",
  "mirch मिर्च mirchi मिर्ची pepper",
  "kolhapuri कोल्हापुरी kolhapoori",
  "kofta कोफ्ता कोफ़्ता",
  "mix मिक्स mixed",
  "do दो",
  "pyaza प्याज़ा प्याजा pyaaza",
  "chaap चाप चांप chaaps chap",
  "kurkure कुरकुरे",
  "matar मटर मटर mattar mutter peas",
  "chole छोले छोला chhole choley chana चना",
  "chawal चावल rice राइस",
  "dal दाल दालें daal dhal",
  "sabzi सब्जी सब्ज़ी sabji subzi",
  "chai चाय chaay tea टी",
  "khullad कुल्हड़ कुल्हड kulhad kullad kulhar",
  "coffee कॉफी कॉफ़ी काफी koffee",
  "cold कोल्ड ठंडी thandi colddrink colddrinks",
  "samosa समोसा समोसे samose",
  "pakora पकौड़ा पकोड़ा पकौड़े पकोड़े pakoda pakode pakoras",
  "bread ब्रेड",
  "patties पैटीज पैटीज़ patty petties",
  "puri पूरी पूड़ी poori",
  "namak नमक",
  "para पारा पारे pare",
  "pyaz प्याज प्याज़ प्याज़ onion onions pyaaz piyaz",
  "maggi मैगी मेगी meggi maggie",
  "masala मसाला",
  "butter बटर मक्खन makhan makkhan",
  "cheese चीज़ चीज चीज़ cheez",
  "veg वेज वेग शाकाहारी vegetarian",
  "sandwich सैंडविच सेंडविच sandwitch",
  "tikki टिक्की tikki",
  "burger बर्गर barger",
  "pizza पिज्जा पिज़्ज़ा पीजा पीज़ा piza pitza",
  "noodles नूडल्स नूडल chowmein चाउमीन noodle",
  "chinese चाइनीज चाइनीज़",
  "chilli चिली मिर्च chili chilly",
  "garlic लहसुन lehsun lahsun",
  "fried फ्राइड तला",
  "schezwan शेजवान सेजवान schezvan",
  "manchurian मंचूरियन मन्चूरियन manchuriyan",
  "honey हनी शहद",
  "kebab कबाब kebab kabab",
  "paratha पराठा पराठे परांठा परांठे parantha parata pratha",
  "roll रोल rolls",
  "biryani बिरयानी बिरियानी biriyani biriani",
  "chips चिप्स fries फ्राइज फ्राइज़",
  "finger फिंगर",
  "spring स्प्रिंग",
  "momos मोमोज मोमोज़ मोमो momo momoz",
  "steam स्टीम steamed",
  "tawa तवा tava",
  "roti रोटी रोटियां chapati chapatti चपाती",
  "plain प्लेन सादा sada",
  "lachha लच्छा लछा laccha lachcha",
  "jeera जीरा jira cumin",
  "tamatar टमाटर tomato",
  "arhar अरहर toor तूर",
  "fry फ्राई फ्राय",
  "mushroom मशरूम",
  "kadai कड़ाही कढ़ाई कढ़ाई kadahi kadhai karahi",
  "shahi शाही",
  "boondi बूंदी bundi",
  "raita रायता rayta",
  "kheera खीरा cucumber khira",
  "gulab गुलाब gulaab",
  "jamun जामुन",
  "rasgulla रसगुल्ला rasgula",
  "dahi दही yogurt curd",
  "bada बड़ा वड़ा vada",
  "kheer खीर khir",
  "thali थाली thaali tali",
  "special स्पेशल विशेष speshal",
  "combo कॉम्बो कॉंबो कोम्बो combos",
  "snacks स्नैक्स नाश्ता nashta",
  "breakfast ब्रेकफास्ट सुबह",
  "dessert मिठाई डेजर्ट mithai sweets",
  "drink ड्रिंक drinks ड्रिंक्स",
  "milk दूध दुध doodh dudh",
  "amul अमूल अमुल",
  "taaza ताजा ताज़ा taza tazza",
  "gold गोल्ड",
  "blue नीला नीली nila neela neeli",
  "red लाल laal lal",
  "water पानी pani paani",
  "ro आरओ",
  "jar जार can",
  "bottle बोतल bottles botal",
  "kinley किनले किनली kinle",
  "rabdi रबड़ी रबडी रबड़ी rabri rabdee",
  "sprite स्प्राइट sprait",
  "coca coke कोक कोका",
  "cola कोला",
  "thums thumbs थम्स",
  "litre l ltr liter लीटर",
  "ml एमएल",
  "double डबल",
  "cup कप dibba डिब्बा",
  "pouch packet पाउच पैकेट",
  "g gram grams ग्राम gm",
  "dairy डेयरी",
  "extra एक्स्ट्रा",
];

const words = (text) => String(text ?? "").normalize("NFKC").toLowerCase()
  .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
  .replace(/[\u200b-\u200d]/g, "")
  .match(/[\p{L}\p{N}\p{M}]+/gu) || [];

const aliases = new Map(FOOD_TERMS.flatMap((entry) => {
  const [canonical, ...variants] = words(entry);
  return variants.map((variant) => [variant, canonical]);
}));
const tokens = (text) => words(text).map((word) => aliases.get(word) ?? word);

function oneEditApart(a, b) {
  if (a.length > b.length) return oneEditApart(b, a);
  if (b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function matchScore(query, word) {
  if (query === word) return 12;
  if (query.length >= 2 && word.startsWith(query)) return 8;
  if (/^[a-z]{4,}$/.test(query) && /^[a-z]{4,}$/.test(word) && oneEditApart(query, word)) return 4;
  return 0;
}

export function indexFoodSearch(foodList) {
  return foodList.map((food) => ({
    food,
    name: tokens(food.name?.replace(/(\d)(ml|[lg])\b/gi, "$1 $2")),
    category: tokens(food.category),
    description: tokens([food.description,food.ingredients,food.spice,
      ...(food.extras || []).map(e=>e.name),
      /taaza/i.test(food.name) ? "blue" : /amul gold/i.test(food.name) ? "red" : "",
      /coca|sprite|thums/i.test(food.name) ? "cold drink" : ""
    ].join(" ")),
  }));
}

export function scoreFoodSearch(index, query) {
  const input = query.slice(0,120).replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x966))
    .replace(/(\d)(ml|ltr|gm|[lg]\b|लीटर|एमएल|ग्राम)/gi,"$1 $2")
    .replace(/(?:aadha|adha|आधा|half)\s*(?:litre|liter|ltr|लीटर)/giu,"500 ml");
  const terms = [...new Set(tokens(input))];
  if (!terms.length) return new Map();
  const phrase = terms.join(" ");
  const scores = new Map();
  for (const { food, name, category, description } of index) {
    let score = 0;
    for (const term of terms) {
      const best = Math.max(0,
        ...name.map((word) => matchScore(term, word) * 4),
        ...category.map((word) => matchScore(term, word) * 2),
        ...description.map((word) => matchScore(term, word)));
      if (!best) { score = 0; break; }
      score += best;
    }
    if (score) scores.set(food, score + (name.join(" ") === phrase ? 60 : 0));
  }
  return scores;
}
