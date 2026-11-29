import { Link } from "react-router-dom";
import thali from "../../assets/vegetarian-thali.webp";
import "./Header.css";

const Header = () => (
  <header className="header">
    <div className="header-contents">
      <span className="hero-badge">Pure vegetarian kitchen · Lucknow</span>
      <h1 lang="hi">
        गरमागरम खाना,
        <span className="hero-line">घर जैसा स्वाद!</span>
      </h1>
      <p>From hearty thalis to street-style momos, order your vegetarian favourites from our kitchen in Eldeco City.</p>
      <div className="hero-btns">
        <Link className="hero-primary" to="/menu">Explore the menu</Link>
        <a className="hero-secondary" href="tel:+919454999442">Call to order</a>
      </div>
    </div>
    <div className="hero-photo">
      <img src={thali} alt="Vegetarian thali with paneer, dal, rice, and naan" fetchPriority="high" />
    </div>
  </header>
);

export default Header;
