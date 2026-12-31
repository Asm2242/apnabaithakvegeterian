import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { menuPromos } from "./menuPromos";
import "./PromoCarousel.css";

export default function PromoCarousel({ foods, activeOrder, canReorder, coupons }) {
  const slides = menuPromos(foods, activeOrder, canReorder, coupons);
  const rail = useRef(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [touching, setTouching] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const count = slides.length;
  const active = Math.min(index, Math.max(0, count - 1));
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (count < 2 || paused || hovered || focused || touching || reduceMotion) return;
    const id = window.setInterval(() => {
      if (document.hidden || !rail.current) return;
      const node = rail.current;
      node.scrollTo({ left: ((active + 1) % count) * node.clientWidth, behavior: "smooth" });
    }, 5000);
    return () => window.clearInterval(id);
  }, [active, count, focused, hovered, paused, reduceMotion, touching]);

  if (!count) return null;
  const move = (next) => rail.current?.scrollTo({
    left: ((next + count) % count) * rail.current.clientWidth,
    behavior: reduceMotion ? "instant" : "smooth",
  });
  return <section className="menu-promo" aria-label="Apna Baithak highlights"
    onPointerEnter={e => { if (e.pointerType === "mouse") setHovered(true); }} onPointerLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <div className="menu-promo-rail" ref={rail}
      onTouchStart={() => setTouching(true)}
      onTouchEnd={event => { if (!event.touches.length) setTouching(false); }}
      onTouchCancel={() => setTouching(false)}
      onScroll={(event) => {
        const { scrollLeft, clientWidth } = event.currentTarget;
        if (clientWidth) setIndex(Math.min(count - 1, Math.max(0, Math.round(scrollLeft / clientWidth))));
      }}>
      {slides.map((slide, i) => <Link key={slide.id} className={`menu-promo-card menu-promo-${slide.id}`}
        to={slide.to} target={slide.external ? "_blank" : undefined} rel={slide.external ? "noreferrer" : undefined} tabIndex={i === active ? 0 : -1} aria-hidden={i === active ? undefined : true}>
        <div className="menu-promo-copy">
          <span className="menu-promo-kicker">{slide.kicker || slide.label}</span>
          <h2>{slide.name}<em>{slide.accent}</em></h2>
          <p>{slide.text}</p>
          <span className="menu-promo-cta">{slide.cta} <span aria-hidden="true">→</span></span>
        </div>
        <div className="menu-promo-art">
          <img src={slide.art || `/campaign/${slide.id}.webp`} alt="" width="621" height="621" loading={i ? "lazy" : "eager"} decoding="async" />
        </div>
      </Link>)}
    </div>
    {count > 1 && <div className="menu-promo-controls">
      <button type="button" onClick={() => move(active - 1)} aria-label="Previous banner">‹</button>
      {slides.map((slide, i) => <button type="button" key={slide.id} className="menu-promo-dot"
        aria-label={`Show ${slide.label} banner`} aria-current={i === active ? "true" : undefined}
        onClick={() => move(i)}><span /></button>)}
      <button type="button" onClick={() => move(active + 1)} aria-label="Next banner">›</button>
      {!reduceMotion && <button type="button" className="menu-promo-play" onClick={() => setPaused(!paused)}
        aria-label={paused ? "Play rotating banners" : "Pause rotating banners"}>{paused ? "▶" : "Ⅱ"}</button>}
    </div>}
  </section>;
}

PromoCarousel.propTypes = {
  foods: PropTypes.arrayOf(PropTypes.shape({
    name: PropTypes.string,
    image: PropTypes.string,
    _id: PropTypes.string,
    category: PropTypes.string,
    available: PropTypes.bool,
  })).isRequired,
  canReorder: PropTypes.bool,
  coupons: PropTypes.arrayOf(PropTypes.shape({code:PropTypes.string, minOrder:PropTypes.number})).isRequired,
  activeOrder: PropTypes.shape({ _id: PropTypes.string }),
};
