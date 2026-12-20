import { Link } from "react-router-dom";
import thali from "../../assets/vegetarian-thali.webp";
import Icon from "../Icon";
import "./Header.css";

const Header = () => (
  <header className="baithak-hero">
    <div className="hero-copy">
      <span className="hero-kicker"><Icon name="leaf" size={19}/> 100% Pure Veg</span>
      <h1 lang="hi">गरमागरम खाना,<br/><span>घर जैसा स्वाद!
        <svg viewBox="0 0 320 18" aria-hidden="true"><path d="M1 14Q95 -8 271 7L249 8L318 16Q124 5 1 17Z" fill="currentColor"/></svg>
      </span></h1>
      <p>Fresh thalis, buttery parathas and street-style favourites from our kitchen in Eldeco City, Lucknow.</p>
      <div className="hero-btns">
        <Link to="/menu">Explore menu <Icon name="arrow"/></Link>
        <a href="tel:+919454999442"><Icon name="phone" size={18}/> Call to order</a>
      </div>
    </div>
    <div className="hero-platter">
      <img src={thali} alt="Vegetarian thali with paneer, dal, rice and naan" fetchPriority="high" width="1100" height="733" />
      <Link to="/menu?category=Thali" className="thali-link">Our thalis <Icon name="arrow" size={17}/></Link>
    </div>
    <svg className="hero-sparks" viewBox="0 0 80 72" aria-hidden="true">
      <path d="M3 43Q16 17 21 23T3 43 M13 51Q48 4 52 17T13 51 M21 58Q61 35 57 45T21 58" fill="currentColor"/>
    </svg>
  </header>
);

export default Header;
