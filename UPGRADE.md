# Customer, dispatch and rider live sync

The intended hosts are apnabaithak.com, admin.apnabaithak.com and rider.apnabaithak.com. The three independent Vite builds use the existing VITE_API_URL. The Express process opens one MongoDB database change stream per instance. The browser receives server-sent events using fetch with a token header. Writes use the existing authenticated HTTP routes. No new kitchen display or messaging integration is required.

## Rollout

1. Use a continuously running API process with MongoDB replica set or sharded cluster access. The database user needs read and changeStream access, plus normal write and index permissions for pickupNotices. MongoDB standalone servers cannot run change streams. With an unavailable stream the API returns 503 for live connections and bypasses the menu memory cache.
2. Deploy the API first. Verify that the reverse proxy allows long-lived GET /api/live responses with no buffering, caching or compression. Allow the token header on CORS preflight. The connection should send ready promptly and ping every 15 seconds. A ping never reads orders.
3. Build and deploy all three sites with the API origin. Keep the service worker and WAV files on the origin root. Use HTTPS. Opt in to sound alerts in Admin and Rider and allow Web Push in Rider. Check the receiving device with the screen locked and the browser in the background. Push is best effort. Devices may suppress it or suspend a looping web ringtone.
4. Monitor stream connection errors, database cursor health, alert delivery and real-user Web Vitals. Fail back to the prior frontend builds first if the platform buffers streams, then restore the previous API. No order migrations or payment data rewrites are needed.

## Behaviour

- A public menu snapshot is reused in memory for up to 60 seconds and invalidated on dish writes. The browser can render the last menu for up to one day while prices revalidate. Live updates reuse the same public menu projection, including stock, extras and photos. Offline checkout stays disabled.
- Dispatch shows payable COD and paid pending orders only. A decision uses the existing conditional status write. Failed decisions keep the alert open. Cash and secure delivery code checks remain active. Arrival is stored as statusTimes.REACHED while the trip is still OUT_FOR_DELIVERY. Reassignment resets arrival. Rejected placements retain CANCELLED for existing reports with rejectedByAdmin set.
- Push notifications carry no address or customer phone. Pickup claims expire after a day. A rider must be assigned to receive that order. Each connected browser resynchronizes after network recovery. Current states are recovered from snapshots. A server outage can mean missed intermediate notifications.
- Images in the bundled catalogue have WebP variants and Cloudinary uses width-specific WebP transformations. Unrecognized third-party and future local uploads retain their source URL. New bundled assets need corresponding entries in frontend/src/lib/imageWidths.js.
- The existing sessions retain their server expiry. Separate deployment roots have matching live.mjs files. A parity test checks these copies.

## Verification

Run npm run build in frontend, admin and rider, then npm run lint in frontend. For the browser test build with default localhost API settings. In backend run node --test test/*.test.js. For integration coverage use temporary local MongoDB replica sets named cardqa on 28172 and rs0 on 27091. Install Playwright in the test environment and set CHROME_BIN if Chromium is outside /usr/bin. Port 4000 must be free.

    TEST_LOCAL_MENU_DB=1 RUN_LIVE_BROWSER=1 node --test --test-concurrency=1 test/*.test.js

The integration harness creates uniquely named databases and removes those databases on exit. It uses local staff credentials and a synthetic signed customer session. It exercises cart and coupon routes, a COD checkout, payment eligibility, rejections, protected streams and the three built UIs. It blocks external browser resources and disables outbound WhatsApp. No real payment, OTP or remote push is sent. Timing diagnostics distinguish DOM transitions from browser startup. Local timings are not production guarantees.

### Local verification results

All three Vite builds and customer ESLint passed. The search build verified 147 static pages, including 17 categories and 123 dish links. The full backend suite passed 62 tests with no skips using local replicas and Chromium. Checks include the first-order NEW20 floor of ₹100, 20% discount and ₹500 cap, COD collection, queued mobile alerts, reconnect, disabled access, choice of pizza extras and browser audio playback.

| Local transition | Latest run (ms) |
| --- | ---: |
| Menu price and stock | 155 |
| COD submission through admin dialog and playback | 374 |
| Accept to customer | 640 |
| Assignment to rider alarm | 636 |
| Ready to rider alarm | 144 |
| Pickup to both screens | 575 |
| Arrival to both screens | 138 |
| Delivery to both screens | 100 |

These are single observations with a small fixture. Earlier tests including automation waits recorded 1.20 s for acceptance and 1.32 s for delivery. Current click-based checks time the click until the slower receiving DOM update. The menu request starts in the HTML head on home and menu. The startup target remains open. On the shared two-CPU test host the last run recorded first content at 1.38 s customer, 0.47 s admin and 0.51 s rider. The UI plus live connection was observed by 5.70 s, 2.64 s and 1.82 s respectively. Initial CLS samples were 0, 0.00088 and 0. Staff first paint includes the loading UI. Repeat with production-sized fixtures and realistic devices and networks before claiming a latency SLA. External POS billing, live payment processing, real phone login, device sound and locked-screen push delivery still need independent checks.
