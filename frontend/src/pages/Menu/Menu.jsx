import { useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import FoodItem from "../../components/FoodItem/FoodItem";
import "./Menu.css";

const SORTS = [
  { key: "popular", label: "Popular" },
  { key: "price-asc", label: "Price, low to high" },
  { key: "price-desc", label: "Price, high to low" },
  { key: "name", label: "Name, A to Z" },
  { key: "rating", label: "Top rated" },
];

const Menu = () => {
  const { food_list, menu_list, reviewSummary, wishlist } = useContext(StoreContext);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || "");
  const [sort, setSort] = useState(
    SORTS.some((s) => s.key === params.get("sort")) ? params.get("sort") : "popular"
  );
  const [favOnly, setFavOnly] = useState(false);
  const [priceBand, setPriceBand] = useState("all");

  const urlQuery = params.get("q") || "";
  // navbar search se aayi query bhi uthao
  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  const active = params.get("category") || "All";
  const setCategory = (c) => {
    if (c === "All") params.delete("category");
    else params.set("category", c);
    setParams(params);
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = food_list.filter((f) => {
      if (active !== "All" && f.category !== active) return false;
      if (favOnly && !wishlist.includes(String(f._id))) return false;
      const p = f.halfPrice ?? f.price;
      if (priceBand === "low" && p >= 50) return false;
      if (priceBand === "mid" && (p < 50 || p > 150)) return false;
      if (priceBand === "high" && p <= 150) return false;
      if (q && !`${f.name} ${f.description || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    switch (sort) {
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
        list = [...list].sort((a, b) => (b.bestSeller ? 1 : 0) - (a.bestSeller ? 1 : 0));
    }
    return list;
  }, [food_list, active, query, sort, reviewSummary, favOnly, priceBand, wishlist]);

  return (
    <div className="menu-page">
      <header className="menu-hero">
        <div>
          <p>Apna Baithak · Pure vegetarian</p>
          <h1>Explore the menu</h1>
        </div>
        <label className="menu-search">
          <span>Search dishes</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try paneer or thali" />
        </label>
      </header>

      <div className="menu-catalog">
        <aside className="menu-categories" aria-label="Dish categories">
          <button type="button" aria-pressed={active === "All"} onClick={() => setCategory("All")}>
            <span className="menu-all-image" aria-hidden="true">✦</span>
            <span>All dishes</span>
          </button>
          {menu_list.map(({ menu_name, menu_image }) => (
            <button key={menu_name} type="button" aria-pressed={active === menu_name} onClick={() => setCategory(menu_name)}>
              <img src={menu_image} alt="" loading="lazy" />
              <span>{menu_name}</span>
            </button>
          ))}
        </aside>

        <section aria-labelledby="menu-results-heading" className="menu-results">
          <div className="menu-results-head">
            <div>
              <h2 id="menu-results-heading">{active === "All" ? "All dishes" : active}</h2>
              <p role="status">{shown.length} {shown.length === 1 ? "dish" : "dishes"}</p>
            </div>
            <div className="menu-filters">
              <button type="button" aria-pressed={favOnly} onClick={() => setFavOnly((previous) => !previous)}>Favourites</button>
              <select aria-label="Price range" value={priceBand} onChange={(event) => setPriceBand(event.target.value)}>
                <option value="all">Any price</option>
                <option value="low">Under ₹50</option>
                <option value="mid">₹50–150</option>
                <option value="high">Above ₹150</option>
              </select>
              <select aria-label="Sort dishes" value={sort} onChange={(event) => setSort(event.target.value)}>
                {SORTS.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
          </div>

          {shown.length === 0 ? (
            <div className="menu-empty">
              <p>No dishes match these filters.</p>
              <button type="button" onClick={() => { setQuery(""); setPriceBand("all"); setFavOnly(false); setParams({}); }}>Clear filters</button>
            </div>
          ) : (
            <div className="menu-grid">
              {shown.map((item) => (
                <FoodItem key={item._id} image={item.image} name={item.name} desc={item.description} price={item.price} id={item._id} food={item} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default Menu;
