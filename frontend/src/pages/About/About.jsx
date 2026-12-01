import { Link } from "react-router-dom";
import { RESTAURANT_MAP_URL } from "../../lib/restaurantLocation";
import "./About.css";

const VALUES = [
  { icon: "🌱", title: "100% Pure Veg", text: "No eggs, no meat — only honest vegetarian cooking, every single day." },
  { icon: "🔥", title: "Fresh & Hot", text: "Cooked to order and packed hot, so it tastes like home when it reaches you." },
  { icon: "🍲", title: "Home-style Taste", text: "Recipes inspired by Lucknow kitchens — simple, comforting and full of flavour." },
  { icon: "🤝", title: "Community First", text: "Made for the Eldeco City neighbourhood, with care for every customer." },
];

const STATS = [
  ["81+", "Dishes"],
  ["14", "Categories"],
  ["4.6★", "Customer rating"],
  ["7:30–10", "Open daily"],
];

const About = () => (
  <div className="about-page">
    <section className="about-hero">
      <div className="about-hero-bg" />
      <div className="about-hero-content">
        <span className="about-pill">🍽️ Pure Veg • Eldeco City, Lucknow</span>
        <h1>About <span>Apna Baithak</span></h1>
        <p>
          A small vegetarian kitchen with a big heart — serving fresh, hot and
          home-style food to our neighbours in Eldeco City.
        </p>
        <div className="about-hero-actions">
          <Link to="/menu" className="about-primary">Explore the menu →</Link>
          <Link to="/contact" className="about-secondary">Contact us</Link>
        </div>
      </div>
    </section>

    <section className="about-section-card story-section">
      <figure className="story-image">
        <img src="/apna-baithak-storefront.webp" alt="Apna Baithak restaurant entrance in Eldeco City, Lucknow" width="1672" height="941" loading="lazy" />
        <figcaption><a href={RESTAURANT_MAP_URL} target="_blank" rel="noreferrer">View on Google Maps</a></figcaption>
      </figure>
      <div className="story-text">
        <span className="about-kicker">OUR STORY</span>
        <h2>Food that feels like home</h2>
        <p>
          Nestled in the heart of <b>Eldeco City, Lucknow</b>, Apna Baithak began
          with a simple idea — great vegetarian food should be fresh, affordable
          and served with warmth. From our first cup of chai to our thalis,
          momos and pizzas, everything is cooked with care.
        </p>
        <p>
          We believe in honest ingredients, generous portions and the kind of
          taste that brings a family together. Whether it is a quick breakfast
          or a full dinner, we are happy to be part of your day.
        </p>
      </div>
    </section>

    <section className="about-section-card">
      <span className="about-kicker">WHAT WE BELIEVE</span>
      <h2>Our values</h2>
      <div className="values-grid">
        {VALUES.map((v) => (
          <div className="value-card" key={v.title}>
            <span>{v.icon}</span>
            <h3>{v.title}</h3>
            <p>{v.text}</p>
          </div>
        ))}
      </div>
    </section>

    <section className="about-section-card">
      <div className="about-stats-row">
        {STATS.map(([n, label]) => (
          <div className="about-stat" key={label}>
            <b>{n}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </section>

    <section id="owner" className="about-section-card owner-card" aria-labelledby="owner-name">
      <img className="owner-portrait" src="/abhay-singh.webp" alt="Abhay Singh, owner of Apna Baithak" width="640" height="640" loading="lazy" />
      <div>
        <span className="about-kicker">Restaurant owner</span>
        <h2 id="owner-name">Abhay Singh</h2>
        <p>Apna Baithak Vegetarian Restaurant · Eldeco City, Lucknow</p>
        <Link className="about-primary" to="/contact">Contact the restaurant</Link>
      </div>
    </section>

    <section className="about-section-card creator-section">
      <div className="creator-badge">👨‍💻</div>
      <div>
        <span className="about-kicker">THE CREATOR</span>
        <h2>Built by ASM</h2>
        <p>
          This website was designed and developed with care by <b>ASM</b> —
          bringing good food and good technology together for Apna Baithak.
        </p>
        <Link className="about-primary" to="/developer">Get a website by ASM</Link>
      </div>
    </section>

    <section className="about-cta">
      <h2>Hungry already?</h2>
      <p>Your next favourite dish is just a tap away.</p>
      <Link to="/menu" className="about-primary">Browse the menu →</Link>
    </section>
  </div>
);

export default About;
