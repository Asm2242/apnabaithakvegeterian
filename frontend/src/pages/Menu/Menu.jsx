import axios from "axios";
import { useState, useContext, useMemo, useEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import HomeSearch from "../Home/HomeSearch";
import FoodItem from "../../components/FoodItem/FoodItem";
import { indexFoodSearch, scoreFoodSearch } from "../../lib/foodSearch";
import { featuredMenu } from "../../lib/menuOrder";
import { FRIDGE, fridgeGroup, groups } from "../../lib/fridge";
import { useCoupons } from "../../lib/useCoupons";
import FridgeTabs from "../../components/FridgeTabs";
import { discoverPages } from "../../lib/discoverPages";
import "./Menu.css";

const SORTS = [
  { key: "featured", label: "Our picks" },
  { key: "popular", label: "Popular" },
  { key: "price-asc", label: "Price, low to high" },
  { key: "price-desc", label: "Price, high to low" },
  { key: "name", label: "Name, A to Z" },
  { key: "rating", label: "Top rated" },
];

const Menu = () => {
  const { url, food_list, menu_list, reviewSummary, wishlist, menuState, refreshMenu } = useContext(StoreContext);
  const offers = useCoupons();
  const welcome = offers.find(offer => offer.code === "NEW20" && offer.firstOrderOnly);
  const giftOffer = !welcome && offers.find(offer => offer.type === "gift");
  const [ranks,setRanks] = useState(new Map());
  useEffect(()=>{
    const controller = new AbortController();
    axios.get(url + "/api/order/home",{signal:controller.signal,timeout:8000})
      .then(({data}) => {
        if (data.success && Array.isArray(data.data?.bestsellers)) {
          setRanks(new Map(data.data.bestsellers.map((id,i)=>[id,i])));
        }
      }).catch(()=>{});
    return ()=>controller.abort();
  },[url]);
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const sort = SORTS.some((option) => option.key === params.get("sort")) ? params.get("sort") : "featured";
  const favOnly = params.get("favourites") === "1";
  const availableOnly = params.get("available") === "1";
  const priceBand = params.get("price") || "all";
  const active = params.get("category") || "All";

  const shelf = active === FRIDGE && groups.includes(params.get("shelf")) ? params.get("shelf") : "All";
  const rail = useRef(null);
  useEffect(() => {
    const list = rail.current;
    const tab = list.querySelector('[aria-pressed="true"]');
    if (!tab) return;
    if (list.scrollWidth > list.clientWidth) {
      list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
    } else {
      list.scrollTop = tab.offsetTop - (list.clientHeight - tab.offsetHeight) / 2;
    }
  }, [active]);

  const updateFilter = (name, value, replace = false) => {
    const next = new URLSearchParams(params);
    if (name === "category") next.delete("shelf");
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace, preventScrollReset: true });
  };

  const setCategory = (category) => updateFilter("category", category === "All" ? "" : category);

  const hasQuery = !!query.trim();
  const searchIndex = useMemo(() => hasQuery ? indexFoodSearch(food_list) : [], [food_list,hasQuery]);
  const searchScores = useMemo(() => scoreFoodSearch(searchIndex, query), [searchIndex, query]);

  const shown = useMemo(() => {
    const searching = /[\p{L}\p{N}]/u.test(query.slice(0, 120));
    let list = food_list.filter((f) => {
      if (active !== "All" && f.category !== active) return false;
      if (shelf !== "All" && fridgeGroup(f) !== shelf) return false;
      if (favOnly && !wishlist.includes(String(f._id))) return false;
      if (availableOnly && f.available === false) return false;
      const p = f.halfPrice ?? f.price;
      if (priceBand === "low" && p >= 50) return false;
      if (priceBand === "mid" && (p < 50 || p > 150)) return false;
      if (priceBand === "high" && p <= 150) return false;
      if (searching && !searchScores.has(f)) return false;
      return true;
    });
    switch (sort) {
      case "featured":
        list = featuredMenu(list, searchScores);
        break;
      case "price-asc":
        list = [...list].sort((a, b) => (a.halfPrice ?? a.price) - (b.halfPrice ?? b.price));
        break;
      case "price-desc":
        list = [...list].sort((a, b) => (b.halfPrice ?? b.price) - (a.halfPrice ?? a.price));
        break;
      case "name":
        list = [...list].sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "rating":
        list = [...list].sort((a, b) =>
          (reviewSummary[String(b._id)]?.avg || 0) - (reviewSummary[String(a._id)]?.avg || 0)
        );
        break;
      default:
        list = [...list].sort((a, b) => (searchScores.get(b) || 0) - (searchScores.get(a) || 0) || Number(a.available === false) - Number(b.available === false) || (ranks.get(a._id) ?? Infinity) - (ranks.get(b._id) ?? Infinity) || Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller)));
    }
    return list;
  }, [food_list, active, shelf, query, sort, reviewSummary, favOnly, availableOnly, priceBand, wishlist, searchScores, ranks]);

  return (
    <div className="menu-page">
      <header className="menu-hero">
        <div>
          <p>Apna Baithak · Pure vegetarian</p>
          <h1>Explore the menu</h1>
          <div className="offer-space">{welcome ? <div className="menu-offer"><strong>First order · 20% off up to ₹500</strong><span>Use NEW20 on ₹100+ food subtotal. Eligible customers only.</span></div> :
            giftOffer ? <div className="menu-offer"><strong>Free food with your order</strong><span>Explore {giftOffer.code} in your cart after adding dishes.</span></div> : <p className="offer-default">Choose your favourites for pickup or delivery.</p>}</div>
        </div>
        <HomeSearch foods={food_list} value={query} onType={q=>updateFilter("q",q,true)}
          onSearch={q=>setParams({q},{preventScrollReset:true})} />
      </header>

      <nav aria-label="Browse menu categories" style={{display:"flex",flexWrap:"wrap",gap:12,marginBlock:16}}>
        {discoverPages.map(page=><Link key={page.path} to={page.path}>{page.label}</Link>)}
      </nav>
      <div className="menu-catalog">
        <aside ref={rail} className="menu-categories" aria-label="Dish categories">
          <button type="button" aria-pressed={active === "All"} onClick={() => setCategory("All")}>
            <span className="menu-all-image" aria-hidden="true">✦</span>
            <span>All dishes</span>
          </button>
          {menu_list.map(({ menu_name, menu_image }) => (
            <button key={menu_name} type="button" aria-pressed={active === menu_name} onClick={() => setCategory(menu_name)}>
              <img src={menu_image} width="46" height="46" alt="" loading="lazy" fetchPriority="low" />
              <span>{menu_name}</span>
            </button>
          ))}
        </aside>

        <section aria-labelledby="menu-results-heading" className="menu-results">
          <div className="menu-results-head">
            <div>
              <h2 id="menu-results-heading">{active === "All" ? "All dishes" : active}</h2>
              {["ready", "cached","revalidating"].includes(menuState) && <p role="status">{shown.length} {shown.length === 1 ? "item" : "items"}</p>}
            </div>
            <div className="menu-filters">
              <button type="button" aria-pressed={availableOnly} onClick={() => updateFilter("available", availableOnly ? "" : "1")}>Available now</button>
              <button type="button" aria-pressed={favOnly} onClick={() => updateFilter("favourites", favOnly ? "" : "1")}>Favourites</button>
              <select aria-label="Price range" value={priceBand} onChange={(event) => updateFilter("price", event.target.value === "all" ? "" : event.target.value)}>
                <option value="all">Any price</option>
                <option value="low">Under ₹50</option>
                <option value="mid">₹50–150</option>
                <option value="high">Above ₹150</option>
              </select>
              <select aria-label="Sort dishes" value={sort} onChange={(event) => updateFilter("sort", event.target.value === "featured" ? "" : event.target.value)}>
                {SORTS.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
          </div>

          {active === FRIDGE && <p className="pack-guide">Choose a pack size · Prices are per bottle, jar or pack</p>}
          {active === FRIDGE && <FridgeTabs active={shelf} select={group => updateFilter("shelf", group === "All" ? "" : group)} />}
          {menuState === "loading" ? (
            <div className="home-skeleton menu-grid" role="status" aria-label="Loading dishes">{[1,2,3,4].map(n=><div key={n}/>)}</div>
          ) : menuState === "error" ? (
            <div className="menu-empty" role="status"><p>Could not load the menu.</p><button type="button" onClick={refreshMenu}>Try again</button></div>
          ) : shown.length === 0 ? (
            <div className="menu-empty">
              <p>{food_list.length ? (query.trim() ? "No matching dishes. Try a shorter dish name or clear the filters." : "No dishes match these filters.") : "The menu is empty right now."}</p>
              {food_list.length > 0 && <button type="button" onClick={() => setParams({}, { preventScrollReset: true })}>Clear filters</button>}
            </div>
          ) : (
            <div className="menu-grid">
              {shown.map((item,index) => (
                <FoodItem priority={index<4} key={item._id} image={item.image} name={item.name} desc={item.description} price={item.price} id={item._id} food={{...item,bestSeller:ranks.get(item._id)<8,salesRank:true}} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Menu;
