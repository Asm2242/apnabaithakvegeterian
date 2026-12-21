// COD is a promise to collect cash, not a payment receipt.
export const needsCash = order => order.paymentStatus === "COD" && !order.cashCollected;

export function validateHandoff(order, confirmPickupCash = false) {
  const pickup = order.mode === "takeaway";
  if (order.status !== (pickup ? "READY" : "OUT_FOR_DELIVERY")) {
    return pickup ? "Mark this pickup ready first." : "Start delivery before completing this order.";
  }
  if (!["PAID", "COD"].includes(order.paymentStatus)) return "Wait for payment confirmation.";
  if (needsCash(order) && !(pickup && confirmPickupCash === true)) {
    return pickup ? "Confirm cash received at pickup." : "The rider must confirm payment first.";
  }
  return null;
}

export const isSettled = order => order.paymentStatus === "PAID" ||
  (order.paymentStatus === "COD" && order.cashCollected === true);
