import {listen} from "../live.mjs";
import { createContext, useContext, useEffect, useState } from "react";
import axios from "axios";
import { StoreContext } from "../Context/StoreContext";

// The server validates eligibility again when a code is applied and on checkout.
export const Offers = createContext([]);
export const useCoupons = () => useContext(Offers);

export function useEligibleOffers() {
  const { url, token } = useContext(StoreContext);
  const [result,setResult] = useState(null);
  useEffect(() => {
    let controller;
    const load = () => {
      controller?.abort();
      controller = new AbortController();
      const {signal} = controller;
      return axios({
      url: url + (token ? "/api/coupon/eligible" : "/api/coupon/list"),
      method: token ? "post" : "get",
      ...(token ? { headers: { token }, data: {} } : {}),
      signal: controller.signal, timeout: 8000,
    })
      .then(({data}) => {
        if (!signal.aborted && data.success && Array.isArray(data.data)) setResult({token,offers:data.data.filter(c =>
          c.active && c.code && (!c.expiresAt || Date.parse(c.expiresAt) > Date.now()))});
      }).catch(() => {if(!signal.aborted)setResult(null);});
    };
    load();
    const off=listen(({type})=>{if(["order","offers","ready","resync"].includes(type))load();});
    window.addEventListener("focus", load);
    return () => {
      off();
      controller.abort();
      window.removeEventListener("focus", load);
    };
  }, [url, token]);
  return result?.token===token ? result.offers : [];
}
