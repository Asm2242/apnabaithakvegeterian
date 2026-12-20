import { useContext } from "react";
import { Link } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import FoodItem from "../../components/FoodItem/FoodItem";
import "./Wishlist.css";

// Saved favourites — hearts tapped on any dish land here.
const Wishlist = () => {
  const { food_list, wishlist } = useContext(StoreContext);
  const items = food_list.filter((f) => wishlist.includes(f._id));

  return (
    <div className="wishlist-page">
      <div className="menu-hero wishlist-hero">
        <h1>My favourites</h1>
        <p>
          {items.length} saved {items.length === 1 ? "dish" : "dishes"} · Pure veg
        </p>
      </div>

      {items.length === 0 ? (
        <div className="menu-empty">

          <p>No favourites yet — tap the heart on any dish to save it here.</p>
          <Link to="/menu" className="wl-cta">Browse Menu →</Link>
        </div>
      ) : (
        <div className="menu-grid">
          {items.map((item) => (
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
      )}
    </div>
  );
};

export default Wishlist;