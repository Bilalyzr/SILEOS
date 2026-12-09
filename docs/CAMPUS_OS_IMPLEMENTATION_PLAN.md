# Campus OS: phased implementation plan

Date: 2026-12-05. Plan only. Nothing is built yet. Phase 0 must be answered before any code changes.

Sources: `CAMPUS_OS_AUDIT.md`, `CAMPUS_OS_ROLES_AND_PAGES.md`, `CAMPUS_OS_FINANCE_ROLE_PLAN.md`, `CAMPUS_OS_WARDEN_ROLE_PLAN.md`, `CAMPUS_OS_TRANSPORT_ROLE_PLAN.md`, `CAMPUS_ROLE_PERMISSIONS_PLAN.md`, `CAMPUS_DATABASE_FIX_TODO.md`.

Standing rules for every phase: dev only until the user approves; one phase per commit when the user asks for commits; each change is recorded in `SILEOS_KNOWLEDGE_BASE.md`; no change to shared infrastructure; Campus OS only (never SashaLMS pages unless a phase says so).

Size key: **S** under 2 days, **M** about a week, **L** two weeks or more.

---

## 0. Roles that are missing, and the order to add them

| Role | Membership / account | Status today | Phase |
|---|---|---|---|
| Finance | `finance` / `camp_finance` | Missing. Fee pages only for owner and admin | 3 |
| Warden | `warden` / `camp_warden` | Missing. `warden_member_id` is a link, not authorization | 4 |
| Transport | `transport` / `camp_transport` | Missing. Fee step blocks non-owner, non-admin | 5 |
| Campus superadmin | `camp_superadmin` | Exists | — |
| Owner, Admin, Teacher, Parent, Student | `owner`, `admin`/`camp_admin`, `camp_teacher`, `camp_parent`, `camp_student` | Exist, with gaps (section 2 of phase 2) | 2 |
| Manager | not a role; a group name for owner and admin | Keep as a group | — |
| Driver | free text on routes | Not a role | Later, only if decided (T5) |
| HR / payroll | none | Not a role, no data | Not planned |

Order: fix the access foundation first (phase 1 and 2), then add the three missing roles (3, 4, 5). Dashboards (6) come after the roles they serve.

---

## Phase 0. Decisions (blocking)

Answer these before phase 1 starts. Each has a recommendation in its source plan.

| Source | Decisions | Recommended default |
|---|---|---|
| Roles and pages §10 | Owner must be camp_admin (1); teacher cash (2); parent sees child's fees (3); owner/admin sidebar for My students (4); plan for students (5); LMS users at /campus/login (6); self-approval block (7); Revoke managers only (8) | Owner = camp_admin; teacher cash moves to finance; parent sees child's fees; add My students to manager sidebar; plan hidden from students; refuse LMS users at /campus/login; block self-approval; Revoke managers only |
| Finance plan | D1 approval of discounts; D2 teacher cash; D3 who mints finance; D4 sub-tabs; D5 fee visibility; D6 naming | Finance records, owner approves above a threshold (threshold to set); cash to finance; owner and admin mint; sub-tabs; every student; `finance` / `camp_finance` |
| Warden plan | W1 warden field; W2 fee amounts; W3 pass decisions; W4 teacher passes; W5 who mints; W6 naming; W7 visibility; W8 visitors | Warden role only for new blocks; fee amounts stay with owner/admin/finance; block's own warden decides, owner/admin override; keep teacher fallback until every block has a warden; owner and admin mint; `warden` / `camp_warden`; blocks it covers; yes |
| Transport plan | T1 naming; T2 minting; T3 fee step; T4 fee status on roster; T5 driver login; T6 teacher boarding; T7 contact details | `transport` / `camp_transport`; owner and admin mint; internal fee call limited to the transport plan; no fee status; no driver login; teacher keeps boarding; stop name only |

Output of phase 0: a decision record added to `CAMPUS_OS_ROLES_AND_PAGES.md` §10 (answers, date, who decided).

---

## Phase 1. Access foundation (role management)

**Goal:** one place defines every role and its permissions, and the guards enforce it.

**Scope**

1. Permission map: one module (`backend/app/services/campus_permissions.py`) that lists every role group (`MANAGERS`, `STAFF`, `FEE_OPS`, `WARDEN_OPS`, `TRANSPORT_OPS`, `CAMP_ID_CREATORS`, `CAMP_ID_HIERARCHY`, `CAMP_ACCOUNT_ROLES`) and the endpoint-to-group table. Current constants move there; old names stay as aliases until phase 1 ends.
2. Consolidate the copies: `ADMIN_ROLES` copies (six files) → one constant; `CAMP_ONLY_ROLES` → used or deleted; `STAFF` name clash (`exam_paper_service.py:15`) → renamed.
3. Frontend role map: one file (`utils/campus-roles.ts`) that the sidebar, section list and buttons read. Replaces `sections`, `MANAGER_ROLES`, `STAFF_ROLES`, `CAMP_ID_CREATORS` in `institutions.tsx` and the per-component role lists.
4. Guardian fix (`_can_view_assignment`, `tuition_service.py:574-603`, and the other `"parent"` checks): accept `camp_parent` in Campus paths. Removes the xfail marker in `test_institutions.py`.
5. Role-vs-family separation (roles doc §8.3): `CampusRoute` allows only `camp_*` accounts and LMS accounts that hold a membership. LMS routes listed in roles doc §5.4 refuse `camp_*`. `AutoRoleLayout` gets a `camp_*` case.
6. Owner-as-LMS-account (decision 1): if decided, migrate "green college" owner to a `camp_admin` account (dev only first).

**Deliverables:** permission map module; frontend role map; guard changes; one test per endpoint group.

**Tests:** `test_campus_role_permissions.py` extended to every endpoint group; a test that LMS-only routes refuse `camp_*`; guardian test passes.

**Exit criteria:** every endpoint appears once in the map; no `"parent"` check remains in a Campus path; the xfail marker is gone; all existing tests pass.

**Size:** M.

---

## Phase 2. Access hardening (security fixes)

**Goal:** close the gaps found in the audit that affect all roles.

| # | Fix | File | Test |
|---|---|---|---|
| 2.1 | ~~`list_students` returns emails only to managers~~ **Superseded by decision P1** (2026-12-05): teachers keep seeing student emails; no change made | `institution_service.py` (`list_students`) | Teacher and parent get no email field |
| 2.2 | Overview payload filtered by role. **Already in place in the backend** (invitations, audit events and plan requests are returned only to managers; non-staff see only themselves). Frontend check only | `institution_service.overview` | Student response has no member list |
| 2.3 | Revoke invitation managers only. **Backend already enforces it** (`revoke_invite` uses MANAGERS). Frontend fixed to hide Revoke from non-managers | `routers/institutions.py:201` | Teacher gets 403 |
| 2.4 | Block self-approval of leave | `campus_staff.py` approve | Manager cannot approve own leave |
| 2.5 | Guardian access request checks role | `routers/parents.py:189-209` | Non-parent role refused |
| 2.6 | ~~Owner and admin can open My students (decision 4)~~ **Superseded by decision R4** (2026-12-05): the page stays hidden for owner and admin; they use People | `pages/institutions.tsx` sections + `campus-roles.ts` | Owner sees list |
| 2.7 | Remove dead branches and links (admin editor branch, parent "Open courses", `/institutions/abc` id check) | frontend | Unit tests |
| 2.8 | **Corrected: no change.** The mock path only completes zero-amount (free course) orders; paid carts are refused (`orders.py:172`). The audit overstated the risk | `routers/orders.py:165-212` | Paid cart still refused |
| 2.9 | Demo data removed from the production bundle | `api/campus-os.ts:718, 797-870` | Bundle check |

**Size:** M. **Exit:** every item has a test that failed before and passes after.

---

## Phase 3. Finance role

**Goal:** `finance` / `camp_finance` runs fee operations and has its own dashboard.

**Scope**

1. Membership and account role (schemas, `CAMP_ACCOUNT_ROLES`, `CAMP_ID_HIERARCHY` per decision D3).
2. One group `FEE_OPS = (owner, admin, finance)` used by tuition service, online orders, reminders, cash desk (`tuition_collection.py:97, 189`, `tuition_reminders.py:55`, `tuition_service.py:37, 39`). Teacher cash removed if decision D2 says so.
3. Frontend Finance section roles and a finance layout (sub-tabs per D4).
4. Dashboard (section 6.3 of this plan).
5. Reports: fee statement (PDF per student), collection report (CSV), aging report (CSV).

**Tests:** finance can create plan, assignment, payment, adjustment (per D1), verify online order, run reminders; finance cannot change settings, plan, people, admissions; the full fee endpoint list is checked against `FEE_OPS` in one test.

**Size:** M. **Depends on:** phases 0, 1.

---

## Phase 4. Warden role

**Goal:** `warden` / `camp_warden` runs hostel operations, and passes are decided by the block's own warden.

**Scope**

1. Membership and account role.
2. Group `WARDEN_OPS = (owner, admin, warden)` for blocks, rooms, allocations, checkout, passes, visitors (`campus_hostel.py`).
3. Pass decisions use the block's `warden_member_id` (decision W3), with owner and admin override; teacher fallback per W4.
4. Warden field accepts only warden role for new blocks (W1).
5. Fee amounts: warden cannot set them (W2).
6. Dashboard and reports: occupancy report (CSV, already exists), pass log (CSV), visitor log (CSV).

**Tests:** warden creates block, rooms, allocates, checks out, decides passes in own block; warden cannot decide pass in another block (unless override); warden cannot change fee amount; visitor log works.

**Size:** M. **Depends on:** phase 1.

---

## Phase 5. Transport role

**Goal:** `transport` / `camp_transport` runs routes, assignments and boarding.

**Scope**

1. Membership and account role.
2. Groups `TRANSPORT_OPS = (owner, admin, transport)` and `TRANSPORT_STAFF = (owner, admin, teacher, transport)` (`campus_transport.py`).
3. Fee step per T3: an internal service call that creates and assigns only the transport fee plan, with a check that the actor has transport or fee rights.
4. Dashboard and reports: roster (CSV), boarding log, route occupancy.

**Tests:** transport creates route, assigns student (fee created through internal call), ends assignment, records boarding; transport cannot touch other fee plans; transport cannot decide passes or change settings.

**Size:** M. **Depends on:** phases 1, 3 (fee service).

---

## Phase 6. Role dashboards and metrics

**Goal:** every role has a dedicated dashboard with widgets that come from one metrics layer.

### 6.1 Metrics layer

A backend module `services/campus_metrics.py` with one function per KPI. Each function takes the institution and the actor, applies the role's scope, and returns a number plus its breakdown. Endpoint: `GET /institutions/{id}/dashboard` returns only the widgets the actor may see.

### 6.2 KPI definitions

| KPI | Definition | Formula | Source (existing unless marked) | Roles |
|---|---|---|---|---|
| Fee collection rate | Share of billed fees collected | collected ÷ billed, for the period | `fees/summary` | Owner, Admin, Finance |
| Outstanding fees | Billed minus collected | billed − collected | `fees/summary` | Owner, Admin, Finance |
| Overdue by age | Outstanding by days overdue | buckets 0–30, 31–60, 61–90, 90+ | `fees/aging` | Owner, Admin, Finance |
| Online vs cash share | Payment method mix | online ÷ total collected | `fees/cash`, online orders | Finance |
| Reminders sent / failed | Reminder outcomes | count by status | `fees/reminders` | Finance |
| Discount and waiver total | Money given up | sum of adjustments | adjustments (new endpoint or from `fees/summary`) | Finance, Owner |
| Hostel occupancy | Beds in use | occupied ÷ total beds | `hostel/occupancy` | Warden, Admin |
| Pending passes | Passes awaiting decision | count where status = requested | `hostel/passes` | Warden |
| Pass turnaround | Time from request to decision | median hours, decided passes | `hostel/passes` (new field or computed) | Warden, Owner |
| Night-out / visitors today | Visitors logged today | count with today's date | `hostel/visitors` | Warden |
| Route utilisation | Seats used on each route | assigned students ÷ capacity | `transport/routes` (capacity field if present, else new) | Transport, Admin |
| Boarding recorded | Share of assignments with boarding today | recorded ÷ assigned | `transport/routes/{id}/roster` | Transport, Teacher |
| Attendance rate | Present ÷ marked | present ÷ (present + absent + late) | `attendance` | Teacher, Owner, Admin |
| Marks completion | Assessments with all marks entered | complete ÷ total | `assessments`, `scores` | Teacher, Owner |
| Pending leave | Leave requests awaiting approval | count status = pending | `staff/leave` | Owner, Admin |
| Admissions conversion | Applications to enrolled | enrolled ÷ applications | `admissions/summary` | Owner, Admin |
| Plan usage | Members used vs plan limit | members ÷ limit | `billing`, `control-plane` | Owner, Superadmin |

Metrics marked "new" need a new field or computed value. None needs a new table.

### 6.3 Dashboards by role

> **Status 2026-12-05 (phase 6 build):** every row except Camp superadmin is built. Finance, Warden and Transport came first (`services/campus_metrics.py`, `GET /dashboard`); Owner, Admin, Teacher, Student and Parent followed. The page is `RoleDashboard.tsx`, shown at the top of each role's Overview. Built beyond the table: a period selector (7, 30, 90 or 365 days), a Campus / Finance / Hostel / Transport switcher for owner and admin, a child switcher for guardians, gauges (progress bars), a collection trend line and an admissions pipeline. Differences from the plan, all deliberate:
> - **Attendance rate counts late as present** (present or late, over present, late and absent; excused left out), because the report cards already count it that way and the dashboard must match them. The plan's formula counted late against the rate.
> - **"My batches" for a teacher** are the batches they have marked attendance or set an assessment for. Campus has no teacher-to-batch link (the API lets only students join a batch), and the plan said no new tables. A new teacher's dashboard fills in as they work. Assigning teachers to batches is a separate decision.
> - **No "today's timetable"** for teachers: Campus has no timetable data.
> - **Camp superadmin** keeps the existing platform views; no new dashboard.
> - **Owner and admin "alerts"** are the Today page, not a widget; **"active today"** is members whose last sign-in was today.
> - Charts are plain SVG and bars (no donut, stacked or gauge dial); payment mix and aging are bars.

| Role | Widgets (in order) | Chart types | Data |
|---|---|---|---|
| Owner | Campus health (members, active today), fee collection rate, outstanding, admissions funnel, pending leave, attendance rate, plan usage, alerts | KPI tiles, line (collection trend), funnel, bar (aging), gauge (plan usage) | Metrics layer |
| Admin | Same as Owner minus plan and billing | Same | Metrics layer |
| Teacher | My batches, today's timetable, attendance rate for my batches, marks completion, my leave balance, students needing follow-up | Tiles, bar (attendance per batch), checklist | Metrics layer, scoped to own batches |
| Student | My fees (due, paid), next fee date, attendance, exams and results, my bus and room, pass status | Tiles, progress bar (fees paid), timeline (exams) | Own data only |
| Parent | Each linked child: attendance, fees due, exams, transport, pass status; notices | Child switcher, tiles, timeline | Linked children only |
| Finance | Collection rate, outstanding, aging, online vs cash, reminders outcomes, discounts given, today's receipts | Line, stacked bar (aging), donut (payment mix), table (top overdue) | Metrics layer |
| Warden | Occupancy, pending passes, pass turnaround, visitors today, residents by block | Bar (occupancy per block), tiles, table (pending passes) | Metrics layer |
| Transport | Routes, seats used per route, boarding recorded today, students not boarded, route list | Bar (utilisation per route), tiles, table | Metrics layer |
| Camp superadmin | Campuses, plan requests queue, billing recovery, usage | Tiles, table | Existing platform views |

### 6.4 Components

- Dashboard shell (grid, role switcher for owner/admin, date range).
- Widget components: KPI tile, trend line, bar, donut, funnel, gauge, table with drill-down, checklist.
- Each widget shows "no data yet" and "not available for your role" states.
- Colour and layout per the project's dataviz palette.

**Tests:** metrics functions unit-tested with known data; endpoint returns only permitted widgets per role; student and parent get only own data (negative tests).

**Size:** L. **Depends on:** phases 3, 4, 5 (dashboards for those roles).

---

## Phase 7. Page design and hidden pages

**Goal:** each role sees its own pages, nothing else, and hidden pages behave the same way everywhere.

**Scope**

1. Page map: one table generated from `campus-roles.ts` (page, role, sidebar yes/no, URL behaviour).
2. Hidden page behaviour: keep the "This section isn't available" panel, but send no data requests (roles doc §8.5).
3. Deep links: invalid id shows an error page, not the list; `/institutions/:id` with no tail goes to the role's dashboard.
4. Unlinked pages: delete `pages/quiz.tsx`, `pages/instructor/create-course.tsx`, `pages/server-down.tsx` unless a route is added (decision).
5. LMS pages reachable by Campus accounts (roles doc §5.4): guard each one or redirect `camp_*` to `/institutions`.
6. Workflows: each role's main workflow (roles doc §6.3) checked end to end in the browser.

**Tests:** Playwright or e2e check for each role: every sidebar item opens; every hidden URL shows the panel and makes no data request; LMS pages refuse Campus accounts.

**Size:** M. **Depends on:** phases 1, 2.

**Status (2026-12-05):** items 1, 2, 3 and 5 done and tested. Item 1: `docs/CAMPUS_OS_PAGE_MAP.md`, generated from `sectionsForRole` and compared by `campus-page-map.test.ts`. Item 2: the section hero and invitations query no longer fire on hidden pages (`institutions-hidden.test.tsx`, 17 tests). Item 3: bad id error page (group B) and no-tail redirect (tested for all 8 roles). Item 5: static guard test `lms-routes-refuse-campus.test.ts`. Item 4 decided: keep all three unlinked pages (`quiz.tsx`, `create-course.tsx`, `server-down.tsx`); they are LMS pages and generated manifests reference them. **Open:** item 6 (browser walkthrough: Playwright is not installed in the backend container, so the tests are vitest component tests, not browser runs).

---

## Phase 8. Reporting

**Goal:** every role can export the reports it needs, with the same numbers the dashboard shows.

| Report | Format | Role | Source |
|---|---|---|---|
| Fee statement per student | PDF | Finance, Owner, Admin; student and parent for own child | `fees/invoices`, ledger |
| Collection report (period) | CSV | Finance | `fees/summary` |
| Aging report | CSV | Finance | `fees/aging` |
| Discount and waiver report | CSV | Finance, Owner | adjustments |
| Hostel occupancy | CSV | Warden (exists) | `hostel/occupancy.csv` |
| Pass log | CSV | Warden | `hostel/passes` |
| Visitor log | CSV | Warden | `hostel/visitors` |
| Transport roster | CSV | Transport, Teacher (exists) | `transport/routes/{id}/roster.csv` |
| Boarding log | CSV | Transport | boarding records |
| Attendance report | CSV | Teacher, Owner, Admin | attendance |
| Progress report | CSV (exists) and PDF | Teacher, Owner, Admin | progress export |
| Leave report | CSV | Owner, Admin (exists as `staff/leave/report`) | `staff/leave/report` |

Rules: each report uses the same metrics function as the dashboard (phase 6), so the numbers match; every export is audited (`institution_audit`); every report is role-filtered on the server.

**Size:** M. **Depends on:** phases 3–6.

**Status (2026-12-05):** done and tested (`tests/test_campus_reports.py`, 4 tests; suites for fees, hostel, transport, staff, dashboards pass). Added `fees/discounts.csv` (FEE_OPS) and `attendance.csv` (owner, admin, teacher; a teacher gets only their own batches; its total row equals the dashboard attendance figure). Every export now writes an `institution_audit` line `export.<report>` with its filters, after the file is built, so a refused request logs nothing: collection, aging, discounts, cash desk, fee statement, attendance, progress, hostel occupancy, passes, visitors, transport roster, boarding, occupancy, leave. The older CSVs (cash desk, transport roster, hostel occupancy, leave report) now defuse formulas and carry the UTF-8 BOM like the newer ones. Buttons: discounts in Finance, attendance next to Export all batches. **Not done:** a class-level progress PDF (the per-student report card PDF exists); per-student PDFs (marksheet, report card, receipt, invoice) are not audited, because students and parents download their own and each view would add a row (decision).

---

## Phase 9. Verification and release

1. Run all backend suites in the container: `test_campus_role_permissions.py`, `test_institutions.py`, and the new role test files.
2. Frontend tests for the role map, sidebar and dashboards.
3. Browser check on dev for each role (one test account per role), following the workflows in roles doc §6.3.
4. Live-database check before release: `SELECT role, COUNT(*) FROM institution_members GROUP BY role;`
5. Update `SILEOS_KNOWLEDGE_BASE.md` and the roles doc §2 and §4.
6. Commit and push only when the user asks.

**Size:** M.

**Status (2026-12-09):** items 1, 2, 4 and 5 done; see [CAMPUS_OS_RELEASE_REPORT.md](CAMPUS_OS_RELEASE_REPORT.md): 320 backend tests pass, frontend passes, no schema change, live roles counted. **Open:** item 3 (real browser walk; needs one account per role, and dev has no finance, warden or transport member yet).

---

## Summary

| Phase | Goal | Size | Depends on |
|---|---|---|---|
| 0 | Decisions | — | — |
| 1 | Access foundation, role management | M | 0 |
| 2 | Security fixes | M | 1 |
| 3 | Finance role | M | 0, 1 |
| 4 | Warden role | M | 1 |
| 5 | Transport role | M | 1, 3 |
| 6 | Role dashboards and metrics | L | 3, 4, 5 |
| 7 | Page design, hidden pages, workflows | M | 1, 2 |
| 8 | Reporting | M | 3–6 |
| 9 | Verification and release | M | all |

Phases 3, 4 and 5 can run in parallel after phase 1, since they touch different files, but only one should be merged at a time.

---

## Open items and uncertainties

1. Decisions in phase 0 are not answered yet, so all recommendations are defaults.
2. Metrics marked "new" (adjustments total, pass turnaround, route capacity) need a check of the models before estimates are final.
3. The live database has not been inspected. Data volumes and existing rows are unknown.
4. The frontend role lists are partly Reported; phase 1 will confirm each one by reading the file.
