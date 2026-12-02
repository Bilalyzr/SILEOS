# 3D Model Pricing: Implementation Plan

Status: decisions made (section 8). Phases 1 to 5 done in code. Open: a real Razorpay test payment (needs test keys on dev). Next: phase 6 (campus licence).

## 1. Goal

Some 3D models can be sold. A buyer pays once and then can view and download that model in their lessons and labs. Free models keep working exactly as they do today.

## 2. What exists today (verified in code)

| Area | Current state | Where |
|---|---|---|
| 3D model record | `three_d_models`: owner, title, `file_path` (private), `tier_files` (T2/T3 built by `media_pipeline`), `is_library` | `backend/app/models/three_d.py` |
| Access to a model file | `stream_model` allows: owner, admin, library models for instructors, public previews, asset licences, enrolled learners of a lesson that uses the model | `backend/app/routers/three_d.py` (`stream_model`) |
| Asset licences (B2B) | `CommercialDelivery` with `resource_type='asset_license'`, checked by `asset_access()` (institution tenant members, paid invoice) | `backend/app/services/growth_fulfillment.py` |
| Ebook sale (individuals) | Ebook has `price_inr` and `discount_price_inr`; `EbookGrant` (unique per ebook + user); Razorpay order; snapshot of price at checkout; coupons rejected | `backend/app/models/ebook.py`, `backend/app/routers/payments.py` (`_create_ebook_order`) |
| Order lines | `order_items` has `course_id` or `ebook_id` (exactly one) | `backend/app/models/payment.py` |
| Instructor earnings | `earnings` and `withdrawals` tables exist | `backend/app/models/payment.py` |

Key finding: a model can already be reached through a lesson by an enrolled learner, and that path does not check money. Any paid model must close that path too (section 4).

## 3. Design

Copy the ebook pattern. It is already tested end to end (checkout, webhook, grant, invoice).

### 3.1 Data

- `three_d_models`: add `price_inr` (int, nullable; null or 0 = free), `discount_price_inr` (int, nullable), `campus_price_inr` (int, nullable; separate institution licence price), `is_for_sale` (bool). Validation: discount < price; price only allowed when `is_library` is true.
- New `three_d_model_grants`: `id, model_id, user_id, order_id (nullable), source (purchase|admin), granted_at, UNIQUE(model_id, user_id)`. Mirrors `EbookGrant`. No expiry (one-time purchase).
- `orders` and `order_items`: add `three_d_model_id` (nullable FK, indexed), as `ebook_id` was added in migration 0005. A line item has exactly one of course, ebook or model.
- Price snapshot: store the rupee amount in the Razorpay order notes at checkout (same as ebooks) so later price changes do not affect a pending order.

### 3.2 Access rule (single source of truth)

One function, `model_access(db, user, model)`, used by `stream_model` and by the tier endpoints:

1. Model is free (`price_inr` null or 0): existing rules, unchanged.
2. Model is paid: allowed if the user is the owner, an admin, has a `three_d_model_grants` row, or has an active `asset_license` delivery via `asset_access()`.
3. Otherwise: 403 with a "Buy this model" message.

Remove the lesson-enrolment shortcut for paid models only. Free models keep it.

### 3.3 Checkout

- New endpoint `POST /payments/orders/three-d-model` mirroring `_create_ebook_order`: server computes the price, rejects coupons (decision 5), returns a Razorpay order.
- Webhook: on `payment.captured`, create `OrderItem` and `ThreeDModelGrant` in one transaction. Idempotent on the Razorpay payment id.
- Refund: a refund removes the grant at once (decision 4). The buyer loses access to streaming and downloads immediately; a file already saved on a device cannot be recalled.

### 3.4 Instructor and admin side

- Price and "for sale" toggle on each model (`three_d` page and library admin in `content_library_admin.py`).
- Sales count and revenue per model.
- Only admins can price models, and only library models (`is_library`). Instructor-owned models cannot be priced.

### 3.5 Buyer side

- A "Buy" button on library and lesson model cards for paid models they do not own.
- "My models" list of purchased models (reuse the existing viewer).
- Receipt and invoice through the existing commercial invoice flow.

### 3.6 Institutions

- Keep `asset_license` for campuses. A campus buys a licence once and all its members get access (already implemented in `asset_access()`).
- Show the campus price on the model page when the viewer belongs to a campus.

### 3.7 Tiers and downloads

- `tier_files` (T2/T3) follow the same `model_access` check. No separate path may serve the original GLB.
- Public preview endpoints never serve paid models (they keep `require_anonymous_preview` and additionally require `price_inr` null or 0).

## 4. Risks to close

1. **Lesson path bypass:** an enrolled learner can view a paid model inside a lesson without paying. Fix in 3.2.
2. **Public preview:** `allows_anonymous` must exclude paid models.
3. **Library copies:** `install_library` copies files into each account. Confirm a copied model does not become free for the copier.
4. **Price race:** the price shown at checkout must be the one charged. Use the same snapshot approach as ebooks.
5. **Refund after download:** the grant is removed, but the file may already be on the buyer's device. Accepted (decision 4).

## 5. Phases

| Phase | Work | Exit check |
|---|---|---|
| 0 | Decisions (section 8) | Done 2026-12-02 |
| 1 | Migration: model price fields, grants table, order item column | **Done 2026-12-02.** Alembic `0054_three_d_model_pricing` (tested up, twice, and down on a scratch database); dev database gets the same columns from the startup patch list in `core/database.py`; pricing rules in `services/three_d_pricing.py`; 15 tests in `tests/test_three_d_pricing.py` |
| 2 | `model_access` service, wire into `stream_model` and tiers, public-preview exclusion | **Done 2026-12-02.** `has_paid_access()` in `services/three_d_pricing.py`, used by `stream_model`; 12 tests in `tests/test_three_d_access.py`; 86 tests pass across the 3D, lab, preview, library, package and mastery suites |
| 3 | Razorpay order and webhook for models, grants, invoice | **Done in code 2026-12-02, with one check still open.** Checkout, verify, webhook, sweeper and refunds are built and tested with a fake gateway (26 tests, 287 pass across the payment suites). Still to do: a real payment in Razorpay test mode, which needs a priced model and the buy screen (phases 4 and 5) |
| 4 | Instructor/admin pricing UI and sales view | **Done in code 2026-12-02, browser check by the admin still open.** Admin pricing route, price and sales on the 3D tab, pricing dialog; 17 backend tests and 29 frontend tests. Deployed to dev; the check as a signed-in admin (needs two-factor) has not been done |
| 5 | Buyer UI: buy button, My models | **Done in code 2026-12-02, real payment still open.** Purchase card in the viewer, My 3D models page, price badge in the instructor picker; checked in a real browser on dev except the payment itself (dev has no Razorpay keys) |
| 6 | Campus licence display | Campus member sees included models without buying |
| 7 | Refund flow, reporting, knowledge base, e2e script (similar to `e2e/live-class`) | E2e run on dev, cleanup script removes test orders |

Estimated size: phases 1–3 are the core and carry most risk. Phases 4–5 are UI work.

## 6. Testing

- Backend unit tests for `model_access` covering every row of the rule in 3.2, including the lesson-enrolment case for paid and free models.
- Webhook tests: captured once, duplicate webhook, failed payment creates no grant, refund removes the grant.
- Frontend tests for the price field validation (discount < price) and buy button states.
- Browser run on dev with a test buyer account and a test Razorpay order.

## 7. Rollout

1. Ship with every model free (no behaviour change). Verify streaming still works for all existing models.
2. Enable pricing for one test model. Run the purchase flow on dev.
3. Enable for selected models on production after sign-off.

Keep the feature behind a flag (`THREE_D_PRICING_ENABLED`) until phase 7 passes.

## 8. Decisions (confirmed by the owner, 2026-12-02)

| # | Question | Decision | Effect on the plan |
|---|---|---|---|
| 1 | Who gets the money | Platform only | No revenue share. No `earnings` rows for model sales. |
| 2 | Price model | One-time purchase per buyer, like ebooks | No `valid_until` on model grants. Grant is permanent until refunded. |
| 3 | Which models are sellable | Only admin library models | Price can be set only on `is_library` models, by admins. Instructor-owned models stay free. |
| 4 | Refunds | Remove access straight away | A refund deletes the grant. No refund window. |
| 5 | Coupons | None | Same as ebooks: coupon on a model order is rejected with 400. |
| 6 | Tax | Same GST rate as the platform (`GST_RATE_PERCENT`, default 18%) | Use the existing setting; no new rate. Invoice shows GST like course invoices. |
| 7 | Campus licence price | Separate price | New field `campus_price_inr` on the model; used for `asset_license` deliveries. |

## 9. Out of scope for this phase

- Subscriptions for model libraries.
- DRM or watermarking of downloaded GLB files.
- Pricing for labs or tasks (`three_d_tasks`).

## 10. Notes from phase 1

- The dev database is not managed by Alembic (it is built by `init_db()` and the startup patch list), so `alembic upgrade head` cannot run there. The new grants table was created by `create_all`; the new columns come from the patch list. Alembic `0054` is for production, which needs checking before release.
- `is_for_sale` only opens or closes new sales. A model with a price above zero stays locked for non-buyers even when unlisted.
- `tests/test_cart_payments.py` has 6 failing tests that already failed before this work (they fail the same way with the new columns removed). Not part of this feature.

## 11. Notes from phase 2

What a paid model (price above zero) now allows, and what it no longer does:

| Who | Paid model | Free model |
|---|---|---|
| Signed-out visitor | Never (401) | Only through a public preview or a published lab, as before |
| Admin, super admin, the model's owner | Yes | Yes |
| Buyer with a grant | Yes | Yes |
| Member of a campus with an active asset licence | Yes | Yes |
| Instructor (library shortcut) | No | Yes |
| Learner enrolled in a lesson that uses it | No | Yes |
| Course author | No | Yes |
| Published lab, public preview, published 3D task | No | Yes |
| Anyone using `?tier=T2` or `T3` | Same rule as above, no shortcut | Unchanged |

- **Course backups:** a course that uses a paid model cannot be exported. Importing a backup would otherwise create a free copy of the file. The error names the model.
- **Deleting:** a model that has buyers cannot be deleted (409). Take it off sale instead.
- **Instructors:** an instructor who builds a lesson with a paid model needs to buy it too, and so does each learner. Phase 5 should show the price and a Buy button where the model appears.
- **Not included:** a free low-quality preview for people who have not bought. It could be added later using the T3 tier if you want it.
- **Dev site:** no model has a price yet, so nothing changes for anyone on dev until a price is set.

## 12. Notes from phase 3

**What was added**

- `POST /payments/create-order` and `POST /payments/verify` accept `three_d_model_id` as a fifth target (exactly one target is still required).
- Create-order rules: library models only, price above zero, on sale, not already owned (owner, buyer or licensed campus member get 409), coupons rejected (400), unlisted or non-library looks like "not found" (404), free or discounted to zero gets 400. The price comes from the server, and the order notes carry a price snapshot.
- Three paths grant access and all use one function (`fulfill_model_purchase`): the verify call, the webhook (`payment.captured`) and the reconciliation sweeper. Running any of them again changes nothing.
- A deleted model still records the order and payment, pages a human, and creates no grant.
- Order rows: `orders.three_d_model_id`, one `order_items` line of type `three_d_model_item`, and a payment with method `razorpay_three_d_model`.

**Refunds (decision 4: remove access at once)**

- An admin refund removes the buyer's grant in the same step (`apply_refund_effects`).
- A full refund made from the Razorpay dashboard also removes it. A partial refund keeps access. Admin hand-grants are never removed by a refund of someone else's order.
- A late duplicate payment event for a refunded payment cannot give the access back.

**Things to confirm or know**

1. **GST (decision 6):** individual purchases of courses and ebooks record the price as the amount charged, with no separate tax line. Models do the same, so the price you set is what the buyer pays, GST included. GST is only calculated on company invoices (`invoice_service.compute_gst`, using `GST_RATE_PERCENT`). If you want a GST line on the model receipt, that is a separate change; tell me.
2. **Receipts:** there is no invoice PDF for individual purchases of any product today. The buyer's order list shows the order. A model order appears there with its own line.
3. **Real gateway test not done:** the tests use a fake gateway. The plan's exit check, a real payment in Razorpay test mode, needs a priced model and the buy screen first.
4. **Older gap, not changed:** refunding an ebook purchase does not remove the ebook grant today (the refund code only handles courses). Models do not have this gap.
5. **Campus licences:** a campus licence purchase is not built yet. It stays in phase 6.

## 13. Notes from phase 4

**Admin side**

- `PATCH /admin/content-library/three-d/{id}/pricing` replaces the whole pricing state of a model: price, discount price, campus price and the on-sale switch. Admins only.
- The rules are checked on the server (`validate_pricing`) and again in the form: library models only, whole rupees, discount below the price, a campus price or a discount needs a price, and a model cannot be put on sale without a price. Clearing the price makes the model free and switches the sale off.
- A priced model cannot be un-shared from the library (409) until its price is removed, so no model can be priced without being in the library.
- Buyers keep their access whatever the new price is, and an order already in progress is charged the price it started with. Each price change is logged with the admin id and the old and new values.
- The 3D tab now shows each model's price (with "On sale" or "Not on sale") and its sales: buyers, revenue, refunded orders and amount, and access given by hand. "Set price" opens the pricing dialog, which warns when the model already has buyers.

**What everyone else sees**

- The instructor and library model lists now include `price_inr`, `discount_price_inr`, `effective_price_inr`, `is_paid` and `is_for_sale`. The campus price and the sales figures are admin-only.

**Still open**

- The screen has not been looked at in a browser as a signed-in admin. Admin sign-in needs two-factor, and I did not work around that. The component tests cover the table and the dialog.
- Instructors cannot price their own models (decision 3), so no instructor screen is needed for pricing. They only see prices; the badge and Buy button come in phase 5.

## 14. Notes from phase 5

**What a buyer sees**

- **Lessons, labs and tasks:** any place that shows a 3D model uses one viewer. When the server refuses a paid model the viewer shows a purchase card instead of the model: the title, the price (with the old price when discounted), "GST included", and a **Buy** button. The empty 3D grid is hidden while locked.
- **Paying:** Buy creates the order, opens the Razorpay window, and only after Razorpay returns does the page ask the server to verify. Nothing is unlocked from the browser. On success the viewer reloads and the model opens. Closing the window or a failed verification leaves the model locked with the reason shown and Buy available again.
- **When it cannot be bought:** a model that is off sale shows "not on sale right now" with no Buy button; a signed-out visitor sees "Sign in"; a server or gateway failure shows "The payment service is not available right now. Nothing was charged." instead of another service's error page.
- **My 3D models** (`/my-3d-models`, linked from the student menu under Learning): lists every model the user bought or was given, with the amount paid, and opens it in the viewer.
- **Instructor picker:** paid library models carry a "Paid · ₹price" badge. An instructor can attach a paid model, but a learner has to buy it to open it, and the instructor sees the same purchase card in the preview until they buy it too.

**New server calls**

- `GET /three-d/models/{id}/offer`: price, whether the user already has access and why (admin, owner, purchased, campus licence), and whether it can be bought now. Library models only.
- `GET /three-d/purchases`: the signed-in user's models, newest first.

**Checked in a real browser on dev (student account, temporary test model and lesson)**

- The locked lesson showed the card with the right price and Buy button.
- Buy on a server with no payment keys showed an error and stayed locked.
- After access was granted, the card disappeared, the model loaded in the viewer, and My 3D models listed it.

**Still open**

1. **Real payment:** dev has no Razorpay keys, so a test payment through the Razorpay window has not been run. It needs Razorpay *test* keys added to the dev environment, then one purchase and one refund end to end.
2. **Older gap found:** the ebook "Buy" button creates an order but never opens the Razorpay window, so ebooks cannot actually be paid for from that page. Not changed here. Models use the working bundle pattern.
3. **Offer for licensed campuses** is phase 6.
