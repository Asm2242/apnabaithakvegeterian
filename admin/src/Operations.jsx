import {listen} from "./live.mjs";
import {useEffect,useState} from "react";
import {toast} from "react-toastify";
const ist=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const fmt=n=>n.toLocaleString("en-IN",{style:"currency",currency:"INR"});
export default function Operations({client}){
  const [day,setDay]=useState(ist);
  const [data,setData]=useState(null);
  const [busy,setBusy]=useState(false);
  const [revision,reload]=useState(0);
  const [id,newId]=useState(()=>crypto.randomUUID());
  useEffect(()=>{
    const controller=new AbortController();
    client.get("/api/admin/operations",{params:{day},signal:controller.signal,timeout:12000})
      .then(r=>setData(r.data)).catch(()=>{if(!controller.signal.aborted)toast.error("Report unavailable");});
    return ()=>controller.abort();
  },[day,revision]);
  useEffect(()=>listen(({type})=>{if(["order","ready","resync"].includes(type))reload(x=>x+1);}),[]);
  async function record(e){
    e.preventDefault();
    const form=e.currentTarget;
    const body=Object.fromEntries(new FormData(form));
    setBusy(true);
    try{
      await client.post("/api/admin/operations",{...body,id,value:Number(body.value)},{timeout:12000});
      newId(crypto.randomUUID());form.reset();reload(x=>x+1);toast.success("Entry saved");
    }catch{toast.error("Check report before retrying the same entry.");}
    finally{setBusy(false);}
  }
  const rows=data?.sales||[];
  const sum=k=>rows.reduce((a,b)=>a+b[k],0);
  const cost=(data?.entries||[]).filter(e=>e.unit==="₹").reduce((n,e)=>n+e.value,0)/100;
  const summary=["Apna Baithak · "+day+" IST",sum("orders")+" completed orders","Collected "+fmt(sum("collected")),"Cash "+fmt(sum("cash")),"Wallet redeemed "+fmt(sum("wallet")),"Expenses "+fmt(cost),"Collections less expenses "+fmt(sum("collected")-cost)].join("\n");
  return <section className="ops">
    <header><h2>Daily operations</h2><input aria-label="Report date" type="date" max={ist()} value={day} onChange={e=>setDay(e.target.value||ist())}/><button onClick={()=>reload(x=>x+1)}>Refresh</button></header>
    {data?.day===day && <>
      <div className="card"><h3>Settlement summary</h3>
        <p style={{whiteSpace:"pre-line",lineHeight:1.8}}>{summary}</p>
        <small>Based on recorded completion times. Expenses are entered manually. Wallet use is shown separately.</small>
        <p><a href={"https://wa.me/?text="+encodeURIComponent(summary)} target="_blank" rel="noreferrer">Review WhatsApp draft</a></p>
        {rows.map(row=><p key={row._id||"shop"}>{row._id?"Rider #"+row._id.slice(-6):"Shop"} · {row.orders} orders · {fmt(row.cash)} cash</p>)}
      </div>
      {day===ist() && <form className="card" onSubmit={record}><h3>Record expense or stock</h3>
        <label>Description<input name="label" required maxLength={70} placeholder="Milk, packaging or rent"/></label>
        <label>Type<select name="unit"><option value="₹">Expense · ₹</option><option>kg</option><option>L</option><option>pcs</option></select></label>
        <label>Amount or quantity<input name="value" type="number" required step="0.01" /></label>
        <p>Use a negative value for stock used or an expense reversal. Keep the item name and unit consistent.</p>
        <button disabled={busy}>Save entry</button>
      </form>}
      <div className="card"><h3>Stock through {day}</h3>
        {data.stock.map(({_id,qty})=><p key={JSON.stringify(_id)}>{_id.name} · {qty/1000} {_id.unit} {qty<=0 && " · Check stock"}</p>)}
        {!data.stock.length && <p>No stock entries yet.</p>}
      </div>
      <div className="card"><h3>Day book</h3>
        {data.entries.map(e=><p key={e._id}>{e.label} · {e.unit==="₹"?fmt(e.value/100):e.value/1000+" "+e.unit}</p>)}
        {!data.entries.length && <p>No entries for this day.</p>}
      </div>
    </>}
  </section>;
}
