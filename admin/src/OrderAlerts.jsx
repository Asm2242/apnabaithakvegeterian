import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import "./OrderAlerts.css";

const READ_KEY = "apna-read-order-alerts";

function readAcknowledged() {
  try {
    const items = JSON.parse(sessionStorage.getItem(READ_KEY) || "[]");
    return new Set(Array.isArray(items) ? items : []);
  } catch {
    return new Set();
  }
}

function playRingtone(context) {
  const output = context.createGain();
  output.connect(context.destination);
  const start = context.currentTime;
  [659, 880, 1047, 880, 1047].forEach((frequency, index) => {
    const time = start + [0, .17, .34, .7, .87][index];
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(.001, time);
    volume.gain.exponentialRampToValueAtTime(.22, time + .025);
    volume.gain.exponentialRampToValueAtTime(.001, time + .16);
    tone.connect(volume).connect(output);
    tone.start(time);
    tone.stop(time + .17);
  });
  return () => output.disconnect();
}

export default function OrderAlerts({ token, api, onOrders }) {
  const [issues,setIssues]=useState([]);
  const [alerts, setAlerts] = useState([]);
  const [pending, setPending] = useState([]);
  const [acknowledged, setAcknowledged] = useState(readAcknowledged);
  const [connected, setConnected] = useState(null);
  const [sound, setSound] = useState(false);
  const dialog = useRef(null);
  const audio = useRef(null);
  const preview = useRef(null);
  const unread = new Set(pending.filter((id) => !acknowledged.has(id)));
  const ringing = sound && unread.size > 0;

  const markRead = (id) => {
    const next = new Set(acknowledged).add(id);
    setAcknowledged(next);
    try { sessionStorage.setItem(READ_KEY, JSON.stringify([...next].slice(-300))); } catch { /* storage can be unavailable */ }
  };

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
        const { data } = await client.get("/api/order/alerts?dispatch=1", { signal: controller.signal, timeout: 8000 });
        if (controller.signal.aborted) return;
        if (!data.success || !Array.isArray(data.data)) throw new Error("Could not check orders");
        const placed = data.data.filter((order) => order.status === "PLACED");
        const incoming = placed.filter((order) => !seen.has(order._id));
        // The list request can finish before the first alert request. Refresh it
        // once on startup too, so a newly placed order is never stranded until
        // the slower dashboard interval runs.
        if (!seeded && placed.length) window.dispatchEvent(new Event("apna-admin-new-orders"));
        placed.forEach((order) => seen.add(order._id));
        const placedIDs = new Set(placed.map((order) => order._id));
        const reports=(data.issues || []).map(issue=>({...issue,key:[issue._id,issue.riderIssueAt,issue.riderIssue].join(":")}));
        const fresh=reports.filter(issue=>!seen.has(issue.key));
        reports.forEach(issue=>seen.add(issue.key));
        setIssues(reports);
        setPending([...placedIDs,...reports.map(issue=>issue.key)]);
        if (seeded && fresh.length) {
          toast.warn("Rider report · "+fresh[0].riderIssue);
          window.dispatchEvent(new Event("apna-admin-new-orders"));
        }
        setAlerts((previous) => [...placed, ...previous.filter((order) => !placedIDs.has(order._id)).slice(0, 25)]);
        setConnected(true);
        if (seeded && incoming.length) {
          toast.info(incoming.length === 1 ? "New order received" : `${incoming.length} new orders received`);
          window.dispatchEvent(new Event("apna-admin-new-orders"));
        }
        seeded = true;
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

  useEffect(() => {
    if (!ringing) return;
    preview.current?.();
    preview.current = null;
    let stop = () => {};
    const ring = () => {
      stop();
      if (audio.current?.state === "running") stop = playRingtone(audio.current);
    };
    ring();
    const timer = setInterval(ring, 3000);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [ringing]);

  useEffect(() => () => {
    preview.current?.();
    audio.current?.close().catch(() => {});
  }, []);

  const toggleSound = async () => {
    preview.current?.();
    preview.current = null;
    if (sound) {
      setSound(false);
      return;
    }
    try {
      audio.current ??= new (window.AudioContext || window.webkitAudioContext)();
      await audio.current.resume();
      if (!unread.size) preview.current = playRingtone(audio.current);
      setSound(true);
    } catch {
      toast.error("This browser could not play the order ringtone.");
    }
  };

  return (
    <>
      <button type="button" className="order-alert-bell" aria-haspopup="dialog"
        aria-label={unread.size ? `Order notifications, ${unread.size} unread` : "Order notifications"}
        onClick={() => dialog.current.showModal()}>
        🔔{unread.size > 0 && <span aria-hidden="true">{Math.min(unread.size, 99)}</span>}
      </button>
      <dialog ref={dialog} className="order-alert-dialog" aria-labelledby="order-alert-heading">
        <header><h2 id="order-alert-heading">Order notifications</h2><button type="button" autoFocus aria-label="Close notifications" onClick={() => dialog.current.close()}>×</button></header>
        <p role="status">{connected === null ? "Connecting…" : connected ? "Watching for new orders" : "Connection interrupted. Retrying…"}</p>
        <button type="button" aria-pressed={sound} onClick={toggleSound}>{sound ? "Mute ringtone" : "Enable ringtone"}</button>
        {issues.length>0 && <section className="dispatch-reports">
          <h3>Riders needing help</h3>
          <ul>{issues.map(issue=><li key={issue.key}>
            <strong>#{issue._id.slice(-6).toUpperCase()} · {issue.riderIssue}</strong>
            <button type="button" onClick={()=>{dialog.current.close();onOrders(issue._id)}}>Review delivery</button>
            {unread.has(issue.key) && <button type="button" onClick={()=>markRead(issue.key)}>Mark as read</button>}
          </li>)}</ul>
        </section>}
        {alerts.length === 0 ? <p>No new orders in this session.</p> : (
          <ul>{alerts.map((order) => (
            <li key={order._id}>
              <strong>Order #{order._id.slice(-6).toUpperCase()}</strong>
              <span>{order.mode === "takeaway" ? "Pickup" : "Delivery"} · ₹{order.amount}</span>
              {unread.has(order._id) && <button type="button" onClick={() => markRead(order._id)}>Mark as read</button>}
            </li>
          ))}</ul>
        )}
        <button type="button" onClick={() => { dialog.current.close(); onOrders(); }}>Open orders</button>
      </dialog>
    </>
  );
}
