import { WalletContext, useWalletState } from "./lib/useRewards";
import AndroidUpdate from "./components/AndroidUpdate";
import { lazy, Suspense, useCallback, useContext, useEffect, useState } from "react";
import Home from "./pages/Home/Home";
import SearchHead from "./components/SearchHead";
import Splash from "./components/Splash/Splash";
import { shouldShowIntro, rememberIntro } from "./components/Splash/introSession";
import Photos from "./pages/Photos/Photos";
import Footer from "./components/Footer/Footer";
import Feedback from "./components/Feedback/Feedback";
import Navbar from "./components/Navbar/Navbar";
import { Route, Routes, useLocation } from "react-router-dom";
import Wishlist from "./pages/Wishlist/Wishlist";
import LoginPopup from "./components/LoginPopup/LoginPopup";
import ExistingCustomerNamePrompt from "./components/LoginPopup/ExistingCustomerNamePrompt";
import Menu from "./pages/Menu/Menu";
import Discover from "./pages/Discover/Discover";
import { discoverPages } from "./lib/discoverPages";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { StoreContext } from "./Context/StoreContext";
import ScrollTop from "./components/ScrollTop/ScrollTop";
import NotFound from "./pages/NotFound/NotFound";
import MobileCartBar from "./components/MobileCartBar/MobileCartBar";

const Cart = lazy(() => import("./pages/Cart/Cart"));
const PlaceOrder = lazy(() => import("./pages/PlaceOrder/PlaceOrder"));
const Profile = lazy(() => import("./pages/Profile/Profile"));
const OrderSuccess = lazy(() => import("./pages/OrderSuccess/OrderSuccess"));
const Verify = lazy(() => import("./pages/Verify/Verify"));
const About = lazy(() => import("./pages/About/About"));
const Contact = lazy(() => import("./pages/Contact/Contact"));
const FoodDetail = lazy(() => import("./pages/FoodDetail/FoodDetail"));

const Developer = lazy(() => import("./pages/Developer/Developer"));
const Inbox = lazy(() => import("./pages/Inbox/Inbox"));
const PublicFeedback = lazy(() => import("./pages/Reviews/PublicFeedback"));
const Reviews = lazy(() => import("./pages/Reviews/Reviews"));
const MyOrders = lazy(() => import("./pages/MyOrders/MyOrders"));
const Track = lazy(() => import("./pages/Track/Track"));

const App = () => {
  const { showLogin, setShowLogin, theme, menuState, orderingOffline, refreshMenu } = useContext(StoreContext);
  const { pathname } = useLocation();
  const wallet = useWalletState(pathname);
  const [showSplash, setShowSplash] = useState(() => shouldShowIntro(pathname));
  useEffect(() => {
    if (!showSplash) return;
    rememberIntro();
    if (pathname !== "/") setShowSplash(false);
  }, [showSplash, pathname]);
  const finishSplash = useCallback(() => {
    rememberIntro();
    setShowSplash(false);
  }, []);

  return (
    <WalletContext.Provider value={wallet}>
      <SearchHead/>
      {/* Decorative intro only; navigation, live menu and content mount immediately. */}
      {showSplash && pathname === "/" && <Splash onDone={finishSplash} />}
      <ToastContainer theme={theme} />
      <AndroidUpdate />
      {showLogin ? <LoginPopup setShowLogin={setShowLogin} /> : <ExistingCustomerNamePrompt />}
      <Navbar setShowLogin={setShowLogin} />
      <main className="app" id="main-content">
        {orderingOffline && (
          <div className="app-connection">
            <span role="status">{menuState === "loading" ? "Checking the live menu…" : ["cached", "ready"].includes(menuState) ? "Showing your last loaded menu. Reconnect to order." : "Menu connection unavailable."}</span>
            <button type="button" onClick={refreshMenu} disabled={menuState === "loading"}>Try again</button>
          </div>
        )}
        <Suspense fallback={<p className="page-wait" role="status">Loading page…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/order" element={<PlaceOrder />} />
            <Route path="/inbox" element={<Inbox />} />
            <Route path="/feedback" element={<PublicFeedback />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/myorders" element={<MyOrders />} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/track/:id" element={<Track />} />
            <Route path="/menu" element={<Menu />} />
            {discoverPages.map(page => <Route key={page.path} path={page.path} element={<Discover page={page}/>}/>)}
            <Route path="/food/:id" element={<FoodDetail />} />
            <Route path="/developer" element={<Developer />} />
            <Route path="/about" element={<About />} />
            <Route path="/photos" element={<Photos />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/success/:id" element={<OrderSuccess />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <ScrollTop />
      <MobileCartBar />
      {["/contact", "/feedback"].includes(pathname) && <Feedback />}
      <Footer />
    </WalletContext.Provider>
  );
};

export default App;
