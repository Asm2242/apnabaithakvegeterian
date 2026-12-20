export const giftOffers = [500, 1000, 1500, 2000].map(minOrder => ({
    code: "GIFT" + minOrder, type: "gift", minOrder, value: minOrder / 10,
    minItemPrice: 0, inclusive: true,
    repeatEvery: minOrder === 2000 ? 500 : 0,
    repeatValue: minOrder === 2000 ? 50 : 0,
    active: true, firstOrderOnly: false,
}));
