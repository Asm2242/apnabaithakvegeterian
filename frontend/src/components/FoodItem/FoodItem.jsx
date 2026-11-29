import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import "./FoodItem.css";
import PropTypes from "prop-types";

const FoodItem = ({ image, name, price, desc, id, food, index }) => {
  const {
    cartItems,
    addToCart,
    removeFromCart,
    imgUrl,
    priceFor,
    isPizza,
    hasHalfFull,
    defaultSize,
    wishlist,
    toggleWish,
    reviewSummary,
  } = useContext(StoreContext);

  const item = food || { _id: id, price };
  const itemId = item._id || id;
  const wished = wishlist.includes(itemId);
  const dual = isPizza(item) || hasHalfFull(item);
  const options = isPizza(item) ? ["Small", "Regular"] : ["Half", "Full"];
  const [size, setSize] = useState(defaultSize(item));
  const key = `${itemId}__${size}`;
  const qty = cartItems[key] || 0;
  const soldOut = item.available === false;
  const rating = reviewSummary[String(itemId)];

  return (
    <article
      className={`food-item food-card ${soldOut ? "is-sold-out" : ""}`}
      style={{ animationDelay: `${Math.min(index || 0, 6) * 45}ms` }}
    >
      <div className="food-card-media">
        <img
          className="food-card-img"
          src={imgUrl(image)}
          alt={name}
          loading="lazy"
          decoding="async"
        />
        <Link to={`/food/${itemId}`} className="food-card-open" aria-label={`View ${name} details`} />
        <div className="food-card-tags">
          {item.bestSeller && <span className="food-tag best">⭐ Bestseller</span>}
        </div>
        <button
          type="button"
          aria-label={wished ? `Remove ${name} from favourites` : `Save ${name} to favourites`}
          aria-pressed={wished}
          className={`food-card-wish ${wished ? "active" : ""}`}
          onClick={() => toggleWish(itemId)}
        >
          {wished ? "❤️" : "🤍"}
        </button>
        {rating?.count > 0 && (
          <span className="food-card-rating">★ {rating.avg}</span>
        )}
        {soldOut && <div className="sold-out-badge">SOLD OUT</div>}
      </div>

      <div className="food-card-body">
        <h3 className="food-card-name">
          <span className="veg-dot" title="Pure vegetarian" /> <Link to={`/food/${itemId}`}>{name}</Link>
        </h3>
        <p className="food-card-desc">{desc}</p>

        {dual && (
          <div className="food-card-sizes" role="group" aria-label="Choose size">
            {options.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={size === s}
                className={size === s ? "size-chip active" : "size-chip"}
                onClick={() => setSize(s)}
              >
                {s} <span>₹{priceFor(item, s)}</span>
              </button>
            ))}
          </div>
        )}

        <div className="food-card-bottom">
          <div className="food-card-price">
            <b>₹{priceFor(item, size)}</b>
          </div>
          {qty === 0 ? (
            <button
              type="button"
              className="food-card-add"
              onClick={() => addToCart(itemId, size)}
              disabled={soldOut}
            >
              {soldOut ? "SOLD OUT" : <><span>+</span> ADD</>}
            </button>
          ) : (
            <div className="food-card-stepper">
              <button type="button" aria-label="remove one" onClick={() => removeFromCart(itemId, size)}>−</button>
              <b>{qty}</b>
              <button type="button" aria-label="add one" onClick={() => addToCart(itemId, size)}>+</button>
            </div>
          )}
        </div>

        <Link to={`/food/${itemId}#reviews`} className="food-card-details">
          {rating?.count ? `${rating.count} ${rating.count === 1 ? "review" : "reviews"}` : "Rate this dish"}
        </Link>
      </div>
    </article>
  );
};

FoodItem.propTypes = {
  image: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  price: PropTypes.number.isRequired,
  desc: PropTypes.string.isRequired,
  id: PropTypes.string.isRequired,
  food: PropTypes.object,
  index: PropTypes.number,
};

export default FoodItem;
