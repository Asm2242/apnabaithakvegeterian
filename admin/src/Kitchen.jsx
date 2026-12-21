import {useState,useEffect} from "react";
import {kitchenPrint} from "./kitchenPrint";

export default function Kitchen({client,logout}){
 const [tickets,setTickets]=useState([]),[team,setTeam]=useState([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [revision,reload]=useState(0);
 useEffect(()=>{
  const c=new AbortController();
  async function load(){
   try{
    const {data}=await client.get("/api/kitchen/tickets",{signal:c.signal,timeout:8000});
    if(!data.success)throw Error();
    setTickets(data.data);
   }catch{if(!c.signal.aborted){setTickets([]);setError("Check connection or sign in again.")}}
  }
  if(!logout)client.get("/api/kitchen/staff",{signal:c.signal}).then(r=>setTeam(r.data.data||[])).catch(()=>{});
  load();const timer=setInterval(load,12000);
  return ()=>{clearInterval(timer);c.abort()};
 },[revision]);
 async function post(path,body){
  if(busy)return;
  setBusy(true);setError("");
  try{
   const {data}=await client.post("/api/kitchen/"+path,body,{timeout:12000});
   if(!data.success)throw Error();
   return true;
  }catch(e){setError(e.response?.data?.message||"Please refresh and check the latest status.");return false}
  finally{setBusy(false);reload(x=>x+1)}
 }
 return <main className="ops">
 <header><h2>Kitchen display</h2><button onClick={()=>{setError("");reload(x=>x+1)}}>Refresh</button>{logout&&<button onClick={logout}>Sign out</button>}</header>
 {error&&<p role="alert">{error}</p>}
 {!logout&&<details className="card" style={{gridColumn:"1/-1"}}><summary>Kitchen staff · Manage access</summary>
 <p>Kitchen accounts can view kitchen tickets, print, start cooking and mark ready. Sign in with the staff email on the admin website.</p>
 <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await post("staff",Object.fromEntries(new FormData(f))))f.reset()}}>
 <input placeholder="Name" name="name" required/><input name="email" type="email" required placeholder="Staff email"/>
 <input name="password" type="password" autoComplete="new-password" placeholder="Password · 12 characters minimum" minLength={12} required/>
 <button disabled={busy}>Add kitchen staff</button></form>
 {team.map(t=><p key={t._id}>{t.name} · {t.email} {t.active?<button disabled={busy} onClick={()=>{if(confirm("Disable access for "+t.name+"?"))post("disable",{id:t._id})}}>Disable</button>:"Disabled"}</p>)}</details>}
 {["CONFIRMED","PREPARING","READY"].map((stage,i)=>{
 const rows=tickets.filter(o=>o.status===stage);
 return <section key={stage}><h3>{["Accepted","Cooking","Ready"][i]} · {rows.length}</h3>
 {rows.map(o=><article key={o._id} className="card" style={{marginTop:12}}>
 <b>#{o._id.slice(-6)} · {o.mode}</b>
 {o.scheduledFor&&<p>Requested {new Date(o.scheduledFor).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>}
 {o.items.map((item,j)=><p key={j}>{item.qty??item.quantity??1} × {item.name} {item.size}</p>)}
 {o.notes&&<p>Note · {o.notes}</p>}
 <button className="desk-primary" onClick={()=>kitchenPrint(o)}>Print</button>
 {i<2&&<button className="desk-primary" disabled={busy} onClick={()=>post("advance",{id:o._id,status:stage})}>{i?"Mark ready":"Start cooking"}</button>}
 </article>)}</section>})}
 </main>
}
