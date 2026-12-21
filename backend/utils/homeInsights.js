// No addresses, order IDs, customer details or individual sales counts leave the server.
export const homePipeline = (now = Date.now()) => [
  { $match: {
    status: "DELIVERED", date: { $gte: new Date(now - 30 * 86400000), $lte: new Date(now) },
    $or: [{ paymentStatus: "PAID" }, { paymentStatus: "COD", cashCollected: true }],
  }},
  { $facet: {
    sales: [
      { $unwind: "$items" },
      { $match: { "items.isGift": { $ne: true }, "items.price": { $gt: 0 }, "items.qty": { $gt: 0 } } },
      { $group: { _id: { $toString: { $ifNull: ["$items.foodId", "$items._id"] } }, sold: { $sum: "$items.qty" } } },
      { $sort: { sold: -1, _id: 1 } },
      { $limit: 100 },
    ],
    times: [
      { $match: { mode: "delivery", "statusTimes.DELIVERED": { $type: "date" } } },
      { $sort: { date: -1 } }, { $limit: 300 },
      { $project: { _id: 0, area: "$address.deliveryArea", duration: { $subtract: ["$statusTimes.DELIVERED", "$date"] } } },
    ],
  }},
];

export function homeInsights({ sales = [], times = [] } = {}) {
  const estimate = rows => {
    const minutes = rows.map(r => r.duration / 60000).filter(m => Number.isFinite(m) && m > 0).sort((a,b) => a-b);
    if (minutes.length < 5) return null;
    const middle = Math.floor(minutes.length / 2);
    return Math.ceil((minutes[middle] + minutes[Math.floor((minutes.length - 1) / 2)]) / 2);
  };
  return {
    bestsellers: sales.map(s => s._id).filter(Boolean),
    estimates: {
      overall: estimate(times),
      eldeco: estimate(times.filter(r => r.area === "eldeco")),
      nearby: estimate(times.filter(r => r.area === "nearby")),
    },
  };
}
