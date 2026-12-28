import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../../components/Icon";
import PropTypes from "prop-types";
import { useNavigate } from "react-router-dom";
import { indexFoodSearch, scoreFoodSearch } from "../../lib/foodSearch";
import { readSearchHistory, recordSearch, saveSearchHistory } from "../../lib/searchHistory";

export default function HomeSearch({ foods, value, onSearch, onType }) {
  const [draft, setQuery] = useState("");
  const query = value ?? draft;
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState(readSearchHistory);
  const form = useRef(null);
  const input = useRef(null);
  const navigate = useNavigate();
  const term = query.trim();
  const searching = open && !!term;
  const index = useMemo(() => searching ? indexFoodSearch(foods) : [], [foods, searching]);
  const suggestions = useMemo(() => {
    if (!open) return [];
    const matches = term
      ? [...scoreFoodSearch(index, term)].sort((a, b) => b[1] - a[1]).map(([food]) => food)
      : foods.filter((food) => food.bestSeller);
    const names = matches.filter((food) => food.available !== false).map((food) => food.name);
    return [...new Set(names)].slice(0, 5);
  }, [foods, index, term, open]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event) => {
      if (!form.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  const search = (value) => {
    setRecent(recordSearch(value));
    setOpen(false);
    if (onSearch) return onSearch(value);
    navigate(`/menu?${new URLSearchParams({ q: value })}`);
  };

  const submit = (event) => {
    event.preventDefault();
    if (term) search(term);
    else {
      setOpen(true);
      input.current?.focus();
    }
  };

  return (
    <form className="home-menu-search" ref={form} onSubmit={submit}
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          input.current?.focus();
          setOpen(false);
        }
      }}>
      <button type="submit" aria-label="Search menu"><Icon name="search" size={21}/></button>
      <input ref={input} type="search" aria-label="Search the menu" maxLength={120} autoComplete="off"
        aria-controls={open ? "home-search-card" : undefined}
        placeholder="Search for thali, पनीर, momos…" value={query}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={(event) => { if (onType) onType(event.target.value); else setQuery(event.target.value); setOpen(true); }} />

      {open && (
        <div id="home-search-card" className="home-search-card">
          {!term && recent.length > 0 && (
            <section aria-labelledby="recent-food-searches">
              <div className="home-search-card-heading">
                <h3 id="recent-food-searches">Recent searches</h3>
                <button type="button" onClick={() => {
                  saveSearchHistory([]);
                  setRecent([]);
                  input.current?.focus();
                }}>Clear history</button>
              </div>
              <ul>{recent.map((value) => <li key={value}><button type="button" onClick={() => search(value)}>{value}</button></li>)}</ul>
            </section>
          )}
          <section aria-labelledby="suggested-food-searches">
            <h3 id="suggested-food-searches">{term ? "Suggested dishes" : "Try these dishes"}</h3>
            {suggestions.length > 0
              ? <ul>{suggestions.map((name) => <li key={name}><button type="button" onClick={() => search(name)}>{name}</button></li>)}</ul>
              : <p>{term ? "No suggestions. Press Enter to search the menu." : "Type a dish name to search the menu."}</p>}
          </section>
        </div>
      )}
    </form>
  );
}

HomeSearch.propTypes = { value:PropTypes.string,onSearch:PropTypes.func,onType:PropTypes.func,foods: PropTypes.array.isRequired };
