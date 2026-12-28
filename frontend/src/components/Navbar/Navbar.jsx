import {listen} from "../../live.mjs";
import { useWallet } from "../../lib/useRewards";
import axios from "axios";
import { toast } from "react-toastify";
import { isCustomerApp, shareRestaurant } from "../../lib/customerApp";
import { useContext, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { assets } from "../../assets/assets";
import { StoreContext } from "../../Context/StoreContext";
import { disableDevicePush } from "../../lib/devicePush";
import HomeSearch from "../../pages/Home/HomeSearch";
import Icon from "../Icon";
import "./Navbar.css";
import PropTypes from "prop-types";

const NAV_LINKS = [
  ["/", "Home"],
  ["/menu", "Menu"],
  ["/about", "About"],
  ["/contact", "Contact us"],
  ["/myorders", "My Orders"],
];

const Navbar = ({ setShowLogin }) => {

  const [unread, setUnread] = useState(null);
  const { food_list, cartItems, token, url, setToken, themePreference, chooseTheme } = useContext(StoreContext);
  const navigate = useNavigate();
  const {balance} = useWallet();
  const available = Number.isFinite(balance) ? "₹" + balance.toLocaleString("en-IN") : "…";
  const location = useLocation();
  const drawer = useRef(null);
  useEffect(() => { drawer.current?.close(); }, [location.key]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const check = () => axios.get(`${url}/api/inbox/unread`, { headers: { token }, signal: controller.signal, timeout: 8000 })
      .then(({ data }) => {
        if (data.success && !controller.signal.aborted) setUnread({ token, count: data.unread });
      }).catch(() => {});
    check();
    const off = listen(({type})=>{if(["ready","resync","message"].includes(type)) check();});
    window.addEventListener("apna-inbox-change", check);
    return () => {
      controller.abort();
      off();
      window.removeEventListener("apna-inbox-change", check);
    };
  }, [url, token]);
  const unreadCount = unread?.token === token ? unread.count : 0;

  const cartCount = Object.values(cartItems || {}).reduce((a, b) => a + (b || 0), 0);

  const logout = () => {
    disableDevicePush(url, token).catch(() => {});
    localStorage.removeItem("token");
    localStorage.removeItem("ab_phone");
    localStorage.removeItem("ab_phone_verified");
    setToken("");

    navigate("/");
  };

  const showTabs = !/^\/(order|track|verify|success)(\/|$)/.test(location.pathname);
  return <>
    <div className="nav-shell"><nav className="navbar" aria-label="Main menu">
      <div className="navbar-brand-group">
        <button type="button" className="hamburger side-menu-trigger" aria-label="Open navigation"
          aria-haspopup="dialog" aria-controls="main-navigation-drawer"
          onClick={() => { drawer.current.showModal(); }}>
          <span /><span /><span />
        </button>
        <Link to="/" className="brand">
          <img className="brand-logo" src={assets.baithakLogo} alt="" />
          <span className="text-logo">
            Apna Baithak
            <span><Icon name="pin" size={14}/> Eldeco City, Lucknow</span>
          </span>
        </Link>
      </div>
      {location.pathname !== "/menu" && <HomeSearch key={location.key} foods={food_list} />}
      <div className="navbar-right">
        <NavLink to="/menu" className="nav-menu">Menu</NavLink>
        <NavLink to="/myorders" className="nav-orders"><Icon name="orders"/>My orders</NavLink>
        <NavLink to="/wishlist" aria-label="Favourites" className="nav-wish"><Icon name="heart" size={22}/></NavLink>
        {token ? <Link to="/profile#wallet" className="nav-wallet" aria-label={"Wallet balance " + available}>
          <Icon name="wallet"/><b>{available}</b>
        </Link> : <button type="button" className="nav-wallet" aria-label="Sign in to see wallet balance" onClick={() => setShowLogin(true)}><Icon name="wallet"/></button>}
        {token ? <Link to="/profile" aria-label="My profile"><Icon name="user"/><span>Profile</span></Link>
         : <button type="button" aria-label="Sign in" onClick={() => setShowLogin(true)}><Icon name="user"/><span>Sign in</span></button>}
        <Link to="/cart" className="cart-link" aria-label={cartCount ? `Cart, ${cartCount} items` : "Cart"}>
          <Icon name="bag"/><span>Cart</span>
          {cartCount > 0 && <b>{cartCount > 99 ? "99+" : cartCount}</b>}
        </Link>
        <NavLink to="/inbox" className="nav-bell" title="Notifications"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}>
          <Icon name="bell" size={22}/>
          {unreadCount > 0 && <small aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</small>}
        </NavLink>
      </div>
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
            <fieldset className="nav-theme">
              <legend>Theme</legend>
              {["system", "light", "dark"].map(mode => (
                <label key={mode}>
                  <input type="radio" name="theme" value={mode}
                    checked={themePreference === mode} onChange={() => chooseTheme(mode)} />
                  <span>{mode[0].toUpperCase() + mode.slice(1)}</span>
                </label>
              ))}
            </fieldset>
            {token ? <button type="button" onClick={() => { drawer.current.close(); logout(); }}>Log out</button>
              : <button type="button" onClick={() => { drawer.current.close(); setShowLogin(true); }}>Sign in</button>}
          </section>
        </div>
      </dialog>
    </nav></div>
    {showTabs && <nav aria-label="Quick links" className="customer-tabs">
      {[
        ["/","home","Home"],["/menu","menu","Menu"],["/cart","bag","Cart"],
        ["/myorders","orders","Orders"],["/profile","user","Profile"],
      ].map(([to,icon,label])=><NavLink key={to} to={to} end>
        <Icon name={icon} size={21}/><span>{label}</span>
        {to==="/cart" && cartCount>0 && <b>{Math.min(99,cartCount)}{cartCount>99?"+":""}</b>}
      </NavLink>)}
    </nav>}
  </>;
};

Navbar.propTypes = {
  setShowLogin: PropTypes.func.isRequired,
};

export default Navbar;
