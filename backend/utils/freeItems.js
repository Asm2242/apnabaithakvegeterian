import { giftLine, menuPrice } from "./delivery.js";
import { paise } from "./wallet.js";

// minOrder is always the paid food subtotal, never the delivery fee or gift.
export function giftTerms(offer, subtotal) {
    const { minOrder, minItemPrice = 0, value, inclusive = false, repeatEvery = 0, repeatValue = 0 } = offer;
    const increments = repeatEvery > 0 ? Math.max(0, Math.floor((subtotal - minOrder) / repeatEvery)) : 0;
    return { minItemPrice, limit: value + increments * repeatValue, inclusive };
}

export function validRange(low, high, inclusive) {
    return low >= 0 && high > 0 && (inclusive ? low <= high : low < high);
}

// Prices, variants and the unspent credit come exclusively from the current menu.
export function priceGifts(coupon, subtotal, choices, foods) {
    if (!Array.isArray(choices) || !choices.length || choices.length > 100 || subtotal < coupon.minOrder) return null;
    const {limit, minItemPrice, inclusive} = giftTerms(coupon, subtotal);
    let remaining = paise(limit);
    const lines = new Map();
    for (const choice of choices) {
        const food = foods.find(f => String(f._id) === choice?.foodId);
        const qty = choice?.qty ?? 1;
        const line = giftLine(food, choice?.size, limit, minItemPrice, inclusive);
        if (!line || !Number.isSafeInteger(qty) || qty < 1) return null;
        const unit = paise(menuPrice(food, choice.size));
        remaining -= unit * qty;
        if (!unit || !Number.isSafeInteger(remaining) || remaining < 0) return null;
        const key = line.foodId + ":" + line.size;
        lines.set(key, {...line, qty:qty + (lines.get(key)?.qty || 0), giftPrice:unit / 100});
    }
    return {lines: [...lines.values()], credit: remaining / 100};
}
