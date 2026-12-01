import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import "./OrderAlerts.css";

function playRingtone(context) {
  const start = context.currentTime;
  [659, 880, 1047, 880, 1047].forEach((frequency, index) => {
    const time = start + [0, .17, .34, .7, .87][index];
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(.001, time);
    volume.gain.exponentialRampToValueAtTime(.22, time + .025);
    volume.gain.exponentialRampToValueAtTime(.001, time + .16);
    tone.connect(volume).connect(context.destination);
    tone.start(time);
    tone.stop(time + .17);
  });
}

export default function OrderAlerts({ token, api, onOrders }) {
  const [alerts, setAlerts] = useState([]);
  const [unread, setUnread] = useState(0);
  const [connected, setConnected] = useState(null);
  const [sound, setSound] = useState(false);
  const dialog = useRef(null);
  const audio = useRef(null);
  const soundEnabled = useRef(false);

  useEffect(() => {
    const client = api(token);
    const controller = new AbortController();
    const seen = new Set();
    let seeded = false;
    let busy = false;
    let timer;

    const poll = async () => {
      if (busy || controller.signal.aborted) return;
      busy = true;
      clearTimeout(timer);
      try {
        const { data } = await client.get("/api/order/alerts", { signal: controller.signal, timeout: 8000 });
        if (controller.signal.aborted) return;
        if (!data.success || !Array.isArray(data.data)) throw new Error("Could not check orders");
        const incoming = data.data.filter((order) => seeded && !seen.has(order._id));
        data.data.forEach((order) => seen.add(order._id));
        seeded = true;
        setConnected(true);
        if (incoming.length) {
          setAlerts((previous) => [...incoming, ...previous].slice(0, 25));
          if (!dialog.current?.open) setUnread((count) => count + incoming.length);
          toast.info(incoming.length === 1 ? "New order received" : `${incoming.length} new orders received`);
          if (soundEnabled.current && audio.current?.state === "running") playRingtone(audio.current);
          window.dispatchEvent(new Event("apna-admin-new-orders"));
        }
      } catch {
        if (!controller.signal.aborted) setConnected(false);
      } finally {
        busy = false;
        if (!controller.signal.aborted) timer = setTimeout(poll, 4000);
      }
    };
    const refreshOnReturn = () => { if (!document.hidden) poll(); };
    poll();
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [api, token]);

  useEffect(() => () => { audio.current?.close().catch(() => {}); }, []);

  const toggleSound = async () => {
    if (soundEnabled.current) {
      soundEnabled.current = false;
      setSound(false);
      return;
    }
    try {
      audio.current ??= new (window.AudioContext || window.webkitAudioContext)();
      await audio.current.resume();
      playRingtone(audio.current);
      soundEnabled.current = true;
      setSound(true);
    } catch {
      toast.error("This browser could not play the order ringtone.");
    }
  };

  return (
    <>
      <button type="button" className="order-alert-bell" aria-haspopup="dialog"
        aria-label={unread ? `Order notifications, ${unread} unread` : "Order notifications"}
        onClick={() => { setUnread(0); dialog.current.showModal(); }}>
        🔔{unread > 0 && <span aria-hidden="true">{Math.min(unread, 99)}</span>}
      </button>
      <dialog ref={dialog} className="order-alert-dialog" aria-labelledby="order-alert-heading">
        <header><h2 id="order-alert-heading">Order notifications</h2><button type="button" autoFocus aria-label="Close notifications" onClick={() => dialog.current.close()}>×</button></header>
        <p role="status">{connected === null ? "Connecting…" : connected ? "Watching for new orders" : "Connection interrupted. Retrying…"}</p>
        <button type="button" aria-pressed={sound} onClick={toggleSound}>{sound ? "Mute ringtone" : "Enable ringtone"}</button>
        {alerts.length === 0 ? <p>No new orders in this session.</p> : (
          <ul>{alerts.map((order) => (
            <li key={order._id}>
              <strong>Order #{order._id.slice(-6).toUpperCase()}</strong>
              <span>{order.mode === "takeaway" ? "Pickup" : "Delivery"} · ₹{order.amount}</span>
            </li>
          ))}</ul>
        )}
        <button type="button" onClick={() => { dialog.current.close(); onOrders(); }}>Open orders</button>
      </dialog>
    </>
  );
}
