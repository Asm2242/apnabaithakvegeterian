import { Link } from "react-router-dom";
import small from "../../assets/vegetarian-thali-small.webp";
import thali from "../../assets/vegetarian-thali.webp";
import Icon from "../Icon";
import "./Header.css";

function Seal() {
  return <svg className="thali-seal" viewBox="0 0 120 120" aria-hidden="true">
    <defs><path id="seal-type" d="M60 60m-43 0a43 43 0 1 1 86 0a43 43 0 1 1-86 0"/></defs>
    <path fill="#ffc65c" d={Array.from({length:48},(_,i)=>{
      const a = i*Math.PI/24, r=i%2 ? 55 : 59;
      return (i?"L":"M")+(60+r*Math.cos(a))+" "+(60+r*Math.sin(a));
    }).join(" ")+"Z"}/>
    <g fill="none" stroke="currentColor"><circle cx="60" cy="60" r="51"/><circle cx="60" cy="60" r="33"/></g>
    <text fill="currentColor" fontSize="11" fontWeight="700" letterSpacing="1.75">
      <textPath href="#seal-type" textLength="268"> PURE VEG • ELDECO CITY • LUCKNOW •</textPath>
    </text>
    <g fill="currentColor"><path d="M59 76Q32 72 39 44Q51 48 56 60L55 67Q53 59 44 54Q48 63 59 76M61 76Q51 49 83 39Q89 66 65 74Q65 64 76 50Q63 58 61 76"/>
      <path d="M58 67l4 2v14h-4z"/></g>
  </svg>;
}

export default function Header() {
  return (
    <header className="baithak-hero">
      <div className="hero-copy">
        <div className="hero-kicker"><span/>Eldeco City · Lucknow<span/></div>
        <h1 lang="hi">गरमागरम खाना,<br/><span>घर जैसा स्वाद!</span></h1>
        <p>Fresh thalis, parathas and street food from our pure veg kitchen in Eldeco City.</p>
        <div className="hero-btns">
          <Link to="/menu">Explore menu <Icon name="arrow" size={19}/></Link>
          <a href="tel:+919454999442"><Icon name="phone" size={17}/> Call to order</a>
        </div>
      </div>
      <Link to="/menu?category=Thali" className="hero-platter" aria-label="Explore our thalis">
        <img src={thali} srcSet={`${small} 440w, ${thali} 820w`} sizes="(max-width: 650px) 82vw, 42vw" alt="Special Thali with paneer, dal, jeera rice, paratha, roti and rasgulla" fetchPriority="high" width="820" height="820" />
        <svg className="platter-steam" aria-hidden="true" viewBox="0 0 100 90">
          <path d="M22 85C45 48 1 50 26 15"/><path d="M49 82C77 55 26 46 58 4"/><path d="M75 85C98 59 55 52 79 25"/>
        </svg>
        <Seal/>
      </Link>
      <svg className="hero-accents" viewBox="0 0 500 400" aria-hidden="true">
        {[ [17,115,1],[34,93,.46],[70,340,.7],[432,60,.84],[461,85,.44],[26,292,.35] ].map(([x,y,k])=>
          <path key={x} transform={`translate(${x} ${y}) scale(${k})`} d="M0-14Q1-1 10 0Q1 1 0 14Q-1 1-10 0Q-1-1 0-14" />)}
      </svg>
    </header>
  );
}
