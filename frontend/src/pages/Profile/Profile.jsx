import Enquiry from "./Enquiry";
import AndroidUpdate from "../../components/AndroidUpdate";
import { WalletProfile } from "../../components/CouponPanel";
import { benefit } from "../../lib/couponProgress";
import axios from "axios";
import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import { useCoupons } from "../../lib/useCoupons";
import "./Profile.css";

const LocationPicker = lazy(() => import("../../components/LocationPicker/LocationPicker"));
const emptyAddress = {
  label: "", street: "", city: "Lucknow", zipcode: "", landmark: "", lat: null, lng: null
};
const hasPin = (address) => Number.isFinite(address.lat) && Number.isFinite(address.lng);

function AddressBook() {
  const { url, token } = useContext(StoreContext);
  const [addresses, setAddresses] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const endpoint = url + "/api/user/addresses";

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    axios.get(endpoint, { headers: { token }, signal: controller.signal, timeout: 12000 })
      .then(({ data }) => {
        if (!data.success || !Array.isArray(data.data)) throw new Error();
        if (!controller.signal.aborted) setAddresses(data.data);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [endpoint, token, revision]);

  async function update(method, path, body, success) {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await axios({ method, url: endpoint + path, data: body, headers: { token }, timeout: 12000 });
      if (!data.success) return toast.error(data.message || "Could not update your addresses.");
      toast.success(success);
      setEditing(null);
      setAddresses(null);
      setRevision((n) => n + 1);
    } catch {
      toast.error("Could not update your addresses. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const save = (event) => {
    event.preventDefault();
    if (!editing.street.trim() || !editing.city.trim()) return toast.error("Enter your street and city.");
    const { _id, label, street, city, zipcode, landmark, lat, lng } = editing;
    update(_id ? "put" : "post", _id ? "/" + _id : "",
      { label, street: street.trim(), city: city.trim(), zipcode, landmark, lat, lng }, "Address saved");
  };

  function field(name, label, maxLength, attrs) {
    return <label>{label}
      <input value={editing[name] ?? ""} maxLength={maxLength} {...attrs}
        onChange={(e) => {
          const value = e.target.value;
          const moved = ["city", "street", "zipcode"].includes(name);
          setEditing((item) => ({ ...item, [name]: value, ...(moved ? { lat: null, lng: null } : {}) }));
        }} />
    </label>;
  }

  return (
    <section className="profile-panel">
      <h2>Saved addresses</h2>
      {error ? <p role="alert">Could not load addresses. <button onClick={() => setRevision((n) => n + 1)}>Retry</button></p>
        : !addresses ? <p role="status">Loading addresses…</p>
        : !addresses.length && <p>Save a delivery address and map pin for your next order.</p>}
      {!editing && addresses?.map((a, i) => (
        <div key={a._id} className="profile-address">
          <b>{a.label || `Address ${i + 1}`}</b>
          <p>{[a.street, a.landmark, a.city, a.zipcode].filter(Boolean).join(", ")}</p>
          <span>{hasPin(a) ? "Pin saved" : "Pin needed at checkout"}</span>
          <div className="profile-actions">
            <button disabled={busy} onClick={() => setEditing(a)}>Edit</button>
            <button disabled={busy} onClick={() => update("post", "/use/" + a._id, {}, "Selected for checkout")}>Use at checkout</button>
            <button disabled={busy} onClick={() => {
              if (window.confirm("Delete this address?")) update("delete", "/" + a._id, undefined, "Address removed");
            }}>Delete</button>
          </div>
        </div>
      ))}
      {!editing && addresses && addresses.length < 5 &&
        <button className="profile-primary" disabled={busy} onClick={() => setEditing(emptyAddress)}>+ Add address</button>}
      {editing &&
        <form onSubmit={save}>
          <h3>{editing._id ? "Edit address" : "New address"}</h3>
          {field("label", "Label (optional)", 30, { placeholder: "Home or work" })}
          {field("street", "House, flat and street", 500, { required: true, autoComplete: "street-address" })}
          <div className="profile-fields">
            {field("city", "City", 100, { required: true, autoComplete: "address-level2" })}
            {field("zipcode", "PIN code", 6, { required: true, inputMode: "numeric", autoComplete: "postal-code", pattern: "[0-9]{6}" })}
          </div>
          {field("landmark", "Landmark (optional)", 200)}
          <Suspense fallback={<p role="status">Loading map…</p>}>
            <LocationPicker key={hasPin(editing) ? "pin" : "empty"}
              value={hasPin(editing) ? [editing.lat, editing.lng] : null}
              onChange={(pin) => setEditing((item) => item && ({ ...item, ...pin }))} />
          </Suspense>
          <div className="profile-actions">
            <button type="submit" className="profile-primary" disabled={busy}>{busy ? "Saving…" : "Save address"}</button>
            <button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>}
    </section>
  );
}

export default function Profile() {
  const { token, wishlist, setShowLogin, phone, phoneVerified } = useContext(StoreContext);
  const coupons = useCoupons();
  const location = useLocation();
  useEffect(() => {
    if (location.hash === "#wallet") document.getElementById("wallet")?.scrollIntoView({block:"center"});
  }, [location]);
  return (
    <div className="profile">
      <h1>My profile</h1>
      {token && phone && phoneVerified && <p>+91 {phone}</p>}
      <nav aria-label="My account">
        <Link to="/myorders">My orders →</Link>
        <Link to="/wishlist">Wishlist ({wishlist.length}) →</Link>
        <Link to="/inbox">Inbox →</Link>
      </nav>
      <div className="profile-grid">
        <AndroidUpdate manual />
        {token && <WalletProfile/>}
        {token && <Enquiry key={token}/>}
        {token ? <AddressBook key={token} /> : (
          <section className="profile-panel">
            <h2>Saved addresses</h2>
            <p>Sign in to manage your delivery addresses and map pins.</p>
            <button className="profile-primary" onClick={() => setShowLogin(true)}>Sign in</button>
          </section>
        )}
        <section className="profile-panel">
          <h2>Offers</h2>
          {!coupons.length && <p>Check delivery offers in your cart.</p>}
          {coupons.map((c) => (
            <div key={c._id} className="profile-offer">
              <b>{c.code}</b>
              <p>{c.description || `${benefit(c)} on ₹${c.minOrder}+`}</p>
            </div>
          ))}
          <Link to="/cart">Open cart →</Link>
        </section>
      </div>
    </div>
  );
}
