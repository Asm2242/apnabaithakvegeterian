// Build the kitchen slip from text nodes. No phone, address or payment details.
export function kitchenPrint(order) {
  const frame=document.createElement("iframe");
  frame.style.cssText="position:fixed;width:1px;height:1px;bottom:0;left:0;border:none";
  frame.title="Kitchen order ticket";
  document.body.append(frame);
  const doc=frame.contentDocument;
  const line=(tag,value)=>{
    const el=doc.createElement(tag);
    el.textContent=value;
    doc.body.append(el);
  };
  line("style","body{font:15px monospace;color:black;margin:3mm;overflow-wrap:anywhere}h2{font-size:20px}p{padding:6px 0;margin:0;border-bottom:1px dashed black}@page{margin:0}");
  line("strong","APNA BAITHAK · KITCHEN");
  line("h2","#"+order._id.slice(-6).toUpperCase()+" · "+(order.mode==="takeaway"?"PICKUP":"DELIVERY"));
  const time=d=>new Date(d).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});
  line("p",time(order.date)+" IST");
  if(order.scheduledFor) line("h2","Requested "+time(order.scheduledFor));
  for(const item of order.items||[]) line("p",(item.qty??item.quantity??1)+" × "+item.name+" "+(item.size||""));
  if(order.notes)line("h2","Kitchen note · "+order.notes);
  frame.contentWindow.onafterprint=()=>setTimeout(()=>frame.remove(),300);
  setTimeout(()=>frame.remove(),120000);
  frame.contentWindow.print();
}
