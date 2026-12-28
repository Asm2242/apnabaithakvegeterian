import { useContext } from "react";
import { Link } from "react-router-dom";
import PropTypes from "prop-types";
import { StoreContext } from "../../Context/StoreContext";
import FoodItem from "../../components/FoodItem/FoodItem";
import { discoverPages, matchesDiscovery } from "../../lib/discoverPages";
import "../Menu/Menu.css";

export default function Discover({page}) {
  const { food_list, menuState, refreshMenu } = useContext(StoreContext);
  const current = food_list.filter(food => matchesDiscovery(food,page));
  return <div className="menu-page">
    <header className="menu-hero">
      <div><p>Apna Baithak · Eldeco City, Lucknow</p><h1>{page.heading}</h1>
        <p>{page.guide}</p><p><Link to="/menu">View full menu</Link> · <Link to="/contact">Hours &amp; directions</Link></p>
      </div>
    </header>
    <section className="menu-results" aria-label={page.heading}>
      {menuState==="loading" ? <p role="status">Loading the current menu…</p> :
       menuState==="error" ? <div className="menu-empty"><p>Menu unavailable.</p><button onClick={refreshMenu}>Try again</button></div> :
       current.length ? <div className="menu-grid">{current.map(food=><FoodItem key={food._id} food={food} id={food._id} image={food.image} name={food.name} desc={food.description} price={food.price}/>)}</div> :
       <p>Nothing in this category right now. <Link to="/menu">Explore the full menu.</Link></p>}
    </section>
    <nav aria-label="Other menu categories" style={{display:"flex",gap:12,flexWrap:"wrap",marginBlock:24}}>
      {discoverPages.filter(option=>option.path!==page.path).map(option=><Link to={option.path} key={option.path}>{option.label}</Link>)}
    </nav>
  </div>;
}
Discover.propTypes={page:PropTypes.shape({path:PropTypes.string.isRequired,heading:PropTypes.string.isRequired,guide:PropTypes.string.isRequired,category:PropTypes.string.isRequired}).isRequired};
