import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./HomePromos.css";

const slides = [
  {
    key: "dairy", label: "Dairy delivery", eyebrow: "HOME DELIVERY · ELDECO CITY",
    title: "Amul Dairy at Your Door",
    copy: "Amul Taaza, Amul Gold, Masti Dahi and Lassi. Call to check availability and delivery to your address.",
    action: "Explore dairy products", to: "/dairy",
    art: ["🥛", "Amul dairy", "Milk · Dahi · Lassi"],
  },
  {
    key: "menu", label: "Restaurant menu", eyebrow: "APNA BAITHAK · PURE VEG",
    title: "Ghar Jaisa Swaad",
    copy: "From a hot thali to your favourite street-food snacks, see what’s on the menu.",
    action: "Explore the menu", to: "/menu",
    art: ["🍽️", "Pure veg", "Thalis · Snacks · More"],
  },
  {
    key: "combos", label: "Meal combos", eyebrow: "FIND YOUR FAVOURITE COMBO",
    title: "Make It a Combo",
    copy: "Browse Apna Baithak’s meal combos and pick what sounds good today.",
    action: "See the combos", to: "/menu?category=Combo",
    art: ["✨", "Meal combos", "Explore the menu"],
  },
  {
    key: "visit", label: "Visit our outlet", eyebrow: "ARCADE 1 · ELDECO CITY",
    title: "Come to Apna Baithak",
    copy: "Find our Lucknow outlet, get directions and look up our contact details.",
    action: "Visit and contact", to: "/contact",
    art: ["📍", "Visit us", "Arcade 1 · Lucknow"],
  },
];

const DELAY = 6500;
const slideIndex = (index) => (index + slides.length) % slides.length;

export default function HomePromos() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(() => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [announcement, setAnnouncement] = useState("");
  const touch = useRef(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => setReduced(query.matches);
    const onVisibility = () => setHidden(document.hidden);
    query.addEventListener("change", onMotion);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      query.removeEventListener("change", onMotion);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  useEffect(() => {
    if (paused || interacting || focused || reduced || hidden) return;
    const timer = window.setTimeout(() => setIndex(slideIndex(index + 1)), DELAY);
    return () => window.clearTimeout(timer);
  }, [index, paused, interacting, focused, reduced, hidden]);

  function navigate(newIndex) {
    const next = slideIndex(newIndex);
    setIndex(next);
    setAnnouncement(`Promotion ${next + 1} of ${slides.length}: ${slides[next].label}`);
  }

  function startTouch(event) {
    if (event.touches.length !== 1 || event.target.closest("a,button")) return;
    const point = event.touches[0];
    touch.current = { x: point.clientX, y: point.clientY };
    setInteracting(true);
  }

  function endTouch(event) {
    if (!touch.current) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - touch.current.x;
    const dy = point.clientY - touch.current.y;
    touch.current = null;
    setInteracting(false);
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      navigate(index + (dx < 0 ? 1 : -1));
    }
  }

  const slide = slides[index];
  return (
    <section
      className="ab-promos"
      aria-label="Apna Baithak promotions"
      aria-roledescription="carousel"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className="ab-promos__status" role="status">{announcement}</div>
      <div className="ab-promos__bar">
        <strong>Featured at Apna Baithak</strong>
        {reduced ? null : <button type="button" onClick={() => setPaused(!paused)}>
          {paused ? "Play rotation" : "Pause rotation"}
        </button>}
      </div>
      <div className="ab-promos__window" onTouchStart={startTouch} onTouchEnd={endTouch}
        onTouchCancel={() => { touch.current = null; setInteracting(false); }}>
        <article className={`ab-promos__card ab-promos__card--${slide.key}`} key={slide.key}
          role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}: ${slide.label}`}>
          <div className="ab-promos__copy">
            <span className="ab-promos__eyebrow">{slide.eyebrow}</span>
            <h2>{slide.title}</h2>
            <p>{slide.copy}</p>
            <Link to={slide.to}>{slide.action} <span aria-hidden="true">→</span></Link>
          </div>
          <div className="ab-promos__art" aria-hidden="true">
            <span className="ab-promos__icon">{slide.art[0]}</span>
            <strong>{slide.art[1]}</strong><small>{slide.art[2]}</small>
          </div>
        </article>
      </div>
      <div className="ab-promos__nav" aria-label="Promotion controls"
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          navigate(index + (event.key === "ArrowLeft" ? -1 : 1));
        }}>
        <button type="button" aria-label="Previous promotion" onClick={() => navigate(index - 1)}>‹</button>
        <div className="ab-promos__dots">
          {slides.map((item, i) => <button key={item.key} type="button" aria-label={`Show ${item.label}`}
            aria-current={i === index ? "true" : undefined} onClick={() => navigate(i)}><span /></button>)}
        </div>
        <button type="button" aria-label="Next promotion" onClick={() => navigate(index + 1)}>›</button>
      </div>
    </section>
  );
}
