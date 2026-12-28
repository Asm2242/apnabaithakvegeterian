import {listen} from "../live.mjs";
import axios from "axios";
import {createContext, useContext, useEffect, useState} from "react";
import {StoreContext} from "../Context/StoreContext";
import {useCoupons} from "./useCoupons";
import {budget, milestones} from "./couponProgress";

export const WalletContext = createContext(null);
export function useWallet() { return useContext(WalletContext); }

export function useWalletState(pathname) {
  const {token, url} = useContext(StoreContext);
  const [record, setRecord] = useState(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const {data} = await axios.post(url + "/api/coupon/wallet", {}, {
          headers:{token}, signal:controller.signal, timeout:8000
        });
        if (!data.success || !Number.isFinite(data.data?.balance)) throw new Error();
        if (!controller.signal.aborted) setRecord({token, ...data.data});
      } catch {
        if (!controller.signal.aborted) setRecord({token, error:true});
      }
    };
    load();
    const off = listen(({type})=>{if(["ready","resync","wallet","order"].includes(type)) load();});
    window.addEventListener("focus", load);
    return () => { off(); controller.abort(); window.removeEventListener("focus",load); };
  }, [token, url, refresh, pathname]);
  return {signedIn:!!token, ...(record?.token === token ? record : {loading:true}), retry:() => setRefresh(n=>n+1)};
}

const round = amount => Number(amount.toFixed(2));
export const keyFor = item => item.foodId + "__" + item.size;

export function selection(offer, subtotal, options, choices) {
  const limit = budget(offer, subtotal);
  const menu = options.filter(item => item.price > 0 && item.price >= (offer.minItemPrice || 0)
    && (offer.inclusive ? item.price <= limit : item.price < limit));
  const gifts = choices.flatMap(choice => {
    const item = menu.find(o => keyFor(o) === keyFor(choice));
    return item ? [{...item, qty:choice.qty}] : [];
  });
  const credit = round(limit - gifts.reduce((n,i) => n + i.price * i.qty, 0));
  return {menu, limit, gifts, credit, valid: credit >= 0 && gifts.length > 0 && gifts.length === choices.length};
}

export function useRewards(quote) {
  const {food_list, priceFor, isPizza, hasHalfFull, sizesFor, coupon, applyCoupon,
    cartReady, menuState, useBalance, setUseBalance} = useContext(StoreContext);
  const {subtotal, delivery} = quote;
  const offers = useCoupons();
  const wallet = useWallet();
  const options = food_list.filter(food => food.available !== false).flatMap(food =>
    (isPizza(food) || hasHalfFull(food) ? sizesFor(food) : ["Regular"]).map(size => ({
      foodId: food._id, name: food.name, image: food.image, size, price: priceFor(food, size),
    }))
  ).sort((a,b) => a.price - b.price);
  const active = coupon?.type === "gift";
  const standard = c => c?.type === "gift" && /^GIFT(500|1000|1500|2000)$/.test(c.code);
  const tier = standard(coupon) && milestones(offers,subtotal).unlocked.find(standard);
  const current = tier || coupon;
  const result = active ? selection(current, subtotal, options, coupon.choices || []) : {gifts:[],credit:0};
  const invalid = active && (current.minOrder > subtotal || !result.valid);
  useEffect(() => {
    if (!active || !cartReady || menuState !== "ready") return;
    if (invalid && (offers.length || !result.valid)) applyCoupon(null);
    else if (tier && tier.code !== coupon.code) applyCoupon({...tier, choices:coupon.choices, discount:0});
  },[active,cartReady,menuState,invalid,coupon,applyCoupon,tier,offers.length,result.valid]);
  const due = round(Math.max(0, subtotal - (coupon?.discount || 0)) + (delivery || 0));
  const used = useBalance && wallet.balance > 0 ? Math.min(wallet.balance, due) : 0;
  return {options, offers, wallet, useBalance, setUseBalance, used, grand:round(due-used), subtotal,
    gifts:result.gifts, credit:result.credit, invalid, current};
}
