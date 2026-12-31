# Apna Baithak 2.0 progress

## Current phase

The first development branch is `renovation/new20`. Changes are committed for review. The campaign is not active in production until the branch is merged, deployed, and `backend/seed/seedCoupons.js` is run against the existing database. The seed uses insert-only settings, so later admin edits survive reruns.

## Existing architecture

The customer site, admin dashboard, and rider interface are separate React and Vite projects. The Express backend uses MongoDB through Mongoose. The customer and staff apps consume backend APIs. Orders, menu, customers, coupons, reviews, and wallet records reside in MongoDB. Razorpay integration exists for online checkout. Android customer, admin, and rider apps are maintained separately. POS integration still needs an authorized API review.

## Database structures touched

`Coupon` stores code, type, rate, minimum, cap, first order flag, active flag, and expiry. `Order` stores the food subtotal, discount, coupon code, payment and fulfillment states. `User` has a unique verified phone and a revision field used for transactional checkout serialization. No production data was changed in this branch.

## Completed in this branch

- Created an idempotent NEW20 seed that inserts a 20% first order campaign with ₹100 food minimum and ₹500 maximum without editing other campaigns.
- Added a transactional customer lock and final first order check when placing an order. All pending orders prevent a second concurrent redemption. Failed, cancelled, and old abandoned pending payments do not consume eligibility.
- Added a promotional slide that appears only while NEW20 is active and the coupon API says the visitor is eligible. Other visitors see an available gift campaign when configured. Search indexing of the dynamic offer needs a campaign-aware server response before activation. Existing cart and checkout coupon components already preview and apply percent discounts.
- Added focused tests for the example discount amounts, minimum, returning customers, and the transaction lock.

## Changed files

`backend/utils/wallet.js`, `backend/controllers/orderController.js`, `backend/seed/seedCoupons.js`, `backend/test/new20.test.js`, `frontend/src/pages/Home/menuPromos.js`, `frontend/src/pages/Home/PromoCarousel.jsx`, `frontend/src/pages/Home/PromoCarousel.css`, `frontend/src/pages/Home/Home.jsx`, and this document.

## Model selection

The current model was used. No model switching or subagents were used.

## Known issues and next actions

- Do not run the seed or deploy before the requested production review. The old live coupon data was not changed.
- Check the Render deployment and admin campaign settings after approval, then test NEW20 with staging customer accounts and Razorpay test mode.
- Audit the end-to-end COD order visibility report using staging traffic and logs. Do not create test production orders.
- Review old pending online orders and payment failure transitions before activating the offer.
- Continue the remaining phases in the supplied brief one by one, updating this file after each checkpoint.

## Order visibility and payment checkpoint

- Traced COD creation through MongoDB save, the admin list, and the four-second alert poll. COD orders are saved with `PLACED` and `COD` states. The admin list retains recent orders plus older active work.
- Found a startup race where the initial admin list request could finish before the first alert request. The alert watcher now refreshes the list on initial placed orders. The list response uses `Cache-Control: no-store` and includes a server timestamp.
- Found a first-order eligibility risk. A browser dismissal or wrong payment signature could mark a pending Razorpay order failed without proof. A failed state now requires Razorpay payment records that are all failed. Empty, authorized, and captured records remain pending. The consequence is that an abandoned online payment may remain pending until reconciled. A safe retry and reconciliation flow remains a priority.
- Added focused tests for payment failure classification and existing order window behavior. No live payment credentials or production orders were used.
- Remaining critical check: staging COD end-to-end creation and admin visibility with the real database, plus Razorpay test payment success, failure, and delayed capture. This is required before deployment.

## Safe payment retry checkpoint

- Added an authenticated retry API for the customer's own pending or failed online order. It reuses the original Razorpay order and saved order amount, preventing duplicate restaurant orders and duplicate coupon redemption.
- A Razorpay captured payment with matching order, amount, and currency is reconciled to PAID before any new checkout opens. Authorized or mismatched captures remain pending for review.
- Added a retry button on the customer order result screen. This needs a Razorpay test-mode end-to-end run before production.
- The production order visibility complaint has been traced through code and a startup race has been fixed. A real staging reproduction and backend log inspection are still outstanding.

## Cart synchronization checkpoint

- Replaced cart read, mutate, and write operations with conditional MongoDB updates. Simultaneous add operations now increment atomically. Remove decrements values above one and unsets only a value equal to one.
- Rejected unsafe cart keys that could be interpreted as database paths. This preserves the existing product ID and size format.
- Added focused concurrency-shape and injection tests. Cross-device browser testing against the shared staging database remains outstanding.
- A failed cart fetch no longer silently turns a signed-in customer's saved cart into an empty checkout. Cart and checkout pages now show a retry action and keep ordering gated until the server returns the cart successfully.
- When a signed-in customer returns to a tab, the cart reloads from the server to pick up another device's edits. The refresh waits for local cart writes to finish so it does not overwrite an optimistic update.
- Guest-to-account cart migration now uses a single atomic server update with a persisted merge key. A lost response can be retried without adding the same guest quantities twice. The client retains its pending key across reloads and keeps checkout gated on a merge failure.
- The cart controller tests cover the merge update, retry, and invalid quantity. Changed frontend files passed ESLint and the production build. A real two-device and interrupted-login test against a shared staging database is still required.
- Order placement used to clear the entire saved cart. It now subtracts only the purchased quantities in a single MongoDB update, preserving items added from another device during checkout. Free gift lines are not subtracted. `backend/test/consumeCart.test.js` verifies the update shape and invalid key exclusion. A real MongoDB concurrency test is still needed.

## Admin visibility verification

- Added a backend route test that checks the same persisted COD order appears in both the admin list and alert response with no-store cache headers. This is a mocked database test. Real database and multi-browser staging verification is still required.

## Admin dashboard totals and synchronization checkpoint

- The dashboard previously derived revenue, today's count, and the seven-day chart from a bounded order list. On a busy day this could undercount. The stats API now aggregates these figures from MongoDB directly with an Asia/Kolkata day boundary.
- Live work count now includes only actionable statuses with COD or PAID payment. Unpaid online attempts no longer inflate this count.
- An incoming order alert now refreshes the dashboard immediately. The recent order list still drives the status chart, with that scope stated in the UI.
- Added `backend/test/adminStats.test.js` to verify payment filtering, full-database aggregates, and IST grouping. The focused test and admin production build passed. Real database and multi-device verification remain outstanding.
- The Coupons page now shows a NEW20 report built from accepted COD and paid orders only. Pending, failed, and cancelled attempts are excluded. The report can be refreshed manually and states when the API is unavailable.
- The report now also reads the actual NEW20 coupon record and labels it enabled, disabled or expired, or missing. This avoids showing an unseeded campaign as active. Focused backend tests and the admin build passed.
- Added an order date index for the recent-order window and seven-day dashboard aggregates. Index creation and query plans need review against the staging database before production deployment.
- Full backend suite passed 51/51 and the admin production build passed after this change. This is still a mocked database validation; no production deployment or coupon seed has occurred.

## NEW20 discovery checkpoint

- Eligible customers now see a concise 20% up to ₹500 message in the menu header. Customers who no longer qualify see an available gift offer when configured. The coupon progress panel lists eligible NEW20 first so its minimum and reward remain easy to find.
- Applying NEW20 now returns the ₹500 cap, first-order restriction, and expiry with the server-calculated discount to the client. A focused test covers the ₹3,000 cap response. The existing customer eligibility API still controls whether the offer is shown.
- Changed frontend files passed ESLint and the production build. Search crawler rendering and Android-specific placement remain outstanding; no campaign activation or deployment occurred.

## Release gate and production status · 26 December 2026

- A separate, frontend-only admin startup refresh fix was released through PR #26, merged as `51373b4`. It refreshes the order queue when the first alert poll sees a placed order. No payment, coupon, or MongoDB write path from this renovation branch was deployed.
- GitHub checkout safety checks and Vercel preview checks passed for PR #26. Vercel reports production deployments for customer, admin, and rider as READY on `51373b4`, and all three custom domains as verified. A direct HTTP smoke check through Vercel later returned 200 for `apnabaithak.com`, `admin.apnabaithak.com`, and `rider.apnabaithak.com`; HTML titles matched the customer, admin, and rider sites. Interactive customer-to-rider and payment checks remain outstanding because the cloud shell was unavailable.
- On the renovation branch, 54 backend tests passed and customer, admin, and rider production builds passed. These do not replace live staging checks for MongoDB concurrency or Razorpay capture, failure, refund, and webhook paths.
- PR #25 remains open. Do not merge or activate NEW20 until a shared staging database and Razorpay test mode verify cart migration, COD visibility across devices, first-order redemption, online payment retry, and webhook reconciliation. The branch has diverged from `main` and will need an integration pass before release.

## Main integration checkpoint

- Merged the latest `main` into `renovation/new20`. Kept the newer Kebab Paratha carousel and restored the eligible NEW20 or returning-customer gift highlight without duplicate coupon requests.
- Backend tests passed 54/54. Customer, admin, and rider production builds passed. A focused promotion check confirmed NEW20 appears first with the ₹100 minimum and ₹500 cap, while a returning customer sees gifts.
- This is branch integration only. Shared MongoDB and Razorpay test-mode flows must pass before production release of the remaining payment and database changes.
- A read-only production coupon API check confirmed NEW20 is already active with 20%, ₹100 minimum, ₹500 maximum, and first-order-only eligibility. GIFT500 through GIFT2000 remain active. No production coupon record was changed in this checkpoint.

## Customer discovery release · 27 December 2026

- Frontend-only PR #29 merged as `ecefc08`. Eligible customers see NEW20 prominently in the homepage, menu, and coupon progress. Returning customers see an available gift campaign. No payment, database, or security write path was included.
- Frontend production build, changed-file ESLint, and focused NEW20/gift promotion check passed. The GitHub checkout safety check and all Vercel preview checks passed. Android customer APK workflow was still running when the website release was merged; no APK was published from this release.
- Vercel reported READY production deployments for customer, admin, and rider on `ecefc08`. Direct requests to `apnabaithak.com`, `admin.apnabaithak.com`, and `rider.apnabaithak.com` returned HTTP 200. The customer site's live JavaScript contains the NEW20 and gift highlights.
- Renovation payment and database changes remain in draft PR #25. Shared staging MongoDB and Razorpay Test Mode checks are still required before those changes can be merged.
