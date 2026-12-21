import {useContext,useState,useEffect} from "react";
import axios from "axios";
import {StoreContext} from "../../Context/StoreContext";
import {Link} from "react-router-dom";
import {toast} from "react-toastify";
export default function Enquiry(){
  const {url,token}=useContext(StoreContext);
  const [plans,setPlans]=useState([]);
  const [topic,setTopic]=useState("Account help");
  useEffect(()=>{
    const c=new AbortController();
    axios.get(url+"/api/order/config",{signal:c.signal}).then(({data})=>setPlans(data.data?.programmes||[])).catch(()=>{});
    return ()=>c.abort();
  },[url]);
  const plan=plans.find(p=>p.name===topic);
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  async function submit(event){
    event.preventDefault();
    if(busy)return;
    const form=new FormData(event.currentTarget);
    const body=[...form].filter(([,v])=>v).map(([k,v])=>k+" · "+v).join("\n");
    setBusy(true);
    try{
      const {data}=await axios.post(url+"/api/inbox/mine/reply",{body},{headers:{token},timeout:12000});
      if(!data.success) throw Error();
      setSent(true);
    }catch{toast.error("Could not send. Try again.");}finally{setBusy(false);}
  }
  return <section className="profile-panel"><h2>Plans, rewards & support</h2>
    {sent?<p>Request sent. <Link to="/inbox">Follow up in Inbox →</Link></p>:<form onSubmit={submit}>
      <label>Request<select name="Topic" value={topic} onChange={e=>setTopic(e.target.value)}><optgroup label="Enquire about">{plans.map(p=><option key={p.name}>{p.name}</option>)}</optgroup><option>Account help</option><option>Request my data</option><option>Request account deletion</option><option>Stop marketing messages</option></select></label>
      {plan && <fieldset><legend>{plan.name}</legend>
        <p>{plan.description || "Ask us about pricing and availability."} No automatic charges or payouts.</p>
        {/tiffin|meals|party/i.test(topic) && <>
          <label>Request<select name="Action">{["New enquiry","Skip","Pause","Resume","Renewal reminder"].map(a=><option key={a}>{a}</option>)}</select></label>
          <label>Service date<input type="date" name="Date" required/></label>
          <label>Meal<select name="Meal"><option>Lunch</option><option>Dinner</option><option>Lunch and dinner</option></select></label>
          <label>People<input type="number" min="1" max="5000" name="People" defaultValue="1"/></label>
        </>}
      </fieldset>}
      <label>Details<input name="Notes" maxLength={350}/></label>
      <p>Our team will review your request and reply in your inbox. Deletion requires confirmation.</p>
      <button disabled={busy} className="profile-primary">Send request</button>
    </form>}
  </section>;
}
