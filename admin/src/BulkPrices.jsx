import { useState } from "react";
import axios from "axios";

const snapshot = food => ({price:food.price,halfPrice:food.halfPrice ?? null,
  fullPrice:food.fullPrice ?? null,isPizza:food.isPizza === true});
const money = n => n === null ? "—" : "₹"+n;
const pricing = p => p.halfPrice === null ? money(p.price) :
  (p.isPizza ? "Small " : "Half ")+money(p.halfPrice)+" / "+(p.isPizza ? "Regular " : "Full ")+money(p.fullPrice);
const keys = ["price","halfPrice","fullPrice","isPizza"];
const equal = (a,b) => keys.every(k=>a?.[k]===b?.[k]);
const validMoney = n => Number.isFinite(n) && n >= 0 && n <= 100000 &&
  Math.abs(n*100-Math.round(n*100)) < 1e-7;
function validNext(p) {
  if (!p || !validMoney(p.price) || p.price<=0 || typeof p.isPizza !== "boolean") return false;
  return p.halfPrice===null && p.fullPrice===null ? !p.isPizza :
    validMoney(p.halfPrice) && validMoney(p.fullPrice) &&
    p.price===p.halfPrice && p.halfPrice>0 && p.fullPrice>=p.halfPrice;
}
export default function BulkPrices({foods,apiBase,token,onUpdated}) {
  const [open,setOpen]=useState(false);
  const [input,setInput]=useState("");
  const [rows,setRows]=useState(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const preview=()=>{
    setRows(null);setMessage("");
    try {
      const list=JSON.parse(input);
      if (!Array.isArray(list)||!list.length||list.length>150) throw Error("Paste an array of 1–150 price updates.");
      const ids=new Set();
      const current=new Map(foods.map(f=>[String(f._id),f]));
      for (const r of list) {
        const f=current.get(r?.id);
        if (!f || f.name!==r.name || ids.has(r.id) || !equal(snapshot(f),r.expected) ||
          !validNext(r.next) || r.expected.isPizza!==r.next.isPizza || equal(r.expected,r.next))
          throw Error("Dish identity, current prices or new prices do not match: "+(r?.name||"unknown dish")+".");
        ids.add(r.id);
      }
      setRows(list);
    } catch(e) {setMessage(e.message||"Invalid price batch.");}
  };
  const save=async()=>{
    if (!rows||busy)return;
    setBusy(true);setMessage("");
    try {
      const {data}=await axios.post(apiBase+"/api/food/bulk-prices",{updates:rows},{headers:{token},timeout:60000});
      if (!data.success||data.updated!==rows.length) throw Error(data.message||"Unexpected batch result.");
      setMessage(data.updated+" dishes updated. No menu push notifications were sent.");
      setRows(null);setInput("");
      await onUpdated();
    }catch(e){setRows(null);setMessage(e.response?.data?.message||"Could not confirm the batch. Refresh the catalogue before retrying.");await onUpdated();}
    finally{setBusy(false);}
  };
  return <section className="catalog-bulk-prices" aria-label="Bulk price update" style={{marginBlock:"1rem"}}>
    <button type="button" disabled={busy} onClick={()=>setOpen(v=>!v)}>{open?"Close bulk prices":"Bulk price update"}</button>
    {open&&<div style={{display:"grid",gap:"0.8rem",marginTop:"0.75rem"}}>
      <p>Paste a reviewed JSON price batch. Only matching dish IDs, names and current prices can be updated. No customer push notices are sent.</p>
      <label>Price batch JSON<textarea rows={6} value={input} disabled={busy} onChange={e=>{setInput(e.target.value);setRows(null);setMessage("");}} style={{display:"block",width:"100%"}}/></label>
      <button type="button" disabled={busy||!input.trim()} onClick={preview}>Preview price changes</button>
      {rows&&<>
        <div style={{overflowX:"auto",maxHeight:"22rem",overflowY:"auto"}}>
          <table style={{width:"100%",textAlign:"left"}}><thead><tr><th>Dish</th><th>Current price</th><th>New price</th></tr></thead>
          <tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td>{pricing(r.expected)}</td><td>{pricing(r.next)}</td></tr>)}</tbody></table>
        </div>
        <button className="catalog-primary" type="button" disabled={busy} onClick={save}>{busy?"Saving…":"Apply "+rows.length+" price changes"}</button>
      </>}
      {message&&<p role="status">{message}</p>}
    </div>}
  </section>;
}
