import {listen} from "../../live.mjs";
import Registration from "../../components/Registration";
import ServiceBar from "./ServiceBar";
import PromoCarousel from "./PromoCarousel";
import { homePicks, dailyMeal } from "../../lib/homePicks";
import { benefit } from "../../lib/couponProgress";
import axios from "axios";
import { Link } from "react-router-dom";
import { useContext, useEffect, useRef, useState } from "react";
import Fridge from "./Fridge";
import HomeServices from "./HomeServices";
import Header from "../../components/Header/Header";
import Icon from "../../components/Icon";
import FoodItem from "../../components/FoodItem/FoodItem";
import { StoreContext } from "../../Context/StoreContext";
import { isActiveOrder, useCustomerOrders } from "../../lib/useCustomerOrders";
import { useCoupons } from "../../lib/useCoupons";
import ReviewCards from "../Reviews/ReviewCards";
import { RESTAURANT_DIRECTIONS_URL, RESTAURANT_MAP_URL } from "../../lib/restaurantLocation";
import "./Home.css";

function Categories() {
  const { menu_list } = useContext(StoreContext);
  const rail = useRef(null);
  const [edge, setEdge] = useState({ first: true, last: false });
  useEffect(() => {
    const node = rail.current;
    const update = () => setEdge({
      first: node.scrollLeft < 2,
      last: node.scrollLeft + node.clientWidth >= node.scrollWidth - 2,
    });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.addEventListener("scroll", update);
    return () => { observer.disconnect(); node.removeEventListener("scroll", update); };
  }, [menu_list]);

  const move = (direction) => rail.current.scrollBy({ left: direction * rail.current.clientWidth * .8 });
  return (
    <section className="home-section category-browser" aria-labelledby="categories-title">
      <div className="home-section-head">
        <h2 id="categories-title">What are you craving?</h2>
        <div className="category-controls">
          <button aria-label="Previous categories" disabled={edge.first} onClick={() => move(-1)}><Icon name="left" size={18}/></button>
          <button aria-label="More categories" disabled={edge.last} onClick={() => move(1)}><Icon name="right" size={18}/></button>
        </div>
      </div>
      <div ref={rail} className="home-cats">
        {menu_list.map(({menu_name,menu_image}) =>
          <Link key={menu_name} to={`/menu?category=${encodeURIComponent(menu_name)}`} className="home-cat">
            <img src={menu_image} alt="" loading="lazy" width="112" height="112"/>
            <span>{menu_name}</span>
          </Link>
        )}
      </div>
    </section>
  );
}

function Offers() {
  const coupons = useCoupons();
  const offer = coupons[0];
  const [copied, setCopied] = useState("");
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => setCopied(""), 2500);
      return () => clearTimeout(id);
    }
  }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(offer.code); setCopied("Copied"); }
    catch { setCopied("Copy manually"); }
  };
  return <div className="home-offer">
    <Icon name="ticket" size={26}/>
    {offer && <>
      <span><strong>{benefit(offer)}</strong>

        {offer.minOrder > 0 && ` on ₹${offer.minOrder}+`}
        {offer.firstOrderOnly && " · First order only"}</span>
      <button type="button" onClick={copy} aria-live="polite">{offer.code} {copied || <Icon name="copy" size={15}/>}</button>
    </>}
    <span><Link to="/cart">Check delivery offers in your cart →</Link></span>
  </div>;
}

export default function Home() {
  const { cartReady,getTotalCartAmount,url, food_list, reviewSummary, menuState, refreshMenu } = useContext(StoreContext);
  const [insights,setInsights] = useState(null);
  const [now,setNow] = useState(Date.now);
  const [featured, setFeatured] = useState([]);
  const [feedback, setFeedback] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, timeout: 8000 };
    const loadHighlights = () => {
      setNow(Date.now());
      axios.get(url + "/api/order/home",options)
        .then(({data})=>{if(data.success && !controller.signal.aborted) setInsights(data.data);}).catch(()=>{});
    };
    loadHighlights();
    const off = listen(({type})=>{if(["ready","resync","order"].includes(type)) loadHighlights();});
    axios.get(`${url}/api/review/feed`, { ...options, params: { placement: "home" } })
      .then(({ data }) => { if (data.success && Array.isArray(data.reviews)) setFeatured(data.reviews); })
      .catch(() => {});
    axios.get(`${url}/api/feedback/featured`, options)
      .then(({ data }) => { if (data.success && Array.isArray(data.data)) setFeedback(data.data); })
      .catch(() => {});
    return () => { off(); controller.abort(); };
  }, [url]);
  const { orders } = useCustomerOrders();
  const activeOrder = orders.find(isActiveOrder);
  const available = food_list.filter(f => f.available !== false);
  const {best,repeat,budget} = homePicks(available,insights?.bestsellers || [],orders);
  const special = dailyMeal(available,now);
  const ranked = new Set(best.map(f=>f._id));
  const renderFood = (item,i) => <FoodItem priority={i<2 && (repeat.length?repeat:best)[i]===item} key={item._id} image={item.image} name={item.name}
    desc={item.description} price={item.price} id={item._id} food={{...item,bestSeller:ranked.has(item._id),salesRank:ranked.has(item._id)}}/>;
  const topRated = available.filter(f => reviewSummary[f._id]?.count > 0)
    .sort((a, b) => reviewSummary[b._id].avg - reviewSummary[a._id].avg).slice(0, 4);
  const combos = available.filter(f => f.category === "Combo").slice(0, 4);
  return <div className="restaurant-home">
    <ServiceBar estimates={insights?.estimates}/>
    {activeOrder && <aside className="home-order-tracking" aria-label="Active order">
      <div><strong>Order in progress</strong><p>#{activeOrder._id.slice(-6).toUpperCase()} · {activeOrder.status.replaceAll("_", " ").toLowerCase()}</p></div>
      <Link to={`/track/${activeOrder._id}`}>Track your order <Icon name="arrow"/></Link>
    </aside>}
    {!activeOrder && cartReady && menuState==="ready" && getTotalCartAmount()>0 && <aside className="home-order-tracking">
      <div><strong>Continue your order</strong><p>₹{getTotalCartAmount()} in your basket before fees and offers</p></div>
      <Link to="/cart">Review cart <Icon name="arrow"/></Link>
    </aside>}
    <Header/>
    <Categories/>
    <PromoCarousel canReorder={repeat.length > 0} foods={available} activeOrder={activeOrder?.mode === "takeaway" ? null : activeOrder}/>
    {menuState === "loading" && <section className="home-skeleton" role="status" aria-label="Loading today’s dishes">
      {[1,2,3,4].map(key=><div key={key}/>)}
    </section>}
    {menuState === "error" && <div className="home-order-tracking" role="status">We couldn’t load the menu. <button onClick={refreshMenu}>Try again</button></div>}
    {special && <div className="home-highlights">
      <Link to={"/food/"+special._id} className="home-special">
        <span className="special-art" aria-hidden="true">✦</span>
        <span><small>Today’s special</small><strong>{special.name}</strong></span>
        <span className="special-price">{special.halfPrice != null && "From "}₹{special.halfPrice ?? special.price}<Icon name="arrow" size={18}/></span>
      </Link>
      <Offers/>
    </div>}
    {!special && menuState === "ready" && <Offers/>}
    {[
      ["Order again", "/myorders", repeat, "again", "From your completed orders"],
      ["Bestsellers", "/menu", best, "popular", "Most portions sold in the last 30 days"],
      ["Budget meals", "/menu?sort=price-asc", budget, "budget", "Starting at ₹100 or less"],
      ["Top rated by you", "/menu?sort=rating", topRated, "top-rated"],
      ["Value combos", "/menu?category=Combo", combos, "combos"],
    ].map(([title, to, foods, id, subtitle]) => foods.length > 0 && <section className="home-section" id={id} key={id}>
      <div className="home-section-head">
        <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <Link to={to}>{id==="again" ? "My orders" : "Full menu"} <Icon name="arrow" size={18}/></Link>
      </div>
      <div className="home-grid">{foods.map(renderFood)}</div>
    </section>)}
    <Fridge/>
    <HomeServices/>
    <section id="restaurant" className="home-section home-visit">
      <img src="/apna-baithak-storefront.webp?v=2" alt="Apna Baithak Vegetarian Restaurant storefront in Eldeco City, Lucknow." width="1672" height="941" loading="lazy"/>
      <div>
        <h2>Visit Apna Baithak</h2>
        <Registration badge/>
        <p>Shop No. LGF 11, Arcade 1, Eldeco City, IIM Road, Lucknow</p>
        <p>Every day · 7:30 AM – 11 PM</p>
        {food_list.length > 0 && <p>{food_list.length} items · {new Set(food_list.map(item => item.category)).size} categories · Pure veg</p>}
        <a href={RESTAURANT_DIRECTIONS_URL} target="_blank" rel="noreferrer"><Icon name="pin"/> Get directions</a>
        <a href={RESTAURANT_MAP_URL} target="_blank" rel="noreferrer">Google Maps <Icon name="external" size={14}/></a>
        <Link to="/photos">Photos &amp; food gallery <Icon name="arrow" size={16}/></Link>
      </div>
    </section>
    {featured.length > 0 && <section className="home-section">
      <div className="home-section-head"><h2>What customers say</h2><Link to="/reviews">Read reviews</Link></div>
      <ReviewCards reviews={featured} apiUrl={url}/>
    </section>}
    {feedback.length > 0 && <section className="home-section">
      <div className="home-section-head"><h2>Customer feedback</h2><Link to="/feedback">Read feedback</Link></div>
      <ReviewCards apiUrl={url} reviews={feedback.map(item => ({
        _id: item._id, userName:item.publicName, rating: item.rating, comment: item.message, createdAt: item.createdAt
      }))}/>
    </section>}
  </div>;
}
