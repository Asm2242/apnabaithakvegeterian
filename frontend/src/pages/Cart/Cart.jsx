import { useDelivery, savedDeliveryPin } from "../../lib/deliveryPricing";
import DeliveryRewards from "../../components/DeliveryRewards";
import LocationPicker from "../../components/LocationPicker/LocationPicker";
import { useCoupons } from "../../lib/useCoupons";
import { useContext, useEffect, useState } from "react";
import "./Cart.css";
import axios from "axios";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import { Link, useNavigate } from "react-router-dom";

const Cart = () => {
  const { cartItems, food_list, addToCart, removeFromCart, getTotalCartAmount, url, imgUrl,
    parseKey, priceFor, token, coupon, applyCoupon, cartPin, setCartPin, cartReady, menuState, refreshMenu, setShowLogin } =
    useContext(StoreContext);
  const navigate = useNavigate();
  const [code, setCode] = useState(coupon?.code || "");
  const offers = useCoupons();
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const lines = Object.entries(cartItems || {}).filter(([, qty]) => qty > 0);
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
  const missing = lines.some(([key]) => !food_list.some(item => item.available !== false && String(item._id) === parseKey(key).id));

  const apply = async (value) => {
    setCode(value);
    if (!token) {
      setShowLogin(true);
      return;
    }
    if (!value.trim() || busy) return;
    setBusy(true);
    try {
      const { data } = await axios.post(
        url + "/api/coupon/validate",
        { code: value.trim(), subtotal },
        { headers: { token }, timeout: 8000 }
      );
      if (data.success) {
        applyCoupon({ code: value.toUpperCase().trim(), discount: data.discount });
        toast.success(`Coupon applied! ₹${data.discount} off`);
      } else {
        toast.error(data.message);
      }
    } catch {
      toast.error("Could not check coupon. Please try again.");
    } finally { setBusy(false); }
  };

  const update = async (entries, increment = false) => {
    if (busy) return;
    setBusy(true);
    setConfirmClear(false);
    try {
      if (coupon) {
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
            const price = priceFor(item, size);
            const name = item?.available === false ? item.name + " (sold out)" : item?.name || "Dish unavailable";
            return (
              <article className="cart-line" key={key}>
                {item?.image ? <img src={imgUrl(item.image)} alt="" /> : <div />}
                <div className="cart-name">
                  <h2>{name}</h2>
                  {item && <small>{size} · ₹{price} each</small>}
                </div>
                <div className="cart-qty-stepper">
                  <button disabled={busy} aria-label={`Decrease ${name}`} onClick={() => update([[key, 1]])}>−</button>
                  <b>{qty}</b>
                  <button disabled={busy || !item || item.available === false} aria-label={`Increase ${name}`} onClick={() => update([[key, 1]], true)}>+</button>
                </div>
                <b className="cart-line-total">{item && `₹${price * qty}`}</b>
                <button disabled={busy} className="cart-remove" aria-label={`Remove ${name}`} onClick={() => update([[key, qty]])}>×</button>
              </article>
            );
          })}
          {missing && <p role="alert">Remove unavailable dishes to continue.</p>}
        </section>
        <aside className="cart-total">
          <h2>Order summary</h2>
          {!coupon && <>
            <form className="cart-coupon" onSubmit={(e) => { e.preventDefault(); apply(code); }}>
              <input aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
              <button disabled={busy || !code.trim()}>Apply</button>
            </form>
            {offers.length > 0 && <details className="cart-offers">
              <summary>View offers ({offers.length})</summary>
              {offers.map((offer) => (
                <button key={offer.code} disabled={busy} onClick={() => apply(offer.code)}>
                  <b>{offer.code}</b>
                  {offer.type === "percent" ? `${offer.value}%` : `₹${offer.value}`} off
                  {offer.maxDiscount > 0 && ` up to ₹${offer.maxDiscount}`}
                  {offer.minOrder > 0 && ` · Min ₹${offer.minOrder}`}
                  {offer.firstOrderOnly && " · First order"}
                </button>
              ))}
            </details>}
          </>}
          <DeliveryRewards quote={quote} disabled={busy || missing} />
          {area !== "legacy" && <>
            <button type="button" aria-expanded={editingPin} onClick={() => setEditingPin(!editingPin)}>
              {editingPin ? "Close map" : pin ? "Change delivery pin" : "Check my delivery location"}
            </button>
            {editingPin && <LocationPicker value={pin ? [pin.lat, pin.lng] : null} onChange={setCartPin} />}
          </>}
          <div aria-live="polite">
            <div className="cart-total-details"><p>Subtotal</p><p>₹{subtotal}</p></div>
            {coupon && <div className="cart-total-details">
              <button aria-label="Remove coupon" onClick={() => { applyCoupon(null); setCode(""); }}>{coupon.code} ×</button>
              <p>− ₹{discount}</p>
            </div>}
            <div className="cart-total-details"><p>Delivery fee</p><p>{!ready ? (area === "outside" ? "Unavailable" : "Check pin") : delivery ? `₹${delivery}` : "Free"}</p></div>
            <div className="cart-total-details"><b>{ready ? "To pay" : "Food total"}</b><b>₹{Math.max(0, subtotal - discount) + (delivery ?? 0)}</b></div>
          </div>
          <button className="cart-continue" onClick={() => navigate("/order")} disabled={busy || missing || subtotal === 0}>
            {area === "outside" ? "Change pin or pick up →" : "Continue to checkout →"}
          </button>
          <small>Confirm delivery or choose takeaway at checkout.</small>
        </aside>
      </div>
    </div>
  );
};

export default Cart;
