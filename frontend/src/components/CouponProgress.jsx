import PropTypes from "prop-types";
import { benefit, budget, milestones, money } from "../lib/couponProgress";
import Icon from "./Icon";
import "./CouponProgress.css";

export default function CouponProgress({ offers, subtotal, apply, busy, selected, compact = false }) {
  const { next, unlocked } = milestones(offers, subtotal);
  const value=o=>o.type==="gift"?budget(o,subtotal):Math.min(subtotal,o.maxDiscount||Infinity,o.type==="percent"?Math.round(subtotal*o.value/100):o.value);
  unlocked.sort((a,b)=>value(b)-value(a));
  const main = [next[0], unlocked[0]].filter(Boolean);
  if (!main.length) return null;
  const more = [...unlocked.slice(1), ...next.slice(1)];
  function card(offer) {
    const target = offer.minOrder || 0;
    const ready = subtotal >= target;
    const left = ready ? "Unlocked" : "Add " + money(target - subtotal) + " more";
    const reward = benefit(offer, subtotal);
    return <div key={offer.code + target} className="coupon-meter" data-ready={ready}>
      <div className="coupon-meter-title"><Icon name={ready ? "check" : "ticket"} size={17}/>
        <strong>{left}{ready && unlocked.length>1 && unlocked[0]===offer && " · Highest listed value"}</strong>
        {!compact && target > 0 && <small>{money(Math.min(subtotal,target))} / ₹{target}</small>}
      </div>
      <div className="coupon-meter-benefit">{reward}{offer.firstOrderOnly && " · First order"}</div>
      {offer.expiresAt && <small>Expires {new Date(offer.expiresAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small>}
      <progress aria-label={offer.code + " coupon progress"} value={ready ? 1 : subtotal / target} max="1" />
      {!compact && <div className="coupon-meter-action">
        <b>{offer.code}</b>
        {(ready || offer.type === "gift") && <button type="button" disabled={busy} onClick={() => apply(offer)}>
          {!ready ? "View items" : offer.type !== "gift" ? "Apply" : selected === offer.code ? "Edit gifts" : "Choose gifts"}
        </button>}
      </div>}
    </div>;
  }
  if (compact) return <div className="coupon-compact" aria-live="polite">{card(main[0])}</div>;
  return <section className="coupon-milestones" aria-label="Coupon offers">
    <div aria-live="polite">{main.map(card)}</div>
    {more.length > 0 && <details><summary>More offers ({more.length})</summary>{more.map(card)}</details>}
  </section>;
}
CouponProgress.propTypes = {
  offers: PropTypes.array.isRequired, subtotal: PropTypes.number.isRequired,
  selected: PropTypes.string, apply: PropTypes.func, busy: PropTypes.bool, compact: PropTypes.bool,
};
