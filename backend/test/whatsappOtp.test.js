import test from "node:test";
import assert from "node:assert/strict";
import { startOtp, checkOtp } from "../controllers/otpController.js";
import Otp from "../models/otpModel.js";
import { whatsappReady } from "../utils/whatsappOtp.js";

test("WhatsApp requires configuration, uses Smart OTP and consumes the verified request only once", async t => {
  const phone = "9999999999";
  const request = {body:{phone,channel:"whatsapp"}};
  let reply, saved, consumed = false;
  const res = {json: value => { reply=value; }};
  const env = {...process.env};
  t.after(() => {process.env = env;});
  delete process.env.FAST2SMS_WHATSAPP_OTP_ID;
  assert.equal(whatsappReady(),false);
  await startOtp(request,res);
  assert.equal(reply.success,false);
  process.env.FAST2SMS_WHATSAPP_OTP_ID="test";
  process.env.FAST2SMS_API_KEY="local-test";
  t.mock.method(Otp,"find",()=>({sort:()=>({limit:async()=>[]})}));
  t.mock.method(Otp,"create",async data => (saved={...data,_id:"row",attempts:0}));
  t.mock.method(Otp,"findOne",()=>({sort:async()=>saved}));
  t.mock.method(Otp,"updateOne",async (query,patch)=>{
    assert.equal(query.verified,false);
    if (consumed) return {modifiedCount:0};
    if (patch.$set?.verified) consumed=true;
    return {modifiedCount:1};
  });
  const api=t.mock.method(globalThis,"fetch",async(url,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(options.headers.Authorization,"local-test");
    assert.equal(body.mobile,phone);
    if(url.endsWith("/send")) {
      assert.deepEqual(body,{mobile:phone,otp_id:"test",otp_length:6,otp_expiry:5});
    } else {
      assert.ok(url.endsWith("/verify"));
      if (body.otp!=="123456") return Response.json({return:false},{status:400});
    }
    return Response.json({return:true,status_code:200});
  });
  await startOtp(request,res);
  assert.equal(reply.success,true);
  assert.equal(saved.channel,"whatsapp");
  assert.equal(saved.otpHash,undefined);
  assert.equal((await checkOtp(phone,"654321")).ok,false);
  assert.equal((await checkOtp(phone,"123456")).ok,true);
  assert.equal((await checkOtp(phone,"123456")).ok,false);
  assert.equal(api.mock.callCount(),4);
});
