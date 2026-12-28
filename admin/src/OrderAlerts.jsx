import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { kitchenPrint } from "./kitchenPrint";
import { listen, patchRows } from "./live.mjs";
import { useAlert } from "./useAlert";
import "./OrderAlerts.css";

function location(o) {
  if (o.mode === "takeaway") return "Counter pickup";
  const a = o.address;
  if (typeof a === "string") return a;
  return [a?.flat,a?.street,o.landmark,a?.city,a?.zipcode].filter(Boolean).join(", ");
}

export default function OrderAlerts({ token, api, onOrders }) {
  const [orders,setOrders] = useState([]);
  const [issues,setIssues] = useState([]);
  const [connected,setConnected] = useState(false);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [show,setShow] = useState(false);
  const [retry,setRetry] = useState(0);
  const modal = useRef(null);
  const stages = useRef(new Map());
  const order = orders[0];
  const {enabled,enable} = useAlert(!!order);

  useEffect(() => {
    let controller, buffer, repeat;
    function apply(o) {
      setOrders(rows => {
        const remaining = rows.filter(row=>row._id!==o._id);
        return o.status==="PLACED" && ["PAID","COD"].includes(o.paymentStatus)
          ? patchRows(rows,o).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)) : remaining;
      });
      setIssues(rows=>o.riderIssue && o.status==="OUT_FOR_DELIVERY"
        ? patchRows(rows,o) : rows.filter(row=>row._id!==o._id));
    }
    async function snapshot() {
      controller?.abort();
      clearTimeout(repeat);
      controller = new AbortController();
      const {signal} = controller;
      buffer = [];
      try {
        const {data} = await api(token).get("/api/order/alerts?dispatch=1",{signal,timeout:10000});
        if (signal.aborted) return;
        if (!data.success) throw new Error();
        setError("");
        setOrders(data.data.reverse());
        setIssues(data.issues||[]);
        buffer.forEach(apply);
        buffer = null;
      } catch {
        if (!signal.aborted) {
          buffer = null;
          setError("Could not sync the order queue. Retrying…");
          repeat = setTimeout(snapshot,5000);
        }
      }
    }
    const off = listen(({type,order:o})=>{
      if (type==="ready" || type==="resync") { setConnected(true); setError(""); snapshot(); }
      if (type==="offline") setConnected(false);
      if (type!=="order") return;
      buffer?.push(o);
      apply(o);
      const stage = o.status==="OUT_FOR_DELIVERY" && o.statusTimes?.REACHED ? "REACHED" : o.status;
      const title = {OUT_FOR_DELIVERY:"Order picked up",REACHED:"Rider reached location",DELIVERED:"Order delivered"}[stage];
      if ((title || o.riderIssue) && stages.current.get(o._id)!==(o.riderIssue||stage)) {
        toast.info((o.riderIssue || title)+" · #"+o._id.slice(-6));
        new Audio("/notice.wav").play().catch(()=>{});
      }
      stages.current.set(o._id,o.riderIssue||stage);
    });
    snapshot();
    return ()=>{off();clearTimeout(repeat);controller?.abort();};
  },[api,token,retry]);

  useEffect(()=>{
    if (order || show) modal.current.showModal();
    else modal.current.close();
  },[order,show]);

  async function decide(status) {
    if (busy || !order) return;
    if (status==="CANCELLED" && !window.confirm("Reject this order? Review paid refunds in the Review tab.")) return;
    setBusy(true);
    setError("");
    try {
      const {data} = await api(token).post("/api/order/status",{
        orderId:order._id,status,expectedStatus:"PLACED",expectedRiderId:order.riderId||""
      },{timeout:10000});
      if (!data.success) throw new Error(data.message);
      setOrders(rows=>rows.filter(o=>o._id!==order._id));
      if (status==="CONFIRMED" && localStorage.getItem("ab_auto_kot")==="yes") {
        try { kitchenPrint(order); } catch { toast.error("Accepted. Print the ticket manually."); }
      }
      window.dispatchEvent(new Event("apna-admin-new-orders"));
    } catch (e) {
      setError(e.response?.data?.message || e.message || "Check connection and retry.");
    } finally {
      setBusy(false);
      setRetry(r=>r+1);
    }
  }

  const sound = <button type="button" className="sound-enable" onClick={enable} aria-pressed={enabled}>{enabled?"Sound alerts on":"Enable Sound Alerts"}</button>;
  return <>
    {sound}
    <button type="button" className="queue-status" onClick={()=>setShow(true)} aria-label="Order alerts">{connected?"Live":"Connecting…"} · {orders.length+issues.length}</button>
    <dialog ref={modal} className="incoming" aria-labelledby="incoming-title" onCancel={e=>{e.preventDefault();if(!order)setShow(false);}}>
      {order ? <>
        <div className="incoming-title"><strong id="incoming-title">New order · {orders.length} waiting</strong>{!enabled && sound}</div>
        <small>#{order._id}</small>
        <h2>₹{order.amount} · {order.paymentStatus==="COD"?"Cash on delivery":"Paid · "+order.paymentMethod}</h2>
        <p>{order.customerName} <a href={"tel:"+order.phone}>{order.phone}</a></p>
        <p>{location(order)}</p>
        {order.scheduledFor && <strong>Scheduled for {new Date(order.scheduledFor).toLocaleString()}</strong>}
        <ul>{order.items.map((item,i)=><li key={i}>{item.quantity ?? item.qty ?? 1} × {item.name} {item.size} {Array.isArray(item.extras) && item.extras.map(x=>String(x?.name||x)).join(", ")}</li>)}</ul>
        {order.notes && <p>{order.notes}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="incoming-actions">
          <button disabled={busy} onClick={()=>decide("CANCELLED")}>Reject Order</button>
          <button disabled={busy} onClick={()=>decide("CONFIRMED")}>Accept Order</button>
        </div>
      </> : <>
        <h2 id="incoming-title">Delivery alerts</h2>
        {error && <p role="alert">{error}</p>}
        {!issues.length && <p>No pending orders or rider reports.</p>}
        {issues.map(o=><button key={o._id} onClick={()=>{setShow(false);onOrders(o._id);}}>#{o._id.slice(-6)} · {o.riderIssue}</button>)}
        <button onClick={()=>setShow(false)}>Close</button>
      </>}
    </dialog>
  </>;
}
