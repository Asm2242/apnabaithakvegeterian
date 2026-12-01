import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { useContext, useEffect, useState } from "react";
import Header from "../../components/Header/Header";
import FoodItem from "../../components/FoodItem/FoodItem";
import { StoreContext } from "../../Context/StoreContext";
import { isActiveOrder, useCustomerOrders } from "../../lib/useCustomerOrders";
import ReviewCards from "../Reviews/ReviewCards";
import "./Home.css";

const Home = () => {
  const { url, food_list, menu_list, reviewSummary } = useContext(StoreContext);
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [featured, setFeatured] = useState([]);
  const [featuredFeedback, setFeaturedFeedback] = useState([]);
  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${url}/api/review/feed`, { params: { placement: "home" }, signal: controller.signal, timeout: 8000 })
      .then(({ data }) => { if (data.success && Array.isArray(data.reviews) && !controller.signal.aborted) setFeatured(data.reviews); })
      .catch(() => {});
    axios.get(`${url}/api/feedback/featured`, { signal: controller.signal, timeout: 8000 })
      .then(({ data }) => { if (data.success && Array.isArray(data.data) && !controller.signal.aborted) setFeaturedFeedback(data.data); })
      .catch(() => {});
    return () => controller.abort();
  }, [url]);
  const { orders } = useCustomerOrders();
  const activeOrder = orders.find(isActiveOrder);
  const combos = food_list.filter((f) => f.category === "Combo").slice(0, 4);
  const popular = food_list.filter((item) => item.available !== false)
    .sort((a, b) => Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller))).slice(0, 6);
  const topRated = [...food_list]
    .filter((f) => (reviewSummary[String(f._id)]?.count || 0) > 0)
    .sort((a, b) => (reviewSummary[String(b._id)]?.avg || 0) - (reviewSummary[String(a._id)]?.avg || 0))
    .slice(0, 4);

  return (
    <>
      {activeOrder && (
        <aside className="home-order-tracking" aria-label="Active order">
          <div>
            <strong>Order in progress</strong>
            <p>#{activeOrder._id.slice(-6).toUpperCase()} · {activeOrder.status.replaceAll("_", " ").toLowerCase()}</p>
          </div>
          <Link to={`/track/${activeOrder._id}`}>Track your order</Link>
        </aside>
      )}
      <Header />
      <div className="home-offer-strip">
        <span className="home-offer-code">WELCOME50</span>
        <span>First order? Get <b>₹50 OFF</b> above ₹149 • Free delivery above ₹399 • Open 7:30 AM – 10 PM</span>
      </div>

      <section className="home-section home-browse" aria-labelledby="home-browse-title">
        <form className="home-menu-search" onSubmit={(event) => {
          event.preventDefault();
          const query = search.trim();
          navigate(query ? `/menu?${new URLSearchParams({ q: query })}` : "/menu");
        }}>
          <input type="search" aria-label="Search the menu" maxLength={120} placeholder="Search पनीर, momos or thali" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="submit">Search menu</button>
        </form>
        <div className="home-section-head">
          <h2 id="home-browse-title">Explore by category</h2>
          <Link to="/menu">Browse all</Link>
        </div>
        <div className="home-cats">
          {menu_list.map((c) => (
            <Link key={c.menu_name} to={`/menu?category=${encodeURIComponent(c.menu_name)}`} className="home-cat">
              <img src={c.menu_image} alt="" loading="lazy" />
              <span>{c.menu_name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section" id="popular">
        <div className="home-section-head">
          <h2>Popular picks</h2>
          <Link to="/menu">Full menu</Link>
        </div>
        <div className="home-grid home-popular-grid">
          {popular.map((item) => (
            <FoodItem
              key={item._id}
              image={item.image}
              name={item.name}
              desc={item.description}
              price={item.price}
              id={item._id}
              food={item}
            />
          ))}
        </div>
      </section>

      {topRated.length > 0 && (
        <section className="home-section">
          <div className="home-section-head">
            <h2>Top rated by you</h2>
            <Link to="/menu?sort=rating">See all</Link>
          </div>
          <div className="home-grid">
            {topRated.map((item) => (
              <FoodItem
                key={item._id}
                image={item.image}
                name={item.name}
                desc={item.description}
                price={item.price}
                id={item._id}
                food={item}
              />
            ))}
          </div>
        </section>
      )}

      <section className="home-section">
        <div className="home-section-head">
          <h2>Value combos</h2>
          <Link to="/menu?category=Combo">All combos</Link>
        </div>
        <div className="home-grid">
          {combos.map((item) => (
            <FoodItem
              key={item._id}
              image={item.image}
              name={item.name}
              desc={item.description}
              price={item.price}
              id={item._id}
              food={item}
            />
          ))}
        </div>
      </section>

      <section id="restaurant" className="home-section about-section">
        <div className="about-grid">
          <div className="about-text">
            <h2>About Apna Baithak</h2>
            <p>
              Nestled in the heart of <b>Eldeco City, Lucknow</b>, Apna Baithak
              is a pure-vegetarian kitchen serving traditional Indian flavours
              with love. From hearty thalis to street-style momos and pizzas,
              every dish is cooked fresh, hot and hygienic.
            </p>
            <p>
              We bring the warmth of home cooking to your doorstep —
              fresh, hygienic and 100% pure veg, always.
            </p>
            <div className="about-stats">
              <div><b>81+</b><span>Dishes</span></div>
              <div><b>14</b><span>Categories</span></div>
              <div><b>4.6★</b><span>Rating</span></div>
            </div>
            <div className="about-creator">
              <span>👨‍💻</span>
              <div><small>Crafted with ❤️ by</small><b>ASM</b></div>
            </div>
          </div>
          <img
            className="home-storefront"
            src="/apna-baithak-storefront.webp"
            alt="Apna Baithak Vegetarian Restaurant storefront in Eldeco City, Lucknow."
            width="1672"
            height="941"
            loading="lazy"
          />
        </div>
      </section>

      <section className="home-section testimonials-section">
        <div className="home-section-head">
          <h2>What customers say</h2>
          <Link to="/reviews">Read reviews</Link>
        </div>
        {featured.length > 0 && <ReviewCards reviews={featured} apiUrl={url} />}
      </section>
      {featuredFeedback.length > 0 && (
        <section className="home-section testimonials-section">
          <div className="home-section-head"><h2>Customer feedback</h2><Link to="/feedback">Read feedback</Link></div>
          <ReviewCards apiUrl={url} reviews={featuredFeedback.map((item) => ({
            _id: item._id, rating: item.rating, comment: item.message, createdAt: item.createdAt
          }))} />
        </section>
      )}
    </>
  );
};

export default Home;
