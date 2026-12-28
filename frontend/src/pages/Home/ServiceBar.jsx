import {watchConfig} from "../../lib/watchConfig";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import PropTypes from "prop-types";
import Icon from "../../components/Icon";
import { StoreContext } from "../../Context/StoreContext";
import { savedDeliveryPin, useDelivery } from "../../lib/deliveryPricing";

const LocationPicker = lazy(() => import("../../components/LocationPicker/LocationPicker"));

function PinDialog({ initial, close }) {
  const { setCartPin } = useContext(StoreContext);
  const dialog = useRef(null);
  const [pin, setPin] = useState(initial);
  const route = useDelivery(pin, 0, pin ? "delivery" : "takeaway");
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return <dialog ref={dialog} className="home-pin" aria-labelledby="pin-heading" onClose={close}>
    <header><h2 id="pin-heading">Where should we deliver?</h2>
      <button type="button" aria-label="Close location" onClick={close}>×</button></header>
    <p>We deliver up to 5 km by road from Eldeco City main gate.</p>
    <Suspense fallback={<p className="map-wait">Loading map…</p>}>
      <LocationPicker value={pin ? [pin.lat, pin.lng] : null} onChange={setPin}/>
    </Suspense>
    <div role="status">
      {pin && (route.ready ? <p>Delivery available · Free from ₹{route.target}</p>
        : route.area === "checking" ? "Checking distance…"
        : route.area === "error" ? <button type="button" onClick={route.retry}>Retry route check</button>
        : route.area === "unreachable" ? "Move the pin closer to a road." : "Outside our delivery area. Takeaway is available.")}
    </div>
    <button type="button" className="use-pin" disabled={!pin || !route.ready}
      onClick={() => {setCartPin(pin);close();}}>Use this location</button>
  </dialog>;
}
PinDialog.propTypes = { initial:PropTypes.object, close:PropTypes.func.isRequired };

export default function ServiceBar({ estimates }) {
  const { url, token, cartPin, setCartPin } = useContext(StoreContext);
  const [open,setOpen] = useState(false);
  const [profile,setProfile] = useState(null);
  const [shop,setShop] = useState(null);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    axios.get(url + "/api/user/address", {headers:{token},signal:controller.signal, timeout:9000})
      .then(({data}) => {
        if (controller.signal.aborted || !data.success) return;
        const address = data.address?.street ? data.address : data.addresses?.[0];
        const name = data.contact?.fullName?.trim();
        setProfile({token, pin:savedDeliveryPin(address,data.addresses), street:address?.street,
          first:name && !/^guest\b/i.test(name) ? name.split(/\s/)[0] : ""});
      }).catch(()=>{});
    return () => controller.abort();
  },[url,token]);
  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    async function refresh() {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const {data} = await axios.get(url + "/api/order/config",{signal:controller.signal,timeout:9000});
        if (!controller.signal.aborted) setShop(data.success && typeof data.data?.acceptingOrders === "boolean" ? data.data : false);
      } catch { if (!controller.signal.aborted) setShop(false); }
      finally {checking = false;}
    }
    refresh();
    const off=watchConfig(refresh);
    document.addEventListener("visibilitychange",refresh);
    return () => {controller.abort(); off();document.removeEventListener("visibilitychange",refresh);};
  },[url]);

  const user = profile?.token === token ? profile : null;
  const pin = cartPin || user?.pin;
  const quote = useDelivery(pin,0,pin?"delivery":"takeaway");
  const eta = estimates?.[quote.area] || estimates?.overall;
  const status = shop?.acceptingOrders ? "Open now" : shop?.closedForHours ? "Closed · Opens 7:30 am"
    : shop ? "Orders paused" : shop === null ? "Checking hours…" : "Hours unavailable";
  const location = cartPin ? "Selected pin" : user?.pin ? user.street : "Set delivery location";
  return <>
    <div className="home-service">
      <div className="home-welcome">
        <strong>Namaste{user?.first ? ", " + user.first : ""}!</strong>
        <span role="status" className={shop?.acceptingOrders ? "is-open" : ""}>{status}</span>
      </div>
      <button type="button" className="home-destination" onClick={()=>setOpen(true)} aria-haspopup="dialog">
        <Icon name="pin" size={17}/><span>{location}</span><Icon name="down" size={15}/>
      </button>
      <span className="home-arrival">
        {pin && !quote.ready ? (quote.area==="checking"?"Checking route…":quote.area==="error"?"Check pin again":"Delivery unavailable")
          : shop?.acceptingOrders && eta ? <><Icon name="clock" size={16}/>Usually {eta} min · {estimates?.[quote.area] ? "your area" : "all areas"}</>
          : pin && quote.ready ? "Free delivery from ₹" + quote.target : "Delivery up to 5 km"}
      </span>
      {cartPin && <button type="button" className="reset-pin" onClick={()=>setCartPin(null)} aria-label="Clear selected pin">×</button>}
    </div>
    {open && <PinDialog initial={pin} close={()=>setOpen(false)}/>}
  </>;
}
ServiceBar.propTypes = {estimates:PropTypes.object};
