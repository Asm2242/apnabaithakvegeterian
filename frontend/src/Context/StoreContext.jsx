import {connect,listen} from "../live.mjs";
import { dishPhotos } from "../lib/dishPhotos";
import { portionPrice } from "../lib/portions";
import axios from "axios";
import { createContext, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { isCustomerApp, loadSavedMenu, saveMenu, cartTap } from "../lib/customerApp";
import { menu_list } from "../assets/assets";
// eslint-disable-next-line react-refresh/only-export-components
export const StoreContext = createContext(null);
import PropTypes from "prop-types";

window.__menuMounted = true;
const initialMenu = window.__menuRequest;
const firstDishes = window.__initialDishes;
delete window.__menuRequest;
delete window.__initialDishes;

const StoreContextProvider = (props) => {
  const url = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const [food_list, setFoodList] = useState(()=>firstDishes || loadSavedMenu() || []);
  const [menuState, setMenuState] = useState(food_list.length?"revalidating":"loading");
  const menuRequest = useRef(0);
  const loaded = useRef(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const orderingOffline = menuState==="cached" || (isCustomerApp && (!online || menuState === "loading" || menuState === "error"));
  const [reviewSummary, setReviewSummary] = useState({});
  // cart key: "<foodId>__<Size>" so Half/Full/Small/Regular stay separate
  // guests keep their cart in localStorage so a refresh does not wipe it
  const [cartItems, setCartItems] = useState(() => {
    if (localStorage.getItem("token")) return {};
    try {
      return JSON.parse(localStorage.getItem("ab_guest_cart") || "{}");
    } catch {
      return {};
    }
  });
  const [cartReady, setCartReady] = useState(() => !localStorage.getItem("token"));
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  // global login popup (navbar + auto-open at checkout)
  const [showLogin, setShowLogin] = useState(false);
  const [themePreference, setPreference] = useState(document.documentElement.dataset.preference || "system");
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  // wishlist (food _ids, local)
  const [wishlist, setWishlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ab_wishlist") || "[]");
    } catch {
      return [];
    }
  });
  const [useBalance, setUseBalance] = useState(false);
  const [cartPin, setCartPin] = useState(null);
  useEffect(() => {
    if (cartReady && !Object.values(cartItems).some(qty => qty > 0)) {
      setUseBalance(false);
      setCoupon(null);
      localStorage.removeItem("ab_coupon_v3");
      setCartPin(null);
    }
  }, [cartReady, cartItems]);

  // applied coupon { code, discount }
  const [coupon, setCoupon] = useState(() => {
    try {
      localStorage.removeItem("ab_coupon");
      localStorage.removeItem("ab_coupon_v2");
      return JSON.parse(localStorage.getItem("ab_coupon_v3") || "null");
    } catch {
      return null;
    }
  });
  const [phone, setPhone] = useState(localStorage.getItem("ab_phone") || "");
  const [phoneVerified, setPhoneVerified] = useState(
    localStorage.getItem("ab_phone_verified") === "1"
  );

  const priceFor = (food, size) => portionPrice(food, size) ?? 0;
  const [stock, setStock] = useState(null);
  const [watchBusy,setWatchBusy] = useState(false);
  const stockIds = token && stock?.token === token ? stock.ids : [];
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    axios.get(url+"/api/food/stock-alerts",{headers:{token},signal:controller.signal,timeout:8000})
      .then(({data})=>{
        if (!controller.signal.aborted && Array.isArray(data.ids)) setStock(prev => prev?.token === token ? prev : {token,ids:data.ids});
      }).catch(()=>{});
    return ()=>controller.abort();
  },[token,url]);
  async function watchStock(dish,enabled) {
    if (!token) { setShowLogin(true); return; }
    if (watchBusy) return;
    setWatchBusy(true);
    try {
      const {data} = await axios.post(url+"/api/food/stock-alerts",{dish,enabled},{headers:{token},timeout:8000});
      if (!data.success || !Array.isArray(data.ids)) return toast.error(data.message || "Could not save alert.");
      setStock({token,ids:data.ids});
      toast.success(enabled ? "We’ll let you know in your inbox when it’s back." : "Stock alert removed.");
    } catch { toast.error("Could not change your stock alert. Please try again."); }
    finally { setWatchBusy(false); }
  }

  const isPizza = (food) => !!food?.isPizza;
  const hasHalfFull = (food) =>
    !isPizza(food) && food?.halfPrice != null && food?.fullPrice != null;
  const defaultSize = (food) =>
    isPizza(food) ? "Small" : hasHalfFull(food) ? "Half" : "Regular";
  const sizesFor = (food) =>
    isPizza(food) ? ["Small", "Regular"] : ["Half", "Full"];

  const cartKey = (id, size) => `${id}__${size}`;

  const addToCart = async (itemId, size = "Regular") => {
    if (!cartReady) return false;
    if (orderingOffline) {
      toast.info("Reconnect to update your cart.", { toastId: "offline-cart" });
      return false;
    }
    if (coupon && coupon.type !== "gift") applyCoupon(null);
    const key = cartKey(itemId, size);
    setCartItems((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
    if (token) {
      try {
        const { data } = await axios.post(url + "/api/cart/add", { itemId: key }, { headers: { token }, timeout: 10000 });
        if (!data?.success) throw new Error(data?.message || "Cart update failed");
      } catch (error) {
        // server rejected it — undo the optimistic update
        setCartItems((prev) => {
          const next = { ...prev };
          if (next[key] > 1) next[key] -= 1;
          else delete next[key];
          return next;
        });
        console.error("Could not sync cart:", error.message);
        return false;
      }
    }
    cartTap();
    return true;
  };

  const removeFromCart = async (itemId, size = "Regular") => {
    if (!cartReady) return false;
    if (orderingOffline) {
      toast.info("Reconnect to update your cart.", { toastId: "offline-cart" });
      return false;
    }
    if (coupon && coupon.type !== "gift") applyCoupon(null);
    const key = cartKey(itemId, size);
    setCartItems((prev) => {
      const next = { ...prev };
      if (next[key] > 1) next[key] -= 1;
      else delete next[key];
      return next;
    });
    if (token) {
      try {
        const { data } = await axios.post(url + "/api/cart/remove", { itemId: key }, { headers: { token }, timeout: 10000 });
        if (!data?.success) throw new Error("Cart update failed");
      } catch (error) {
        // server rejected it — undo the optimistic update
        setCartItems((prev) => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
        console.error("Could not sync cart:", error.message);
        return false;
      }
    }
    return true;
  };

  // split a cart key back into food + size
  const parseKey = (key) => {
    const i = key.lastIndexOf("__");
    if (i === -1) return { id: key, size: "Regular" };
    return { id: key.slice(0, i), size: key.slice(i + 2) };
  };

  const getTotalCartAmount = () => {
    let totalAmount = 0;
    for (const key in cartItems) {
      const { id, size } = parseKey(key);
      const foodItem = food_list.find((item) => String(item._id) === id);
      if (foodItem) {
        totalAmount += cartItems[key] * priceFor(foodItem, size);
      }
    }
    return totalAmount;
  };

  // dish photo: Cloudinary full URL as-is, else backend /images/ file
  const imgUrl = (image) => {
    if (!image) return "";
    if (Object.hasOwn(dishPhotos, image)) return dishPhotos[image];
    if (/^https?:\/\//.test(image)) return image;
    return url + "/images/" + image;
  };
  const cartLines = () => {
    return Object.entries(cartItems).map(([key, qty]) => {
      const { id, size } = parseKey(key);
      return { foodId: id, size, qty };
    });
  };

  // expired / invalid token → drop it so the login gate comes back cleanly
  const handleApiData = useCallback((data) => {
    if (data && !data.success && /expired|not authorized|login again/i.test(data.message || "")) {
      localStorage.removeItem("token");
      setToken("");
      setCartReady(true);
      setCartPin(null);
      setCartItems({});
    }
    return data;
  }, []);

  const fetchFoodList = useCallback(async () => {
    const generation = ++menuRequest.current;
    try {
      const { data } = await axios.get(url + "/api/food/list", { timeout: 10000 });
      if (generation!==menuRequest.current) return;
      if (!data?.success || !Array.isArray(data.data)) throw new Error("Menu unavailable");
      loaded.current = true;
      setFoodList(data.data);
      setMenuState("ready");
    } catch (error) {
      if (generation!==menuRequest.current) return;
      const snapshot = loadSavedMenu();
      if (snapshot) {
        setFoodList(snapshot);
        setMenuState("cached");
      } else setMenuState("error");
      console.error("Could not load menu:", error.message);
    }
  }, [url]);

  useEffect(()=>{
    if (menuState==="ready") saveMenu(food_list);
  },[food_list,menuState]);

  useEffect(()=>{
    const off = listen(({type,id,food})=>{
      if (type==="ready" || type==="resync") {loaded.current=false;fetchFoodList();}
      if (type!=="menu") return;
      if (!loaded.current) { fetchFoodList(); return; }
      menuRequest.current++;
      setFoodList(rows=>!food ? rows.filter(row=>row._id!==id) :
        rows.some(row=>row._id===id) ? rows.map(row=>row._id===id?food:row) : [...rows,food]);
    });
    const disconnect = connect(url,"customer",token,()=>{
      if (token && localStorage.getItem("token")===token) {
        handleApiData({success:false,message:"Login again"});
        setCartReady(true);
        toast.info("Your session ended. Please sign in again.");
      }
    });
    return ()=>{off();disconnect();};
  },[url,token,fetchFoodList,handleApiData]);

  useEffect(() => {
    const reconnect = () => { setOnline(true); fetchFoodList(); };
    const disconnect = () => setOnline(false);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, [fetchFoodList]);

  const fetchReviewSummary = useCallback(async () => {
    try {
      const res = await axios.get(url + "/api/review/summary");
      if (res.data?.success) setReviewSummary(res.data.data || {});
    } catch {
      setReviewSummary({});
    }
  }, [url]);

  const loadCartData = useCallback(async (tok, guestCart = {}) => {
    // The cart API adds one serving per call and updates a whole document.
    // Keep writes sequential so one serving never overwrites another.
    setCartReady(false);
    try {
      try {
        for (const [itemId, qty] of Object.entries(guestCart)) {
          if (!Number.isSafeInteger(qty) || qty <= 0) continue;
          for (let i = 0; i < qty; i++) {
            const { data } = await axios.post(url + "/api/cart/add", { itemId }, { headers: { token: tok }, timeout: 8000 });
            if (!data.success) throw new Error("Cart sync failed");
          }
        }
      } catch {
        toast.warn("Some dishes could not be added. Please check your cart.");
      }
      const response = await axios.post(
        url + "/api/cart/get",
        {},
        { headers: { token: tok }, timeout: 10000 }
      );
      if (localStorage.getItem("token") !== tok) return;
      handleApiData(response.data);
      setCartItems(response.data?.cartData || {});
    } catch (error) {
      console.error("Could not load cart:", error.message);
      toast.error("Could not refresh the cart. Please reload before ordering.");
    } finally {
      if ((localStorage.getItem("token")||"")===tok) setCartReady(true);
    }
  }, [url, handleApiData]);

  // ---- OTP (Indian mobiles, +91) ----
  const requestOtp = async (mobile) => {
    const response = await axios.post(
      url + "/api/otp/request",
      { phone: mobile },
      { headers: { token } }
    );
    return handleApiData(response.data);
  };

  const verifyOtp = async (mobile, otp) => {
    const response = await axios.post(
      url + "/api/otp/verify",
      { phone: mobile, otp },
      { headers: { token } }
    );
    const data = handleApiData(response.data);
    if (data.success) {
      setPhone(mobile);
      setPhoneVerified(true);
      localStorage.setItem("ab_phone", mobile);
      localStorage.setItem("ab_phone_verified", "1");
    }
    return data;
  };

  const clearPhone = () => {
    setPhone("");
    setPhoneVerified(false);
    localStorage.removeItem("ab_phone");
    localStorage.removeItem("ab_phone_verified");
  };

  useLayoutEffect(() => {
    const device = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      const next = themePreference === "system" ? (device.matches ? "dark" : "light") : themePreference;
      document.documentElement.dataset.theme = next;
      document.querySelector('meta[name="theme-color"]').content = next === "dark" ? "#251a14" : "#ffffff";
      setTheme(next);
    };
    document.documentElement.dataset.preference = themePreference;
    update();
    if (themePreference !== "system") return;
    if (device.addEventListener) {
      device.addEventListener("change", update);
      return () => device.removeEventListener("change", update);
    }
    device.addListener(update);
    return () => device.removeListener(update);
  }, [themePreference]);

  // guests: persist cart locally; logged-in users keep it on the server
  useEffect(() => {
    if (!token && cartReady) localStorage.setItem("ab_guest_cart", JSON.stringify(cartItems));
  }, [cartItems, token, cartReady]);

  const chooseTheme = (preference) => {
    setPreference(preference);
    if (preference === "system") localStorage.removeItem("ab_color_preference");
    else localStorage.setItem("ab_color_preference", preference);
  };

  // keep guest cart from leaking into a logged-in session (and vice versa)
  const updateToken = (tok) => {
    setUseBalance(false);
    if (!tok) setCartPin(null);
    if (tok) localStorage.setItem("token",tok); else localStorage.removeItem("token");
    setToken(tok);
    if (tok) localStorage.removeItem("ab_guest_cart");
    else { setCartReady(true); setCartItems({}); clearPhone(); applyCoupon(null); }
  };

  const toggleWish = (id) => {
    setWishlist((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem("ab_wishlist", JSON.stringify(next));
      return next;
    });
  };

  const applyCoupon = (c) => {
    setCoupon(c);
    if (c) localStorage.setItem("ab_coupon_v3", JSON.stringify(c));
    else localStorage.removeItem("ab_coupon_v3");
  };

  useEffect(() => {
    async function loadData() {
      const initialToken = localStorage.getItem("token");
      // Never replace an SSE-triggered refresh with the older first paint.
      if (!initialMenu) fetchFoodList();
      else initialMenu.then(rows=>{
        if (menuRequest.current) return;
        if (!rows) return fetchFoodList();
        setFoodList(rows);
        setMenuState("ready");
      });
      fetchReviewSummary();
      if (initialToken && initialToken === localStorage.getItem("token")) {
        setToken(initialToken);
        await loadCartData(initialToken);
      } else if (initialToken) setCartReady(true);
    }
    loadData();
  }, [fetchFoodList, loadCartData, fetchReviewSummary]);

  useEffect(()=>{
    function sync(event) {
      if (event.key!==null && event.key!=="token") return;
      const next = localStorage.getItem("token") || "";
      if (next===token) return;
      setCartItems({});
      setToken(next);
      setUseBalance(false);
      setCartPin(null);
      if (next) { setShowLogin(false); loadCartData(next); }
      else {setCartReady(true);clearPhone();setCoupon(null);}
    }
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[token,loadCartData]);

  const contextValue = {
    url,
    imgUrl,
    food_list,
    menuState,
    orderingOffline,
    refreshMenu: fetchFoodList,
    menu_list,
    reviewSummary,
    refreshReviews: fetchReviewSummary,
    cartItems,
    cartReady,
    addToCart,
    removeFromCart,
    getTotalCartAmount,
    cartLines,
    parseKey,
    priceFor,
    isPizza,
    hasHalfFull,
    defaultSize,
    sizesFor, stockIds, watchStock, watchBusy,
    token,
    setToken: updateToken,
    showLogin,
    setShowLogin,
    theme,
    themePreference,
    chooseTheme,
    wishlist,
    toggleWish,
    coupon,
    useBalance, setUseBalance, cartPin, setCartPin,
    applyCoupon,
    loadCartData,
    setCartItems,
    phone,
    phoneVerified,
    requestOtp,
    verifyOtp,
    clearPhone,
  };

  return (
    <StoreContext.Provider value={contextValue}>
      {props.children}
    </StoreContext.Provider>
  );
};

StoreContextProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

export default StoreContextProvider;
