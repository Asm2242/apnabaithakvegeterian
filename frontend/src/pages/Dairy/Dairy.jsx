import { useContext, useEffect, useState } from "react";
import { StoreContext } from "../../Context/StoreContext";
import "./Dairy.css";

const number = "+919454999442";
const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export default function Dairy() {
  const { url } = useContext(StoreContext);
  const [state, setState] = useState({ kind: "loading", rows: [] });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort("timeout"), 8000);
    setState({ kind: "loading", rows: [] });
    fetch(url + "/api/dairy/products", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Catalogue unavailable");
        return response.json();
      })
      .then((body) => {
        if (!body.success || !Array.isArray(body.data)) throw new Error("Catalogue unavailable");
        if (!controller.signal.aborted) setState({ kind: "ready", rows: body.data });
      })
      .catch(() => { if (!controller.signal.aborted || controller.signal.reason === "timeout") setState({ kind: "failed", rows: [] }); })
      .finally(() => window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort("unmount"); };
  }, [url, refresh]);

  return (
    <div className="ab-dairy">
      <header className="ab-dairy__hero">
        <div>
          <span className="ab-dairy__kicker">APNA BAITHAK · ELDECO CITY, LUCKNOW</span>
          <h1>Dairy Home Delivery</h1>
          <p>Ask about Amul Taaza, Amul Gold, Masti Dahi and Lassi. Confirm packs, delivery area and any delivery charges when you call.</p>
          <a className="ab-dairy__call" href={"tel:" + number}>Call +91 94549 99442</a>
        </div>
        <span className="ab-dairy__mark" aria-hidden="true">🥛</span>
      </header>
      <section aria-labelledby="ab-dairy-products">
        <h2 id="ab-dairy-products">Dairy products</h2>
        {state.kind === "loading" && <p role="status">Checking the dairy catalogue…</p>}
        {state.kind === "failed" && <div role="status"><p>Catalogue unavailable right now. You can still call to check availability.</p><button className="ab-dairy__retry" type="button" onClick={() => setRefresh((value) => value + 1)}>Reload catalogue</button></div>}
        {state.kind === "ready" && !state.rows.length && <p>Products aren’t listed online yet. Call to check what’s available.</p>}
        {state.kind === "ready" && !!state.rows.length && (
          <ul className="ab-dairy__grid">
            {state.rows.map((item) => (
              <li key={item._id}>
                <span className="ab-dairy__pack">{item.pack}</span>
                <h3>{item.name}</h3>
                {item.description && <p>{item.description}</p>}
                <footer><strong>{item.pricePaise == null ? "Call for price" : price.format(item.pricePaise / 100)}</strong>
                  <span className={item.inStock ? "ab-dairy__in" : "ab-dairy__out"}>{item.inStock ? "In stock" : "Out of stock"}</span>
                </footer>
              </li>
            ))}
          </ul>
        )}
        <p className="ab-dairy__note">Dairy delivery is arranged by phone. Stock is not reserved until the shop confirms it. Pickup: Arcade 1, Eldeco City.</p>
      </section>
    </div>
  );
}
