import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync,existsSync} from "node:fs";
import {dishImage} from "../../frontend/src/lib/dishImage.js";
import widths from "../../frontend/src/lib/imageWidths.js";

test("responsive variants exist for bundled dishes and use WebP for Cloudinary",()=>{
  for(const path of Object.keys(widths)) {
    const {src,srcSet} = dishImage("https://apnabaithak.com"+path);
    for (const url of [src,...(srcSet?.split(", ").map(entry=>entry.split(" ")[0])||[])]) {
      assert.match(url,/\.webp$/);
      assert.ok(existsSync(new URL("../../frontend/public"+url,import.meta.url)),url);
    }
  }
  const cloud=dishImage("https://res.cloudinary.com/example/image/upload/v123/dish.jpg");
  assert.match(cloud.srcSet,/f_webp/);
  assert.match(cloud.srcSet,/960w/);
  assert.equal(dishImage("https://example.test/special.png").src,"https://example.test/special.png");
});

test("rider push shows a persistent notification and click focuses a tab or opens Rider",async()=>{
  const events={},notifications=[],opened=[];
  let tabs=[];
  const self={addEventListener:(name,fn)=>events[name]=fn,registration:{showNotification:async(...args)=>notifications.push(args)}};
  const clients={matchAll:async()=>tabs,openWindow:async url=>opened.push(url)};
  vm.runInNewContext(readFileSync(new URL("../../rider/public/rider-push.js",import.meta.url),"utf8"),{self,clients});
  let done;
  const event={waitUntil:promise=>{done=promise;},notification:{close(){}},data:{json:()=>({title:"Ready for pickup",tag:"delivery",url:"https://example.test"})}};
  events.push(event);await done;
  assert.equal(notifications[0][0],"Ready for pickup");
  assert.equal(notifications[0][1].requireInteraction,true);
  events.notificationclick(event);await done;
  tabs=[{postMessage:value=>opened.push(value),focus:()=>opened.push("focus")}];
  events.notificationclick(event);await done;
  assert.deepEqual(opened,["/","assignment","focus"]);
});
