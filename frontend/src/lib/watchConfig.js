import {listen} from "../live.mjs";

// Fetch at the next shop-hours boundary, or immediately after an admin edit.
export function watchConfig(refresh) {
  let timer;
  function schedule() {
    const local = new Date(Date.now()+330*60000);
    const ms = local.getTime()%86400000;
    const next = [450,1380,1890].map(m=>m*60000).find(value=>value>ms);
    timer = setTimeout(()=>{refresh();schedule();},next-ms+1000);
  }
  schedule();
  const off=listen(({type})=>{if(["config","ready","resync"].includes(type)) refresh();});
  return ()=>{clearTimeout(timer);off();};
}
