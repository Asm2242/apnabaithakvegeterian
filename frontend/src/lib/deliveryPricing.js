// Match the order API. Coupons do not change free-delivery eligibility.
export const FREE_DELIVERY_AT = 399;

export function deliveryFee(subtotal, mode = "delivery") {
  return subtotal <= 0 || mode === "takeaway" || subtotal >= FREE_DELIVERY_AT ? 0 : 39;
}
