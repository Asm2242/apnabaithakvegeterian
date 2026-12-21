import {test} from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import auth,{adminAuth,riderAuth,roleMiddleware} from "../middleware/auth.js";
test("kitchen credentials only open kitchen routes and can be disabled",async t=>{
 process.env.JWT_SECRET="kitchen-test-only";
 const account={role:"kitchen",active:true};
 t.mock.method(User,"findById",async()=>account);
 const token=jwt.sign({id:"fixture",kitchen:true},process.env.JWT_SECRET);
 const check=async middleware=>{
  let ok=false;
  await middleware({headers:{token},body:{}},{status(){return this},json(){}},()=>{ok=true});
  return ok;
 };
 const kitchen=roleMiddleware(["admin","kitchen"]);
 assert.equal(await check(kitchen),true);
 for(const m of [adminAuth,riderAuth,auth])assert.equal(await check(m),false);
 account.active=false;
 assert.equal(await check(kitchen),false);
});
