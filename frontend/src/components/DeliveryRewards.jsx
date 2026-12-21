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

function RoadRules() {
  return <details className="road-rules">
    <summary>Free delivery by area</summary>
    <dl>
      <div><dt>Inside Eldeco City</dt><dd>₹100+</dd></div>
      <div><dt>Outside · up to 1 km</dt><dd>₹200+</dd></div>
      <div><dt>Over 1 to 2 km</dt><dd>₹300+</dd></div>
      <div><dt>Over 2 to 3 km</dt><dd>₹400+</dd></div>
      <div><dt>Over 3 to 5 km</dt><dd>₹500+</dd></div>
    </dl>
    <small>₹39 below your minimum. Delivery up to 5 km by road from Eldeco City main gate.</small>
  </details>;
}

export default function DeliveryRewards({ quote }) {
  const { area, subtotal, target, retry, metres, distanceBasis } = quote;
  const road = distanceBasis === "road" && Number.isFinite(metres)
    ? (metres < 1000 ? metres + " m" : Number((metres / 1000).toFixed(3)) + " km") + " by road" : "";
  if (area === "pickup") return null;
  if (area === "checking") return <small role="status">Checking road route…</small>;
  if (area === "error") return <div className="delivery-rewards" role="alert">Couldn’t check the road route. Retry or choose takeaway.
    <button type="button" onClick={retry}>Try again</button></div>;
  if (area === "unreachable") return <div className="delivery-rewards" role="alert">
    No road route found. Move your pin closer to a road or choose takeaway at checkout.
  </div>;
  if (area === "outside") return <div className="delivery-rewards" role="alert">
    <b>Outside the delivery area{road && " · " + road}</b><p>We deliver up to 5 km by road from Eldeco City main gate. Change your pin or choose takeaway at checkout.</p>
  </div>;
  if (area === "missing") return <section className="delivery-rewards">
    <strong>Set your pin to check delivery</strong>
    <RoadRules />
  </section>;

  const free = subtotal >= target;
  return <section className="delivery-rewards" aria-label="Cart rewards">
    <div className="reward-heading"><Icon name={free ? "check" : "pin"} size={17} />
      {free ? "Free delivery unlocked" : "Free delivery"}
    </div>
    {area !== "legacy" && <small>{area === "eldeco" ? "Inside Eldeco City" : "Outside Eldeco City"}{road && " · " + road} · ₹{target}+</small>}
    {!free && <Meter subtotal={subtotal} target={target} label={`Add ₹${target-subtotal} for free delivery`} />}
    {road && <RoadRules />}
  </section>;
}
DeliveryRewards.propTypes = { quote: PropTypes.object.isRequired };
