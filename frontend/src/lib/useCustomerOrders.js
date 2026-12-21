import axios from "axios";
import { useContext, useEffect, useState } from "react";
import { StoreContext } from "../Context/StoreContext";

export const isActiveOrder = (order) =>
  ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"].includes(order.status) &&
  !["PENDING", "FAILED", "REFUNDED"].includes(order.paymentStatus);

export function useCustomerOrders() {
  const { token, url } = useContext(StoreContext);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const refresh=()=>axios.post(url + "/api/order/userorders", {}, {
      headers: { token }, signal: controller.signal, timeout: 10000,
    }).then(({ data }) => {
      if (!data.success || !Array.isArray(data.data)) throw new Error("Could not load orders");
      if (!controller.signal.aborted) setResult({ token, attempt, orders: data.data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult(old=>old?.token===token && old.attempt===attempt && old.orders ? old : {token,attempt,error:true});
    });
    refresh();
    const timer=setInterval(()=>{if(!document.hidden) refresh();},60000);
    return () => {clearInterval(timer);controller.abort();};
  }, [token, url, attempt]);

  const current = token && result?.token === token && result.attempt === attempt ? result : null;
  return {
    orders: current?.orders || [],
    loading: Boolean(token && !current),
    error: Boolean(current?.error),
    retry: () => setAttempt((value) => value + 1),
  };
}
