import axios from "axios";
import { useContext, useEffect, useState } from "react";
import { StoreContext } from "../Context/StoreContext";

export function savedDeliveryPin(address, addresses = []) {
  const pin = [address, ...addresses.filter(a => a.street === address?.street && a.zipcode === address?.zipcode)]
    .find(a => Number.isFinite(a?.lat) && Number.isFinite(a?.lng));
  return pin ? { lat: pin.lat, lng: pin.lng } : null;
}

// A quote is valid only for the pin that requested it. The API checks again on placement.
export function useDelivery(pin, subtotal, mode = "delivery") {
  const { url, food_list, priceFor, isPizza, hasHalfFull, sizesFor, giftChoice, setGiftChoice } = useContext(StoreContext);
  const [quote, setQuote] = useState(null);
  const [revision, setRevision] = useState(0);
  const lat = pin?.lat, lng = pin?.lng;
  const key = [lat, lng, revision, mode].join("/");
  useEffect(() => {
    if (mode === "takeaway") return;
    const controller = new AbortController();
    const id = setTimeout(async () => {
      try {
        const { data } = await axios.post(url + "/api/order/delivery-zone", { lat, lng }, {
          signal: controller.signal, timeout: 8000,
        });
        if (!data.success || !data.data?.area) throw new Error();
        if (!controller.signal.aborted) setQuote({ ...data.data, key });
      } catch {
        if (!controller.signal.aborted) setQuote({ area: "error", key });
      }
    }, 120);
    return () => { clearTimeout(id); controller.abort(); };
  }, [url, key, lat, lng, mode]);

  const { area, target } = mode === "takeaway" ? { area: "pickup", target: 0 }
    : quote?.key === key ? quote : { area: "checking" };
  const ready = Number.isFinite(target);
  const delivery = ready ? (subtotal >= target ? 0 : 39) : null;
  const eligible = area === "eldeco" || area === "nearby";
  const limit = !eligible ? 0 : subtotal >= 1000 ? 120 : subtotal >= 500 ? 70 : 0;
  const options = limit ? food_list.filter(food => food.available !== false).flatMap(food =>
    (isPizza(food) || hasHalfFull(food) ? sizesFor(food) : ["Regular"]).map(size => ({
      foodId: food._id, name: food.name, image: food.image, size, price: priceFor(food, size),
    }))
  ).filter(item => item.price > 0 && item.price < limit).sort((a,b) => b.price - a.price) : [];
  const gift = options.find(item => item.foodId === giftChoice?.foodId && item.size === giftChoice.size);
  useEffect(() => {
    if (giftChoice && !gift && (eligible || area === "outside" || area === "legacy")) setGiftChoice(null);
  }, [area, eligible, gift, giftChoice, setGiftChoice]);
  return { area, target, ready, delivery, limit, gift, options, subtotal,
    retry: () => setRevision(n => n + 1) };
}
