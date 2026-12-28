import {listen} from "../live.mjs";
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
  const { url } = useContext(StoreContext);
  const [quote, setQuote] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(()=>listen(({type})=>{if(type==="config") setRevision(n=>n+1);}),[]);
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

  const { area, target, metres, distanceBasis } = mode === "takeaway" ? { area: "pickup", target: 0 }
    : quote?.key === key ? quote : { area: "checking" };
  const ready = Number.isFinite(target);
  const delivery = ready ? (subtotal >= target ? 0 : 39) : null;
  return { area, target, metres, distanceBasis, ready, delivery, subtotal,
    retry: () => setRevision(n => n + 1) };
}
