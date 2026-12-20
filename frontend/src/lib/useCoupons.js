import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { StoreContext } from "../Context/StoreContext";

// The server validates eligibility again when a code is applied and on checkout.
export function useCoupons() {
  const { url, token } = useContext(StoreContext);
  const [offers, setOffers] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    const load = () => axios({
      url: url + (token ? "/api/coupon/eligible" : "/api/coupon/list"),
      method: token ? "post" : "get",
      ...(token ? { headers: { token }, data: {} } : {}),
      signal: controller.signal, timeout: 8000,
    })
      .then(({data}) => {
        if (data.success && Array.isArray(data.data)) setOffers(data.data.filter(c =>
          c.active && c.code && (!c.expiresAt || Date.parse(c.expiresAt) > Date.now())));
      }).catch(() => setOffers([]));
    load();
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
    };
  }, [url, token]);
  return offers;
}
