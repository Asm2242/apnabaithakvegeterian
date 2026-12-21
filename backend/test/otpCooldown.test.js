import test from "node:test";
import assert from "node:assert/strict";
import { startOtp } from "../controllers/otpController.js";
import Otp from "../models/otpModel.js";

test("reopening sign-in reports remaining call cooldown without issuing another OTP", async t => {
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  const recent = { createdAt: new Date(now - 12500) };
  t.mock.method(Otp, "find", () => ({ sort: () => ({ limit: async () => [recent] }) }));
  const remove = t.mock.method(Otp, "deleteMany", assert.fail);
  const send = t.mock.method(globalThis, "fetch", assert.fail);
  let result;
  await startOtp({body:{phone:"9999999999"}}, {json: body => { result = body; }});
  assert.equal(result.success, false);
  assert.equal(result.resendAfter, 18);
  assert.equal(remove.mock.callCount(), 0);
  assert.equal(send.mock.callCount(), 0);
});
