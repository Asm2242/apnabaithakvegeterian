// Opt in only with local production builds, Playwright, and a disposable localhost replica set.
import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
import mongoose from "mongoose";
import express from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import {randomUUID} from "node:crypto";
import bcrypt from "bcrypt";
import Coupon from "../models/couponModel.js";
import User from "../models/userModel.js";
import Food from "../models/foodModel.js";
import Order from "../models/orderModel.js";
import {startLive,live} from "../utils/live.js";

test("three production SPAs, authenticated change stream, admin decisions, assignment and COD delivery",{
  skip:process.env.RUN_LIVE_BROWSER!=="1",timeout:90000
},async t=>{
  const {chromium} = createRequire(import.meta.url)("playwright");
  process.env.JWT_SECRET=randomUUID();
  process.env.RAZORPAY_KEY_ID="local";
  process.env.RAZORPAY_SECRET="local";
  delete process.env.WHATSAPP_TOKEN;
  process.env.OWNER_PHONE="000";
  const dbName = "live_test_"+randomUUID().replaceAll("-","");
  await mongoose.connect("mongodb://127.0.0.1:27091/"+dbName+"?replicaSet=rs0&serverSelectionTimeoutMS=3000");
  const servers=[];
  let browser,stop;
  t.after(async()=>{
    await browser?.close();
    await stop?.();
    for(const s of servers){s.close();s.closeAllConnections();}
    if(mongoose.connection.name===dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const app=express();
  app.use(cors(),express.json());
  app.get("/api/live",live);
  for(const name of ["order","rider","food","cart","coupon","user"]) app.use("/api/"+name,(await import("../routes/"+name+"Route.js")).default);
  app.use((_req,res)=>res.json({success:true,data:[],cartData:{},reviews:[]}));
  const serve=async(app,port=0)=>{
    const s=app.listen(port,"127.0.0.1");servers.push(s);await once(s,"listening");
    return "http://127.0.0.1:"+s.address().port;
  };
  const api=await serve(app,4000);
  const ids={},tokens={};
  const password=randomUUID();
  const hash=await bcrypt.hash(password,4);
  for(const role of ["customer","admin","rider"]) {
    const u=await User.create({name:role,email:role+"@example.test",password:hash,phoneVerified:true,role});
    ids[role]=String(u._id);
    tokens[role]=jwt.sign({id:ids[role]},process.env.JWT_SECRET,{expiresIn:"1h"});
  }
  await Coupon.create({code:"NEW20",type:"percent",value:20,minOrder:100,maxDiscount:500,firstOrderOnly:true});
  const food=await Food.create({name:"Test Thali",description:"Veg",price:120,image:"https://apnabaithak.com/dishes/special-thali.webp",category:"Thali"});
  stop=startLive();
  for(const [audience,token,code] of [["admin","",401],["admin",tokens.customer,403],["rider",tokens.admin,403],["customer","invalid",401]]) {
    assert.equal((await fetch(api+"/api/live?audience="+audience,{headers:{token}})).status,code);
  }
  const post=async(role,path,body,success=true)=>{
    const res=await fetch(api+"/api/"+path,{method:"POST",headers:{token:tokens[role],"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data=await res.json();assert.equal(data.success,success,data.message);return data;
  };
  for (const [role,path] of [["admin","user/login"],["rider","rider/login"]]) {
    await post(role,path,{email:role+"@example.test",password:"invalid"},false);
    tokens[role]=(await post(role,path,{email:role+"@example.test",password})).token;
  }
  await post("customer","coupon/validate",{code:"NEW20",subtotal:99},false);
  for(const [subtotal,expected] of [[100,20],[200,40],[3000,500]]) {
    assert.equal((await post("customer","coupon/validate",{code:"NEW20",subtotal})).discount,expected);
  }
  const itemId=food._id+"__Regular";
  await post("customer","cart/add",{itemId});
  assert.equal((await post("customer","cart/get",{})).cartData[itemId],1);
  await post("customer","cart/remove",{itemId});
  await post("customer","order/place",{items:[],mode:"takeaway",paymentMethod:"cod"},false);
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage","--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE localhost,EXCLUDE 127.0.0.1","--no-proxy-server"]});
  const errors=[];
  async function page(role,dir,key,path,width){
    const dist=fileURLToPath(new URL("../../"+dir+"/dist",import.meta.url));
    const web=express();
    web.use(express.static(dist,{index:false}));
    web.get("*",(req,res)=>res.sendFile(dist+(dir==="frontend"?(req.path==="/menu"?"/menu.html":"/app.html"):"/index.html")));
    const base=await serve(web);
    const p=await browser.newPage({viewport:{width,height:840}});
    p.setDefaultTimeout(6500);
    p.on("pageerror",e=>{errors.push(e.message);t.diagnostic(e.message);});
    p.on("dialog",d=>d.accept());

    await p.addInitScript(({token,key})=>{
      localStorage.setItem(key,token);
      window.alertPlayers=[];
      const AudioClass=window.Audio;
      window.Audio=class extends AudioClass {constructor(url){super(url);window.alertPlayers.push(this);}};
      window.addEventListener("apna-live",e=>{if(e.detail.type==="ready")window.connected=true;});
      window.shifts=[];window.cls=0;
      new PerformanceObserver(list=>list.getEntries().forEach(e=>{if(!e.hadRecentInput) {window.cls+=e.value;window.shifts.push(e.sources.map(s=>s.node?.className));}})).observe({type:"layout-shift",buffered:true});
    },{token:tokens[role],key});
    await p.addInitScript(()=>{
      window.observed={};
      document.addEventListener("click",e=>{
        const name=e.target.closest("button")?.textContent.trim();
        if(name) window.observed["click "+name]=Date.now();
      },true);
      new MutationObserver(()=>{
        const label=document.querySelector(".status-hero h2")?.textContent;
        if (label) window.observed[label]??=Date.now();
        for(const node of document.querySelectorAll(".Toastify__toast")) {
          const msg=node.textContent.split(" · ")[0];
          if(msg) window.observed[msg]??=Date.now();
        }
      }).observe(document,{childList:true,subtree:true,characterData:true});
    });
    await p.goto(base+path,{waitUntil:"domcontentloaded"});
    await p.waitForFunction(()=>window.connected);
    await p.waitForSelector(role==="admin"?".dispatch-desk":role==="rider"?".rider-main":".food-card");
    t.diagnostic(role+" connected and UI visible by "+Math.round(await p.evaluate(()=>performance.now()))+"ms");
    return p;
  }
  const [customer,admin,rider]=[
    await page("customer","frontend","token","/menu",390),await page("admin","admin","ab_admin_token","/",1280),await page("rider","rider","ab_rider_token","/",390)
  ];
  const misses=[];
  // Read cross-tab click and DOM timestamps on this same host. Playwright's
  // element actionability and assertion waits are outside the app's latency.
  const transitions={
    "accept to customer":[admin,"Accept Order","Restaurant confirmed!"],
    "pickup to tracker and dispatch":[rider,"Order Picked Up","Rider is on the way!","Order picked up"],
    "arrival to tracker and dispatch":[rider,"Reached Location","Your rider has arrived","Rider reached location"],
    "delivery to tracker and dispatch":[rider,"Mark delivered","Delivered! Enjoy!","Order delivered"]
  };
  const timed=async(label,fn)=>{
    const before=performance.now();
    await fn();
    let ms=Math.round(performance.now()-before);
    if(transitions[label]) {
      const [sender,action,tracking,notice]=transitions[label];
      const start=await sender.evaluate(key=>window.observed["click "+key],action);
      const end=await customer.evaluate(key=>window.observed[key],tracking);
      const dispatch=notice?await admin.evaluate(key=>window.observed[key],notice):end;
      assert.ok(start && end && dispatch,"missing DOM observation "+JSON.stringify([action,start,end,dispatch,await admin.evaluate(()=>window.observed)]));
      ms=Math.max(end,dispatch)-start;
      assert.ok(ms>=0);
    }
    t.diagnostic(label+" "+ms+"ms");
    if(ms>=1000) misses.push(label+" took "+ms+"ms");
  };
  const ring=(p,expected)=>p.waitForFunction(expected=>window.alertPlayers.some(a=>a.loop && !a.paused)===expected,expected);
  const click=(p,name)=>p.getByRole("button",{name,exact:true}).first().click();
  const card=customer.locator(".food-card").first();
  await card.waitFor();
  for(const p of [customer,admin,rider]) t.diagnostic("FCP ms / CLS "+JSON.stringify(await p.evaluate(()=>[performance.getEntriesByName("first-contentful-paint")[0]?.startTime,window.cls,window.shifts])));
  await timed("menu price and stock",async()=>{
    await post("admin","food/update",{id:food._id,price:170,available:false});
    await customer.locator(".is-sold-out").filter({hasText:"170"}).first().waitFor();
  });
  const snapshot=await (await fetch(api+"/api/food/list")).json();
  assert.equal(snapshot.data[0].price,170);
  assert.equal(snapshot.data[0].available,false);
  await post("admin","food/update",{id:food._id,available:true});
  await customer.locator(".is-sold-out").first().waitFor({state:"hidden"});
  const added=await Food.create({name:"Test New Dish",description:"Test",price:70,image:food.image,category:"Pizza",isPizza:true,halfPrice:70,fullPrice:130});
  await customer.getByText("Test New Dish",{exact:true}).first().waitFor();
  const extraCard=customer.locator(".food-card").filter({hasText:"Test New Dish"});
  await extraCard.locator(".food-card-add").click();
  await extraCard.locator("dialog[open]").waitFor();
  await extraCard.getByText("Extra cheese").click();
  await extraCard.getByText("₹150",{exact:true}).waitFor();
  await extraCard.getByText("Done",{exact:true}).click();
  await extraCard.locator("dialog").waitFor({state:"detached"});
  await Food.updateOne({_id:added._id},{$set:{archived:true}});
  await customer.getByText("Test New Dish",{exact:true}).first().waitFor({state:"hidden"});
  const picture=card.locator("img").first();
  assert.match(await picture.getAttribute("srcset"),/320w/);
  assert.ok(await picture.evaluate(el=>el.naturalWidth>0));
  assert.ok(await customer.evaluate(()=>document.body.scrollWidth<=window.innerWidth));
  await click(admin,"Enable Sound Alerts");
  await click(rider,"Enable Sound Alerts");
  const seed={userId:ids.customer,amount:170,customerName:"Demo",phone:"0000000000",address:{street:"Test Street"},items:[{name:food.name,qty:1,price:170}],paymentStatus:"COD",paymentMethod:"cod"};
  const modal=admin.locator("dialog.incoming");
  const pending=await Order.create({...seed,paymentStatus:"PENDING",paymentMethod:"online"});
  let order;
  await timed("order insert to admin dialog and audio",async()=>{
    // Fix only this synthetic checkout's clock inside the isolated test process.
    t.mock.timers.enable({apis:["Date"],now:new Date().setUTCHours(8,0,0,0)});
    let result;
    try {
      result=await post("customer","order/place",{
        items:[{foodId:food._id,qty:1}],mode:"delivery",address:seed.address,
        paymentMethod:"cod",couponCode:"NEW20",expectedTotal:175,attemptKey:randomUUID().replaceAll("-","")
      });
    } finally { t.mock.timers.reset(); }
    assert.equal(result.amount,175);
    order=await Order.findById(result.orderId);
    await modal.waitFor();await ring(admin,true);
  });
  assert.match(await modal.innerText(),/Test Street/);
  assert.match(await modal.innerText(),/Test Thali/);
  assert.ok((await modal.innerText()).includes(String(order._id)));
  await admin.keyboard.press("Escape");
  await admin.waitForTimeout(1800);
  await ring(admin,true);assert.ok(await modal.isVisible());
  assert.equal(order.discount,34);
  await post("customer","coupon/validate",{code:"NEW20",subtotal:200},false);
  await customer.goto(new URL("/track/"+order._id,customer.url()).href);
  await customer.getByText("Order received!",{exact:true}).waitFor();
  await customer.waitForFunction(()=>window.connected);
  await timed("accept to customer",async()=>{
    await click(admin,"Accept Order");await ring(admin,false);
    await customer.locator(".status-hero h2").filter({hasText:"confirmed"}).waitFor();
  });
  const orderId=String(order._id);
  await timed("assign to rider alarm",async()=>{
    await post("admin","order/status",{orderId,riderId:ids.rider,status:"CONFIRMED"});
    await ring(rider,true);
    await rider.locator(".delivery-card").first().waitFor();
  });
  await rider.getByText(/Review 1 & silence/).click();
  await ring(rider,false);
  await post("admin","order/status",{orderId,status:"PREPARING"});
  await customer.locator(".status-hero h2").filter({hasText:"being made"}).waitFor();
  await timed("ready to rider alarm",async()=>{
    await post("admin","order/status",{orderId,status:"READY"});await ring(rider,true);
  });
  await timed("pickup to tracker and dispatch",async()=>{
    await click(rider,"Order Picked Up");
    await customer.locator(".status-hero h2").filter({hasText:"on the way"}).waitFor();
    await admin.getByText(/Order picked up/).first().waitFor();
  });
  await ring(rider,false);
  await timed("arrival to tracker and dispatch",async()=>{
    await click(rider,"Reached Location");
    await customer.locator(".status-hero h2").filter({hasText:"arrived"}).waitFor();
    await admin.getByText(/Rider reached location/).first().waitFor();
  });
  await post("rider","rider/status",{orderId,status:"DELIVERED"},false);
  await click(rider,"Cash received");
  await rider.getByRole("button",{name:"Mark delivered"}).waitFor();
  await rider.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent==="Mark delivered" && !b.disabled));
  await timed("delivery to tracker and dispatch",async()=>{
    await click(rider,"Mark delivered");
    await customer.locator(".status-hero h2").filter({hasText:"Delivered"}).waitFor();
    await admin.getByText(/Order delivered/).first().waitFor();
  });
  await admin.setViewportSize({width:375,height:750});
  await Order.updateOne({_id:pending._id},{$set:{paymentStatus:"PAID"}});
  await modal.waitFor();await ring(admin,true);
  assert.ok((await modal.innerText()).includes(String(pending._id)));
  await Order.create(seed);
  await modal.getByText(/2 waiting/).waitFor();
  await click(admin,"Reject Order");
  await modal.getByText(/1 waiting/).waitFor();
  await ring(admin,true);
  await click(admin,"Reject Order");await ring(admin,false);
  assert.equal((await Order.findById(pending._id)).rejectedByAdmin,true);
  assert.equal(await mongoose.connection.db.collection("pickupNotices").countDocuments(),2);
  await admin.context().setOffline(true);
  await admin.waitForTimeout(200);
  await Order.create(seed);
  await admin.context().setOffline(false);
  await admin.evaluate(()=>window.dispatchEvent(new Event("online")));
  await modal.waitFor();
  await ring(admin,true);
  await click(admin,"Accept Order");
  await ring(admin,false);
  await User.updateOne({_id:ids.admin},{$set:{active:false}});
  await admin.locator("#admin-email").waitFor();
  assert.equal(await admin.evaluate(()=>localStorage.getItem("ab_admin_token")),null);
  assert.deepEqual(errors,[]);
  assert.deepEqual(misses,[]);
});
