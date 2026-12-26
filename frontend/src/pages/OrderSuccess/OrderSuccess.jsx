import axios from "axios";
import { loadRazorpayScript } from "../../lib/razorpay";
import { useContext, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import "./OrderSuccess.css";

const OrderSuccess = () => {
  const { id } = useParams();
  const { url, token, setShowLogin } = useContext(StoreContext);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");

  async function retryPayment() {
    if (retrying) return;
    setRetrying(true);setRetryError("");
    try {
      if (!await loadRazorpayScript()) throw new Error("Could not open payment. Try again shortly.");
      const {data}=await axios.post(url+"/api/order/retry",{orderId:id},{headers:{token},timeout:12000});
      if (!data.success) throw new Error(data.message || "Check your payment status.");
      if (data.alreadyPaid) {setRetrying(false);setAttempt(value=>value+1);return;}
      const rzp=new window.Razorpay({key:data.razorpayKeyId,amount:data.amount,currency:data.currency,
        name:"Apna Baithak",description:"Complete order payment",order_id:data.razorpayOrderId,
        handler:async payment=>{
          try{
            const result=await axios.post(url+"/api/order/verify",{
              razorpay_order_id:payment.razorpay_order_id,razorpay_payment_id:payment.razorpay_payment_id,
              razorpay_signature:payment.razorpay_signature,orderId:id
            },{headers:{token},timeout:12000});
            if(!result.data.success)setRetryError(result.data.message || "Payment is being checked.");
          }catch{setRetryError("Payment is being checked. Please refresh your order.");}
          finally{setRetrying(false);setAttempt(value=>value+1);}
        },modal:{ondismiss:()=>{setRetrying(false);setAttempt(value=>value+1)}}});
      rzp.open();
    }catch(error){setRetryError(error.response?.data?.message || error.message || "Could not retry payment.");setRetrying(false);}
  }

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    axios.get(url + "/api/order/track/" + id, {
      headers: { token }, signal: controller.signal, timeout: 10000,
    }).then(({ data }) => {
      if (!data.success) throw new Error(data.message || "Order not found.");
      if (!controller.signal.aborted) setResult({ id, token, attempt, order: data.data.order });
    }).catch((error) => {
      if (controller.signal.aborted) return;
      const message = axios.isAxiosError(error) ? "Could not check your order right now." : error.message;
      setResult({ id, token, attempt, error: message });
    });
    return () => controller.abort();
  }, [id, token, url, attempt]);

  const current = result?.id === id && result.token === token && result.attempt === attempt ? result : null;
  const order = current?.order;
  const retry = () => setAttempt((value) => value + 1);
  const cancelled = order?.status === "CANCELLED";
  const failed = order?.paymentStatus === "FAILED";
  const pending = order?.paymentStatus === "PENDING";
  const confirmed = order && !cancelled && ["COD", "PAID"].includes(order.paymentStatus);

  return (
    <div className="success-wrap">
      <section className="plate-stage" aria-live="polite">
        {!token ? (
          <>
            <h1>Sign in to see this order</h1>
            <button className="track-link" type="button" onClick={() => setShowLogin(true)}>Sign in</button>
          </>
        ) : !current ? (
          <h1>Checking your order…</h1>
        ) : current.error ? (
          <>
            <h1>Order confirmation unavailable</h1>
            <p>{current.error}</p>
            <button className="track-link" type="button" onClick={retry}>Check again</button>
          </>
        ) : confirmed ? (
          <>
            <div className="tick-circle" aria-hidden="true">
              <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="25" /><path d="M14 27l8 8 16-16" /></svg>
            </div>
            <h1>{order.status === "DELIVERED" ? (order.mode === "takeaway" ? "Order collected" : "Order delivered") : "Order placed"}</h1>
            {order.scheduledFor && <p><strong>Requested · {new Date(order.scheduledFor).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</strong></p>}
            {order.contactless && <p><strong>Contactless · Leave at door</strong></p>}
            {order.deliveryNote && <p>Drop-off · {order.deliveryNote}</p>}
            <p>Find this order anytime in My Orders.</p>
            <dl className="confirmation-details">
              <div><dt>Order number</dt><dd>#{id.slice(-6).toUpperCase()}</dd></div>
              <div><dt>Order type</dt><dd>{order.mode === "takeaway" ? "Pickup" : "Delivery"}</dd></div>
              <div><dt>{order.cashCollected ? "Cash collected" : order.paymentStatus === "PAID" ? (order.paymentMethod === "wallet" ? "Nothing due" : "Paid online") : order.mode === "takeaway" ? "Pay at pickup" : "Pay on delivery"}</dt><dd>₹{order.amount}</dd></div>
            </dl>
            <Link to={`/track/${id}`} className="track-link">{order.status === "DELIVERED" ? "View receipt" : "Track order"}</Link>
          </>
        ) : (
          <>
            <h1>{cancelled ? "Order cancelled" : failed ? "Payment not completed" : pending ? "Payment confirmation pending" : order?.paymentStatus === "REFUNDED" ? "Payment refunded" : "Order payment status"}</h1>
            {pending && !cancelled && (
              <>
                <p>Check the payment status before placing another order.</p>
                <button className="track-link" type="button" onClick={retry}>Check again</button>
              </>
            )}
            {(failed || pending) && !cancelled && order.paymentMethod === "online" && <button className="track-link" type="button" disabled={retrying} onClick={retryPayment}>{retrying ? "Opening payment…" : "Retry payment"}</button>}
            {retryError && <p role="alert">{retryError}</p>}
            {failed && !cancelled && <p>If you were charged, contact the restaurant with order #{id.slice(-6).toUpperCase()}.</p>}
          </>
        )}
        {token && <Link to="/myorders" className="ghost-link">My Orders</Link>}
      </section>
    </div>
  );
};

export default OrderSuccess;
