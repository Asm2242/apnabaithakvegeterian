import { portionPrice } from "../../lib/portions";
import Registration from "../../components/Registration";
import {loadRazorpayScript} from "../../lib/razorpay";
import CouponPanel from "../../components/CouponPanel";
import {useRewards} from "../../lib/useRewards";
import { useDelivery, savedDeliveryPin } from "../../lib/deliveryPricing";
import DeliveryRewards from "../../components/DeliveryRewards";
import axios from "axios";
import { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import LocationPicker from "../../components/LocationPicker/LocationPicker";
import "../Cart/Cart.css";
import "./PlaceOrder.css";

const addressFields = (address) => ({
  flat: address?.flat || "",
  street: address?.street || "",
  city: address?.city || "Lucknow",
  state: address?.state || "Uttar Pradesh",
  zipcode: address?.zipcode || "226013",
  country: address?.country || "India",
  landmark: address?.landmark || "",
});

// Checkout stepper: 1 Pin -> 2 Details popup -> 3 Payment -> animation -> track
const PlaceOrder = () => {
  const [recipient,setRecipient]=useState(false);
  const [mine,setMine]=useState(null);
  const [slot,setSlot]=useState("");
  const [drop,setDrop]=useState("");
  const [secureDrop,setSecureDrop]=useState(false);
  const [leave,setLeave]=useState(false);
  const [label,setLabel]=useState("");
  const [times]=useState(()=>{
    const now=Date.now(), slots=[];
    const fmt=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
    for(let t=Math.ceil((now+2100000)/900000)*900000;t<=now+172800000;t+=900000){
      const minute=(t/60000+330)%1440;
      if(minute>=450 && minute<1320) slots.push([new Date(t).toISOString(),fmt.format(t)]);
    }
    return slots;
  });
  const [data, setData] = useState({
    fullName: "",
    email: "",
    flat: "",
    street: "",
    city: "Lucknow",
    state: "Uttar Pradesh",
    zipcode: "226013",
    country: "India",
    phone: "",
    altPhone: "",
    landmark: "",
    notes: "",
  });
  const [mode, setMode] = useState("delivery");
  const [step, setStep] = useState("pin"); // pin | details | payment
  const [payment, setPayment] = useState("online");
  const attempt = useRef(null);
  const [placing, setPlacing] = useState(false);
  const [pin, setPin] = useState(null);
  const [saved, setSaved] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [savingDetails, setSavingDetails] = useState(false);
  const [confirmedAddress, setConfirmedAddress] = useState(null);
  const [editingPin, setEditingPin] = useState(false);
  const [onlineOn, setOnlineOn] = useState(true);
  const [closedForHours, setClosedForHours] = useState(false);
  const [acceptingOrders, setAcceptingOrders] = useState(true);
  const [rzpKey, setRzpKey] = useState(import.meta.env.VITE_RAZORPAY_KEY_ID || "");

  const {
    getTotalCartAmount, token, cartLines, url, setCartItems, food_list, priceFor,
    phone, setShowLogin, orderingOffline, cartReady, cartSyncError, loadCartData, menuState,
    coupon, applyCoupon, cartPin, setCartPin, refreshMenu,
  } = useContext(StoreContext);

  const navigate = useNavigate();

  const onChangeHandler = (event) => {
    const name = event.target.name;
    const value = event.target.value;
    setData((data) => ({ ...data, [name]: value }));
  };

  const cleanMobile = (p) => String(p || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

  // init: login gate + saved addresses + gate pin
  useEffect(() => {
    if (!cartReady || menuState === "loading") return;
    if (!token) {
      toast.info("Login to continue checkout");
      setShowLogin(true);
      return;
    }
    if (getTotalCartAmount() === 0) {
      navigate("/cart");
      return;
    }
    const controller = new AbortController();
    const config = { headers: { token }, signal: controller.signal, timeout: 8000 };
    setLoadingDetails(true);
    setConfirmedAddress(null);
    Promise.allSettled([
      axios.get(url + "/api/user/address", config),
      axios.get(url + "/api/user/addresses", config),
    ]).then(([profile, addressBook]) => {
      if (controller.signal.aborted) return;
      const result = profile.status === "fulfilled" ? profile.value.data : {};
      const addresses = addressBook.status === "fulfilled" ? addressBook.value.data.data || [] : [];
      const contact = result.contact || {};
      const address = result.address?.street ? result.address : addresses[0];
      const savedPin = savedDeliveryPin(address, addresses);
      const customPin = cartPin && (cartPin.lat !== savedPin?.lat || cartPin.lng !== savedPin?.lng);
      setSaved(addresses);
      setData((previous) => ({
        ...previous,
        fullName: contact.fullName || "",
        email: contact.email || "",
        phone: contact.phone || phone || "",
        altPhone: contact.altPhone || "",
        notes: "",
        ...addressFields(address),
      }));
      setPin(cartPin || savedPin);
      setConfirmedAddress(!customPin && address?.street && savedPin && contact.fullName && (contact.phone || phone) ? address : null);
      setEditingPin(!savedPin || !!customPin);
      setStep("pin");
      setLoadingDetails(false);
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, cartReady, menuState]);
  useEffect(() => {
    const controller = new AbortController();
    const refreshConfig = async () => {
      try {
        const { data } = await axios.get(url + "/api/order/config", { signal: controller.signal, timeout: 8000 });
        if (!data.success || controller.signal.aborted) return;
        setOnlineOn(Boolean(data.data.onlinePayment));
        setClosedForHours(Boolean(data.data.closedForHours));
        setAcceptingOrders(data.data.acceptingOrders !== false);
        if (data.data.razorpayKeyId) setRzpKey(data.data.razorpayKeyId);
      } catch { /* Order submission checks the current setting on the server. */ }
    };
    refreshConfig();
    const timer = setInterval(refreshConfig, 15000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [url]);

  useEffect(() => {
    if (!onlineOn) setPayment("cod");
  }, [onlineOn]);

  // ---- step 1: pin ----
  const savePin = () => {
    if (!quote.ready) return;
    if (mode === "delivery" && !pin) {
      toast.error("Drop a pin on the map or use your current location");
      return;
    }
    setEditingPin(false);
    setStep("details");
    window.scrollTo(0, 0);
  };

  const pickSaved = (address) => {
    const hasPin = Number.isFinite(address.lat) && Number.isFinite(address.lng);
    setData((previous) => ({ ...previous, ...addressFields(address) }));
    setConfirmedAddress(null);
    const next = hasPin ? { lat: address.lat, lng: address.lng } : null;
    setPin(next);
    setCartPin(next);
    setEditingPin(!hasPin);
    if (!hasPin) setStep("pin");
  };

  // ---- step 2: details ----
  const saveDetails = async (e) => {
    e?.preventDefault();
    if (savingDetails) return;
    if (!quote.ready) { setStep("pin"); setEditingPin(true); return; }
    const mobile = cleanMobile(recipient ? data.phone : data.phone || phone);
    if (!data.fullName.trim() || !/^[6-9]\d{9}$/.test(mobile)) {
      toast.error("Enter your name and a valid 10-digit mobile number");
      setStep("details");
      return;
    }
    if (data.altPhone && !/^[6-9]\d{9}$/.test(cleanMobile(data.altPhone))) {
      toast.error("Enter a valid alternate number or leave it blank");
      setStep("details");
      return;
    }
    if (mode === "delivery") {
      if (!Number.isFinite(pin?.lat) || !Number.isFinite(pin?.lng)) {
        toast.error("Select your delivery pin");
        setStep("pin");
        return;
      }
      if (!data.street.trim() || !data.city.trim() || !/^\d{6}$/.test(data.zipcode.trim())) {
        toast.error("Enter your street, city and six-digit pincode");
        setStep("details");
        return;
      }
    }
    if (recipient) { setStep("payment"); window.scrollTo(0,0); return; }
    setSavingDetails(true);
    try {
      if (label && mode==="delivery" && !saved.some(a=>a.label===label && a.street===[data.flat,data.street].filter(Boolean).join(", "))) {
        const result=await axios.post(url+"/api/user/addresses",{...addressFields(data),street:[data.flat,data.street].filter(Boolean).join(", "),label,...pin},{headers:{token},timeout:8000});
        if(result.data.success) {setSaved(result.data.data);setLabel("");}
        else toast.warn(result.data.message || "Address book full");
      }
      const response = await axios.post(url + "/api/user/address", {
        mode,
        ...addressFields(data),
        ...(mode === "delivery" ? pin : {}),
        contact: { fullName: data.fullName, phone: mobile, email: data.email, altPhone: cleanMobile(data.altPhone) },
      }, { headers: { token }, timeout: 8000 });
      if (!response.data.success) throw new Error("Could not save details");
    } catch {
      toast.warn("Could not save these details for your next checkout. You can still place this order.");
    } finally {
      setSavingDetails(false);
    }
    setStep("payment");
    window.scrollTo(0, 0);
  };

  const placeOrder = async (e) => {
    e.preventDefault();
    if (rewards.invalid || walletChecking || !quote.ready || !token || placing || !acceptingOrders || orderingOffline || getTotalCartAmount() <= 0) return;
    setPlacing(true);
    try {
      if (grand > 0 && payment === "online" && (!rzpKey || !await loadRazorpayScript())) {
        toast.error("Online payment is unavailable. Choose Cash on Delivery or try again.");
        setPlacing(false);
        return;
      }
      const orderData = {
        address: {
          name: data.fullName,
          email: data.email,
          phone: cleanMobile(data.phone || phone),
          flat: data.flat,
          street: [data.flat, data.street].filter(Boolean).join(", "),
          city: data.city,
          state: data.state,
          zipcode: data.zipcode,
          country: data.country,
          altPhone: cleanMobile(data.altPhone),
        },
        items: cartLines(),
        expectedTotal: grand,
        gifts: rewards.gifts.map(({foodId,size,qty}) => ({foodId,size,qty})),
        expectedCredit: rewards.credit,
        walletUsed: rewards.used,
        landmark: data.landmark,
        scheduledFor: slot || undefined,
        secureDrop:secureDrop && !leave,
        contactless: mode==="delivery" && leave && (!grand || payment==="online"),
        deliveryNote: mode==="delivery" ? drop : "",
        notes: data.notes,
        mode,
        paymentMethod: grand ? payment : "cod",
        otpVerified: true,
        couponCode: coupon?.code || "",
        ...(mode === "delivery" && pin ? { lat: pin.lat, lng: pin.lng } : {}),
      };

      const basket = JSON.stringify(orderData);
      if(attempt.current?.basket!==basket){
        const bytes=window.crypto.getRandomValues(new Uint8Array(16));
        attempt.current={basket,key:Array.from(bytes,n=>n.toString(16).padStart(2,"0")).join("")};
      }
      orderData.attemptKey=attempt.current.key;
      const response = await axios.post(url + "/api/order/place", orderData, {
        headers: { token },
      });

      if (!response.data.success) {
        if (response.data.code === "WALLET_CHANGED") rewards.wallet.retry();
        if (["GIFT_CHANGED", "COUPON_CHANGED", "ZONE_CHANGED"].includes(response.data.code)) {
          applyCoupon(null);
          quote.retry();
          refreshMenu();
        }
        toast.error(response.data.message || "Something went wrong");
        setPlacing(false);
        return;
      }

      setCartItems({});
      if (response.data.cod || response.data.prepaid) {
        applyCoupon(null);
        toast.success(response.data.prepaid ? "Order placed. Nothing to pay." : mode === "takeaway" ? "Order placed! Pay at pickup." : "Order placed! Pay cash on delivery.");
        navigate("/success/" + response.data.orderId);
        return;
      }

      const { razorpayOrderId, orderId, amount, currency } = response.data;
      const options = {
        key: rzpKey,
        amount,
        currency,
        name: "Apna Baithak",
        description: "Pure Veg Order Payment",
        order_id: razorpayOrderId,
        handler: async function (resp) {
          try {
            const verifyRes = await axios.post(
              url + "/api/order/verify",
              {
                razorpay_order_id: resp.razorpay_order_id,
                razorpay_payment_id: resp.razorpay_payment_id,
                razorpay_signature: resp.razorpay_signature,
                orderId,
              },
              { headers: { token }, timeout: 10000 }
            );
            if (verifyRes.data.success) {
              applyCoupon(null);
              toast.success("Payment successful");
            }
          } catch {
            toast.info("Checking payment status on the order page.");
          }
          navigate("/success/" + orderId);
        },
        modal: {
          ondismiss: async function () {
            try {
              await axios.post(url + "/api/order/failed", { orderId }, { headers: { token }, timeout: 8000 });
            } catch {
              toast.info("Check My Orders for the latest payment status.");
            } finally {
              setPlacing(false);
              navigate("/success/" + orderId);
            }
          },
        },
        prefill: {
          name: data.fullName,
          email: data.email,
          contact: data.phone || phone,
        },
        theme: { color: "#9a3412" },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (error) {
      if (error.response?.data?.code === "ORDERS_PAUSED") {
        setClosedForHours(Boolean(error.response.data.closedForHours));
        setAcceptingOrders(false);
      }
      if (error.response?.data?.code === "ZONE_CHANGED") quote.retry();
      toast.error(error.response?.data?.message || "Error placing order");
      setPlacing(false);
    }
  };

  const subtotal = getTotalCartAmount();
  const discount = coupon?.discount || 0;
  const quote = useDelivery(pin, subtotal, mode);
  const { delivery, ready, area } = quote;
  const rewards = useRewards(quote);
  const walletChecking = rewards.useBalance && (rewards.wallet.loading || rewards.wallet.error);
  const grand = rewards.grand;
  const contents = cartLines().flatMap((line) => {
    const dish = food_list.find((item) => String(item._id) === line.foodId);
    return dish ? [{ ...line, name: dish.name, amount: priceFor(dish, line.size) * line.qty }] : [];
  });

  for (const gift of rewards.gifts) contents.push({ ...gift, name: gift.name + " (Free gift)", amount: 0, isGift: true });
  const servings = contents.reduce((count, item) => count + item.qty, 0);
  if (cartSyncError) return <div className="cart-empty" role="status"><p>Your saved cart could not sync. Retry before checkout.</p><button onClick={() => loadCartData(token)}>Retry cart sync</button></div>;
  if (!cartReady || menuState === "loading") return <p className="cart-empty" role="status">Preparing checkout…</p>;
  if (!token) return (
    <div className="cart-empty">
      <h1>Sign in to continue</h1>
      <button type="button" onClick={() => setShowLogin(true)}>Sign in with mobile</button>
      <Link to="/cart">Back to cart</Link>
    </div>
  );
  if (menuState === "ready" && cartLines().some(line => !food_list.some(d =>
    d._id === line.foodId && d.available !== false && portionPrice(d,line.size) !== null))) {
    return <p className="cart-empty">A dish or option is unavailable. <Link to="/cart">Review your cart</Link></p>;
  }
  if (loadingDetails) return <p role="status">Loading saved checkout details…</p>;

  return (
    <div className="checkout-steps">
      <header className="checkout-heading">
        <div><Link to="/cart" className="checkout-back-link">Back to cart</Link><h1>Checkout</h1></div>
        <div className="checkout-shop"><strong>Apna Baithak</strong><span>Eldeco City, Lucknow</span></div>
      </header>
      {!acceptingOrders && <p className="pay-off-note" role="status">{closedForHours ? "We're closed. Order daily from 7:30 AM to 10 PM IST. Your cart is saved." : "The kitchen has paused new orders. Your cart is saved. Try again shortly."}</p>}
      <div className="checkout-layout">
        <div className="checkout-main">
          <div className="mode-toggle" role="group" aria-label="Order type">
            {["delivery", "takeaway"].map((m) => (
              <button
                key={m}
                type="button"
                className={mode === m ? "active" : ""}
                aria-pressed={mode === m}
                disabled={savingDetails || placing}
                onClick={() => {
                  setMode(m);
                  if (m === "takeaway") setStep("details");
                  else setStep("pin");
                }}
              >
                {m === "delivery" ? "Delivery" : "Takeaway"}
              </button>
            ))}
          </div>

          <ol className="stepper" aria-label="Checkout progress">
            {(mode === "delivery" ? [["pin", "Location"], ["details", "Contact"], ["payment", "Payment"]] : [["details", "Contact"], ["payment", "Payment"]]).map(([key, label], i, steps) => {
              const idx = steps.findIndex(([value]) => value === step);
              return (
                <li key={key} className={`step ${i < idx ? "done" : ""} ${i === idx ? "now" : ""}`} aria-current={i === idx ? "step" : undefined}>
                  <span>{i + 1}</span> {label}
                </li>
              );
            })}
          </ol>

          {mode === "delivery" && ["outside", "unreachable", "error"].includes(area) && <div className="pay-off-note" role="alert">
            {area === "outside" ? "Delivery stops 5 km by road from Eldeco City main gate. Move the pin or choose takeaway." : area === "unreachable" ? "No road route found. Move your pin closer to a road or choose takeaway." : "Cannot check the road route. Retry or choose takeaway."}
            {area === "error" && <button className="back-btn" onClick={quote.retry}>Try again</button>}
            {(step !== "pin" || !editingPin) && <button className="back-btn" onClick={() => { setStep("pin"); setEditingPin(true); }}>Change pin</button>}
          </div>}
          {step === "pin" && mode === "delivery" && (
            confirmedAddress && pin && !editingPin ? (
              <div className="step-card loc-confirm-card">
                <h2>Confirm delivery details</h2>
                <p><b>{data.fullName}</b> · {data.phone}</p>
                <p>{[data.flat, data.street, data.city, data.zipcode].filter(Boolean).join(", ")}</p>
                <p className="muted">Delivery pin saved with this address</p>
                <div className="checkout-edit-actions">
                  <button type="button" className="back-btn" disabled={savingDetails} onClick={() => { setConfirmedAddress(null); setStep("details"); }}>Edit details or add notes</button>
                  <button type="button" className="back-btn" disabled={savingDetails} onClick={() => setEditingPin(true)}>Edit pin</button>
                </div>
                <button type="button" className="place-order-submit" onClick={() => saveDetails()} disabled={savingDetails || !ready}>{savingDetails ? "Saving…" : "Confirm and continue"}</button>
              </div>
            ) : pin && !editingPin ? (
              <div className="step-card loc-confirm-card">
                <h2>Confirm delivery location</h2>
                <p className="muted">We will deliver to this pinned spot.</p>
                <div className="loc-confirm-pin">

                  <div className="loc-confirm-coords">
                    <b>{pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}</b>
                    <small>Exact GPS pin — rider will navigate here</small>
                  </div>
                </div>
                <button className="place-order-submit" disabled={!ready} onClick={savePin}>
                  Confirm & continue →
                </button>
                <button className="back-btn" onClick={() => setEditingPin(true)}>
                  Edit location
                </button>
              </div>
            ) : (
              <div className="step-card">
                <h2>Set your delivery pin</h2>
                <p className="muted">The rider will come straight to this pin. Tap the map or use GPS.</p>
                <LocationPicker
                  value={pin ? [pin.lat, pin.lng] : null}
                  onChange={(next) => { setPin(next); setCartPin(next); setConfirmedAddress(null); }}
                />
                <button className="place-order-submit" disabled={!pin || !ready} onClick={savePin}>
                  Save pin & continue →
                </button>
              </div>
            )
          )}

          {(step === "details" || (step === "pin" && mode === "takeaway")) && (
            <div className="step-card popup-look">
              <h2>Contact details</h2>
              {saved.length > 0 && mode === "delivery" && (
                <div className="saved-chips">
                  {saved.map((a) => (
                    <button key={a._id} type="button" onClick={() => pickSaved(a)}>
                      {a.label || a.street?.slice(0, 22) || "Address"}
                    </button>
                  ))}
                </div>
              )}
              <form onSubmit={saveDetails}>
                <label className="express-toggle"><input type="checkbox" checked={recipient} onChange={e=>{
                  if(e.target.checked){setMine(data);setData({...data,fullName:"",phone:"",altPhone:"",email:""});}
                  else if(mine)setData(mine);
                  setRecipient(e.target.checked);setConfirmedAddress(null);
                }}/> Ordering for someone else</label>
                {recipient && <small>Their details will only be used for this order.</small>}
                {!recipient && mode==="delivery" && <label>Save a copy to my addresses<select value={label} onChange={e=>setLabel(e.target.value)}>
                  <option value="">Remember last checkout only</option><option>Home</option><option>Office</option><option>Other</option>
                </select></label>}
                <label>Full name<input name="fullName" autoComplete="name" value={data.fullName} onChange={onChangeHandler} required /></label>
                <div className="multi-field">
                  <label>10-digit mobile<input name="phone" type="tel" autoComplete="tel" value={data.phone} onChange={onChangeHandler} required /></label>
                  <label>Alt number (optional)<input type="tel" name="altPhone" value={data.altPhone} onChange={onChangeHandler} /></label>
                </div>
                {mode === "delivery" && (
                  <>
                    <label>Flat or building (optional)<input name="flat" value={data.flat} onChange={onChangeHandler} /></label>
                    <label>Street and locality<input name="street" value={data.street} onChange={onChangeHandler} required /></label>
                    <div className="multi-field">
                      <label>City<input name="city" value={data.city} onChange={onChangeHandler} required /></label>
                      <label>Pincode<input autoComplete="postal-code" inputMode="numeric" maxLength={6} name="zipcode" value={data.zipcode} onChange={onChangeHandler} required /></label>
                    </div>
                    <label>Landmark (optional)<input name="landmark" value={data.landmark} onChange={onChangeHandler} /></label>
                  </>
                )}
                <label>Cooking instructions (optional)<input name="notes" value={data.notes} onChange={onChangeHandler} /></label>
                <div className="step-btns">
                  {mode === "delivery" && (
                    <button type="button" className="back-btn" onClick={() => setStep("pin")}>← Pin</button>
                  )}
                  <button type="submit" className="place-order-submit" disabled={savingDetails || !ready}>{savingDetails ? "Saving…" : "Save & confirm details"}</button>
                </div>
              </form>
            </div>
          )}

          {step === "payment" && (
            <form onSubmit={placeOrder} className="place-order" id="checkout-order-form">
              <div className="place-order-left">
                <section className="checkout-contact-review" aria-label="Order contact">
                  <div>
                    <h2>{mode === "delivery" ? "Deliver to" : "Takeaway contact"}</h2>
                    <p><b>{data.fullName}</b> · {cleanMobile(data.phone || phone)}</p>
                    {mode === "delivery" && <p>{[data.flat, data.street, data.city, data.zipcode].filter(Boolean).join(", ")}</p>}
                  </div>
                  <button type="button" className="back-btn" disabled={placing} onClick={() => setStep("details")}>Edit</button>
                </section>
                <section className="delivery-plan">
                  <label>{mode==="delivery"?"Delivery":"Pickup"} time · IST
                  <select value={slot} onChange={e=>setSlot(e.target.value)}>
                    <option value="">As soon as possible</option>
                    {times.map(([value,text])=><option key={value} value={value}>{text}</option>)}
                  </select></label>
                  {slot && <small>Requested time, subject to kitchen confirmation.</small>}
                  {mode==="delivery" && <>
                    <label>Delivery instructions<input placeholder="Gate, floor or landmark" value={drop} maxLength={200} onChange={e=>setDrop(e.target.value)}/></label>
                    {!leave && <label className="express-toggle"><input type="checkbox" checked={secureDrop} onChange={e=>setSecureDrop(e.target.checked)}/>Require delivery code from tracking at handoff</label>}
                    <label className="express-toggle"><input type="checkbox" checked={leave && (!grand || payment==="online")} disabled={!!grand && payment!=="online"} onChange={e=>setLeave(e.target.checked)}/> Leave at door · prepaid only</label>
                  </>}
                </section>
                {data.notes && <p className="checkout-note">Kitchen note · {data.notes}</p>}
                {!grand ? <h2>Nothing to pay</h2> : <>
                <h2>Payment method</h2>
                <div className="pay-methods">
                  <label className={payment === "online" ? "active" : ""}>
                    <input
                      type="radio"
                      name="payment"
                      checked={payment === "online"}
                      disabled={!onlineOn || placing}
                      onChange={() => setPayment("online")}
                    />
                    <span><b>Online Payment</b><small>UPI, card, netbanking — pay now</small></span>
                  </label>
                  <label className={payment === "cod" ? "active" : ""}>
                    <input type="radio" name="payment" checked={payment === "cod"} disabled={placing} onChange={() => setPayment("cod")} />
                    <span><b>{mode === "takeaway" ? "Cash at pickup" : "Cash on delivery"}</b><small>{mode === "takeaway" ? "Pay at the restaurant" : "Pay when your order arrives"}</small></span>
                  </label>
                </div>
                {!onlineOn && (
                  <p className="pay-off-note">
                    Online payment is temporarily unavailable. Please pay in cash.
                  </p>
                )}
                </>}
              </div>
            </form>
          )}
        </div>
          <aside className="place-order-right" aria-label="Order bill">
            <div className="cart-total">
              <h2>Order summary</h2>
              <Registration/>
              {(discount>0 || (!rewards.invalid && rewards.gifts.length>0) || (ready && delivery===0 && quote.target>0)) && <div className="benefit-recap">You save ₹{Number((discount + (rewards.invalid ? 0 : rewards.gifts.reduce((sum,g)=>sum+g.price*g.qty,0)) + (ready && !delivery && quote.target>0?39:0)).toFixed(2))} on this order{rewards.credit>0 && !rewards.invalid ? " · ₹"+rewards.credit+" pending wallet credit":""}</div>}
              <CouponPanel rewards={rewards} disabled={placing}/>
              <DeliveryRewards quote={quote} disabled={placing} />
              {contents.length > 0 && <details className="checkout-items" open={step === "payment" ? true : undefined}>
                <summary>{servings} {servings === 1 ? "item" : "items"} in this order</summary>
                <ul>{contents.map((item) => (
                  <li key={`${item.foodId}__${item.size}__${!!item.isGift}`}>
                    <span>{item.qty} × {item.name}{item.size === "Regular" ? "" : ` (${item.size})`}</span>
                    <b>₹{item.amount}</b>
                  </li>
                ))}</ul>
              </details>}
              <div>
                <div className="cart-total-details">
                  <p>Subtotal</p>
                  <p>₹{subtotal}</p>
                </div>
                <hr />
                {rewards.used > 0 && <div className="cart-total-details"><p>Wallet</p><p>− ₹{rewards.used}</p></div>}
                {discount > 0 && (
                  <>
                    <div className="cart-total-details">
                      <p>Coupon ({coupon.code})</p>
                      <p>− ₹{discount}</p>
                    </div>
                    <hr />
                  </>
                )}
                <div className="cart-total-details">
                  <p>{mode === "takeaway" ? "Pickup" : "Delivery fee"}</p>
                  <p>{!ready ? (["outside","unreachable"].includes(area) ? "Unavailable" : "Check pin") : delivery === 0 ? "Free" : `₹${delivery}`}</p>
                </div>
                <hr />
                <div className="cart-total-details">
                  <b>{ready ? "To pay" : "Food total"}</b>
                  <b>₹{grand}</b>
                </div>
              </div>
            </div>
            {step === "payment" && (
              <div className="checkout-pay-actions">
                <button className="place-order-submit" type="submit" form="checkout-order-form" disabled={rewards.invalid || walletChecking || !ready || placing || orderingOffline || !acceptingOrders || subtotal <= 0}>
                  {!ready ? "Check delivery location" : orderingOffline ? "Reconnect to order" : !acceptingOrders ? (closedForHours ? "Opens at 7:30 AM" : "Orders paused") : placing ? "Processing…" : !grand ? "Place order · ₹0" : payment === "online" ? `Pay ₹${grand}` : `Place order · ₹${grand}`}
                </button>
                {grand > 0 && payment === "online" && <p className="secure-note">Secure online payment by Razorpay</p>}
              </div>
            )}
          </aside>
      </div>
    </div>
  );
};

export default PlaceOrder;
