import {useContext,useState} from "react";
import axios from "axios";
import {StoreContext} from "../../Context/StoreContext";
import {Link} from "react-router-dom";
import {toast} from "react-toastify";
export default function Enquiry(){
  const {url,token}=useContext(StoreContext);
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
  return <section className="profile-panel"><h2>Privacy & support</h2>
    {sent?<p>Request sent. <Link to="/inbox">Follow up in Inbox →</Link></p>:<form onSubmit={submit}>
      <label>Request<select name="Topic"><option>Account help</option><option>Request my data</option><option>Request account deletion</option><option>Stop marketing messages</option></select></label>
      <label>Details<input name="Notes" maxLength={350}/></label>
      <p>Our team will review your request and reply in your inbox. Deletion requires confirmation.</p>
      <button disabled={busy} className="profile-primary">Send request</button>
    </form>}
  </section>;
}
