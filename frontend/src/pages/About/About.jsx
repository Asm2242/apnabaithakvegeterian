import { Link } from "react-router-dom";
import { RESTAURANT_MAP_URL } from "../../lib/restaurantLocation";
import "./About.css";

const About = () => (
  <div className="about-page">
    <section className="about-story">
      <div>
        <span className="about-kicker">Pure veg · Eldeco City, Lucknow</span>
        <h1>About Apna Baithak</h1>
        <p>
          Your neighbourhood spot for pure-veg snacks, momos and thalis in Eldeco City.
          Drop in for a kulhad of chai and a hot samosa, enjoy a filling meal,
          or share your favourite bites with friends.
        </p>
        <div className="about-actions">
          <Link to="/menu">Explore the menu</Link>
          <Link to="/contact">Plan a visit →</Link>
        </div>
      </div>
      <figure>
        <img src="/apna-baithak-storefront.webp?v=2" alt="Apna Baithak Vegetarian Restaurant storefront in Eldeco City, Lucknow." width="1672" height="941" />
        <figcaption>
          <span>Daily · 7:30 AM – 11:00 PM</span>
          <a href={RESTAURANT_MAP_URL} target="_blank" rel="noreferrer">Google Maps ↗</a>
        </figcaption>
      </figure>
    </section>

    <section id="owner" className="owner-card" aria-labelledby="owner-name">
      <img src="/abhay-singh.webp" alt="Abhay Singh, owner of Apna Baithak" width="640" height="640" loading="lazy" />
      <div>
        <span className="about-kicker">Restaurant owner</span>
        <h2 id="owner-name">Abhay Singh</h2>
        <p>Have a favourite dish or a suggestion for the kitchen?</p>
        <Link to="/feedback">Share your feedback →</Link>
      </div>
    </section>

    <p className="about-credit">Website by <Link to="/developer">ASM Technologies ↗</Link></p>
  </div>
);

export default About;
