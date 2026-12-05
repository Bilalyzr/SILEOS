# Campus OS: phase 1 to 5 gap analysis

Date: 2026-12-05. Checked the build against `docs/CAMPUS_OS_IMPLEMENTATION_PLAN.md` by reading the code and the tests. Nothing was run in a browser. Where something was not checked, it says so.

Status key: **Done** = built and covered by a test. **Partial** = built, with a gap named. **Missing** = in the plan, not built. **Superseded** = the owner's decision replaced the plan row (`docs/CAMPUS_OS_DECISIONS.md`).

**Update, same day: Group A (section 7) is fixed.** B1 to B5, the warden pass scope and the Camp ID and invite role options are built and tested (backend 241 passed; frontend 32 passed on the touched files; Campus type check clean). Fixing them also found two more defects: the Today page had no banner entry for the three roles (it would have failed to render), and the frontend role types did not include them. Groups B to F are still open. The rest of this file is the analysis as first written.

**Update: Phase 6 (role dashboards) is built.** The remaining five dashboards (owner, admin, teacher, student, parent) use the same module and page as the three from group E. See the status note under section 6.3 of the implementation plan for what was built and where it differs from the plan. 8 new backend tests (`test_campus_dashboards.py`) and 7 frontend tests; the old 3-test `ServiceDashboard` test became `RoleDashboard.test.tsx`.

**Update: Group E (role dashboards) is done, pulled forward from phase 6 for the three new roles only.** New `GET /institutions/{id}/dashboard` (`services/campus_metrics.py`) returns tiles, bars and tables in one shape for finance, warden and transport; each role gets its own, and owner and admin may preview one with `?role=` (there is no preview screen yet). Finance: collection rate, outstanding, overdue, received today, cash to verify, discounts and waivers, reminders sent and failed (30 days); bars for aging and payment method; largest overdue balances. Warden: occupancy, passes waiting, median pass turnaround (90 days), visitors today, residents; beds by block (your blocks marked); passes waiting. Transport: active routes, seats used, boarding recorded today, students not boarded; seats by route; route table with today's boarding state. Figures come from the same services as each role's pages (fee summary and aging, hostel blocks and passes, transport routes and logs), so they match. The page shows them under the role's landing cards. Tests: 4 backend (figures match the fee summary, warden decision empties the queue, boarding updates the tiles, role and preview access) and 3 frontend. **Not built from phase 6:** the owner, admin, teacher, student and parent dashboards, trend lines, funnel and gauge charts, date range, and the full KPI list in plan 6.2. Those stay in phase 6, which can reuse this module and widget shape.

**Update: Group F (docs) is done.** `CAMPUS_OS_ROLES_AND_PAGES.md` §2 now lists Camp-Finance, Camp-Warden and Camp-Transport (who mints them, what they can do, the new permission groups and where they live) and §4 has three new columns, with notes on the closed My students bug, hidden Plan & usage, the service-role page lists and the LMS-to-Campus redirect. The other sections of that file are still the original audit; a note at the top says so. Plan rows 2.1 (superseded by P1) and 2.6 (superseded by R4) are struck through in `CAMPUS_OS_IMPLEMENTATION_PLAN.md`. Group E (role dashboards) is the only analysis group left, plus the owner move R1 and phases 6 to 9.

**Update: Group D (reports) is done.** Finance: fee statement PDF per student (`/fees/assignments/{id}/statement.pdf`, open to the student, a linked guardian and fee staff; everyone else gets 404), collection CSV for a date range (default: this month, up to 400 days) and aging CSV (`/fees/collection.csv`, `/fees/aging.csv`, fee staff only). Warden: pass log and visitor log CSVs (`/hostel/passes.csv`, `/hostel/visitors.csv`); a warden's pass log holds only its own blocks, as the on-screen list does. Transport: boarding log per route (`/transport/routes/{id}/boarding.csv`, default last 30 days, up to 92) and route occupancy by stop (`/transport/occupancy.csv`). Buttons are on the Finance receivables panel and student fee view, the Hostel pass and visitor tabs, and the Transport route list and route page. All new CSVs open in Excel with non-Latin names (UTF-8 with a marker) and defuse text that starts with `=`, `+`, `-` or `@` (`campus_csv.py`). Tests: 4 new in `test_campus_service_roles.py` (now 23), the fee-route guard test and the permission map include the new routes, and a frontend `ReportButton` test. Not done: the older CSVs (cash desk, roster, occupancy, leave report) do not yet defuse formulas; say if you want that applied.

**Update: Group B (foundation) is done.** (1) LMS pages now send Campus accounts to `/institutions` (`ProtectedRoute`, with `allowCampus` for Profile and Settings, which get a Campus-only menu). (2) `/institutions/abc`, `/0`, `/-3` show "Campus not found" instead of the campus list. (3) Demo data left `api/campus-os.ts` for `campus-os-demo.ts`, loaded only in dev; a throwaway production build contains none of the demo text. (4) One permission map: `backend/app/services/campus_permissions.py` holds the role groups and lists all 192 campus routes with their audience; `test_campus_permission_map.py` fails if a route is missing and probes every read route with each of the eight roles. The probe found one real gap, fixed: `GET /fees/online/status` answered people outside the campus. The write rows were classified by reading the code, so only reads are probed. (5) Frontend has the same groups in `utils/campus-roles.ts`, replacing about twenty inline lists. `camp_parent` on `/parents/*` needed no change (LMS-only routes, already refused). Not done: the owner move (decision R1) waits for your go-ahead on the dev database.

**Update: Group C (tests) is done.** Added to `test_campus_service_roles.py` (19 tests pass): manager cannot approve own leave; pass decisions follow the block (other warden 403, owner override, teacher only where no warden, finance and transport 403); transport ends an assignment, records boarding, exports the roster CSV and cannot touch passes, leave, settings, billing or admissions; finance takes cash but cannot verify its own receipt; teacher is refused as a cash receiver; **one test covers every `/fees` route** (it fails when a route appears that is not classified, then checks owner and finance get through and teacher, warden, transport and student get 403); outsiders and other-campus finance, warden and transport get 404. Frontend nav and sections tests for the three roles were added in Group A. Findings while writing them: invoice creation and online-order reconcile are open to the account's own student or guardian, so they are in the shared list, not the fee-staff list; verifying your own receipt returns 409, not 403. No product code changed in Group C.

**Verdict at the time of writing: phases 1 to 5 are not complete.** The backend rules for the three new roles work and pass their tests. The pages for those roles do not work properly yet (section 1), and the plan's dashboards, reports and foundation items are missing (sections 2 to 4).

---

## 1. Blocking defects (the new roles cannot do their job in the UI)

These were missed because the new tests call the API directly. No test opens the page as the new role.

| # | Defect | Evidence | Effect | Fix |
|---|---|---|---|---|
| B1 | `overview()` treats only owner, admin and teacher as staff. For every other role it returns only the caller's own member row | `institution_service.py:882-889` | The student pickers on the Finance, Hostel and Transport pages read `data.members`, so for finance, warden and transport they are **empty**: finance cannot assign a plan or record a payment for a student, the warden cannot allocate a bed or log a visitor, transport cannot assign a student to a route | Return active students (name and id, no email) to `FEE_OPS`, `WARDEN_OPS` and `TRANSPORT_OPS`, or give each page a role-scoped student list. Add a test that calls `overview` as each role |
| B2 | `sectionsForRole` shows every page that has no `roles` list to every role except parent | `institutions.tsx:87-112` | Finance can open Transport and Hostel, the warden can open Transport, transport can open Hostel (Finance is already restricted by role), and all three can open Batches, Courses, Exams, Academics and Resources in a learner view. Where the backend refuses (finance to Hostel and Transport, warden to Transport, transport to Hostel) the page shows an error instead of the "This section isn't available" panel | One per-role page list, built from the same role map as the sidebar. Test it in `campus-sections.test.ts` |
| B3 | The Overview page uses `staff = owner, admin, teacher`. Finance, warden and transport get the learner overview ("My batches") | `institutions.tsx:223-224, 572` | Wrong landing page and wrong tiles for all three roles | Add a role-specific overview (this is also the dashboard work in phase 6, but the wrong page must be fixed now) |
| B4 | Finance cannot list hostel blocks (`list_blocks` allows `HOSTEL_STAFF`, which excludes finance), and the fee input is shown only to owner and admin | `campus_hostel.py:94-95`; `CampusHostel.tsx` `canSetFee` | Decision W1 lets finance set a hostel fee. It works through the API only; there is no way to do it in the UI | Let finance read blocks, show the fee input to finance, hide everything else from it |
| B5 | The Today list gives the cash-verification, excess-payment and unrecorded-boarding actions only to managers | `campus_action_center.py:268-300` (`if manager:`) | Finance never sees pending cash, and transport never sees routes without boarding | Role-aware actions: pending cash and excess orders to finance, unrecorded boarding to transport |

---

## 2. Phase 1: access foundation

| Plan item | Status | Detail |
|---|---|---|
| 1. Permission map module `campus_permissions.py` with the endpoint-to-group table | **Missing** | The module does not exist. Groups live in `institution_service.py`. There is no table of endpoints to groups |
| 2. Consolidate copies: `ADMIN_ROLES` (7 files), `CAMP_ONLY_ROLES`, `STAFF` clash | **Missing / Partial** | `ADMIN_ROLES` still defined in `meiporul_operations_service.py`, `course_access.py`, `flywheel.py`, `live_class_service.py`, `ai_engines.py`, `funnel.py` (these are LMS files; decide whether in scope). `STAFF` clash remains in `exam_paper_service.py:15`. `CAMP_ONLY_ROLES` is now used (conftest) and kept |
| 3. One frontend role map (`campus-roles.ts`) | **Missing** | Role lists still sit in `institutions.tsx` (`MANAGER_ROLES`, `STAFF_ROLES`, `CAMP_ID_CREATORS`) and in 9 components. `camp-roles.ts` exists but only holds labels and the camp-only check |
| 4. Guardian fix, xfail removed | **Done** | `campus_guardian.py`; tests pass. Two leftovers: `tuition_service.py:1245` still branches on `user.role != "parent"`, and `routers/parents.py:35` (`_require_parent`) accepts only `parent` and `admin`, not `camp_parent`. Not checked whether Campus uses those `/parents/*` routes |
| 5. Role-vs-family separation | **Partial** | `CampusRoute` and the Campus login refuse LMS accounts (done, tested). Not done: LMS routes listed in roles doc §5.4 refusing `camp_*`, and a `camp_*` case in `AutoRoleLayout`; no `camp_` handling found in `RoleLayouts.tsx` or `App.tsx` |
| 6. Owner migration (decision R1) | **Missing** | Not run. Needs your go-ahead (changes the dev database) |
| Tests: every endpoint group; LMS-only routes refuse `camp_*` | **Missing** | `test_campus_role_permissions.py` was not extended per endpoint group; no test that LMS routes refuse `camp_*` |

---

## 3. Phase 2: access hardening

| # | Plan | Status | Detail |
|---|---|---|---|
| 2.1 | Emails only to managers | **Superseded** | Decision P1: teachers keep seeing student emails. Mark the plan row |
| 2.2 | Overview filtered by role | **Done** (backend), but see B1: the filter is too tight for the three new roles |
| 2.3 | Revoke managers only | **Done** | Backend already enforced; frontend fixed |
| 2.4 | Block self-approval of leave | **Partial** | Built (`campus_staff.py`). **No test found** for it |
| 2.5 | Guardian access request checks role | **Partial** | `_require_parent` exists, but rejects `camp_parent` and has no test |
| 2.6 | Owner and admin open My students | **Superseded** | Decision R4: page removed for them, use People |
| 2.7 | Dead branches and links, `/institutions/abc` | **Partial** | Dead editor block and parent "Open courses" removed. `/institutions/abc` still resolves to id 0 (`Number(x) || 0`) and shows the campus list, not an error page |
| 2.8 | No change | **Done** | |
| 2.9 | Demo data out of the production bundle | **Missing** | The `demo` flag is still threaded through `api/campus-os.ts` (1,074 lines) |

---

## 4. Phases 3, 4 and 5: the three roles

### 4.1 What is built and tested

- Roles, account minting, schemas, tenant mirror (a bug here was found and fixed).
- `FEE_OPS`, `WARDEN_OPS`, `TRANSPORT_OPS`, `TRANSPORT_STAFF`, `HOSTEL_STAFF` in the services.
- Discount limit 5,000, cash receipts finance-only, internal fee calls for transport and hostel, warden-only block field, per-block pass decision with teacher fallback, finance sets hostel fee through the API.
- Sidebar layouts and labels for the three roles; Campus-only guard.

### 4.2 Missing from the plan's phase 3 to 5 scope

| Phase | Item | Status |
|---|---|---|
| 3 | Finance dashboard (plan 6.3 widgets) | **Done (group E).** Tiles, aging and payment-method bars, largest overdue table |
| 3 | Finance sub-tabs (decision F4) | **Not verified.** The nav layout has one "Fees & payments" group; the page's own sub-tabs were not checked |
| 3 | Fee statement PDF per student | **Missing.** Only per-invoice and per-receipt PDFs exist |
| 3 | Collection report CSV (period) | **Missing.** `fees/cash/csv` covers the cash desk only |
| 3 | Aging report CSV | **Missing.** `fees/aging` returns JSON only |
| 3 | Test: finance verifies an online order and runs reminders | **Missing** |
| 3 | Test: every fee endpoint checked against `FEE_OPS` in one test | **Missing** |
| 4 | Warden dashboard | **Done (group E)** |
| 4 | Pass log CSV, visitor log CSV | **Missing.** Only `occupancy.csv` exists |
| 4 | Test: a warden of block A cannot decide a pass in block B | **Missing** (the rule is built) |
| 4 | Test: teacher fallback only for a block with no warden; warden sees only passes of its blocks (N3) | **Missing / not built.** `list_passes` returns every pass to any hostel staff member, so the warden's list is not limited to its blocks |
| 5 | Transport dashboard | **Done (group E)** |
| 5 | Boarding log, route occupancy reports | **Missing.** Roster CSV exists |
| 5 | Test: transport ends an assignment, records boarding, views roster CSV | **Missing** (assign and fee link are tested) |
| 3-5 | Test: outsider and another campus's role get 404 | **Missing** |
| 3-5 | Frontend tests for the new roles in `campus-nav.test.ts` and `campus-sections.test.ts` | **Missing** (only the route guard test covers them) |

---

## 5. Hidden pages and navigation

| Check | Status |
|---|---|
| Sidebar layouts for finance, warden, transport | Built. Untested |
| Direct URL to a page the role should not see | **Broken for the new roles** (B2): some pages open, some error |
| Hidden page makes no data request (phase 7) | Not built (phase 7) |
| `/institutions/abc` | Shows the list (item 2.7) |
| Role labels in sidebar, navbar, dashboard shell | Done |
| Login routing for `camp_finance`, `camp_warden`, `camp_transport` | Done (`/institutions`) |
| Camp ID dialog and invite form offer the three new roles | **Not verified.** The frontend grep found the new roles only in the section list and role maps, not in the Camp ID dialog or invite form. Backend accepts them |

---

## 6. Docs and records

- `CAMPUS_OS_ROLES_AND_PAGES.md` sections 2 and 4 do not yet list the three roles.
- Plan rows 2.1 and 2.6 should be marked superseded.
- `SILEOS_KNOWLEDGE_BASE.md` entry says the build is done and tested; it should point to this analysis.

---

## 7. Work needed before phase 6

Order matters: the first group makes the roles usable; the rest closes the plan.

**Group A: make the three roles work (blocking)**
1. B1: student lists for finance, warden, transport (backend), with tests through `overview`.
2. B2: per-role page lists, one source for sidebar and URL access, with tests.
3. B3: role-specific Overview landing page.
4. B4: finance reads blocks and sets the hostel fee in the UI.
5. B5: role-aware Today actions.
6. Warden pass list limited to its blocks (N3), with a test.
7. Camp ID dialog and invite form: offer finance, warden, transport (check first).

**Group B: finish the foundation (phase 1 and 2 leftovers)**
8. `campus_permissions.py` and the endpoint-to-group table; one frontend role map; rename the `STAFF` clash.
9. LMS routes refuse `camp_*`; `camp_*` case in `AutoRoleLayout`; tests.
10. `camp_parent` in `_require_parent` (or confirm those routes are LMS-only).
11. `/institutions/abc` error page.
12. Remove demo data from the production bundle (2.9).
13. Owner migration R1, on dev, after your go-ahead.

**Group C: tests the plan asks for**
14. Self-approval of leave; per-block pass rule; teacher fallback; transport end assignment, boarding, roster CSV; finance online-order verify and reminders; one test covering every fee endpoint against `FEE_OPS`; outsider and other-campus 404s; frontend nav and sections tests for the three roles.

**Group D: reports that belong to phases 3 to 5**
15. Fee statement PDF per student, collection CSV, aging CSV (finance).
16. Pass log CSV and visitor log CSV (warden).
17. Boarding log and route occupancy (transport).

**Group E: dashboards (plan lists them in phases 3 to 5 but builds them in phase 6)**
18. ~~Decide: build the three role dashboards inside phase 6 as planned, or pull them forward.~~ **Pulled forward and built (group E).**

**Group F: docs**
19. Update roles doc §2 and §4, mark plan rows 2.1 and 2.6 superseded, update the knowledge base.

---

## 8. Not checked

- No browser check of any role.
- Whether the Finance page has sub-tabs inside it.
- Whether the Camp ID dialog and invite form list the new roles.
- Whether Campus uses the `/parents/*` routes at all.
- The live database.
