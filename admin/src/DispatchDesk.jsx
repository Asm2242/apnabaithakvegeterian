import {listen,patchRows} from "./live.mjs";
import {kitchenPrint} from "./kitchenPrint";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import "./DispatchDesk.css";

const STAGES = {
  PLACED: "New order",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY: "Ready",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Completed",
  CANCELLED: "Cancelled",
};
const NEXT_STAGE = {
  PLACED: ["CONFIRMED", "Confirm order"],
  CONFIRMED: ["PREPARING", "Start preparing"],
  PREPARING: ["READY", "Mark ready"],
  READY: ["OUT_FOR_DELIVERY", "Start delivery"],
  OUT_FOR_DELIVERY: ["DELIVERED", "Mark delivered"],
};
const QUEUES = [
  { key: "all", label: "All orders", description: "Recent order history", matches: () => true },
  { key: "kitchen", label: "In kitchen", description: "Confirm, prepare and pack", matches: (order) => canFulfil(order) && ["PLACED", "CONFIRMED", "PREPARING"].includes(order.status) },
  { key: "dispatch", label: "Ready", description: "Delivery and pickup", matches: (order) => canFulfil(order) && order.status === "READY" },
  { key: "unassigned", label: "Needs rider", description: "Delivery without a rider", matches: (order) => canFulfil(order) && order.mode !== "takeaway" && !order.riderId && !isClosed(order) },
  { key: "delivery", label: "On the road", description: "Rider deliveries in progress", matches: (order) => order.status === "OUT_FOR_DELIVERY" },
  { key:"scheduled",label:"Scheduled",description:"Requested times · IST",matches:o=>o.scheduledFor && !isClosed(o) && canFulfil(o) },
  { key:"issues",label:"Review",description:"Rider flags & paid cancellations",matches:o=>(o.riderIssue && !isClosed(o)) || (o.status==="CANCELLED" && o.paymentStatus==="PAID") },
  { key: "payment", label: "Payment pending", description: "Awaiting confirmation", matches: (order) => !isClosed(order) && order.paymentStatus === "PENDING" },
];
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

function canFulfil(order) {
  return ["PAID", "COD"].includes(order.paymentStatus);
}

function isClosed(order) {
  return ["DELIVERED", "CANCELLED"].includes(order.status);
}

function nextAction(order) {
  if (!canFulfil(order)) return null;
  if (order.status === "READY" && order.mode === "takeaway") return ["DELIVERED", "Mark collected"];
  if (order.status === "READY" && !order.riderId) return null;
  return NEXT_STAGE[order.status] || null;
}

function timeValue(value) {
  return value ? new Date(value).getTime() : NaN;
}

function orderTime(order) {
  return timeValue(order.date) || 0;
}

function workflowAge(order, now) {
  const currentStageTime = timeValue(order.statusTimes?.[order.status]);
  const hasStageTime = Number.isFinite(currentStageTime);
  const started = hasStageTime ? currentStageTime : orderTime(order);
  if (!started || isClosed(order)) return "";
  const minutes = Math.max(0, Math.floor((now - started) / 60000));
  const age = minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return minutes < 1 ? age : `${age} ${hasStageTime ? "in stage" : "since placed"}`;
}

function addressText(order) {
  const address = order.address;
  if (typeof address === "string") return address;
  return [address?.street || address?.flat, address?.city, address?.state, address?.zipcode].filter(Boolean).join(", ");
}

function displayPayment(order) {
  if (order.paymentStatus === "COD") return order.cashCollected ? "Cash collected" : order.mode === "takeaway" ? "Cash at pickup" : "Cash on delivery";
  if (order.paymentStatus === "PAID") return order.paymentMethod === "wallet" ? "Nothing due" : "Paid online";
  if (order.paymentStatus === "PENDING") return "Payment pending";
  if (order.paymentStatus === "FAILED") return "Payment failed";
  if (order.paymentStatus === "REFUNDED") return "Refunded";
  return "Payment unknown";
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function OrderCard({ order, riders, riderLoad, RiderSignal, busy, riderError, now, onUpdate, onRefund, onResume }) {
  const selectRider = useRef(null);
  const printTicket = (event) => {
    if (!window.CSS?.supports("selector(:has(*))")) {
      toast.error("Please use a current browser to print individual tickets.");
      return;
    }
    const card = event.currentTarget.closest(".desk-order");
    card.classList.add("print-ticket");
    try { window.print(); } finally { card.classList.remove("print-ticket"); }
  };
  const rider = riders.find((entry) => entry._id === order.riderId);
  const open = !isClosed(order);
  const fulfil = canFulfil(order);
  const action = nextAction(order);
  const delivery = order.mode !== "takeaway";
  const placedAt = orderTime(order);
  const address = addressText(order);
  const hasPin = Number.isFinite(order.lat) && Number.isFinite(order.lng);
  const orderedRiders = [...riders].sort((a, b) =>
    Number(Boolean(b.profile?.onDuty)) - Number(Boolean(a.profile?.onDuty)) ||
    (riderLoad[a._id] || 0) - (riderLoad[b._id] || 0) ||
    (a.name || "").localeCompare(b.name || "")
  );

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(order._id);
      toast.success("Order ID copied");
    } catch {
      toast.error("Could not copy order ID. The CSV export includes the full ID.");
    }
  };

  const changeStatus = (status) => {
    if (status === "CANCELLED" && !window.confirm("Cancel this order? This does not issue a refund.")) return;
    const cashDue = status === "DELIVERED" && order.paymentStatus === "COD" && !order.cashCollected;
    if (cashDue && order.mode !== "takeaway") return toast.info("The rider must confirm payment first.");
    if (cashDue && !window.confirm("Confirm that you received " + money.format(order.amount) + " in cash at pickup?")) return;
    onUpdate(order, status, undefined, cashDue);
  };

  return (
    <article className="desk-order">
      <div className="ticket-heading">Apna Baithak · Kitchen ticket<br />#{order._id.slice(-6).toUpperCase()} · {delivery ? "Delivery" : "Pickup"}</div>
      <div className="desk-order-top">
        <button type="button" className="desk-order-id" onClick={copyId} title="Copy full order ID" aria-label={`Copy order ID ending in ${order._id.slice(-6)}`}>#{order._id.slice(-6).toUpperCase()}</button>
        <span className={`desk-stage desk-stage--${order.status.toLowerCase()}`}>{order.status==="OUT_FOR_DELIVERY" && order.statusTimes?.REACHED ? "Reached location" : STAGES[order.status] || order.status}</span>
        <span className="desk-age">{workflowAge(order, now)}</span>
      </div>
      <div className="desk-order-customer">
        <div><h3>{order.customerName || "Customer"}</h3><p>{delivery ? "Delivery" : "Pickup"} · {displayPayment(order)}</p></div>
        <strong>{money.format(order.amount || 0)}</strong>
      </div>
      {placedAt > 0 && <div className="desk-placed">Placed {dateTime.format(placedAt)}</div>}
      <small className="kitchen-registration">Apna Baithak · FSSAI Reg. 22726101004089</small>
      <div className="desk-order-items">
        {(order.items || []).map((item, index) => (
          <div className="desk-order-line" key={`${item.foodId || item.name}-${item.size || ""}-${index}`}>
            <span>{item.qty ?? 1} × {item.name}{item.size && item.size !== "Regular" ? ` (${item.size})` : ""}</span>
            {Number.isFinite(item.price) && <span>{money.format(item.price * (item.qty ?? 1))}</span>}
          </div>
        ))}
      </div>
      {order.riderIssue && <strong role="status">Rider report · {order.riderIssue}</strong>}
      {order.riderIssue && order.status==="OUT_FOR_DELIVERY" && <div className="refund-panel">
        <p>Delivery paused. Contact the rider or customer before continuing.</p>
        <button type="button" disabled={busy} onClick={()=>onResume(order)}>Allow rider to continue</button>
      </div>}
      {order.status==="CANCELLED" && order.paymentStatus==="PAID" && <div className="refund-panel">
        <strong>{order.paymentMethod==="wallet"?"Wallet released":order.refundState||"Refund review required"}</strong>
        {order.paymentMethod==="online" && (order.razorpayPaymentId || order.hasPaymentReference) && <>
          <button disabled={busy} onClick={()=>onRefund(order,false)}>Check Razorpay status</button>
          {!order.refundState && <button disabled={busy} onClick={()=>onRefund(order,true)}>Approve refund · {money.format(order.amount)}</button>}
        </>}
      </div>}
      {order.scheduledFor && <p><strong>Requested · {new Date(order.scheduledFor).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</strong></p>}
            {order.contactless && <p><strong>Contactless · Leave at door</strong></p>}
            {order.deliveryNote && <p>Drop-off · {order.deliveryNote}</p>}
            {order.notes && <div className="desk-order-note"><strong>Kitchen note</strong> {order.notes}</div>}
      {(order.phone || (delivery && (address || order.landmark || hasPin))) && (
        <details className="desk-contact">
          <summary>{delivery ? "Delivery details" : "Pickup contact"}</summary>
          {delivery && address && <p>{address}</p>}
          {Number.isFinite(order.address?.gateMetres) && <p>{order.address.deliveryArea === "eldeco" ? "Inside Eldeco City" : "Outside Eldeco City"} · {order.address.gateMetres} m {order.address.distanceBasis === "road" ? "by road " : ""}from main gate</p>}
          {delivery && order.landmark && <p>Landmark: {order.landmark}</p>}
          <div className="desk-contact-links">
            {order.phone && <a href={`tel:${order.phone}`}>Call {order.phone}</a>}
            {delivery && hasPin && <a href={`https://www.google.com/maps/search/?api=1&query=${order.lat},${order.lng}`} target="_blank" rel="noreferrer">Open delivery pin</a>}
          </div>
        </details>
      )}
      {open && (
        <div className="desk-actions">
          {fulfil && delivery && (
            <label className="desk-rider-field">
              <span>{order.riderId ? "Assigned rider" : "Assign a rider"}</span>
              <select ref={selectRider} value={order.riderId || ""} disabled={busy || riderError} onChange={(event) => onUpdate(order, order.status, event.target.value)}>
                <option value="" disabled>Choose rider</option>
                {order.riderId && !rider && <option value={order.riderId} disabled>Current rider unavailable</option>}
                {orderedRiders.map((entry) => (
                  <option key={entry._id} value={entry._id} disabled={entry.active === false}>
                    {entry.name} · {entry.profile?.onDuty ? "On duty" : "Off duty"} · {riderLoad[entry._id] || 0} active
                  </option>
                ))}
              </select>
            </label>
          )}
          {rider && <RiderSignal rider={rider} />}
          {action ? (
            <button type="button" className="desk-primary" disabled={busy} onClick={() => changeStatus(action[0])}>{action[1]}</button>
          ) : order.status === "READY" && fulfil && delivery && !order.riderId ? (
            <button type="button" className="desk-primary" disabled={busy || riderError || !riders.some((entry) => entry.active !== false)} onClick={() => {
              selectRider.current?.focus();
              try { selectRider.current?.showPicker?.(); } catch { /* Keyboard focus still allows selection. */ }
            }}>Choose rider</button>
          ) : !fulfil ? <p className="desk-payment-note">Fulfilment starts after payment is confirmed.</p> : null}
          {fulfil && <button type="button" className="ticket-print" onClick={printTicket}>Print kitchen ticket</button>}
          <details className="desk-manual">
            <summary>Change status</summary>
            <select aria-label={`Status for order ${order._id.slice(-6)}`} value={order.status} disabled={busy} onChange={(event) => changeStatus(event.target.value)}>
              {!STAGES[order.status] && <option value={order.status}>{order.status}</option>}
              {Object.entries(STAGES).map(([key, label]) => (
                <option key={key} value={key} disabled={key !== order.status && key !== "CANCELLED" && (!fulfil || (key === "OUT_FOR_DELIVERY" && (!delivery || !order.riderId)))}>
                  {label}
                </option>
              ))}
            </select>
          </details>
        </div>
      )}
    </article>
  );
}

export default function DispatchDesk({ token, api, RiderSignal, report, clearReport }) {
  const [orders, setOrders] = useState([]);
  const [autoPrint,setAutoPrint]=useState(()=>localStorage.getItem("ab_auto_kot")==="yes");
  const [riders, setRiders] = useState([]);
  const [queue, setQueue] = useState("all");
  const [filter, setFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [mode, setMode] = useState("all");
  const [sort, setSort] = useState("newest");
  const [query, setQuery] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const [riderError, setRiderError] = useState(false);
  const [orderError, setOrderError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [savingOrder, setSavingOrder] = useState(null);
  const request = useRef(null);
  const pendingChanges = useRef(null);
  const saving = useRef(false);

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    pendingChanges.current = [];
    setRefreshing(true);
    const client = api(token);
    const opts = { signal: controller.signal, timeout: 10000 };
    const [ordersResult, ridersResult] = await Promise.allSettled([
      client.get("/api/order/list", opts),
      client.get("/api/rider/list", opts),
    ]);
    if (controller.signal.aborted) return;

    const orderData = ordersResult.value?.data;
    const riderData = ridersResult.value?.data;
    const ordersOk = orderData?.success && Array.isArray(orderData.data);
    const ridersOk = riderData?.success && Array.isArray(riderData.data);
    if (ordersOk) {
      setOrders(pendingChanges.current.reduce(patchRows,orderData.data));
      setUpdatedAt(Date.now());
    }
    pendingChanges.current = null;
    if (ridersOk) setRiders(riderData.data);
    setOrderError(!ordersOk);
    setRiderError(!ridersOk);
    setRefreshing(false);
  }, [api, token]);

  useEffect(() => {
    load();
    const refresh = () => { if (!saving.current) load(); };
    const off = listen(({type,order})=>{
      if (type==="order") {
        pendingChanges.current?.push(order);
        setOrders(rows=>patchRows(rows,order));
        setUpdatedAt(Date.now());
      }
      if (["ready","resync"].includes(type)) refresh();
      if (type==="gps") api(token).get("/api/rider/list",{timeout:8000}).then(({data})=>{
        if (data.success) setRiders(data.data);
      }).catch(()=>setRiderError(true));
    });
    window.addEventListener("apna-admin-new-orders", refresh);
    return () => {
      off();
      window.removeEventListener("apna-admin-new-orders", refresh);
      request.current?.abort();
    };
  }, [load]);

  const update = async (order, status, riderId, confirmPickupCash = false) => {
    if (saving.current || (status === order.status && (!riderId || riderId === order.riderId))) return;
    saving.current = true;
    setSavingOrder(order._id);

    try {
      const response = await api(token).post("/api/order/status", {
        orderId: order._id,
        status,
        riderId,
        dropCode:status==="DELIVERED" && order.secureDrop ? window.prompt("Enter customer delivery code") : undefined,
        confirmPickupCash,
        expectedStatus: order.status,
        expectedRiderId: order.riderId || "",
      }, { timeout: 10000 });
      if (!response.data.success) throw new Error(response.data.message || "Could not update order.");
      setOrders((previous) => previous.map((entry) => entry._id === order._id ? { ...entry, status, ...(confirmPickupCash && {cashCollected:true}), ...(riderId ? { riderId } : {}) } : entry));
      toast.success(riderId ? "Rider assignment saved" : "Order status updated");
      if(autoPrint && status==="CONFIRMED" && order.status==="PLACED"){
        try{kitchenPrint(order);}catch{toast.error("Order accepted. Use Print kitchen ticket to print manually.");}
      }
    } catch (error) {
      toast.error(axios.isAxiosError(error) ? error.response?.data?.message || "Could not update order." : error.message);
    } finally {
      await load();
      saving.current = false;
      setSavingOrder(null);
    }
  };

  async function resumeDelivery(order){
    if(saving.current || !window.confirm("Allow delivery to continue for #"+order._id.slice(-6)+"?"))return;
    saving.current=true;
    setSavingOrder(order._id);
    try{
      const {data}=await api(token).post("/api/rider/resolve-issue",{
        orderId:order._id,riderIssue:order.riderIssue,riderIssueAt:order.riderIssueAt
      },{timeout:10000});
      if(data.success) toast.success(data.message); else toast.error(data.message);
    }catch{toast.error("Refresh to check the delivery status.");}
    finally{saving.current=false;setSavingOrder(null);load();}
  }

  async function refund(order,approve){
    if(saving.current)return;
    if(approve&&!window.confirm("Return "+money.format(order.amount)+" to the original payment method for #"+order._id.slice(-6)+"? Confirm there is no pending refund in Razorpay."))return;
    saving.current=true;
    setSavingOrder(order._id);
    try{
      const {data}=await api(token).post("/api/admin/refund",{_id:order._id,approve},{timeout:25000});
      toast.info(data.message);
    }catch{toast.error("Check Razorpay before retrying.");}
    finally{saving.current=false;setSavingOrder(null);load();}
  }
  const [expenses,setExpenses]=useState("");
  useEffect(() => {
    if(!report) return;
    setQueue("issues"); setQuery(report.id); setFilter("all"); setPaymentFilter("all"); setMode("all");
    clearReport();
    window.dispatchEvent(new Event("apna-admin-new-orders"));
  },[report]);
  const currentQueue = QUEUES.find(({ key }) => queue === key);
  const needle = query.trim().replace(/^#/, "").toLowerCase();
  const shown = orders.filter((order) =>
    currentQueue.matches(order) &&
    (filter === "all" || filter === order.status) &&
    (paymentFilter === "all" || paymentFilter === order.paymentStatus) &&
    (mode === "all" || mode === (order.mode === "takeaway" ? "takeaway" : "delivery")) &&
    [order._id, order.customerName, order.phone, addressText(order), ...((order.items || []).map((item) => item.name))].some((value) => String(value || "").toLowerCase().includes(needle))
  ).sort((a, b) => queue==="scheduled"?Date.parse(a.scheduledFor)-Date.parse(b.scheduledFor):sort === "oldest" ? orderTime(a) - orderTime(b) : orderTime(b) - orderTime(a));

  const settled=shown.filter(o=>o.status==="DELIVERED" && (o.paymentStatus==="PAID" || (o.paymentStatus==="COD" && o.cashCollected)));
  const net=settled.reduce((n,o)=>n+Number(o.amount||0),0);
  const returning=new Map();
  for(const o of settled) if(o.userId) returning.set(o.userId,1+(returning.get(o.userId)||0));
  const prep=new Map();
  for(const o of shown.filter(QUEUES.find(q=>q.key==="kitchen").matches)) for(const item of o.items||[]){
    const key=[item.name,item.size].filter(Boolean).join(" · ");
    prep.set(key,(prep.get(key)||0)+Number(item.qty||item.quantity||1));
  }
  const riderLoad = orders.reduce((load, order) => {
    if (order.riderId && !isClosed(order) && canFulfil(order)) load[order.riderId] = (load[order.riderId] || 0) + 1;
    return load;
  }, {});
  const onDuty = riders.filter((rider) => rider.active !== false && rider.profile?.onDuty).length;

  const reset = () => { setQueue("all"); setFilter("all"); setPaymentFilter("all"); setMode("all"); setQuery(""); setSort("newest"); };
  const selectQueue = (value) => { setQueue(value); setFilter("all"); setPaymentFilter("all"); setSort(value === "all" ? "newest" : "oldest"); };

  const exportCsv = () => {
    const rows = [
      ["Order ID", "Date (IST)", "Customer", "Phone", "Amount", "Payment", "Status", "Items"],
      ...shown.map((order) => [
        order._id, orderTime(order) ? dateTime.format(orderTime(order)) : "", order.customerName,
        order.phone, order.amount, displayPayment(order), STAGES[order.status] || order.status,
        (order.items || []).map((item) => `${item.name}${item.size ? " (" + item.size + ")" : ""} × ${item.qty ?? 1}`).join(" | "),
      ]),
    ];
    const blob = new Blob(["\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `apna-baithak-orders-${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="dispatch-desk" aria-labelledby="dispatch-title">
      <div className="desk-banner">
        <div><p>ORDERS · LUCKNOW</p><h2 id="dispatch-title">Dispatch desk</h2></div>
        <div className="desk-banner-actions">
          <label><input type="checkbox" checked={autoPrint} onChange={e=>{setAutoPrint(e.target.checked);localStorage.setItem("ab_auto_kot",e.target.checked?"yes":"no");}}/> Print KOT when I accept an order</label>
          <span>{riderError ? "Roster unavailable" : updatedAt ? `${onDuty} ${onDuty === 1 ? "rider" : "riders"} on duty` : "Loading roster…"}</span>
          <button type="button" disabled={refreshing || Boolean(savingOrder)} onClick={load}>{refreshing ? "Refreshing…" : "Refresh"}</button>
        </div>
      </div>

      <details className="card">
        <summary>Shift report & kitchen totals · Current filters</summary>
        <p>{settled.length} settled orders · {money.format(net)} collected · {[...returning.values()].filter(n=>n>1).length} repeat customers in selection</p>
        <label>Expenses for this selection ₹ <input type="number" min="0" value={expenses} onChange={e=>setExpenses(e.target.value)}/></label>
        {expenses && +expenses>=0 && <p>Collections minus entered expenses · {money.format(net-Number(expenses))} (estimate only)</p>}
        <h3>Open kitchen tickets</h3>
        {[...prep].map(([name,count])=><p key={name}>{count} × {name}</p>)}
        {!prep.size && <p>No open kitchen items in selection.</p>}
      </details>
      <div className="desk-queues" aria-label="Order queues">
        {QUEUES.map(({ key, label, description, matches }) => (
          <button type="button" key={key} className="desk-queue" aria-pressed={queue === key} onClick={() => selectQueue(key)}>
            <span>{label}</span><b>{orders.filter(matches).length}</b><small>{description}</small>
          </button>
        ))}
      </div>

      <div className="desk-controls">
        <label className="desk-search"><span>Search orders</span><input type="search" placeholder="ID, name, phone, address or dish" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label><span>Fulfilment</span>
          <select value={mode} onChange={(event) => setMode(event.target.value)}><option value="all">All types</option><option value="delivery">Delivery</option><option value="takeaway">Pickup</option></select>
        </label>
        <label><span>Status</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All statuses</option>
            {Object.entries(STAGES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label><span>Payment</span>
          <select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}>
            <option value="all">All payments</option><option value="PAID">Paid online</option><option value="COD">Cash on delivery</option>
            <option value="PENDING">Pending</option><option value="FAILED">Failed</option><option value="REFUNDED">Refunded</option>
          </select>
        </label>
        <label><span>Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
      </div>

      <div className="desk-list-heading">
        <div><h3>{currentQueue.label} <span>{shown.length}</span></h3>{updatedAt && <p>Updated {dateTime.format(updatedAt)}</p>}</div>
        <button type="button" disabled={!shown.length} onClick={exportCsv}>Export CSV</button>
      </div>
      {(orderError || riderError) && <p className="desk-message" role="status">{orderError ? "Order refresh failed. Showing the last available results." : "Rider roster refresh failed. Check it again before assigning an order."}</p>}
      {!updatedAt && refreshing ? <p className="desk-message" role="status">Loading orders…</p> : shown.length ? (
        <div className="desk-order-grid">
          {shown.map((order) => <OrderCard key={order._id} order={order} riders={riders} riderLoad={riderLoad} busy={Boolean(savingOrder) || orderError} riderError={riderError} now={updatedAt || Date.now()} onUpdate={update} onRefund={refund} onResume={resumeDelivery} RiderSignal={RiderSignal} />)}
        </div>
      ) : (
        <div className="desk-empty"><p>{orderError && !updatedAt ? "Orders could not be loaded." : "No orders match these filters."}</p><button type="button" onClick={orderError && !updatedAt ? load : reset}>{orderError && !updatedAt ? "Try again" : "Clear filters"}</button></div>
      )}
    </section>
  );
}
