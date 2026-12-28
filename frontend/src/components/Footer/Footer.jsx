import Registration from "../Registration";
import Icon from "../Icon";
import { Link } from "react-router-dom";
import { isCustomerApp } from "../../lib/customerApp";
import { assets } from "../../assets/assets";
import { RESTAURANT_DIRECTIONS_URL } from "../../lib/restaurantLocation";
import { social } from "../../lib/searchPages";
import "./Footer.css";

export default function Footer() {
  return <footer className="footer" id="footer">
    <div className="footer-banner">
      <div><p>APNA BAITHAK · LUCKNOW</p><h2 lang="hi">फिर मिलेंगे, अपनी बैठक में!</h2></div>
      <Link to="/menu">Explore the menu →</Link>
    </div>
    <div className="footer-content">
      <div>
        <Link className="brand" to="/">
          <img className="brand-logo" src={assets.baithakLogo} alt="" />
          <span className="text-logo">Apna Baithak<span>Pure Veg · Lucknow</span></span>
        </Link>
        <p>Shop No. LGF 11, Arcade 1, Eldeco City, IIM Road, Lucknow – 226013</p>
        <a href={RESTAURANT_DIRECTIONS_URL} target="_blank" rel="noreferrer">Get directions <Icon name="external" size={14}/></a>
      </div>
      <div>
        <h2>Order online</h2>
        <Link to="/menu">Full menu</Link>
        <Link to="/wishlist">Favourites</Link>
        <Link to="/myorders">Track an order</Link>
        <Link to="/inbox">Messages</Link>
        {!isCustomerApp && <a className="android-download" href="/downloads/Apna-Baithak.apk" download="Apna-Baithak.apk">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 16v4h16v-4"/></svg>
          <span>Download APK<small>Android 7.0+</small></span>
        </a>}
      </div>
      <div>
        <h2>Our restaurant</h2>
        <Link to="/about">About us</Link>
        <Link to="/photos">Photos &amp; food gallery</Link>
        <Link to="/reviews">Dish reviews</Link>
        <Link to="/feedback">Customer feedback</Link>
        <Link to="/contact">Contact us</Link>
        {Object.entries(social).map(([name,href]) =>
          <a key={name} href={href} target="_blank" rel="me noopener noreferrer">Apna Baithak on {name} <Icon name="external" size={14}/></a>)}
      </div>
      <div>
        <h2>Call &amp; visit</h2>
        <p>Every day · 7:30 AM – 11 PM</p>
        <a href="tel:+919454999442">+91 94549 99442</a>
        <a href="tel:+918299751213">+91 82997 51213</a>
        <p>Owner · Abhay Singh</p>
        <Registration/>
      </div>
    </div>
    <div className="footer-credit"><span>© {new Date().getFullYear()} Apna Baithak Vegetarian Restaurant</span>
      <Link to="/developer">Website by ASM Technologies <Icon name="external" size={14}/></Link>
    </div>
  </footer>;
}
