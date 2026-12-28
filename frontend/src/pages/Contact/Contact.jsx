import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { RESTAURANT_DIRECTIONS_URL, RESTAURANT_MAP_URL } from "../../lib/restaurantLocation";
import { social } from "../../lib/searchPages";
import "./Contact.css";

const RestaurantMap = lazy(() => import("./RestaurantMap"));

const Contact = () => (
  <section className="contact-page">
    <div className="contact-copy">
      <span className="contact-label">Eldeco City · Lucknow</span>
      <h1>Visit Apna Baithak</h1>
      <address>Shop No. LGF 11, Arcade 1, Eldeco City, IIM Road, Lucknow – 226013</address>
      <div className="contact-hours">
        <h2>Open every day</h2>
        <p>7:30 AM – 11:00 PM</p>
      </div>
      <div className="contact-phones">
        <h2>Call the restaurant</h2>
        <a href="tel:+919454999442">+91 94549 99442</a>
        <a href="tel:+918299751213">+91 82997 51213</a>
      </div>
      <div className="contact-actions">
        <a href={RESTAURANT_DIRECTIONS_URL} target="_blank" rel="noreferrer">Get directions ↗</a>
        <Link to="/inbox">Message us</Link>
      </div>
      <nav className="contact-phones" aria-labelledby="contact-social-heading">
        <h2 id="contact-social-heading">Follow Apna Baithak</h2>
        {Object.entries(social).map(([name,href]) =>
          <a key={name} href={href} target="_blank" rel="me noopener noreferrer">Apna Baithak on {name} ↗</a>)}
      </nav>
      <p className="contact-owner">Owner · <Link to="/about">Abhay Singh</Link></p>
    </div>
    <div className="contact-map-frame">
      <Suspense fallback={<div className="contact-map" role="status">Loading map…</div>}>
        <RestaurantMap />
      </Suspense>
      <a href={RESTAURANT_MAP_URL} target="_blank" rel="noreferrer">View on Google Maps ↗</a>
    </div>
  </section>
);

export default Contact;
