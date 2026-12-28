import { useContext } from "react";
import { Link } from "react-router-dom";
import Icon from "../../components/Icon";
import { StoreContext } from "../../Context/StoreContext";
import { social, storefront } from "../../lib/searchPages";
import { collections } from "./collections";
import "./Photos.css";

export default function Photos() {
  const { food_list } = useContext(StoreContext);
  const dishes = new Map(food_list.map(item=>[item.name,item._id]));
  return <div className="baithak-gallery">
    <header>
      <div>
        <span>Eldeco City · Lucknow</span>
        <h1>Apna Baithak <em>in pictures</em></h1>
        <p>Look for the orange sign at Shop LGF 11, Arcade 1, IIM Road. We’re open every day from 7:30 AM to 11 PM.</p>
        <div className="gallery-links">
          <Link to="/contact">Plan a visit</Link>
          {Object.entries(social).map(([name,href])=><a key={name} href={href} target="_blank" rel="noopener noreferrer">{name} <Icon name="external" size={14}/></a>)}
        </div>
        <Link to="/about" className="gallery-owner">
          <img src="/abhay-singh.webp" width="56" height="56" alt="Abhay Singh, owner of Apna Baithak"/>
          <span><strong>Abhay Singh</strong>Restaurant owner</span>
        </Link>
      </div>
      <a href={storefront} target="_blank" rel="noopener noreferrer">
        <img src={storefront} width="1672" height="941" alt="Apna Baithak Vegetarian Restaurant storefront in Eldeco City, Lucknow."/>
      </a>
    </header>
    <h2>Explore the menu</h2>
    <p>These dish images are AI-generated illustrations. Actual presentation may vary. Select a dish for prices and availability.</p>
    <nav aria-label="Browse food images">
      {collections.map(({name},i)=><a href={"#plates-"+i} key={name}>{name}</a>)}
    </nav>
    {collections.map(({name,items},i)=><section key={name} id={"plates-"+i}>
      <h3>{name}</h3>
      <div className="gallery-plates">
        {items.map(([dish,src])=><Link key={dish} to={dishes.has(dish) ? "/food/"+dishes.get(dish) : "/menu?q="+encodeURIComponent(dish)}>
          <figure>
            <img loading="lazy" decoding="async" src={src} alt={dish+" at Apna Baithak, Lucknow — AI-generated menu illustration"}/>
            <figcaption>{dish}<span aria-hidden="true"><Icon name="arrow" size={16}/></span></figcaption>
          </figure>
        </Link>)}
      </div>
    </section>)}
  </div>;
}
