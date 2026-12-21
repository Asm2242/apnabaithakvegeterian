import WalletTopUp from "./WalletTopUp";
import {useContext, useRef, useState} from "react";
import PropTypes from "prop-types";
import axios from "axios";
import {toast} from "react-toastify";
import {StoreContext} from "../Context/StoreContext";
import {keyFor, selection, useWallet} from "../lib/useRewards";
import {money} from "../lib/couponProgress";
import CouponProgress from "./CouponProgress";
import "./DeliveryRewards.css";

export function WalletProfile() {
  const wallet = useWallet();
  const [limit,setLimit]=useState(15);
  const [filter,setFilter]=useState("all");
  const entries=(wallet.history||[]).filter(row=>filter==="all" || (filter==="out" ? row.amount<0 : row.amount>0));
  return <section className="profile-panel" id="wallet">
    <h2>Baithak Wallet</h2>
    {wallet.loading ? "Checking balance…" : wallet.error ? <button onClick={wallet.retry}>Retry wallet</button> : <>
      <div className="wallet-pass">
        <small>AVAILABLE TO SPEND</small><strong>{money(wallet.balance)}</strong>
        <span>{wallet.pending ? money(wallet.pending) + " pending delivery" : "Use on your next order"}</span>
      </div>
      <WalletTopUp/>
      <p>Choose free items with a gift coupon. Any amount left goes here after delivery.</p>
      {wallet.history?.length > 0 && <details><summary>Wallet activity ({wallet.history.length})</summary>
        <select aria-label="Filter wallet activity" value={filter} onChange={e=>{setFilter(e.target.value);setLimit(15);}}>
          <option value="all">All activity</option><option value="in">Credits and pending</option><option value="out">Spent and holds</option>
        </select>
        {!entries.length && <p>No matching activity.</p>}
        {entries.slice(0,limit).map(({label, order, date, amount}, i) => <div className="wallet-entry" key={i}>
          <span>{label}<small>#{order} · {new Date(date).toLocaleDateString("en-IN")}</small></span>
          <b>{amount < 0 ? "−" : "+"}{money(Math.abs(amount))}</b>
        </div>)}
      {limit<entries.length && <button type="button" onClick={()=>setLimit(limit+15)}>Show more</button>}
      </details>}
    </>}
  </section>;
}

export default function CouponPanel({rewards, disabled}) {
  const {token, url, applyCoupon, setShowLogin, imgUrl, coupon} = useContext(StoreContext);
  const {subtotal, offers, wallet, useBalance, setUseBalance, used, gifts, credit, options} = rewards;
  const [code,setCode] = useState("");
  const [checking,setChecking] = useState(false);
  const [view,setView] = useState(null);
  const [choices,setChoices] = useState([]);
  const [query,setQuery] = useState("");
  const dialog = useRef(null);
  const busy = disabled || checking;

  async function apply(offer) {
    if (busy) return;
    const name = offer?.code || code.trim();
    if (!name) return;
    const preview = offer?.minOrder > subtotal;
    let chosen = offer || offers.find(o=>o.code === name);
    if (!preview && token) {
      setChecking(true);
      try {
        const {data} = await axios.post(url + "/api/coupon/validate", {code:name,subtotal}, {headers:{token},timeout:8000});
        if (!data.success) return toast.error(data.message);
        chosen = {...data.offer,discount:data.discount};
      } catch { return toast.error("Could not check the coupon. Try again."); }
      finally {setChecking(false);}
    } else if (!preview && (chosen?.type !== "gift" || chosen.firstOrderOnly)) {
      setShowLogin(true);
      return;
    }
    if (chosen.type !== "gift") {
      applyCoupon(chosen);
      setCode("");
      return;
    }
    setView(chosen);
    setQuery("");
    setChoices(!preview && chosen.code === coupon?.code ? coupon.choices || [] : []);
    dialog.current.showModal();
    dialog.current.scrollTop = 0;
  }

  function change(item,qty) {
    setChoices(old => [...old.filter(c=>keyFor(c)!==keyFor(item)), ...(qty ? [{foodId:item.foodId,size:item.size,qty}] : [])]);
  }
  const locked = view?.minOrder > subtotal;
  const draft = view && selection(view,subtotal,options,choices);
  const filtered = draft?.menu.filter(item=>item.name.toLowerCase().includes(query.toLowerCase().trim()));

  return <section className="ab-rewards" aria-label="Offers and wallet">
    {coupon && <div className="ab-selected">
      <div><b>{coupon.code} applied</b><button type="button" disabled={busy} onClick={()=>applyCoupon(null)}>Remove</button></div>
      {gifts.map(item=><div key={keyFor(item)}><span>{item.qty} × {item.name} · {item.size}</span><b>₹0</b></div>)}
      {credit > 0 && <strong>+{money(credit)} to wallet after delivery</strong>}
    </div>}
    <CouponProgress offers={offers} subtotal={subtotal} apply={apply} busy={busy} selected={coupon?.code}/>
    <form className="cart-coupon" onSubmit={e=>{e.preventDefault();apply();}}>
      <input aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/>
      <button type="submit" disabled={busy || !code.trim()}>Apply</button>
    </form>
    {wallet.signedIn && <div className="ab-wallet">
      {wallet.loading ? "Checking wallet…" : wallet.error ? <button type="button" onClick={wallet.retry}>Retry wallet</button> :
        <label><span><strong>Baithak Wallet · {money(wallet.balance)}</strong>
          <small>{used ? money(used)+" applied" : wallet.balance ? "Use available balance" : "Earn from unused gift budget"}</small>
          {wallet.pending > 0 && <small>{money(wallet.pending)} pending delivery</small>}
        </span><input type="checkbox" disabled={busy || !wallet.balance} checked={!!wallet.balance && useBalance} onChange={e=>setUseBalance(e.target.checked)}/></label>}
    </div>}
    <dialog ref={dialog} className="gift-dialog" aria-label="Choose free items">
      {view && <>
        <header>
          <div><b>{money(draft.limit)} gift budget</b><button type="button" aria-label="Close gifts" onClick={()=>dialog.current.close()}>×</button></div>
          <small aria-live="polite">{locked ? "Add "+money(view.minOrder-subtotal)+" more to unlock" :
            draft.valid ? money(draft.credit)+" left for items or wallet after delivery" : "Choose one or more items. Keep the rest in your wallet."}</small>
          <input type="search" value={query} placeholder="Find a free item" aria-label="Find a free item" onChange={e=>setQuery(e.target.value)}/>
        </header>
        {!filtered.length && <p>No matching items available.</p>}
        {filtered.map(item=>{
          const qty = choices.find(c=>keyFor(c)===keyFor(item))?.qty || 0;
          const label = item.name+" "+item.size;
          return <div className="ab-pick" key={keyFor(item)}>
            {item.image && <img loading="lazy" src={imgUrl(item.image)} alt="" />}
            <span>{item.name}<small>{item.size} · {money(item.price)}</small></span>
            {!locked && <div>
              {!!qty && <><button type="button" aria-label={"Remove "+label} onClick={()=>change(item,qty-1)}>−</button><b>{qty}</b></>}
              <button type="button" aria-label={"Add "+label} disabled={draft.credit < item.price} onClick={()=>change(item,qty+1)}>{qty ? "+" : "Add +"}</button>
            </div>}
          </div>;
        })}
        {!locked && <div className="ab-confirm"><button type="button" disabled={!draft.valid || busy} onClick={()=>{
          applyCoupon({...view, discount:0, choices});
          setCode("");
          dialog.current.close();
        }}>{draft.valid ? "Apply gifts · "+money(draft.limit-draft.credit)+" of "+money(draft.limit) : "Select items to continue"}</button></div>}
      </>}
    </dialog>
  </section>;
}
CouponPanel.propTypes = {rewards:PropTypes.object.isRequired, disabled:PropTypes.bool};
