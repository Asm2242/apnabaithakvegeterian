import PropTypes from "prop-types";
import Icon from "./Icon";
import "./DeliveryRewards.css";

function Meter({ subtotal, target, label }) {
  return <div className="reward-meter">
    <div><span>{label}</span><b>₹{target}</b></div>
    <progress aria-label={label} value={Math.min(subtotal,target)} max={target} />
  </div>;
}
Meter.propTypes = { subtotal: PropTypes.number, target: PropTypes.number, label: PropTypes.string };

export default function DeliveryRewards({ quote }) {
  const { area, subtotal, target, retry } = quote;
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
  return <section className="delivery-rewards" aria-label="Cart rewards">
    <div className="reward-heading"><Icon name={free ? "check" : "pin"} size={17} />
      {free ? "Free delivery unlocked" : "Free delivery"}
    </div>
    {area !== "legacy" && <small>{area === "eldeco" ? "Inside Eldeco City" : "Outside Eldeco City · within 5 km"} · ₹{target}+</small>}
    {!free && <Meter subtotal={subtotal} target={target} label={`Add ₹${target-subtotal} for free delivery`} />}
  </section>;
}
DeliveryRewards.propTypes = { quote: PropTypes.object.isRequired };
