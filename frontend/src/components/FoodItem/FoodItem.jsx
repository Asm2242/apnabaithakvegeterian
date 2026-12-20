import { useContext, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import { FRIDGE } from "../../lib/fridge";
import Icon from "../Icon";
import "./FoodItem.css";
import PropTypes from "prop-types";

const FoodItem = ({ image, name, price, desc, id, food }) => {
  const {
    cartReady,
    menu_list,
    cartItems,
    addToCart,
    removeFromCart,
    imgUrl,
    priceFor,
    isPizza,
    hasHalfFull,
    defaultSize,
    sizesFor,
    wishlist,
    toggleWish,
    reviewSummary,
  } = useContext(StoreContext);

  const item = food || { _id: id, price };
  const itemId = item._id || id;
  const pack = item.category === FRIDGE;
  const [product, unit] = pack ? name.split(" · ") : [name];
  const wished = wishlist.includes(itemId);
  const dual = isPizza(item) || hasHalfFull(item);
  const options = dual ? sizesFor(item) : [];
  const size = defaultSize(item);
  const picker = useRef(null);
  const pickerTitle = useId();
  const key = `${itemId}__${size}`;
  const qty = cartItems[key] || 0;
  const variantQty = options.reduce((count, option) => count + (cartItems[`${itemId}__${option}`] || 0), 0);
  const soldOut = item.available === false;
  const rating = reviewSummary[String(itemId)];

  return (
    <article
      className={`food-item food-card ${pack ? "pack-card" : ""} ${soldOut ? "is-sold-out" : ""}`}
    >
      <div className="food-card-media">
        <img
          className="food-card-img"
          src={imgUrl(image).replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)v/, "$1c_fill,w_550,h_400,q_auto,f_auto/v")}
          onError={(event) => {
            const fallback = menu_list.find(c => c.menu_name === item.category)?.menu_image || "/apna-brand-192.png";
            if (event.currentTarget.getAttribute("src") !== fallback) event.currentTarget.src = fallback;
          }}
          alt={name}
          loading="lazy"
          decoding="async"
        />
        <Link to={`/food/${itemId}`} className="food-card-open" aria-label={`View ${name} details`} />
        <div className="food-card-tags">
          {unit && <span className="food-tag pack-size">{unit}</span>}
          {item.bestSeller && !pack && <span className="food-tag best">Bestseller</span>}
        </div>
        <button
          type="button"
          aria-label={wished ? `Remove ${name} from favourites` : `Save ${name} to favourites`}
          aria-pressed={wished}
          className={`food-card-wish ${wished ? "active" : ""}`}
          onClick={() => toggleWish(itemId)}
        >
          <Icon name="heart" size={19} filled={wished}/>
        </button>
        {rating?.count > 0 && (
          <span className="food-card-rating">★ {rating.avg}</span>
        )}
        {soldOut && <div className="sold-out-badge">SOLD OUT</div>}
      </div>

      <div className="food-card-body">
        <h3 className="food-card-name">
          <span className="veg-dot" title="Pure vegetarian" /> <Link to={`/food/${itemId}`}>{product}</Link>
        </h3>
        {desc && !/^(Small|Half) Rs\./i.test(desc) && <p className="food-card-desc">{desc}</p>}

        <div className="food-card-bottom">
          <div className="food-card-price">
            {pack && <small>MRP</small>}
            {dual && <small>{options.join(" / ")}</small>}
            <b className={dual ? "food-card-variant-prices" : undefined}>
              {dual ? options.map((option) => `₹${priceFor(item, option)}`).join(" / ") : `₹${priceFor(item, size)}`}
            </b>
          </div>
          {dual && !soldOut ? (
            <button type="button" disabled={!cartReady} className="food-card-add food-card-add-variants" aria-haspopup="dialog" onClick={() => picker.current?.showModal()}>
              <strong>{variantQty > 0 ? `${variantQty} in cart` : "+ ADD"}</strong>
              <small>{options.length} options</small>
            </button>
          ) : qty === 0 || soldOut ? (
            <button
              type="button"
              className="food-card-add"
              onClick={() => addToCart(itemId, size)}
              disabled={soldOut || !cartReady}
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

        <Link to={`/food/${itemId}${rating?.count ? "#reviews" : ""}`} className="food-card-details">
          {rating?.count ? `${rating.count} ${rating.count === 1 ? "review" : "reviews"}` : pack ? "Pack details" : "Dish details"}
        </Link>
      </div>
      {dual && !soldOut && (
        <dialog
          ref={picker}
          className="food-size-picker"
          aria-labelledby={pickerTitle}
          onClick={(event) => { if (event.target === event.currentTarget) picker.current.close(); }}
        >
          <div className="food-size-sheet">
            <header>
              <div><h2 id={pickerTitle}>{name}</h2><p>Choose a size</p></div>
              <button type="button" className="food-size-close" aria-label="Close size picker" onClick={() => picker.current.close()}>×</button>
            </header>
            <ul>
              {options.map((option) => {
                const count = cartItems[`${itemId}__${option}`] || 0;
                return (
                  <li key={option}>
                    <div><strong>{option}</strong><span>₹{priceFor(item, option)}</span></div>
                    {count > 0 ? (
                      <div className="food-size-quantity">
                        <button type="button" aria-label={`Remove one ${option}`} onClick={() => removeFromCart(itemId, option)}>−</button>
                        <output aria-label={`${option} quantity`}>{count}</output>
                        <button type="button" aria-label={`Add one ${option}`} onClick={() => addToCart(itemId, option)}>+</button>
                      </div>
                    ) : (
                      <button type="button" className="food-size-add" aria-label={`Add ${option}`} onClick={() => addToCart(itemId, option)}>Add</button>
                    )}
                  </li>
                );
              })}
            </ul>
            <button type="button" className="food-size-done" onClick={() => picker.current.close()}>Done</button>
          </div>
        </dialog>
      )}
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
};

export default FoodItem;
