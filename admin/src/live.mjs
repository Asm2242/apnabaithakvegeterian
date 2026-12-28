// Identical in the three independent Vite roots. Never put credentials in URLs.
export function listen(callback) {
  const handle = e => callback(e.detail);
  window.addEventListener("apna-live",handle);
  return () => window.removeEventListener("apna-live",handle);
}

export async function readEvents(body, emit, signal) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!signal.aborted) {
      const {done,value} = await reader.read();
      if (done || signal.aborted) return;
      buffer += decoder.decode(value,{stream:true});
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (line.startsWith("data: ") && !signal.aborted) emit(JSON.parse(line.slice(6)));
      }
    }
  } finally { await reader.cancel().catch(()=>{}); }
}

export function connect(base, audience, token, expired) {
  let active = true, retry, watchdog, current, delay = 400, last = 0;
  const emit = detail => window.dispatchEvent(new CustomEvent("apna-live",{detail}));
  async function open() {
    if (!active) return;
    clearTimeout(retry);
    current?.abort();
    const controller = new AbortController();
    current = controller;
    const received = event => {
      last = Date.now();
      clearTimeout(watchdog);
      watchdog = setTimeout(() => controller.abort(),40000);
      if (event.type === "ready") delay = 400;
      if (event.type !== "ping") emit(event);
    };
    received({type:"connecting"});
    try {
      const res = await fetch(base+"/api/live?audience="+audience,{
        headers:token ? {token} : {},cache:"no-store",signal:controller.signal
      });
      if (!active || controller !== current) return;
      if (res.status === 401 || res.status === 403) {
        active = false;
        clearTimeout(watchdog);
        expired();
        return;
      }
      if (!res.ok || !res.headers.get("content-type")?.startsWith("text/event-stream")) throw new Error();
      await readEvents(res.body,received,controller.signal);
    } catch { /* Retry only the transport. All snapshots follow a successful subscription. */ }
    if (active && controller === current) {
      clearTimeout(watchdog);
      emit({type:"offline"});
      retry = setTimeout(open,delay + Math.random()*300);
      delay = Math.min(15000,delay*2);
    }
  }
  const resume = () => {
    if (!document.hidden && Date.now()-last > 16000) open();
  };
  window.addEventListener("online",open);
  window.addEventListener("pageshow",resume);
  document.addEventListener("visibilitychange",resume);
  open();
  return () => {
    active = false;
    current?.abort();
    clearTimeout(retry);
    clearTimeout(watchdog);
    window.removeEventListener("online",open);
    window.removeEventListener("pageshow",resume);
    document.removeEventListener("visibilitychange",resume);
  };
}

export function patchRows(rows, row) {
  return rows.some(r=>r._id===row._id)
    ? rows.map(r=>r._id===row._id ? {...r,...row} : r) : [row,...rows];
}
