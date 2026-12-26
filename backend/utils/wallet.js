import TopUp from "../models/walletTopUp.js";
import { isSettled } from "./checkoutSafety.js";
import Order from "../models/orderModel.js";
import User from "../models/userModel.js";

export const paise = n => Math.round(n * 100);
const hold = 30 * 60 * 1000;

// Orders are the ledger. A cancellation releases its debit and a delivery
// contributes its credit exactly once, regardless of who changes the status.
export function ledger(orders, now = Date.now()) {
  let available = 0, pending = 0;
  const history = [];
  for (const order of orders) {
    const {status, paymentStatus, date, walletUsed = 0, walletCredit = 0} = order;
    if (status === "CANCELLED") continue;
    const held = paymentStatus === "PENDING" && now - new Date(date).getTime() < hold;
    if (!held && !["PAID","COD"].includes(paymentStatus)) continue;
    const entry = (label, amount) => history.push({label, amount, date, order: String(order._id).slice(-6)});
    if (walletUsed) {
      available -= paise(walletUsed);
      entry(held ? "Payment hold" : "Used on order", -walletUsed);
    }
    if (!held && walletCredit) {
      if (status === "DELIVERED" && isSettled(order)) {
        available += paise(walletCredit);
        entry("Gift credit", walletCredit);
      } else {
        pending += paise(walletCredit);
        entry("After delivery", walletCredit);
      }
    }
  }
  return {balance: available / 100, pending: pending / 100, history};
}

export function includeTopUps(account, deposits) {
  const credits = deposits.filter(d => d.paidAt);
  const history = credits.map(d => ({ label:"Money added", date:d.paidAt,
    order:d._id.slice(-6), amount:d.amountPaise / 100 }));
  return {
    ...account,
    balance: (paise(account.balance) + credits.reduce((sum, d) => sum + d.amountPaise, 0)) / 100,
    history: [...history, ...account.history].sort((a,b) => new Date(b.date) - new Date(a.date)),
    unconfirmed: deposits.filter(d => !d.paidAt).slice(0,10)
      .map(d => ({orderId:d._id, amount:d.amountPaise/100, date:d.createdAt})),
  };
}

export async function getWallet(userId, session = null, excludeId = null) {
  const orders = await Order.find({
    userId, ...(excludeId && {_id: {$ne: excludeId}}),
    $or: [{walletCredit: {$gt: 0}}, {walletUsed: {$gt: 0}}],
  }).select("walletUsed walletCredit date status paymentStatus cashCollected").sort({date:-1}).session(session).lean();
  const deposits = await TopUp.find({ userId, $or:[
    {paidAt:{$ne:null}}, {createdAt:{$gte:new Date(Date.now() - 7*86400000)}}
  ] }).select("amountPaise paidAt createdAt").sort({createdAt:-1}).session(session).lean();
  return includeTopUps(ledger(orders), deposits);
}

// Serialize spends for one customer, including two checkouts on different devices.
// On payment verification, recheck the balance without the order's own hold.
export async function withWallet(order, write, verify = false, firstOrder = false) {
  if (!order.walletUsed && !firstOrder) return write(null);
  return Order.db.transaction(async session => {
    const lock = await User.updateOne({_id: order.userId, active:true}, {$inc:{walletRevision:1}}, {session});
    if (!lock.matchedCount) throw Object.assign(new Error("Customer unavailable"), {code:"CHECKOUT_CHANGED"});
    if (firstOrder) {
      const consumed = await Order.exists({userId:order.userId,status:{$ne:"CANCELLED"},
        $or:[{paymentStatus:{$in:["COD","PAID"]}},
          {paymentStatus:"PENDING",date:{$gte:new Date(Date.now()-30*60000)}}]}).session(session);
      if (consumed) throw Object.assign(new Error("First order offer is no longer available"), {code:"COUPON_CHANGED"});
    }
    if (!order.walletUsed) return write(session);
    const {balance} = await getWallet(order.userId, session, verify ? order._id : null);
    if (paise(balance) < paise(order.walletUsed)) {
      throw Object.assign(new Error("Wallet balance changed"), {code:"WALLET_CHANGED"});
    }
    return write(session);
  });
}
