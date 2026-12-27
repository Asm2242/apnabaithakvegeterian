import { Extras, Facts, StockButton } from "../../components/FoodItem/DishOptions";
import { servingKey } from "../../lib/portions";
import { FRIDGE, isWaterJar } from "../../lib/fridge";
import { useContext, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import FoodItem from "../../components/FoodItem/FoodItem";
import Icon from "../../components/Icon";
import ReviewBox from "../../components/ReviewBox/ReviewBox";
import "./FoodDetail.css";

const pickDefaultSize = (f) =>
  f?.isPizza ? "Small" : (f?.halfPrice != null && f?.fullPrice != null ? "Half" : "Regular");

const FoodDetail = () => {
  const { id } = useParams();
  const { hash } = useLocation();
  const {
    url, token, setShowLogin, imgUrl, cartItems, addToCart, removeFromCart, priceFor,
    isPizza, hasHalfFull, wishlist, toggleWish, reviewSummary, refreshReviews,
  } = useContext(StoreContext);
  const [food, setFood] = useState(null);
  const [related, setRelated] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [names,select] = useState([]);
  const [pairing,setPairing] = useState(false);
  const [size, setSize] = useState("Regular");

  useEffect(() => {
    const controller = new AbortController();
    const options = {signal: controller.signal, timeout: 10000};
    setLoading(true);
    setFood(null);
    select([]);
    setPairing(false);
    setReviews([]);
    setRelated([]);
    Promise.all([
      axios.get(`${url}/api/food/${id}`, options),
      axios.get(`${url}/api/food/list`, options).catch(() => ({data:{}})),
      axios.get(`${url}/api/review/${id}`, options).catch(() => ({data:{}})),
    ])
      .then(([one, all, rev]) => {
        if (controller.signal.aborted) return;
        if (one.data.success && one.data.data?._id) {
          setFood(one.data.data);
          setSize(pickDefaultSize(one.data.data));
        }
        if (all.data.success) {
          const list = all.data.data || [];
          const available = list.filter(f => f._id !== id && f.available !== false);
          setRelated(available.filter(f => f.category === one.data.data?.category).slice(0, 4));
          axios.get(url+"/api/order/home",options).then(({data})=>{
            const matches = (data.data?.pairs?.[id] || []).map(key=>available.find(f=>f._id===key)).filter(Boolean);
            if (matches.length && !controller.signal.aborted) {
              setPairing(true);
              setRelated(matches);
            }
          }).catch(()=>{});
        }
        if (rev.data.success) setReviews(rev.data.data || []);
      })
      .catch(() => { if (!controller.signal.aborted) toast.error("Could not load dish details"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    window.scrollTo(0, 0);
    return () => controller.abort();
  }, [id, url]);

  useEffect(() => {
    if (!loading && hash === "#reviews") document.getElementById("reviews")?.scrollIntoView();
  }, [hash, loading]);

  const reloadReviews = async () => {
    refreshReviews();
    try {
      const { data } = await axios.get(`${url}/api/review/${id}`);
      if (data.success) setReviews(data.data);
    } catch { toast.error("Could not refresh reviews."); }
  };

  const report = async (reviewId) => {
    if (!token) {
      setShowLogin(true);
      return;
    }
    try {
      const { data } = await axios.post(`${url}/api/review/${reviewId}/report`, {}, { headers: { token } });
      if (!data.success) throw new Error();
      toast.success("Review sent to the restaurant for moderation.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not report review.");
    }
  };

  if (loading) return <div className="fd-loading"><div className="fd-spinner" /><p>Dish tayaar ho raha hai…</p></div>;
  if (!food) return (
    <div className="fd-missing">
      <span>🍽️</span>
      <h2>Dish nahi mila</h2>
      <Link to="/menu" className="fd-back">← Back to menu</Link>
    </div>
  );

  const wished = wishlist.includes(String(food._id));
  const soldOut = food.available === false;
  const dual = isPizza(food) || hasHalfFull(food);
  const options = isPizza(food) ? ["Small", "Regular"] : ["Half", "Full"];
  const choice = servingKey(food,size,names);
  const key = `${food._id}__${choice}`;
  const qty = cartItems[key] || 0;
  const rating = reviewSummary[String(food._id)];
  const image = imgUrl(food.image);
  const illustrated = image.startsWith("/dishes/") || image.startsWith("https://apnabaithak.com/dishes/");

  return (
    <div className="food-detail">
      <div className="fd-breadcrumb">
        <Link to="/">Home</Link> <span>/</span> <Link to="/menu">Menu</Link> <span>/</span> <b>{food.name}</b>
      </div>

      <div className="fd-hero">
        <div className="fd-image-wrap" data-pack={food.category === FRIDGE}>
          <img src={image} alt={food.name} />
          {soldOut && <div className="fd-soldout">SOLD OUT</div>}
          <button className={`fd-wish ${wished ? "active" : ""}`} onClick={() => toggleWish(String(food._id))} aria-pressed={wished} aria-label={wished ? "Remove from favourites" : "Save to favourites"}>
            <Icon name="heart" filled={wished}/>
          </button>
        </div>

        <div className="fd-info">
          {illustrated && <small>AI-generated illustration. Actual presentation may vary.</small>}
          <div className="fd-badges">
            <span className="veg-dot" title="Pure vegetarian" />
            <span className="fd-badge pure">100% PURE VEG</span>
            {food.bestSeller && <span className="fd-badge best">Kitchen pick</span>}
          </div>
          <h1>{food.name}</h1>
          {rating?.count > 0 && <div className="fd-rating">★ {rating.avg} <small>({rating.count} reviews)</small></div>}
          <p className="fd-desc">{food.description}</p>

          <Facts food={food}/>
          {food.ingredients && <p className="dish-label"><b>Ingredients</b> {food.ingredients}</p>}
          <p className="dish-label"><b>Allergens</b> {food.allergens ||
            (food.category === FRIDGE ? "Check the pack label before consuming." : <>For allergy information, <a href="tel:+919454999442">call the kitchen</a> before ordering.</>)}</p>
          <div className="fd-price-row">
            <div>
              <small>{dual ? `Price (${size})` : isWaterJar(food) ? "Per jar" : food.category === FRIDGE ? "MRP" : "Price"}</small>
              <b>₹{priceFor(food, choice)}</b>
            </div>
            <span className="fd-tax">inclusive of all taxes</span>
          </div>

          {dual && (
            <div className="fd-sizes">
              <span>Choose size</span>
              <div>
                {options.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={size === s ? "active" : ""}
                    onClick={() => setSize(s)}
                  >
                    {s} <em>₹{priceFor(food, s)}</em>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!soldOut && <Extras food={food} names={names} select={select}/>}
          <div className="fd-actions">
            {soldOut ? <StockButton id={id}/> : qty === 0 ? (
              <button className="fd-add" onClick={() => addToCart(String(food._id), choice)} disabled={soldOut}>
                {soldOut ? "SOLD OUT" : <><span>+</span> ADD TO CART</>}
              </button>
            ) : (
              <div className="fd-stepper">
                <button onClick={() => removeFromCart(String(food._id), choice)}>−</button>
                <b>{qty} in cart</b>
                <button onClick={() => addToCart(String(food._id), choice)}>+</button>
              </div>
            )}
            <Link to="/cart" className="fd-goto">Go to cart →</Link>
          </div>


        </div>
      </div>

      <section className="fd-reviews-section" id="reviews">
        <div className="fd-reviews-head">
          <h2>💬 Reviews</h2>
          <ReviewBox key={`${food._id}:${token}`} foodId={String(food._id)} onRated={reloadReviews} />
        </div>
        {reviews.length === 0 ? (
          <p className="fd-no-reviews">Abhi koi review nahi hai — pehle customer ban kar rate karein! ⭐</p>
        ) : (
          <div className="fd-review-list">
            {reviews.map((r) => (
              <div className="fd-review" key={r._id}>
                <div className="fd-review-top"><b>{r.userName}</b><span>★ {r.rating}/5</span></div>
                {r.comment && <p>{r.comment}</p>}
                {r.hasPhoto && <img className="customer-review-photo" src={`${url}/api/review/${r._id}/photo`} alt="Dish shared by customer" loading="lazy" />}
                <div className="fd-review-top">
                  <small>{new Date(r.createdAt).toLocaleDateString("en-IN")}</small>
                  <button className="review-report" type="button" onClick={() => report(r._id)}>Report review</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {related.length > 0 && (
        <section className="fd-related">
          <h2>{pairing ? "Frequently bought together" : "More from " + food.category}</h2>
          <div className="fd-related-grid">
            {related.map((item) => (
              <FoodItem
                key={item._id}
                food={item}
                id={item._id}
                image={item.image}
                name={item.name}
                desc={item.description}
                price={item.price}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default FoodDetail;
