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
    baskets: [
      { $sort:{date:-1} }, { $limit:2000 },
      { $unwind:"$items" },
      { $match:{"items.isGift":{$ne:true},"items.price":{$gt:0},"items.qty":{$gt:0}} },
      { $group:{_id:"$_id",ids:{$addToSet:{$toString:"$items.foodId"}}} },
      { $project:{_id:0,ids:{$slice:["$ids",24]}} },
    ],
    times: [
      { $match: { mode: "delivery", "statusTimes.DELIVERED": { $type: "date" } } },
      { $sort: { date: -1 } }, { $limit: 300 },
      { $project: { _id: 0, area: "$address.deliveryArea", duration: { $subtract: ["$statusTimes.DELIVERED", "$date"] } } },
    ],
  }},
];

export function homeInsights({ sales = [], times = [], baskets = [] } = {}) {
  const counts = new Map();
  for (const {ids} of baskets) {
    for (const a of ids) {
      if (!a) continue;
      if (!counts.has(a)) counts.set(a,new Map());
      const others = counts.get(a);
      for (const b of ids) if (b && a !== b) others.set(b,1+(others.get(b)||0));
    }
  }
  const pairs = Object.fromEntries([...counts].map(([id,others]) => [id,
    [...others].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([other])=>other)
  ]).filter(([,ids])=>ids.length));
  const estimate = rows => {
    const minutes = rows.map(r => r.duration / 60000).filter(m => Number.isFinite(m) && m > 0).sort((a,b) => a-b);
    if (minutes.length < 5) return null;
    const middle = Math.floor(minutes.length / 2);
    return Math.ceil((minutes[middle] + minutes[Math.floor((minutes.length - 1) / 2)]) / 2);
  };
  return {
    ...(Object.keys(pairs).length ? {pairs} : {}),
    bestsellers: sales.map(s => s._id).filter(Boolean),
    estimates: {
      overall: estimate(times),
      eldeco: estimate(times.filter(r => r.area === "eldeco")),
      nearby: estimate(times.filter(r => r.area === "nearby")),
    },
  };
}
