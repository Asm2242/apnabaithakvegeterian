import {useContext, useEffect, useRef, useState} from "react";
import axios from "axios";
import {toast} from "react-toastify";
import {StoreContext} from "../Context/StoreContext";
import {loadRazorpayScript} from "../lib/razorpay";
import {useWallet} from "../lib/useRewards";
import {money} from "../lib/couponProgress";

export default function WalletTopUp() {
  const {token, url} = useContext(StoreContext);
  const {retry, unconfirmed = []} = useWallet();
  const [amount, setAmount] = useState("200");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const checked = useRef(null);
  const valid = /^\d{1,4}$/.test(amount) && +amount >= 1 && +amount <= 5000;

  const request = async (action, body) => {
    const {data} = await axios.post(url + "/api/coupon/wallet/" + action, body, {headers:{token},timeout:15000});
    if (!data.success) throw new Error(data.message);
    return data;
  };

  async function verify(orderId, quiet = false) {
    checked.current = orderId;
    if (!quiet) setBusy("Checking payment…");
    try {
      const data = await request("verify", {orderId});
      if (data.credited) {
        setNote("Payment confirmed. Your wallet has been updated.");
        toast.success("Wallet updated");
      } else if (!quiet) setNote("Payment not confirmed yet. If debited, check the payment below before paying again.");
      if (!quiet || data.credited) retry();
    } catch {
      if (!quiet) {
        setNote("Couldn’t confirm payment. Check again below before paying again.");
        retry();
      }
    } finally { if (!quiet) setBusy(""); }
  }

  // Recover if the customer returned from a UPI app without the checkout callback.
  const recent = unconfirmed[0]?.orderId;
  useEffect(() => {
    if (!busy && recent && checked.current !== recent) verify(recent, true);
    // Only the latest outstanding payment needs an automatic check on return.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recent, busy]);

  async function add(event) {
    event.preventDefault();
    if (busy || !valid) return;
    setBusy("Opening Razorpay…");
    setNote("");
    try {
      if (!await loadRazorpayScript()) throw new Error("Payment window unavailable");
      const order = await request("top-up", {amount:Number(amount)});
      checked.current = order.orderId;
      const checkout = new window.Razorpay({
        key:order.key, order_id:order.orderId, amount:order.amount, currency:"INR",
        name:"Apna Baithak", description:"Baithak Wallet top-up", theme:{color:"#9a3412"},
        handler:() => verify(order.orderId),
        modal:{ondismiss:() => { setBusy(""); retry(); }},
      });
      checkout.open();
    } catch (e) {
      setNote(e.response?.data?.message || "Unable to open payment. Please try again.");
      setBusy("");
    }
  }

  return <div className="wallet-funding">
    <form onSubmit={add}>
      <label>Add money
        <input type="number" min="1" max="5000" step="1" inputMode="numeric" required
          placeholder="₹1 to ₹5,000" value={amount} onChange={e=>setAmount(e.target.value)} disabled={!!busy}/>
      </label>
      <div className="fund-options">
        {[100,200,500].map(n=><button type="button" key={n} disabled={!!busy}
          aria-pressed={amount===String(n)} onClick={()=>setAmount(String(n))}>₹{n}</button>)}
      </div>
      <button type="submit" className="fund-pay" disabled={!valid || !!busy}>{busy || (valid ? "Add ₹" + amount + " via Razorpay" : "Enter ₹1 to ₹5,000")}</button>
      <small>For Apna Baithak orders only. Balance is added after payment confirmation.</small>
    </form>
    {note && <p role="status">{note}</p>}
    {!!unconfirmed.length && <details open={!!note}>
      <summary>Check a recent payment</summary>
      {unconfirmed.map(entry=><div className="wallet-entry" key={entry.orderId}>
        <span>{money(entry.amount)}<small>{new Date(entry.date).toLocaleString("en-IN")} · #{entry.orderId.slice(-6)}</small></span>
        <button type="button" disabled={!!busy} onClick={()=>verify(entry.orderId)}>Check</button>
      </div>)}
    </details>}
  </div>;
}
