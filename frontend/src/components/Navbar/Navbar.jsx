import axios from "axios";
import { toast } from "react-toastify";
import { isCustomerApp, shareRestaurant } from "../../lib/customerApp";
import { useContext, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { assets } from "../../assets/assets";
import { StoreContext } from "../../Context/StoreContext";
import { disableDevicePush } from "../../lib/devicePush";
import { recordSearch } from "../../lib/searchHistory";
import "./Navbar.css";
import PropTypes from "prop-types";

const NAV_LINKS = [
  ["/", "Home"],
  ["/menu", "Menu"],
  ["/dairy", "Dairy"],
  ["/about", "About"],
  ["/contact", "Contact us"],
  ["/myorders", "My Orders"],
];

const Navbar = ({ setShowLogin }) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [unread, setUnread] = useState(null);
  const { cartItems, token, url, setToken, theme, toggleTheme } = useContext(StoreContext);
  const navigate = useNavigate();
  const location = useLocation();
  const nav = useRef(null);
  const trigger = useRef(null);
  const drawer = useRef(null);

  const close = () => setSearchOpen(false);
  const toggleSearch = (event) => {
    trigger.current = event.currentTarget;
    setSearchOpen((open) => !open);
  };

  useEffect(() => {
    setSearchOpen(false);
    drawer.current?.close();
  }, [location.key]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && searchOpen) {
        setSearchOpen(false);
        trigger.current?.focus();
      }
    };
    const onOutsideClick = (event) => {
      if (!nav.current?.contains(event.target)) setSearchOpen(false);
    };
    if (searchOpen) {
      window.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onOutsideClick);
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutsideClick);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const check = () => axios.get(`${url}/api/inbox/unread`, { headers: { token }, signal: controller.signal, timeout: 8000 })
      .then(({ data }) => {
        if (data.success && !controller.signal.aborted) setUnread({ token, count: data.unread });
      }).catch(() => {});
    check();
    const timer = setInterval(check, 30000);
    window.addEventListener("apna-inbox-change", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("apna-inbox-change", check);
    };
  }, [url, token]);
  const unreadCount = unread?.token === token ? unread.count : 0;

  const cartCount = Object.values(cartItems || {}).reduce((a, b) => a + (b || 0), 0);
  const themeLabel = theme === "light" ? "Use dark theme" : "Use light theme";

  const doSearch = (event) => {
    event.preventDefault();
    const query = q.trim();
    if (!query) return;
    recordSearch(query);
    navigate(`/menu?q=${encodeURIComponent(query)}`);
    setQ("");
    close();
  };

  const logout = () => {
    disableDevicePush(url, token).catch(() => {});
    localStorage.removeItem("token");
    localStorage.removeItem("ab_phone");
    localStorage.removeItem("ab_phone_verified");
    setToken("");
    close();
    navigate("/");
  };

  return (
    <nav className="navbar" aria-label="Main menu" ref={nav}>
      <div className="navbar-brand-group">
        <button type="button" className="hamburger side-menu-trigger" aria-label={unreadCount > 0 ? `Open navigation, ${unreadCount} unread messages` : "Open navigation"}
          aria-haspopup="dialog" aria-controls="main-navigation-drawer"
          onClick={() => { close(); drawer.current.showModal(); }}>
          <span /><span /><span />
          {unreadCount > 0 && <small className="icon-badge cart-badge" aria-hidden="true">{Math.min(unreadCount, 99)}</small>}
        </button>
        <Link to="/" className="brand" onClick={close}>
          <img className="brand-logo" src={assets.baithakLogo} alt="" />
          <span className="text-logo">
            Apna Baithak
            <span>Pure Veg · Lucknow</span>
          </span>
        </Link>
      </div>
      <div className="navbar-right">
        <NavLink to="/menu" className="navbar-menu-link" onClick={close}>Menu</NavLink>
        <button
          type="button"
          className="nav-icon-btn"
          onClick={toggleSearch}
          aria-label="Search dishes"
          aria-expanded={searchOpen}
          aria-controls={searchOpen ? "navbar-search" : undefined}
        >
          <img src={assets.search_icon} alt="" />
        </button>
        <Link to="/cart" className="nav-icon-btn cart-link" onClick={close} aria-label={cartCount ? `Cart, ${cartCount} items` : "Cart"}>
          <img src={assets.basket_icon} alt="" />
          {cartCount > 0 && <span className="icon-badge cart-badge" aria-hidden="true">{cartCount}</span>}
        </Link>
      </div>
      {searchOpen && (
        <form id="navbar-search" className="navbar-search-bar" onSubmit={doSearch}>
          <input
            autoFocus
            type="search"
            aria-label="Search dishes"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            maxLength={120} placeholder="Search पनीर, momos or thali"
          />
          <button type="submit" className="ns-go">Search</button>
          <button type="button" className="ns-close" aria-label="Close search" onClick={() => { close(); trigger.current?.focus(); }}>×</button>
        </form>
      )}
      <dialog id="main-navigation-drawer" ref={drawer} className="side-menu" aria-labelledby="side-menu-title"
        onClick={(event) => { if (event.target === event.currentTarget) drawer.current.close(); }}>
        <div className="side-menu-body">
          <header><h2 id="side-menu-title">Apna Baithak</h2><button type="button" autoFocus aria-label="Close navigation" onClick={() => drawer.current.close()}>×</button></header>
          <nav aria-label="Explore Apna Baithak">
            {[
              ...NAV_LINKS, ["/profile", "Profile & saved addresses"], ["/wishlist", "Wishlist"],
              ["/cart", "Cart"], ["/inbox", unreadCount > 0 ? `Messages & notifications (${unreadCount})` : "Messages & notifications"], ["/reviews", "Verified dish reviews"],
              ["/feedback", "Customer feedback"],
            ].map(([to, label]) => <NavLink key={to} end={to === "/"} to={to} onClick={() => drawer.current.close()}>{label}</NavLink>)}
            {isCustomerApp && <button type="button" onClick={() => shareRestaurant().catch(() => {
              toast.info("Sharing is unavailable right now.");
            })}>Share Apna Baithak</button>}
          </nav>
          <section className="side-menu-settings" aria-labelledby="drawer-settings">
            <h3 id="drawer-settings">Settings</h3>
            <button type="button" onClick={toggleTheme}>{themeLabel}</button>
            {token ? <button type="button" onClick={() => { drawer.current.close(); logout(); }}>Log out</button>
              : <button type="button" onClick={() => { drawer.current.close(); setShowLogin(true); }}>Sign in</button>}
          </section>
        </div>
      </dialog>
    </nav>
  );
};

Navbar.propTypes = {
  setShowLogin: PropTypes.func.isRequired,
};

export default Navbar;
