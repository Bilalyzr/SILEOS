# Campus OS: Finance role plan

Date: 2026-12-05. Plan only. Nothing is built yet. Companion to `docs/CAMPUS_OS_ROLES_AND_PAGES.md` and `docs/CAMPUS_OS_AUDIT.md`.

Status key: **Confirmed** = checked in code. **Reported** = found by review, not re-checked. **Proposed** = a choice this plan makes, to confirm.

---

## 1. Purpose

Add a membership role `finance` (account role `camp_finance`) that runs fee operations for one campus without the owner or admin powers it doesn't need (no plan, settings, trust, people management, or admissions decisions).

Proposed sign-in: a `camp_finance` account, minted by owner or admin, like `camp_teacher`.

---

## 2. What the finance role manages

| Service | Endpoints (examples) | Who has it today | Proposed for finance |
|---|---|---|---|
| Fee plans and components | `GET/POST /fees/plans` | owner, admin (`FEE_MANAGERS`) | Yes |
| Fee assignments (student or batch) | `GET/POST /fees/assignments` | owner, admin | Yes |
| Payments (record, verify) | `POST /fees/payments`, verify | owner, admin | Yes |
| Cash desk and cash CSV | `GET /fees/cash`, `/fees/cash/csv` | owner, admin, **teacher** (`RECEIVER_ROLES`) | Yes. Teacher cash: see decision D2 |
| Receipts and invoices (PDF) | `/fees/receipts/...`, `/fees/invoices/...` | owner, admin | Yes |
| Adjustments (discount, waiver) | `POST /fees/adjustments` | owner, admin | Yes, with approval rule (D1) |
| Online orders (Razorpay) | `/fees/online-orders/...`, verify, reconcile | owner, admin (`MANAGERS`, Reported) | Yes |
| Reminders (policy, run, retry, manual) | `/fees/reminders/...`, `/fees/assignments/{id}/remind` | owner, admin (`MANAGERS`, Reported) | Yes |
| Fee summary and aging | `/fees/summary`, `/fees/aging` | owner, admin | Yes |
| Transport and hostel fee links | created automatically when a route or bed is assigned | staff who assign | No change (assignment stays with transport/hostel managers) |

### 2.1 Not managed by finance

- Campus plan, subscription and billing (camp_superadmin and owner).
- Settings, trust and integrations.
- Campus people: invite, change member role, create Camp-Admin.
- Admissions decisions and offers.
- Staff leave and exams.

### 2.2 Read-only views for finance

- Campus overview (finance counts only; no members list, no plan requests).
- Students' fee accounts (already visible to every fee manager).

---

## 3. Current gating (what has to change)

Fee checks are split across three groups. A finance role has to be added to each, which is the main risk of this plan.

| Code | Group today | File | Change |
|---|---|---|---|
| Tuition plans, assignments, payments, adjustments, summary | `FEE_MANAGERS = (owner, admin)` | `services/tuition_service.py:37` | Add `finance` |
| Cash receipt | `RECEIVER_ROLES = (owner, admin, teacher)` | `services/tuition_service.py:39` | Add `finance` (teacher decision D2) |
| Online orders, verify, reconcile | `MANAGERS` (owner, admin) | `services/tuition_collection.py:97, 189` (Reported) | New `FINANCE_OPS = (owner, admin, finance)` |
| Reminders | `MANAGERS` (owner, admin) | `services/tuition_reminders.py:55` | Same `FINANCE_OPS` |
| Student fee view (learner, linked parent) | `FEE_MANAGERS` check at `_can_view_assignment` | `services/tuition_service.py:574-603` | Add `finance` (via the group) |
| Frontend Finance page | `roles: ["owner","admin","student"]` | `pages/institutions.tsx:98` | Add `finance` |
| Frontend manager sidebar | `manager` layout includes `finance` | `utils/campus-nav.ts:117` | Add a `finance` layout |

**Finding for this plan (Confirmed):** the online-order and reminder code uses `MANAGERS`, while the rest of the fee code uses `FEE_MANAGERS`. They are the same set today, but they are separate constants, so changing one without the other would split the fee rules. The plan fixes this by naming one group for all fee operations (`FINANCE_OPS`) and using it everywhere.

Also (Confirmed): `finance` is already a value in the LMS-side platform tenant list (`models/platform_tenant.py:29-40`, `TENANT_ROLES`). It is a different system. Do not reuse that string for membership without a note, to avoid the confusion you asked about earlier.

---

## 4. Data model and schema changes

| Item | Change | Migration needed? |
|---|---|---|
| `institution_members.role` (`String(20)`) | Accept value `finance` | No. No database check constraint on campus roles (Reported) |
| `institution_invites.role` | Same | No |
| `users.role` | Add `camp_finance` | No. String(50), no enum |
| Pydantic schemas | Add `finance` to `InviteCreate.role` (`schemas/institution.py:31`), `CampAccountCreate.role` (`:42`), `MemberUpdate.role` (`:47`) | No |
| `CAMP_ACCOUNT_ROLES` | Add `"finance": "camp_finance"` (`institution_service.py:48-53`) | No |
| `CAMP_ID_HIERARCHY` | Owner mints finance; admin mints finance (Proposed, D3) | No |
| `CAMP_ID_CREATORS` | Not changed. Finance does not mint Camp IDs (Proposed) | No |

No database migration is needed for the role itself. Check this against the live database before release (see section 8).

---

## 5. Permissions to add

| Action | Finance | Notes |
|---|---|---|
| View fee plans, assignments, ledger, receipts, invoices | ✓ | |
| Create or edit fee plan and components | ✓ | Same as owner/admin |
| Create assignment (student or batch) | ✓ | |
| Record payment, cash | ✓ | |
| Verify online order, reconcile | ✓ | |
| Adjustment (discount, waiver) | ✓ with approval (D1) | Proposed |
| Reminders: policy, run now, retry, manual | ✓ | |
| Summary and aging reports, CSV | ✓ | |
| Assign transport route or hostel bed | ✗ | Stays with transport/hostel managers |
| Campus plan, billing, subscription | ✗ | |
| Settings, trust, integrations | ✗ | |
| Invite members, change roles, Camp IDs | ✗ | |
| Admissions | ✗ | |
| Staff leave | ✗ | |

---

## 6. Frontend changes

1. `pages/institutions.tsx:98`: add `finance` to the Finance section roles.
2. `utils/campus-nav.ts`: new `finance` layout: Overview, Today, Daily · Finance (Fees, Assignments, Reminders, Reports, Cash desk) · Resources. No Admissions, Plan, Settings, Trust.
3. Hide manager-only blocks (Overview members, invitations, plan requests) from finance.
4. Add a sub-tab for Cash desk and Reminders if the Finance page is long. Decision D4.
5. Tests: `campus-sections.test.ts`, `campus-nav.test.ts` (add finance cases).

---

## 7. Backend and tests

### 7.1 Code changes

1. `services/institution_service.py`: add `FINANCE_OPS`, add `finance` to `CAMP_ACCOUNT_ROLES`.
2. `services/tuition_service.py`: `FEE_MANAGERS` gains `finance`; `RECEIVER_ROLES` gains `finance` (if D2 says yes).
3. `services/tuition_collection.py`: replace `MANAGERS` at lines 97 and 189 with `FINANCE_OPS`.
4. `services/tuition_reminders.py`: replace `MANAGERS` at line 55 with `FINANCE_OPS`.
5. `schemas/institution.py`: add `finance` to the three role literals.
6. Frontend changes from section 6.

### 7.2 Tests (new file `backend/tests/test_campus_finance_role.py`)

| Test | Expected |
|---|---|
| Finance can create fee plan, assignment, payment, adjustment | 200/201 |
| Finance can verify online order and reconcile | 200 |
| Finance can run and retry reminders | 200 |
| Finance cannot create campus, change plan, change settings, invite members | 403 |
| Finance cannot mint Camp-Admin, Camp-Teacher, Camp-Parent | 403 (Proposed) |
| Finance cannot assign transport route or hostel bed | 403 |
| Finance cannot approve leave or admissions | 403 |
| Student still sees only own fees; linked parent (after guardian fix) sees child | 200 / 404 |
| Teacher cash receipt follows D2 | per decision |
| Outsider or other campus's finance | 404 |

Also run the existing `test_campus_role_permissions.py` (currently 133+ cases) and `test_institutions.py` to show nothing else changed.

### 7.3 Expected-failure marker

The guardian test (`test_camp_parent_linked_to_child_can_view_child_fee_account`) is still xfail. Fix the guardian check in the same change, then remove the marker. Otherwise this release is not complete.

---

## 8. Release steps

1. Check the live database: `SELECT role, COUNT(*) FROM institution_members GROUP BY role;` (no `finance` yet, nothing to migrate).
2. Dev first: create a test `camp_finance` account with the existing script pattern; verify each row of section 5 through the API, then through the UI.
3. Run the backend suites (`test_campus_role_permissions.py`, `test_institutions.py`, new finance tests) in the container.
4. Frontend test run and a manual check of the sidebar for finance.
5. Update `SILEOS_KNOWLEDGE_BASE.md` and `CAMPUS_OS_ROLES_AND_PAGES.md` (add finance to section 2 and section 4).
6. Commit and push only when you say so.

---

## 9. Decisions (confirm before building)

| # | Question | Recommendation |
|---|---|---|
| D1 | Discounts and waivers: finance records, or finance records and an owner approves? | Finance records, owner approves above a threshold (threshold to set). Today there is no second approver (Reported) |
| D2 | Teacher cash receipt: keep, or move to finance only? | Move to finance only. Teacher currently has `RECEIVER_ROLES` but the Finance page is hidden from them |
| D3 | Who mints a `camp_finance` account: owner only, or owner and admin? | Owner and admin, the same as Camp-Teacher |
| D4 | One Finance page, or sub-tabs for Cash, Reminders, Reports? | Sub-tabs |
| D5 | Should finance see every student's fees, or only batches assigned to it? | Every student (matches current fee managers) |
| D6 | Is `finance` the Campus name, or `camp_finance` plus a different membership name (e.g. `accountant`)? | `finance` for membership, `camp_finance` for the account, to match the existing pattern |

---

## 10. Risks

| Risk | Mitigation |
|---|---|
| Three fee groups drift apart again | One `FINANCE_OPS` group used everywhere; a test that lists every fee endpoint and its allowed roles |
| `finance` clashes with the LMS platform tenant role of the same name | Keep LMS and Campus apart: membership `finance` only inside Campus; document it |
| Finance gets an owner-only power by accident (plan, settings) | 403 tests in section 7.2 |
| Reminders send to parents with wrong role | Reminder code uses the same group; test one reminder run |
| Live data has no `finance` rows | Nothing to migrate; role is additive |

---

## 11. Uncertainties

1. Whether `tuition_collection.py:97, 189` and `tuition_reminders.py:55` are the only non-fee-group checks for fee endpoints (only the lines found by grep were read).
2. Whether any endpoint uses `scope()` with no role list for fee data (`tuition_service.py:1240` was seen; its purpose was not confirmed).
3. The exact sections of the Finance page that load data before the section check (Reported as "some").
4. Whether finance needs the transport and hostel fee plan to be editable (not decided here).
