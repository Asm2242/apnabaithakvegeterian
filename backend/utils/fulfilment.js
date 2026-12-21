export function fulfilment(body, now=Date.now()) {
  const {scheduledFor, mode, paymentMethod, contactless, deliveryNote} = body;
  const result = {};
  if (scheduledFor) {
    const date = new Date(scheduledFor);
    const local = new Date(+date + 330*60000);
    const minutes = local.getUTCHours()*60 + local.getUTCMinutes();
    if (typeof scheduledFor!=="string" || !Number.isFinite(+date) || date-now < 30*60000 ||
      date-now > 48*3600000 || minutes<450 || minutes>=1320 || minutes%15 || +date%60000)
      throw new Error("Pick a new time during opening hours, 30 minutes to 48 hours ahead.");
    result.scheduledFor=date;
  }
  if (mode==="delivery") {
    if (contactless && paymentMethod!=="online" && body.expectedTotal!==0)
      throw new Error("Pay online for contactless delivery.");
    result.contactless=contactless===true;
    result.deliveryNote=String(deliveryNote||"").trim().slice(0,200);
  }
  return result;
}
