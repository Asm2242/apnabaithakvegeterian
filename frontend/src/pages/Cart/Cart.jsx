import { FREE_DELIVERY_AT, deliveryFee } from "../../lib/deliveryPricing";
import { useContext, useEffect, useState } from "react";
import "./Cart.css";
import axios from "axios";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import { useNavigate } from "react-router-dom";

const Cart = () => {
  const { cartItems, food_list, addToCart, removeFromCart, getTotalCartAmount, url, imgUrl, parseKey, priceFor, token, coupon, applyCoupon } =
    useContext(StoreContext);
  const navigate = useNavigate();
  const [code, setCode] = useState(coupon?.code || "");
  const [isFirst, setIsFirst] = useState(false);

  const savedPin = (() => {
    try { return JSON.parse(localStorage.getItem("ab_pin") || "null"); } catch { return null; }
  })();

  useEffect(() => {
    if (!token) return;
    axios
      .post(url + "/api/order/userorders", {}, { headers: { token } })
      .then((res) => {
        if (res.data.success && (res.data.data || []).length === 0) setIsFirst(true);
      })
      .catch(() => {});
  }, [token, url]);

  const apply = async () => {
    if (!token) {
      toast.info("Login to use coupons");
      return;
    }
    try {
      const res = await axios.post(
        url + "/api/coupon/validate",
        { code, subtotal: getTotalCartAmount() },
        { headers: { token } }
      );
      if (res.data.success) {
        applyCoupon({ code: code.toUpperCase().trim(), discount: res.data.discount });
        toast.success(`Coupon applied! Rs.${res.data.discount} off`);
      } else {
        applyCoupon(null);
        toast.error(res.data.message);
      }
    } catch {
      toast.error("Coupon failed");
    }
  };

  const lines = Object.entries(cartItems || {});

  const subtotal = getTotalCartAmount();
  const discount = coupon?.discount || 0;
  const delivery = deliveryFee(subtotal);
  const remaining = Math.max(0, FREE_DELIVERY_AT - subtotal);

  return (
    <div className="cart">
      {savedPin && (
        <div className="cart-deliver-bar">
          <div className="cart-deliver-info">
            <span className="cart-deliver-label">Deliver to:</span>
            <p className="cart-deliver-coords">
              📍 {savedPin.lat?.toFixed(5)}, {savedPin.lng?.toFixed(5)}
              <small>— your saved location</small>
            </p>
          </div>
          <button type="button" className="cart-deliver-edit" onClick={() => navigate("/order")}>
            ✏️ Change
          </button>
        </div>
      )}
      {isFirst && subtotal >= 149 && !coupon && (
        <div className="offer-banner">
          🎉 First order? Use code <b>WELCOME50</b> — Rs.50 OFF above Rs.149!
        </div>
      )}
      <div className="cart-items">
        {lines.length > 0 && (
          <button
            type="button"
            className="clear-cart-btn"
            onClick={() => {
              lines.forEach(([key]) => {
                const { id, size } = parseKey(key);
                const qty = cartItems[key] || 0;
                for (let i = 0; i < qty; i++) removeFromCart(id, size);
              });
            }}
          >
            🗑️ Clear cart
          </button>
        )}
        <div className="cart-items-title">
          <p>Items</p> <p>Title</p> <p>Price</p> <p>Quantity</p> <p>Total</p>{" "}
          <p>Remove</p>
        </div>
        <br />
        <hr />
        {lines.length === 0 && (
          <div className="cart-empty">
            <span>🍽️</span>
            <h3>Your cart is feeling hungry!</h3>
            <p>Add something delicious from the menu to get started.</p>
            <button onClick={() => navigate("/menu")}>Browse Menu</button>
          </div>
        )}
        {lines.map(([key, qty], index) => {
          const { id, size } = parseKey(key);
          const item = food_list.find((f) => String(f._id) === id);
          if (!item || qty <= 0) return null;
          const price = priceFor(item, size);
          return (
            <div key={index}>
              <div className="cart-items-title cart-items-item">
                <img src={imgUrl(item.image)} alt="" />
                <p>
                  {item.name} <span>({size})</span>
                </p>
                <p>₹{price}</p>
                <div className="cart-qty-stepper">
                  <button type="button" aria-label="decrease" onClick={() => removeFromCart(id, size)}>−</button>
                  <b>{qty}</b>
                  <button type="button" aria-label="increase" onClick={() => addToCart(id, size)}>+</button>
                </div>
                <p>₹{price * qty}</p>
                <button
                  type="button"
                  className="cart-items-remove-icon"
                  aria-label={`Remove ${item.name}`}
                  title="Remove item"
                  onClick={() => {
                    const n = qty;
                    for (let i = 0; i < n; i++) removeFromCart(id, size);
                  }}
                >
                  🗑️
                </button>
              </div>
              <hr />
            </div>
          );
        })}
      </div>
      <div className="cart-bottom">
        <div className="cart-total">
          <h2>Cart Totals</h2>
          {subtotal > 0 && (
            <div className="cart-delivery-progress">
              <p>{remaining > 0 ? `Add ₹${remaining} more for free delivery` : "Free delivery unlocked"}</p>
              <progress value={Math.min(subtotal, FREE_DELIVERY_AT)} max={FREE_DELIVERY_AT} aria-label="Progress toward free delivery" />
            </div>
          )}
          <div>
            <div className="cart-total-details">
              <p>Subtotal</p>
              <p>₹{subtotal}</p>
            </div>
            <hr />
            {discount > 0 && (
              <>
                <div className="cart-total-details">
                  <p>Coupon ({coupon.code}) <span className="rm-coupon" onClick={() => { applyCoupon(null); setCode(""); }}>✕</span></p>
                  <p>− ₹{discount}</p>
                </div>
                <hr />
              </>
            )}
            <div className="cart-total-details">
              <p>Delivery Fee</p>
              <p>₹{subtotal === 0 ? 0 : delivery}</p>
            </div>
            <hr />
            <div className="cart-total-details">
              <b>Total</b>
              <b>
                ₹{subtotal === 0 ? 0 : Math.max(0, subtotal - discount) + delivery}
              </b>
            </div>
          </div>
          <button onClick={() => navigate("/order")} disabled={subtotal === 0}>
            PROCEED TO CHECKOUT
          </button>
        </div>
        <div className="cart-promocode">
          <div>
            <p>Have a coupon? WELCOME50 for first order</p>
            <div className="cart-promocode-input">
              <input
                type="text"
                placeholder="Coupon code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <button onClick={apply}>Apply</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cart;
