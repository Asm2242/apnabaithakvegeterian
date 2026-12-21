import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { menuPromos } from "./menuPromos";
import "./PromoCarousel.css";

export default function PromoCarousel({ foods, imageUrl }) {
  const slides = menuPromos(foods);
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
  return <section className="menu-promo" aria-label="Featured menu categories"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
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
      {slides.map((slide, i) => <Link key={slide.id} className={`menu-promo-card menu-promo-${slide.tone}`}
        to={slide.to} tabIndex={i === active ? 0 : -1} aria-hidden={i === active ? undefined : true}>
        <div className="menu-promo-copy">
          <span className="menu-promo-kicker">{slide.label}</span>
          <h2>{slide.name}</h2>
          <span className="menu-promo-cta">{slide.cta} <span aria-hidden="true">→</span></span>
        </div>
        <div className={`menu-promo-art${slide.images.length === 2 ? " menu-promo-art-pair" : ""}`}>
          {slide.images.map(image => <img key={image} src={imageUrl(image).replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)v/, "$1c_fill,w_460,h_460,q_auto,f_auto/v")} alt="" width="360" height="360" loading={i ? "lazy" : "eager"} decoding="async" /> )}
        </div>
      </Link>)}
    </div>
    {count > 1 && <div className="menu-promo-controls">
      <button type="button" onClick={() => move(active - 1)} aria-label="Previous banner">‹</button>
      {slides.map((slide, i) => <button type="button" key={slide.id} className="menu-promo-dot"
        aria-label={`Show ${slide.name} banner`} aria-current={i === active ? "true" : undefined}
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
  imageUrl: PropTypes.func.isRequired,
};
