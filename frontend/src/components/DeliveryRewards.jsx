import { useContext, useRef } from "react";
import PropTypes from "prop-types";
import { StoreContext } from "../Context/StoreContext";
import Icon from "./Icon";
import "./DeliveryRewards.css";

function Meter({ subtotal, target, label }) {
  return <div className="reward-meter">
    <div><span>{label}</span><b>₹{target}</b></div>
    <progress aria-label={label} value={Math.min(subtotal,target)} max={target} />
  </div>;
}
Meter.propTypes = { subtotal: PropTypes.number, target: PropTypes.number, label: PropTypes.string };

export default function DeliveryRewards({ quote, disabled }) {
  const { area, subtotal, target, limit, gift, options, retry } = quote;
  const { setGiftChoice, imgUrl } = useContext(StoreContext);
  const dialog = useRef(null);
  if (area === "pickup") return null;
  if (area === "checking") return <small role="status">Checking delivery…</small>;
  if (area === "error") return <div className="delivery-rewards" role="alert">Couldn’t check delivery.
    <button type="button" onClick={retry}>Try again</button></div>;
  if (area === "outside") return <div className="delivery-rewards" role="alert">
    <b>Outside the delivery area</b><p>We deliver up to 5 km from Eldeco City main gate. Change your pin or choose takeaway at checkout.</p>
  </div>;
  if (area === "missing") return <section className="delivery-rewards">
    <strong>Free delivery by location</strong>
    <Meter subtotal={subtotal} target={100} label="Inside Eldeco City" />
    <Meter subtotal={subtotal} target={199} label="Outside · within 5 km" />
    <small>Set a pin to check your rewards.</small>
  </section>;

  const free = subtotal >= target;
  const next = !free ? target : subtotal < 500 ? 500 : 1000;
  const goal = !free ? "free delivery" : next === 500 ? "a free item under ₹70" : "a free item under ₹120";
  return <section className="delivery-rewards" aria-label="Cart rewards">
    <div className="reward-heading"><Icon name={free ? "check" : "pin"} size={17} />
      {free ? "Free delivery unlocked" : "Free delivery"}
    </div>
    {area !== "legacy" && <small>{area === "eldeco" ? "Inside Eldeco City" : "Outside Eldeco City · within 5 km"} · ₹{target}+</small>}
    {limit > 0 && <div className="reward-choice">
      <b>Choose one free item under ₹{limit}</b>
      {gift && <p>{gift.name} · {gift.size} <s>₹{gift.price}</s> <b>₹0</b></p>}
      {options.length ? <div>
        <button type="button" disabled={disabled} onClick={() => dialog.current.showModal()}>{gift ? "Change gift" : "Choose gift"}</button>
        {gift && <button type="button" disabled={disabled} onClick={() => setGiftChoice(null)}>Remove</button>}
      </div> : <small>No eligible items in stock right now.</small>}
      <dialog ref={dialog} className="gift-dialog" aria-label="Choose your free item">
        <header><b>One free item under ₹{limit}</b><button type="button" aria-label="Close gifts" onClick={() => dialog.current.close()}>×</button></header>
        {options.map(item => <button type="button" key={item.foodId + item.size} onClick={() => {
          setGiftChoice({ foodId: item.foodId, size: item.size });
          dialog.current.close();
        }}>
          {item.image && <img loading="lazy" src={imgUrl(item.image)} alt="" />}
          <span>{item.name}<small>{item.size} · <s>₹{item.price}</s></small></span><b>Free</b>
        </button>)}
      </dialog>
    </div>}
    {(!free || area !== "legacy") && <div aria-live="polite">
      <Meter subtotal={subtotal} target={next} label={subtotal >= next ? "All rewards unlocked" : `Add ₹${next-subtotal} for ${goal}`} />
    </div>}
  </section>;
}
DeliveryRewards.propTypes = { quote: PropTypes.object.isRequired, disabled: PropTypes.bool };
