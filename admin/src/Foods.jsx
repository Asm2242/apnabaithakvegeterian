import {listen,patchRows} from "./live.mjs";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import "./Foods.css";
import BulkPrices from "./BulkPrices.jsx";

const CATEGORIES = [
  "Chai & Coffee", "Drinks & Dairy", "Breakfast", "Maggi", "Sandwich", "Burger", "Pizza",
  "Chinese", "Snacks", "Paratha & Roti", "Dal & Sabzi", "Raita", "Dessert", "Thali", "Combo",
];
const EMPTY_DISH = {
  prepMinutes:"",serving:"",ingredients:"",allergens:"",spice:"",extras:[],
  name: "", description: "", category: "Snacks", price: "", halfPrice: "",
  fullPrice: "", pricing: "single", bestSeller: false, available: true,
};
const isAvailable = (dish) => dish.available !== false;
const priceLabels = (mode) => mode === "pizza" ? ["Small", "Regular"] : ["Half", "Full"];
const pricingMode = (dish) => dish.isPizza ? "pizza" : dish.halfPrice != null && dish.fullPrice != null ? "portion" : "single";
const money = (value) => `₹${Number(value).toLocaleString("en-IN")}`;

export default function Foods({ token, apiBase }) {
  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("name");
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_DISH);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [fileError, setFileError] = useState("");
  const editor = useRef(null);
  const fileInput = useRef(null);
  const imageUrl = (image) => !image ? "" : /^https?:\/\//.test(image) ? image : `${apiBase}/images/${image}`;

  const load = async (signal) => {
    setLoadError(false);
    try {
      const { data } = await axios.get(`${apiBase}/api/food/list`, { signal, timeout: 10000 });
      if (!data.success || !Array.isArray(data.data)) throw new Error();
      if (!signal?.aborted) setFoods(data.data);
    } catch {
      if (!signal?.aborted) setLoadError(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    const off=listen(({type,id,food})=>{
      if(type==="menu") setFoods(rows=>food?patchRows(rows,food):rows.filter(row=>row._id!==id));
      if(type==="ready" || type==="resync") load(controller.signal);
    });
    return () => {off();controller.abort();};
  }, [apiBase]);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const post = async (path, payload) => {
    const { data } = await axios.post(`${apiBase}/api/food/${path}`, payload, { headers: { token }, timeout: 30000 });
    if (!data.success) throw new Error(data.message || "Update failed.");
    return data;
  };

  const openEditor = (dish) => {
    setEditing(dish || null);
    const pricing = dish ? pricingMode(dish) : "single";
    setForm(dish ? {
      prepMinutes:dish.prepMinutes ?? "", serving:dish.serving || "", ingredients:dish.ingredients || "",
      allergens:dish.allergens || "",spice:dish.spice || "",extras:dish.extras || [],
      name: dish.name, description: dish.description || "", category: dish.category,
      price: dish.price, halfPrice: dish.halfPrice ?? (pricing === "pizza" ? Math.round(dish.price / 2) : ""),
      fullPrice: dish.fullPrice ?? (pricing === "pizza" ? dish.price : ""), pricing,
      bestSeller: Boolean(dish.bestSeller), available: isAvailable(dish),
    } : { ...EMPTY_DISH, category: category || EMPTY_DISH.category });
    setFile(null);
    setFileError("");
    if (fileInput.current) fileInput.current.value = "";
    editor.current.showModal();
  };

  const updateField = (event) => {
    const { name, type, value, checked } = event.target;
    setForm((previous) => ({ ...previous, [name]: type === "checkbox" ? checked : value }));
  };

  const changeExtra = (index, field, value) => setForm(previous => ({
    ...previous,extras:previous.extras.map((extra,i)=>i===index?{...extra,[field]:value}:extra)
  }));
  const updatePhoto = (event) => {
    const photo = event.target.files[0];
    if (photo && (!photo.type.startsWith("image/") || photo.size > 5 * 1024 * 1024)) {
      setFileError("Choose an image under 5 MB.");
      setFile(null);
      event.target.value = "";
      return;
    }
    setFileError("");
    setFile(photo || null);
  };

  const saveDish = async (event) => {
    event.preventDefault();
    if (busy || fileError) return;
    if (!form.name.trim() || (!editing && !file)) {
      toast.error("A dish name and photo are required.");
      return;
    }

    const variants = form.pricing !== "single";
    const payload = new FormData();
    const fields = {
      prepMinutes:form.prepMinutes, serving:form.serving, ingredients:form.ingredients,
      allergens:form.allergens,spice:form.spice,
      extras:JSON.stringify(form.extras.map(e=>({name:e.name,price:Number(e.price)}))),
      name: form.name.trim(), description: form.description.trim(), category: form.category,
      price: variants ? form.halfPrice : form.price,
      isPizza: form.pricing === "pizza", bestSeller: form.bestSeller,
    };
    if (variants) Object.assign(fields, { halfPrice: form.halfPrice, fullPrice: form.fullPrice });
    if (editing) Object.assign(fields, { id: editing._id, available: form.available, clearSizes: !variants });
    Object.entries(fields).forEach(([key, value]) => payload.append(key, value));
    if (file) payload.append("image", file);

    setBusy(true);
    try {
      await post(editing ? "update" : "add", payload);
      editor.current.close();
      setFile(null);
      toast.success(editing ? "Dish updated" : "Dish added to the menu");
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || "Could not save dish.");
    } finally {
      setBusy(false);
    }
  };

  const setAvailability = async (dishes, available) => {
    const targets = dishes.filter((dish) => isAvailable(dish) !== available);
    if (!targets.length) return;
    setBusy(true);
    try {
      const succeeded = new Set();
      for (let index = 0; index < targets.length; index += 5) {
        const batch = targets.slice(index, index + 5);
        const outcomes = await Promise.allSettled(batch.map((dish) => post("update", { id: dish._id, available })));
        outcomes.forEach((outcome, i) => {
          if (outcome.status === "fulfilled") succeeded.add(batch[i]._id);
        });
      }
      setFoods((previous) => previous.map((dish) => succeeded.has(dish._id) ? { ...dish, available } : dish));
      setSelected((previous) => previous.filter((id) => !succeeded.has(id)));
      if (succeeded.size) toast.success(`${succeeded.size} dish(es) marked ${available ? "available" : "sold out"}`);
      if (succeeded.size !== targets.length) toast.error(`${targets.length - succeeded.size} dish(es) could not be updated.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const removeDish = async (dish) => {
    if (!window.confirm(`Permanently delete “${dish.name}” from the menu?`)) return;
    setBusy(true);
    try {
      await post("remove", { id: dish._id });
      setFoods((previous) => previous.filter(({ _id }) => _id !== dish._id));
      setSelected((previous) => previous.filter((id) => id !== dish._id));
      toast.success("Dish deleted");
    } catch (error) {
      toast.error(error.message || "Could not delete dish.");
    } finally {
      setBusy(false);
    }
  };

  const availableCount = foods.filter(isAvailable).length;
  const bestsellerCount = foods.filter((dish) => dish.bestSeller).length;
  const categories = [...new Set([...CATEGORIES, ...foods.map((dish) => dish.category).filter(Boolean)])];
  const needle = query.trim().toLowerCase();
  const filtered = foods.filter((dish) =>
    (!category || dish.category === category) &&
    (status === "all" || (status === "bestsellers" ? dish.bestSeller : isAvailable(dish) === (status === "available"))) &&
    `${dish.name} ${dish.category || ""} ${dish.description || ""}`.toLowerCase().includes(needle)
  ).sort((a, b) => {
    if (sort === "price-low") return (a.halfPrice ?? a.price) - (b.halfPrice ?? b.price);
    if (sort === "price-high") return (b.halfPrice ?? b.price) - (a.halfPrice ?? a.price);
    return a.name.localeCompare(b.name);
  });
  const selectedDishes = filtered.filter((dish) => selected.includes(dish._id));
  const allSelected = filtered.length > 0 && selectedDishes.length === filtered.length;
  const clearFilters = () => { setQuery(""); setCategory(""); setStatus("all"); setSelected([]); };
  const toggleDish = (id) => setSelected((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]);
  const labels = priceLabels(form.pricing);

  return (
    <section className="catalog-admin" aria-labelledby="catalog-admin-title">
      <header className="catalog-header">
        <div><h2 id="catalog-admin-title">Menu catalog</h2><p>Manage dish prices, photos and availability.</p></div>
        <button className="catalog-primary" type="button" disabled={busy} onClick={() => openEditor()}>+ Add dish</button>
      </header>

      <BulkPrices foods={foods} apiBase={apiBase} token={token} onUpdated={load}/>

      <div className="catalog-metrics" aria-label="Filter dishes by status">
        {[["all", "All dishes", foods.length], ["available", "Available", availableCount], ["soldout", "Sold out", foods.length - availableCount], ["bestsellers", "Bestsellers", bestsellerCount]].map(([key, label, count]) => (
          <button key={key} type="button" aria-pressed={status === key} onClick={() => { setStatus(key); setSelected([]); }}>
            <strong>{count}</strong><span>{label}</span>
          </button>
        ))}
      </div>

      <div className="catalog-filters">
        <label>Search dishes<input type="search" placeholder="Name, category or description" value={query} onChange={(event) => { setQuery(event.target.value); setSelected([]); }} /></label>
        <label>Category<select value={category} onChange={(event) => { setCategory(event.target.value); setSelected([]); }}>
          <option value="">All categories</option>
          {categories.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>Sort<select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="name">Name A–Z</option>
          <option value="price-low">Price low to high</option>
          <option value="price-high">Price high to low</option>
        </select></label>
      </div>

      {loadError && <p role="status">Could not refresh dishes. <button type="button" onClick={() => load()}>Retry</button></p>}
      {loading ? <p role="status">Loading menu…</p> : filtered.length === 0 ? (
        <div className="catalog-empty"><p>{foods.length ? "No dishes match these filters." : loadError ? "Menu unavailable." : "Your menu is empty."}</p>
          {foods.length > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}
        </div>
      ) : (
        <>
          <div className="catalog-selection">
            <label><input type="checkbox" checked={allSelected} disabled={busy} onChange={() => setSelected(allSelected ? [] : filtered.map((dish) => dish._id))} /> Select visible dishes</label>
            <span>{selectedDishes.length ? `${selectedDishes.length} selected` : `${filtered.length} of ${foods.length} dishes`}</span>
            {selectedDishes.length > 0 && (
              <div className="catalog-bulk-actions">
                <button type="button" disabled={busy || selectedDishes.every(isAvailable)} onClick={() => setAvailability(selectedDishes, true)}>Mark available</button>
                <button type="button" disabled={busy || selectedDishes.every((dish) => !isAvailable(dish))} onClick={() => setAvailability(selectedDishes, false)}>Mark sold out</button>
              </div>
            )}
          </div>

          <div className="catalog-grid">
            {filtered.map((dish) => {
              const pricing = pricingMode(dish);
              const [first, second] = priceLabels(pricing);
              return (
                <article key={dish._id} className="catalog-dish">
                  <div className="catalog-dish-image">
                    {dish.image ? <img src={imageUrl(dish.image)} loading="lazy" decoding="async" alt="" /> : <span>No photo</span>}
                    <label className="catalog-dish-select"><input type="checkbox" aria-label={`Select ${dish.name}`} checked={selected.includes(dish._id)} disabled={busy} onChange={() => toggleDish(dish._id)} /></label>
                    <span className={`catalog-stock ${isAvailable(dish) ? "in-stock" : ""}`}>{isAvailable(dish) ? "Available" : "Sold out"}</span>
                  </div>
                  <div className="catalog-dish-body">
                    <div className="catalog-dish-meta"><span>{dish.category}</span>{dish.bestSeller && <span>Bestseller</span>}</div>
                    <h3>{dish.name}</h3>
                    <p>{dish.description || "No description"}</p>
                    <strong className="catalog-dish-price">{pricing === "single" ? money(dish.price) : `${first} ${money(dish.halfPrice ?? Math.round(dish.price / 2))} · ${second} ${money(dish.fullPrice ?? dish.price)}`}</strong>
                    <div className="catalog-actions">
                      <button type="button" disabled={busy} onClick={() => openEditor(dish)}>Edit</button>
                      <button type="button" disabled={busy} onClick={() => setAvailability([dish], !isAvailable(dish))}>{isAvailable(dish) ? "Mark sold out" : "Make available"}</button>
                      <button type="button" className="catalog-delete" disabled={busy} onClick={() => removeDish(dish)}>Delete</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <dialog ref={editor} className="catalog-editor" aria-labelledby="catalog-editor-title" onCancel={(event) => { if (busy) event.preventDefault(); }} onClose={() => setFile(null)}>
        <form onSubmit={saveDish}>
          <header><h2 id="catalog-editor-title">{editing ? "Edit dish" : "Add dish"}</h2>
            <button type="button" aria-label="Close dish editor" disabled={busy} onClick={() => editor.current.close()}>×</button>
          </header>
          <fieldset className="catalog-form-content" disabled={busy}>
            <div className="catalog-editor-fields">
              <label>Dish name<input name="name" value={form.name} onChange={updateField} required /></label>
              <label>Category<select name="category" value={form.category} onChange={updateField} required>
                {categories.map((item) => <option key={item}>{item}</option>)}
              </select></label>
              <label className="catalog-wide">Description<textarea name="description" value={form.description} onChange={updateField} rows="3" /></label>
              <label className="catalog-wide">Pricing<select name="pricing" value={form.pricing} onChange={updateField}>
                <option value="single">Single price</option><option value="portion">Half and Full</option><option value="pizza">Small and Regular</option>
              </select></label>
              {form.pricing === "single" ? (
                <label>{form.category === "Drinks & Dairy" ? "Pack MRP (₹)" : "Price (₹)"}<input type="number" min="0" step="0.01" name="price" value={form.price} onChange={updateField} required /></label>
              ) : (
                <>
                  <label>{labels[0]} price (₹)<input type="number" min="0" step="0.01" name="halfPrice" value={form.halfPrice} onChange={updateField} required /></label>
                  <label>{labels[1]} price (₹)<input type="number" min="0" step="0.01" name="fullPrice" value={form.fullPrice} onChange={updateField} required /></label>
                </>
              )}
              <label>Prep time (min)<input type="number" name="prepMinutes" min="1" max="240" value={form.prepMinutes} onChange={updateField}/></label>
              <label>Serving / pack<input name="serving" placeholder="e.g. 6 pieces" maxLength={60} value={form.serving} onChange={updateField}/></label>
              <label className="catalog-wide">Spice level<select name="spice" value={form.spice} onChange={updateField}>
                <option value="">Unspecified</option>
                {["Mild","Medium","Hot","Extra hot"].map(s=><option key={s}>{s}</option>)}
              </select></label>
              <label className="catalog-wide">Ingredients<textarea name="ingredients" rows="2" maxLength={600} value={form.ingredients} onChange={updateField}/></label>
              <label className="catalog-wide">Allergens and cross-contact<input name="allergens" maxLength={300} value={form.allergens} onChange={updateField}/></label>
              <section className="catalog-wide catalog-extras">
                <strong>Optional extras per portion</strong>
                {form.extras.map((extra,i)=><div key={i}>
                  <input aria-label={"Extra "+(i+1)} required maxLength={32} placeholder="Topping" value={extra.name} onChange={e=>changeExtra(i,"name",e.target.value)}/>
                  <input aria-label={"Price in rupees "+(i+1)} required type="number" min="0" max="5000" placeholder="₹" value={extra.price} onChange={e=>changeExtra(i,"price",e.target.value)}/>
                  <button type="button" aria-label={"Remove extra "+(i+1)} onClick={()=>setForm({...form,extras:form.extras.filter((_,n)=>n!==i)})}>×</button>
                </div>)}
                {form.extras.length<8 && <button type="button" onClick={()=>setForm({...form,extras:[...form.extras,{name:"",price:""}]})}>+ Add topping</button>}
              </section>
              <div className="catalog-wide catalog-checks">
                <label><input type="checkbox" name="bestSeller" checked={form.bestSeller} onChange={updateField} /> Bestseller</label>
                {editing && <label><input type="checkbox" name="available" checked={form.available} onChange={updateField} /> Available to order</label>}
              </div>
            </div>
            <div className="catalog-photo">
              {preview || editing?.image ? <img src={preview || imageUrl(editing.image)} alt="Dish photo preview" /> : <div className="catalog-photo-placeholder">Dish photo preview</div>}
              <label>{editing ? "Replace photo" : "Dish photo"}<input ref={fileInput} type="file" accept="image/*" required={!editing} onChange={updatePhoto} /></label>
              {fileError ? <small role="alert">{fileError}</small> : <small>Images up to 5 MB</small>}
            </div>
          </fieldset>
          <footer>
            <button type="button" disabled={busy} onClick={() => editor.current.close()}>Cancel</button>
            <button type="submit" className="catalog-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Publish dish"}</button>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
