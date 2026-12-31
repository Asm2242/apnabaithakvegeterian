// A browser dismissal does not prove that a charge failed. Razorpay's
// payment list is authoritative, and an empty list remains pending.
export function confirmedFailure(payments) {
  return Array.isArray(payments?.items) && payments.items.length > 0 &&
    payments.items.every(payment => payment.status === "failed");
}
