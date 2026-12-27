import { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import Icon from "../../components/Icon";
import FoodItem from "../../components/FoodItem/FoodItem";
import FridgeTabs from "../../components/FridgeTabs";
import { FRIDGE, fridgeGroup } from "../../lib/fridge";
import "./Fridge.css";

export default function Fridge() {
  const { food_list } = useContext(StoreContext);
  const [active, setActive] = useState("All");
  const [edge, setEdge] = useState({ first: true, last: false });
  const rail = useRef(null);
  const packs = food_list.filter(f => f.category === FRIDGE);
  const shown = packs.filter(f => active === "All" || fridgeGroup(f) === active)
    .sort((a,b) => Number(a.available === false) - Number(b.available === false) || a.sortOrder - b.sortOrder);
  useEffect(() => {
    const node = rail.current;
    if (!node) return;
    node.scrollTo({ left: 0, behavior: "instant" });
    const update = () => setEdge({ first: node.scrollLeft < 2, last: node.scrollLeft + node.clientWidth >= node.scrollWidth - 2 });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.addEventListener("scroll", update, { passive: true });
    update();
    return () => { observer.disconnect(); node.removeEventListener("scroll", update); };
  }, [active, shown.length]);
  if (!packs.length) return null;
  const move = direction => rail.current.scrollBy({ left: direction * rail.current.clientWidth * .82 });
  const link = "/menu?" + new URLSearchParams({ category: FRIDGE, ...(active !== "All" ? { shelf: active } : {}) });
  return <section className="home-section fridge" aria-labelledby="fridge-title">
    <div className="home-section-head">
      <div>
        <div className="fridge-kicker">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            {[0,60,120,180,240,300].map(deg => <path key={deg} transform={`rotate(${deg} 12 12)`} d="M12 12V1M9 3l3 3 3-3"/>)}
          </svg> Drinks &amp; Dairy
        </div>
        <h2 id="fridge-title">Cold drinks, dairy &amp; water</h2>
      </div>
      <Link to={link}>View all <Icon name="arrow" size={17}/></Link>
    </div>
    <div className="fridge-tools">
      <FridgeTabs active={active} select={setActive}/>
      <div className="category-controls">
        <button type="button" aria-label="Previous packs" disabled={edge.first} onClick={() => move(-1)}><Icon name="left" size={18}/></button>
        <button type="button" aria-label="More packs" disabled={edge.last} onClick={() => move(1)}><Icon name="right" size={18}/></button>
      </div>
    </div>
    <div className="fridge-rail" ref={rail} aria-label="Drinks, dairy and water" role="region">
      {shown.map(food => <FoodItem key={food._id} image={food.image} name={food.name} price={food.price}
        desc={food.description} id={food._id} food={food}/>)}
    </div>
    {!shown.length && <p>No packs in this section today.</p>}
  </section>;
}
