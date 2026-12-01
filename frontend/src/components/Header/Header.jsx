import { Link } from "react-router-dom";
import "./Header.css";

const Header = () => (
  <header className="header">
    <div className="hero-photo">
      <img
        src="/apna-baithak-storefront.webp"
        alt="Apna Baithak Vegetarian Restaurant storefront in Eldeco City, Lucknow."
        width="1672"
        height="941"
        fetchPriority="high"
      />
    </div>
    <div className="header-contents">
      <span className="hero-badge">Pure vegetarian kitchen · Lucknow</span>
      <h1>Apna Baithak <span className="hero-line">Vegetarian Restaurant</span></h1>
      <p>From hearty thalis to street-style momos, order your vegetarian favourites from our kitchen in Eldeco City.</p>
      <div className="hero-btns">
        <Link className="hero-primary" to="/menu">Explore the menu</Link>
        <a className="hero-secondary" href="tel:+919454999442">Call to order</a>
      </div>
    </div>
  </header>
);

export default Header;
