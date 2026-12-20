import Coupon from "../models/couponModel.js";
import Message from "../models/customerMessageModel.js";
import Setting from "../models/settingModel.js";

export const giftOffers = [500, 1000, 1500, 2000].map(minOrder => ({
    code: "GIFT" + minOrder, type: "gift", minOrder, value: minOrder / 10,
    minItemPrice: 0, inclusive: true,
    repeatEvery: minOrder === 2000 ? 500 : 0,
    repeatValue: minOrder === 2000 ? 50 : 0,
    active: true, firstOrderOnly: false,
}));

// One-time migration for the restaurant. Only pre-existing offers can be retired.
export async function installGiftOffers() {
    const key = "giftOffersInstalledV1";
    if (process.env.RENDER !== "true" || await Setting.exists({key})) return;
    const cutoff = new Date("2026-12-20T14:47:35Z");
    const old = { createdAt: { $lte: cutoff }, updatedAt: { $lte: cutoff } };
    if (!await Coupon.exists({ ...old, _id: "6b278a2c15c8d766021f3c3a", code: "ASM00" })) return;
    for (const offer of giftOffers) {
        await Coupon.updateOne({code: offer.code}, {$setOnInsert: offer}, {upsert:true});
    }
    const codes = await Coupon.distinct("code", old);
    await Message.updateMany({
        from: "restaurant", kind: "gift", couponCode: { $in: codes }, createdAt: { $lte: cutoff }
    }, { $set: { couponCode: "", kind: "message" } });
    await Coupon.deleteMany(old);
    await Setting.updateOne({key}, {$set: {value:true}}, {upsert:true});
}
