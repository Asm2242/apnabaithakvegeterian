import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import "./DairyStock.css";

const starter = ["Amul Taaza Milk", "Amul Gold Milk", "Amul Masti Dahi", "Amul Lassi"];
const empty = { id: "", name: "", pack: "", description: "", price: "", stock: "", published: false };
const toForm = (row) => ({
  id: row._id, name: row.name, pack: row.pack, description: row.description || "",
  price: row.pricePaise == null ? "" : (row.pricePaise / 100).toFixed(2),
  stock: String(row.stock), published: row.published === true,
});

export default function DairyStock({ token, apiBase }) {
  const [form, setForm] = useState(empty);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const url = apiBase + "/api/dairy/admin/products";
  const load = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const { data } = await axios.get(url, { headers: { token }, signal, timeout: 10000 });
      if (!data.success) throw new Error(data.message);
      setRows(data.data);
    } catch (err) {
      if (!signal?.aborted) setError(err?.response?.data?.message || err.message || "Could not load dairy stock.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [token, url]);
  useEffect(() => {
    const control = new AbortController();
    load(control.signal);
    return () => control.abort();
  }, [load]);

  const change = (key) => (event) => {
    const value = key === "published" ? event.target.checked : event.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  async function save(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    const listedPrice = form.price.trim();
    const parsedStock = Number(form.stock);
    if ((listedPrice && !/^\d+(\.\d{1,2})?$/.test(listedPrice)) ||
      (listedPrice && Number(listedPrice) > 100000) ||
      !form.stock.trim() || !Number.isInteger(parsedStock) || parsedStock < 0 || parsedStock > 100000) {
      setError("Enter a valid INR price (or leave blank), and a whole-number stock count.");
      return;
    }
    const payload = {
      name: form.name.trim(), pack: form.pack.trim(), description: form.description.trim(),
      pricePaise: listedPrice ? Math.round(Number(listedPrice) * 100) : null,
      stock: parsedStock, published: form.published,
    };
    setSaving(true);
    try {
      const { data } = await axios({
        method: form.id ? "patch" : "post",
        url: form.id ? url + "/" + encodeURIComponent(form.id) : url,
        headers: { token }, data: payload, timeout: 10000,
      });
      if (!data.success || !data.data?._id) throw new Error(data.message || "Could not save product.");
      const saved = data.data;
      setRows((old) => [...old.filter((row) => row._id !== saved._id), saved]
        .sort((a, b) => a.name.localeCompare(b.name) || a.pack.localeCompare(b.pack)));
      setNotice(saved.name + " saved" + (saved.published ? " to the public dairy catalogue." : " as a hidden item."));
      setForm(empty);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || "Could not save product.");
    } finally {
      setSaving(false);
    }
  }

  function edit(row) {
    setError("");
    setNotice("");
    setForm(toForm(row));
    document.getElementById("dairy-name")?.focus();
  }

  return (
    <section className="card dairy-admin" aria-labelledby="dairy-stock-title">
      <h2 id="dairy-stock-title">Dairy stock</h2>
      <p>These products are separate from the restaurant menu. Update stock manually after a phone sale. New items start hidden.</p>
      {error && <p className="err" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <form onSubmit={save}>
        <fieldset disabled={saving || loading}>
          <legend>{form.id ? "Edit dairy product" : "Add dairy product"}</legend>
          {!form.id && <div className="dairy-admin__starter" aria-label="Starter product names">
            {starter.map((name) => <button type="button" key={name} onClick={() => setForm({ ...empty, name })}>{name}</button>)}
          </div>}
          <div className="dairy-admin__inputs">
            <label>Product name<input id="dairy-name" value={form.name} onChange={change("name")} required maxLength={100} /></label>
            <label>Pack size or unit<input value={form.pack} onChange={change("pack")} required maxLength={40} placeholder="e.g. 500 ml" /></label>
            <label>Price in INR, optional<input value={form.price} onChange={change("price")} inputMode="decimal" placeholder="Leave blank for call for price" /></label>
            <label>Units in stock<input value={form.stock} onChange={change("stock")} inputMode="numeric" type="number" min="0" max="100000" step="1" required /></label>
          </div>
          <label>Description, optional<textarea value={form.description} onChange={change("description")} maxLength={300} rows={2} /></label>
          <label className="dairy-admin__check"><input type="checkbox" checked={form.published} onChange={change("published")} />Show on dairy page</label>
          <div className="dairy-admin__actions">
            <button type="submit">{saving ? "Saving…" : form.id ? "Save changes" : "Add product"}</button>
            {form.id && <button type="button" onClick={() => setForm(empty)}>Cancel edit</button>}
          </div>
        </fieldset>
      </form>
      <div className="dairy-admin__list-title"><h3>Current catalogue</h3><button type="button" disabled={saving || loading} onClick={() => load()}>Refresh</button></div>
      {loading ? <p role="status">Loading dairy stock…</p> : rows.length ? (
        <ul className="dairy-admin__list">{rows.map((row) => (
          <li key={row._id}>
            <div><strong>{row.name}</strong><span>{row.pack} · {row.pricePaise == null ? "Call for price" : "₹" + (row.pricePaise / 100).toFixed(2)} · {row.stock} in stock · {row.published ? "Visible" : "Hidden"}</span></div>
            <button type="button" aria-label={`Edit ${row.name}, ${row.pack}`} disabled={saving} onClick={() => edit(row)}>Edit</button>
          </li>
        ))}</ul>
      ) : !error && <p>No dairy products added yet.</p>}
    </section>
  );
}
