import { portionPrice } from "../../lib/portions";
import FoodItem from "../../components/FoodItem/FoodItem";
import CouponPanel from "../../components/CouponPanel";
import {useRewards} from "../../lib/useRewards";
import { useDelivery, savedDeliveryPin } from "../../lib/deliveryPricing";
import DeliveryRewards from "../../components/DeliveryRewards";
import LocationPicker from "../../components/LocationPicker/LocationPicker";
import { useContext, useEffect, useState } from "react";
import "./Cart.css";
import axios from "axios";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import { Link, useNavigate } from "react-router-dom";

const Cart = () => {
  const { cartItems, food_list, addToCart, removeFromCart, getTotalCartAmount, url, imgUrl,
    parseKey, priceFor, token, coupon, applyCoupon, cartPin, setCartPin, cartReady, cartSyncError, loadCartData, menuState, refreshMenu } =
    useContext(StoreContext);
  const navigate = useNavigate();
  const [pairs,setPairs]=useState({});
  useEffect(()=>{
    const ctrl=new AbortController();
    axios.get(url+"/api/order/home",{signal:ctrl.signal,timeout:6000}).then(({data})=>setPairs(data.data?.pairs||{})).catch(()=>{});
    return ()=>ctrl.abort();
  },[url]);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const lines = Object.entries(cartItems || {}).filter(([, qty]) => qty > 0);
  const inCart=new Set(lines.map(([key])=>parseKey(key).id));
  const matches=new Set([...inCart].flatMap(id=>pairs[id]||[]));
  const picks=food_list.filter(f=>!inCart.has(f._id)&&f.available!==false&&(matches.has(f._id)||["Drinks & Dairy","Dessert","Raita"].includes(f.category)))
    .sort((a,b)=>Number(matches.has(b._id))-Number(matches.has(a._id))||a.price-b.price).slice(0,3);
  const subtotal = getTotalCartAmount();
  const discount = coupon?.discount || 0;
  const [addressPin, setAddressPin] = useState(null);
  const [editingPin, setEditingPin] = useState(false);
  useEffect(() => {
    setAddressPin(null);
    if (!token || cartPin) return;
    const controller = new AbortController();
    axios.get(url + "/api/user/address", { headers: { token }, signal: controller.signal, timeout: 8000 })
      .then(({data}) => {
        const address = data.address?.street ? data.address : data.addresses?.[0];
        if (!controller.signal.aborted) setAddressPin(savedDeliveryPin(address, data.addresses));
      }).catch(() => {});
    return () => controller.abort();
  }, [token, url, cartPin]);
  const pin = cartPin || addressPin;
  const quote = useDelivery(pin, subtotal);
  const { delivery, ready, area } = quote;
  const missing = lines.some(([key]) => !food_list.some(item => item.available !== false && String(item._id) === parseKey(key).id && portionPrice(item,parseKey(key).size) !== null));

  const rewards = useRewards(quote);
  const update = async (entries, increment = false) => {
    if (busy) return;
    setBusy(true);
    setConfirmClear(false);
    try {
      if (coupon && coupon.type !== "gift") {
        applyCoupon(null);
        toast.info("Your bill has changed. Reapply the coupon to check your savings.");
      }
      for (const [key, qty] of entries) {
        const { id, size } = parseKey(key);
        for (let i = 0; i < qty; i++) {
          if (!await (increment ? addToCart : removeFromCart)(id, size)) {
            toast.error("Could not update the cart. Please try again.");
            return;
          }
        }
      }
    } finally { setBusy(false); }
  };

  if (cartSyncError) return <div className="cart-empty" role="status"><p>Your saved cart could not sync. Please retry before ordering.</p><button onClick={() => loadCartData(token)}>Retry cart sync</button></div>;
  if (!cartReady || menuState === "loading") return <p className="cart-empty" role="status">Getting your cart ready…</p>;
  if (menuState === "error") return <div className="cart-empty"><p>Could not load menu prices.</p><button onClick={refreshMenu}>Try again</button></div>;
  if (!lines.length) return (
    <div className="cart-empty">
      <h1>Your cart is empty</h1>
      <p>Choose a dish from the menu to start your order.</p>
      <Link to="/menu">Browse menu →</Link>
    </div>
  );

  return (
    <div className="cart">
      <div className="cart-heading"><h1>Your cart</h1><Link to="/menu">+ Add dishes</Link></div>
      <div className="cart-layout">
        <section className="cart-items">
          <div className="cart-toolbar">
            <b>{confirmClear ? "Remove all items?" : "Apna Baithak"}</b>
            {confirmClear && <button onClick={() => setConfirmClear(false)}>Cancel</button>}
            <button disabled={busy} onClick={() => confirmClear ? update(lines) : setConfirmClear(true)}>
              {confirmClear ? "Remove all" : "Clear cart"}
            </button>
          </div>
          {lines.map(([key, qty]) => {
            const { id, size } = parseKey(key);
            const item = food_list.find((f) => String(f._id) === id);
            const changed = portionPrice(item,size) === null;
            const price = priceFor(item, size);
            const name = item?.available === false ? item.name + " (sold out)" : item?.name || "Dish unavailable";
            return (
              <article className="cart-line" key={key}>
                {item?.image ? <img src={imgUrl(item.image)} alt="" /> : <div />}
                <div className="cart-name">
                  <h2>{name}</h2>
                  {item && <small>{size} · {changed ? "Option unavailable" : "₹"+price+" each"}</small>}
                </div>
                <div className="cart-qty-stepper">
                  <button disabled={busy} aria-label={`Decrease ${name}`} onClick={() => update([[key, 1]])}>−</button>
                  <b>{qty}</b>
                  <button disabled={busy || changed || !item || item.available === false} aria-label={`Increase ${name}`} onClick={() => update([[key, 1]], true)}>+</button>
                </div>
                <b className="cart-line-total">{item && !changed && `₹${price * qty}`}</b>
                <button disabled={busy} className="cart-remove" aria-label={`Remove ${name}`} onClick={() => update([[key, qty]])}>×</button>
              </article>
            );
          })}
          {missing && <p role="alert">Remove unavailable dishes to continue.</p>}
          {picks.length>0 && <div className="basket-picks"><h2>Complete your meal</h2><div>{picks.map(f=><FoodItem key={f._id} food={f} id={f._id} image={f.image} price={f.price} name={f.name} desc={f.description}/>)}</div></div>}
        </section>
        <aside className="cart-total">
          <h2>Order summary</h2>
          {(discount>0 || (!rewards.invalid && rewards.gifts.length>0) || (ready && delivery===0 && quote.target>0)) && <div className="benefit-recap">You save ₹{Number((discount + (rewards.invalid ? 0 : rewards.gifts.reduce((sum,g)=>sum+g.price*g.qty,0)) + (ready && !delivery && quote.target>0?39:0)).toFixed(2))} on this order{rewards.credit>0 && !rewards.invalid ? " · ₹"+rewards.credit+" pending wallet credit":""}</div>}
              <CouponPanel rewards={rewards} disabled={busy || missing}/>
          <DeliveryRewards quote={quote} disabled={busy || missing} />
          {area !== "legacy" && <>
            <button type="button" aria-expanded={editingPin} onClick={() => setEditingPin(!editingPin)}>
              {editingPin ? "Close map" : pin ? "Change delivery pin" : "Check my delivery location"}
            </button>
            {editingPin && <LocationPicker value={pin ? [pin.lat, pin.lng] : null} onChange={setCartPin} />}
          </>}
          <div aria-live="polite">
            <div className="cart-total-details"><p>Subtotal</p><p>₹{subtotal}</p></div>
            {discount > 0 && <div className="cart-total-details"><p>{coupon.code}</p><p>− ₹{discount}</p></div>}
            {rewards.used > 0 && <div className="cart-total-details"><p>Wallet</p><p>− ₹{rewards.used}</p></div>}
            <div className="cart-total-details"><p>Delivery fee</p><p>{!ready ? (["outside","unreachable"].includes(area) ? "Unavailable" : "Check pin") : delivery ? `₹${delivery}` : "Free"}</p></div>
            <div className="cart-total-details"><b>{ready ? "To pay" : "Food total"}</b><b>₹{rewards.grand}</b></div>
          </div>
          <button className="cart-continue" onClick={() => navigate("/order")} disabled={busy || missing || subtotal === 0}>
            {["outside","unreachable"].includes(area) ? "Change pin or pick up →" : "Continue to checkout →"}
          </button>
          <small>Confirm delivery or choose takeaway at checkout.</small>
        </aside>
      </div>
    </div>
  );
};

export default Cart;
