import { portionPrice } from "../../lib/portions";
import Registration from "../../components/Registration";
import { useContext, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Link, useNavigate } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import { isActiveOrder, useCustomerOrders } from "../../lib/useCustomerOrders";
import "./MyOrders.css";

const MONEY = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0 });
const ORDER_DATE = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const MAX_QUANTITY = 20;
const STATUS_NAMES = {
  PLACED: "Order received",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY: "Ready for pickup",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
const HISTORY_FILTERS = [
  ["all", "All past orders"],
  ["delivered", "Completed"],
  ["cancelled", "Cancelled"],
  ["payment", "Payment issues"],
];

const quantityOf = (item) => Math.max(1, Math.floor(Number(item.qty ?? item.quantity) || 1));
const orderNumber = (order) => String(order._id).slice(-6).toUpperCase();
const hasPaymentIssue = (order) => ["PENDING", "FAILED", "REFUNDED"].includes(order.paymentStatus);
const itemNames = (order) => (order.items || []).map((item) => item.name).filter(Boolean);
const readableSize = (size) => size && size !== "Regular" ? ` (${size})` : "";

function orderStatus(order) {
  if (order.status === "CANCELLED") return STATUS_NAMES.CANCELLED;
  if (order.paymentStatus === "PENDING") return "Payment pending";
  if (order.paymentStatus === "FAILED") return "Payment failed";
  if (order.paymentStatus === "REFUNDED") return "Refunded";
  if (order.status === "DELIVERED" && order.mode === "takeaway") return "Collected";
  if (order.status === "READY" && order.mode !== "takeaway") return "Waiting for rider";
  return STATUS_NAMES[order.status] || "Order saved";
}

function orderDate(order) {
  const value = new Date(order.date || order.createdAt);
  return Number.isNaN(value.getTime()) ? "" : ORDER_DATE.format(value);
}

function paymentLabel(order) {
  if (order.paymentStatus === "REFUNDED") return "Refunded";
  if (order.paymentStatus === "PAID" || order.cashCollected) return "Paid";
  if (order.paymentMethod === "cod" && order.status !== "CANCELLED") return order.mode === "takeaway" ? "Cash at pickup" : "Cash on delivery";
  return "";
}

function MyOrders() {
  const { token, food_list, menuState, refreshMenu, imgUrl, addToCart, priceFor, setShowLogin } = useContext(StoreContext);
  const navigate = useNavigate();
  const { orders, loading, error, retry } = useCustomerOrders();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [draft, setDraft] = useState(null);
  const [adding, setAdding] = useState(false);
  const picker = useRef(null);
  const addingRef = useRef(false);

  useEffect(() => {
    if (draft && !picker.current?.open) picker.current?.showModal();
  }, [draft]);

  const menu = new Map(food_list.map((dish) => [String(dish._id), dish]));
  const active = orders.filter(isActiveOrder);
  const past = orders.filter((order) => !isActiveOrder(order));
  const needle = query.trim().toLowerCase().replace(/^#/, "");
  const history = past.filter((order) => {
    if (filter === "delivered" && order.status !== "DELIVERED") return false;
    if (filter === "cancelled" && order.status !== "CANCELLED") return false;
    if (filter === "payment" && !hasPaymentIssue(order)) return false;
    return [String(order._id), orderStatus(order), ...itemNames(order)].some((value) => value.toLowerCase().includes(needle));
  });

  function openReorder(order) {
    if (menuState === "error") {
      toast.info("Refreshing the menu. Try ordering again in a moment.");
      refreshMenu();
      return;
    }
    if (menuState !== "ready") return;
    const lines = (order.items || []).filter(item => !item.isGift).map((item, index) => {
      const foodId = String(item.foodId || item._id || "");
      const dish = menu.get(foodId);
      const size = item.size || "Regular";
      const validSize = portionPrice(dish,size) !== null;
      const available = validSize && dish.available !== false;
      const originalQuantity = quantityOf(item);
      return {
        key: index,
        foodId,
        size,
        name: dish?.name || item.name || "Dish",
        reason: available ? "" : dish && dish.available !== false ? "This size or extra has changed" : "Currently unavailable",
        qty: available ? Math.min(originalQuantity, MAX_QUANTITY) : 0,
        price: available ? priceFor(dish, size) : 0,
      };
    });
    setDraft({ order, lines });
  }

  const changeQuantity = (key, delta) => {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) => line.key === key
        ? { ...line, qty: Math.min(MAX_QUANTITY, Math.max(0, line.qty + delta)) }
        : line),
    }));
  };

  const addReorder = async () => {
    if (!draft || addingRef.current) return;
    addingRef.current = true;
    setAdding(true);
    let added = 0;
    let missed = 0;
    try {
      for (const line of draft.lines) {
        for (let i = 0; i < line.qty; i++) {
          if (await addToCart(line.foodId, line.size)) added++;
          else {
            missed += line.qty - i;
            break;
          }
        }
      }
      if (added) {
        toast.success(`${added} ${added === 1 ? "item" : "items"} added to cart.`);
        if (missed) toast.error(`${missed} ${missed === 1 ? "item could" : "items could"} not be added.`);
        picker.current?.close();
        navigate("/cart");
      } else if (missed) {
        toast.error("Could not add items to your cart. Please try again.");
      }
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  };

  const renderOrder = (order) => {
    const live = isActiveOrder(order);
    const items = order.items || [];
    const date = orderDate(order);
    const count = items.reduce((sum, item) => sum + quantityOf(item), 0);
    const issue = hasPaymentIssue(order);
    const payment = paymentLabel(order);
    const thumbnails = items.map((item) => menu.get(String(item.foodId || item._id))?.image).filter(Boolean);
    return (
      <article className={live ? "history-order active-order" : "history-order"} key={order._id}>
        <div className="history-order-header">
          <div>
            <p className="history-order-id">Order #{orderNumber(order)}</p>
            <p className="history-order-meta">{[date, order.mode === "takeaway" ? "Takeaway" : "Delivery"].filter(Boolean).join(" · ")}</p>
          </div>
          <span className={`history-order-status ${live ? "is-live" : issue || order.status === "CANCELLED" ? "has-issue" : ""}`}>{orderStatus(order)}</span>
        </div>
        {live && <div className="history-meter" aria-hidden="true">
          <span style={{ width: ({ PLACED: 15, CONFIRMED: 32, PREPARING: 50, READY: 70, OUT_FOR_DELIVERY: 88 })[order.status] + "%" }} />
        </div>}
        <div className="history-order-body">
          {thumbnails.length > 0 && <div className="history-order-photos" aria-hidden="true">
            {thumbnails.slice(0, 3).map((image, index) => <img key={index} src={imgUrl(image)} alt="" loading="lazy" />)}
          </div>}
          <p>{itemNames(order).slice(0, 3).join(", ") || "Order details"}{items.length > 3 ? ` + ${items.length - 3} more` : ""}</p>
        </div>
        {count > 0 && <details className="history-receipt">
          <summary>{count} {count === 1 ? "item" : "items"}</summary>
          <ul>{items.map((item, index) => (
            <li key={index}>
              <span>{quantityOf(item)} × {item.name}{readableSize(item.size)}</span>
              {item.price != null && <span>{MONEY.format(Number(item.price) * quantityOf(item))}</span>}
            </li>
          ))}</ul>
          <Registration/>
        </details>}
        <div className="history-order-footer">
          <div className="history-order-total"><strong>{MONEY.format(order.amount)}</strong>{payment && <small>{payment}</small>}</div>
          <div className="history-order-actions">
            {!live && items.length > 0 && <button type="button" className="history-secondary" disabled={menuState === "loading"} onClick={() => openReorder(order)}>Order again</button>}
            <Link className={live ? "history-primary" : "history-secondary"} to={order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED" ? `/success/${order._id}` : `/track/${order._id}`}>
              {live ? "Track order" : "View order"}
            </Link>
          </div>
        </div>
      </article>
    );
  };

  const draftCount = draft?.lines.reduce((sum, item) => sum + item.qty, 0) || 0;
  const draftTotal = draft?.lines.reduce((sum, item) => sum + item.qty * item.price, 0) || 0;

  return (
    <section className="my-orders" aria-labelledby="orders-title">
      <header className="history-header">
        <div><h1 id="orders-title">My orders</h1><p>{active.length ? `${active.length} in progress · ${past.length} past orders` : "Track a delivery or order your favourites again."}</p></div>
        <Link to="/menu" className="history-secondary">Browse menu</Link>
      </header>

      {!token ? (
        <div className="history-empty">
          <h2>Sign in to see your orders</h2>
          <button className="history-primary" type="button" onClick={() => setShowLogin(true)}>Sign in</button>
        </div>
      ) : loading ? <p className="history-empty" role="status">Loading your orders…</p>
        : error ? (
          <div className="history-empty" role="status"><h2>Could not load your orders</h2><button type="button" className="history-secondary" onClick={retry}>Try again</button></div>
        ) : !orders.length ? (
          <div className="history-empty"><h2>No orders yet</h2><Link to="/menu" className="history-primary">Explore the menu</Link></div>
        ) : (
          <>
            {active.length > 0 && <section className="history-section" aria-labelledby="active-orders-title">
              <h2 id="active-orders-title">In progress</h2>
              <div className="history-grid">{active.map(renderOrder)}</div>
            </section>}
            {past.length > 0 && <section className="history-section" aria-labelledby="past-orders-title">
              <h2 id="past-orders-title">Order history</h2>
              <div className="history-filters">
                <label>Search orders<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Dish or order number" /></label>
                <label>Status<select value={filter} onChange={(event) => setFilter(event.target.value)}>
                  {HISTORY_FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select></label>
              </div>
              {history.length ? <div className="history-grid">{history.map(renderOrder)}</div>
                : <div className="history-empty"><p>No orders match these filters.</p><button type="button" className="history-secondary" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</button></div>}
            </section>}
          </>
        )}

      <dialog ref={picker} className="history-picker" aria-labelledby="reorder-title" onCancel={(event) => { if (addingRef.current) event.preventDefault(); }} onClose={() => setDraft(null)}>
        {draft && (
          <div className="history-picker-content">
            <header>
              <div><h2 id="reorder-title">Order again</h2><p>Review your items at today’s prices.</p></div>
              <button type="button" aria-label="Close reorder" className="history-secondary history-picker-close" disabled={adding} onClick={() => picker.current.close()}>×</button>
            </header>
            <ul className="history-picker-items">
              {draft.lines.map((line) => (
                <li key={line.key}>
                  <div>
                    <strong>{line.name}{readableSize(line.size)}</strong>
                    <small>{line.reason || MONEY.format(line.price)}</small>
                  </div>
                  {!line.reason && <div className="history-quantity">
                    <button type="button" aria-label={`Decrease ${line.name}${readableSize(line.size)} quantity`} disabled={adding || line.qty === 0} onClick={() => changeQuantity(line.key, -1)}>−</button>
                    <output aria-label={`${line.name}${readableSize(line.size)} quantity`}>{line.qty}</output>
                    <button type="button" aria-label={`Increase ${line.name}${readableSize(line.size)} quantity`} disabled={adding || line.qty === MAX_QUANTITY} onClick={() => changeQuantity(line.key, 1)}>+</button>
                  </div>}
                </li>
              ))}
            </ul>
            <footer>
              <div><small>Items subtotal</small><strong>{MONEY.format(draftTotal)}</strong></div>
              <button className="history-primary" type="button" disabled={adding || !draftCount} onClick={addReorder}>{adding ? "Adding to cart…" : `Add ${draftCount} to cart`}</button>
            </footer>
          </div>
        )}
      </dialog>
    </section>
  );
}

export default MyOrders;
