# Campus OS: dashboard audit, filter/export plan and dashboard templates

Status: 2026-12-12. Scope: `sileos.sashainfinity.com` only.
Method: read the code in `frontend/src/pages/institutions.tsx`, `frontend/src/components/institutions/*`, `components/campus/PlatformRollup.tsx`, `components/analytics/DashboardAnalytics.tsx`, `backend/app/services/campus_metrics.py`, `campus_action_center.py` and the CSV/PDF routers. **No live page was opened** (no browser was connected), so everything below is what the code renders, not a screenshot review. Items marked *(verify live)* need a look with a real login.

This is a plan. Nothing here is built yet.

---

## 1. How the dashboards are put together today

| Layer | Component | Data source | Who sees it |
|---|---|---|---|
| Platform strip | `PlatformRollup` (5 KPIs: campuses, members, students, staff, pending invites) | `/institutions/platform/rollup` | Superadmin |
| Executive analytics | `DashboardAnalytics` (2 trends, 1 bar, 1 funnel, tables) | `/institutions/{id}/dashboard` | Owner, admin |
| Role dashboard | `RoleDashboard` (tiles, trends, funnels, bars, tables; period select; preview tabs) | `/institutions/{id}/dashboard` (`campus_metrics.py`) | Every role; owner/admin can preview Finance, Hostel, Transport |
| Overview stat cards | `campus-stats` block in `institutions.tsx` (active students, courses, batches, completion) | already-loaded institution data | Non-service roles |
| Service landing | `CampusServiceOverview` (two link cards) | none | Finance, warden, transport, manager |
| Today | `CampusActionCenter` (4 metrics, actions, schedule, notices) | `campus_action_center.py` | Everyone |
| Section pages | Admissions, Finance, Academics, Exams, Staff, Transport, Hostel, Daily campus, Resources, Progress, Plan, Settings, Trust | per section | per role (`sections` in `institutions.tsx`) |

Dashboard variants in `campus_metrics.py`: manager (owner/admin), teacher, learner, guardian, finance, warden, transport.

---

## 2. Duplicate elements

Severity: **High** = same number or same data shown twice to the same person on one screen or one click apart. **Med** = overlapping but not identical. **Low** = wording or layout repetition.

### 2.1 Overview (owner / admin)

| # | Duplicate | Evidence | Sev |
|---|---|---|---|
| O1 | **The same dashboard is fetched and drawn twice.** `DashboardAnalytics` ("Executive analytics") and `RoleDashboard` both call `/institutions/{id}/dashboard` for the same institution. The first shows two trends, one bar and one funnel; the second shows all of them again, plus the tiles. | `institutions.tsx` ~l.611-621; `DashboardAnalytics.tsx` l.19 and `.slice(0,2/1/1)` | High |
| O2 | "Fees collected, last N days" trend and "Attendance by batch" bar appear in both blocks above. | `campus_metrics.py` l.261-276 | High |
| O3 | **"My batches" and "Academic batches" show the same number** for non-staff roles (both `data.batches.length`). | `institutions.tsx` ~l.625-642 | High |
| O4 | "Active students" (stat card) repeats "Active members: N students · M teachers" (dashboard tile). | stat card vs `_manager` tile `members` | Med |
| O5 | "Course completion %" stat card and the "Progress" page both compute completed/total assignments. | `institutions.tsx` `percent`/`completed` | Med |
| O6 | A full `CampusBrandedHero` on Overview, then a compact copy of the same banner on People, Batches, Courses, Progress and Plan. | `institutions.tsx` l.604-614 | Low |
| O7 | The Overview has no export, so the five blocks above cannot even be taken out as one report. | n/a | Med |

### 2.2 Today (all roles)

| # | Duplicate | Evidence | Sev |
|---|---|---|---|
| T1 | The "Open actions: N" metric counts the list directly underneath it. | `campus_action_center.py` l.151, 172, 192, 513, 537 | High |
| T2 | Manager Today shows "Active students" and "Attendance today", which are also tiles on the Overview dashboard (`members`, `attendance`). | l.510-512 vs `_manager` | High |
| T3 | Warden: "Passes waiting" metric, the Today action card for each pass, the dashboard tile "Passes waiting" and the Out-passes list are four views of one queue. | l.171; `_warden` `pending_passes`; `CampusHostel` l.434 | High |
| T4 | Transport: "Routes without boarding" (Today) = "Not boarded today" and "Boarding recorded today" (dashboard) = the Routes table state column. | l.191; `_transport` | High |
| T5 | Finance: "Cash to verify" in Today, in the dashboard tile and in the Cash Desk. "Open actions: Fee follow-ups" = "Largest overdue balances" table. | l.150; `_finance` l.475, 505 | High |
| T6 | Heading collision: Today says "What needs your attention", Daily campus says "Needs attention". | `CampusActionCenter` l.218; `CampusPilot` l.420 | Low |

### 2.3 Per-role dashboard vs its own section page

| Role | Dashboard shows | Section page shows the same | Sev |
|---|---|---|---|
| Finance | Outstanding, Overdue, Received today, Cash to verify, Discounts and waivers; "Outstanding by age" bar; collection trend; "Largest overdue balances" table | Finance page: Assessed/Collected/**Outstanding**/**Overdue** tiles; "**Outstanding by age**" panel; "Accounts needing attention" list; cash desk | High |
| Warden | Occupancy, Passes waiting, Pass turnaround, Visitors today, Residents; "Beds in use by block"; pending-passes table | Hostel page: "Occupancy" panel, per-block panels, "Out-passes", "Visitor register" | High |
| Transport / manager | Active routes, Seats used, Boarding recorded, Not boarded; "Seats used by route"; Routes table | Transport page: "Routes" list (name, vehicle, seats, boarding today), per-route panel | High |
| Teacher | Attendance in my batches, Marks complete, Need follow-up; "Attendance by batch"; follow-up table | Academics: "Daily attendance", "Batch gradebook"; Exams results | Med |
| Student / guardian | Fees due, Fees paid, Attendance, Exams ahead, My bus, My room; upcoming exams table | Finance (balance, paid, next installment), Exams, Transport "my route", Hostel "my room" | Med |

The dashboard is supposed to be the *summary and the entry point*. Right now it is a second copy of the first screen of each section.

### 2.4 Navigation duplicates

| # | Duplicate | Sev |
|---|---|---|
| N1 | Service roles reach each page three ways: the nav tab, the `CampusServiceOverview` link card, and the dashboard table's "Open" link. | Med |
| N2 | `CampusServiceOverview` defines `transport` and `manager` identically (copy-paste entry). | Low |
| N3 | Every "Today" card on the service overview duplicates the Today nav tab directly above it. | Low |

### 2.5 Within sections

| # | Duplicate | Sev |
|---|---|---|
| S1 | Finance has *two* receivable views: aging panel and "Accounts needing attention" (same overdue accounts, different layout). | Med |
| S2 | Hostel and Transport each repeat a fee/occupancy summary at the top of the section and on the dashboard. | Med |
| S3 | Exams: "Results batch" selector and the exam list both select a batch; the batch state is held in two places. | Low |
| S4 | Staff leave has a status select in two tabs (approvals, substitutions) with the same labels but separate state. | Low |
| S5 | Each section re-implements its own metric tile (`CampusFinance`, `CampusAdmissions`, `CampusActionCenter` all build `campus-os-metric` by hand) instead of one shared `Tile`. `RoleDashboard` has a fourth copy. | Med |

### 2.6 What to do about it (summary)

1. Remove `DashboardAnalytics` from the owner/admin Overview, or give it a different job (the cross-campus "Executive" view with trend comparison); never fetch the same endpoint twice.
2. Delete the stat cards on the Overview; their numbers move into the one dashboard (as tiles with a link).
3. Drop the "Open actions" metric from Today; the list is the metric. Keep one metric per fact across Today and the dashboard.
4. Make the section's first screen *not* repeat the dashboard: dashboards link into the section with the filter pre-applied (see 4.3).
5. Extract one shared `MetricTile` and `Panel` (used by RoleDashboard, Finance, Admissions, Today).
6. Service landing page: delete `CampusServiceOverview`; the dashboard already is the landing page.

---

## 3. Filters and exports today

### 3.1 Filter inventory

| Where | Filter present |
|---|---|
| Dashboard | Period select (7 / 30 / 90 / 365 days); role preview tabs (owner/admin); child select (guardian) |
| Finance | one "as of" date |
| Cash desk | one day |
| Fee reminders | status select |
| Admissions | stage pills, search box, intake select |
| Staff | leave status, substitution status |
| Hostel | pass status; tabs |
| Exams | results batch |
| Transport | none (student and stop selects are forms, not filters) |
| Today | none |
| Daily campus (calendar) | none |
| Progress | batch select |
| Academics | batch and date for attendance |

Gaps: no date *range*, no multi-select, no search outside Admissions, no active-filter chips, no "clear all", no saved views, filters are lost on reload and cannot be shared by link, filters do not carry from the dashboard into the section, no empty-state that says "a filter hid N rows".

### 3.2 Export inventory

| Export | Backend | UI button |
|---|---|---|
| Attendance CSV | `/attendance.csv` | Yes, Progress page only, fixed to 30 days |
| Fee aging, discounts, collection CSV | finance | Yes, Finance page |
| Fee statement PDF | finance | Yes, per account |
| Hostel pass log, visitor log | `passes.csv`, `visitors.csv` | Yes |
| Hostel occupancy CSV | `occupancy.csv` | Yes ("Download occupancy", Occupancy panel). An earlier draft of this table said it had no button; that was wrong |
| Transport occupancy, boarding log | yes | Yes |
| Transport route roster CSV | `routes/{id}/roster.csv` | Yes ("Download roster", per route). An earlier draft said no button; it was a plain button, not a `ReportButton` |
| Leave report | `/staff/leave/report` | shown as a table, no download |
| Institution report | `/report.csv` | not found in the Campus UI *(verify live)* |
| Marksheet PDF, report-card PDF | per student | Yes, per student |
| OneRoster export | control plane | Settings/Trust |
| Admissions applications | none | none |
| Staff substitutions | none | none |
| Fee receipts list | none | none |
| Cash-desk day sheet | `fees/cash/csv` | Yes ("Export CSV" on the cash desk, per day) |
| Dashboard itself | none | none |

Existing `ReportButton` is good: it checks permission on the server and shows a message on refusal. It is a plain "download one file now" button; it cannot take filters and cannot choose a format.

---

## 4. Filter and export design (the recommendation)

### 4.1 One shared filter bar

Build a single `CampusFilterBar` component and use it on every dashboard and section. Controls are declared per page, not hand-built.

Layout (desktop): one row, left to right: **Period** · **Scope** (batch / block / route / class, depending on role) · **Status** · **Search** · **More filters** · **Clear** · spacer · **Export**.
Layout (phone): Period + Export visible; the rest inside a "Filters (n)" sheet.

| Control | Spec |
|---|---|
| Period | Presets: Today, Yesterday, 7 days, 30 days, This month, Last month, This term, This academic year, Custom range. Replaces 7/30/90/365. Custom = two dates. Show the resolved dates under the control ("12 Nov – 12 Dec"). |
| Compare | Toggle "vs previous period"; tiles show a delta (▲ 3.2 pts). |
| Scope | Searchable multi-select with "Select all". Role-limited: a teacher only sees their batches, a warden only their blocks (the server already enforces this; the UI list must come from the same rule). |
| Status | Chip group with counts, e.g. `Pending 12 · Approved 40 · Rejected 3`. |
| Search | Debounced 300 ms, searches the visible table columns; placeholder names the columns. |
| Active filters | Removable chips under the bar; "Clear all" link. A line "Showing 14 of 212" at the table top. |
| Saved views | "Save this view" (name, personal or shared with role). Defaults per role (Section 5). |
| URL state | Every filter lives in the query string (`?period=30d&batch=4,7&status=pending`) so reload, back-button and shared links work. |
| Persistence | Last-used filters per section per user (localStorage), overridden by the URL. |
| Dashboard → section | A tile click opens the section with the matching filter (Outstanding tile → Finance, status=overdue). |
| Empty result | "No passes match these filters. 3 are hidden by Status: Rejected. [Clear filters]". |
| Accessibility | Real `<label>`s, chips are buttons with `aria-pressed`, result count in an `aria-live="polite"` region. |

### 4.2 One shared export menu

Replace the scattered `ReportButton`s with one `CampusExportMenu` (dropdown) that **exports what the filters show**.

| Option | Spec |
|---|---|
| Formats | CSV (default), XLSX, PDF (print-ready, with campus header, period and generated-by/at). |
| Scope | "Current view" (filters applied) or "Everything in this section". |
| Columns | Per export, default columns plus an "Include more columns" checklist; remembered per user. |
| Large exports | Over ~5,000 rows: run in the background, show a toast, deliver from an "Exports" list (24 h link) and by email. |
| Scheduled | "Email this every Monday 8 am" for managers and finance (uses the existing email service). |
| Safety | Server decides who may export (as today). Every CSV route already writes an audit line through `campus_csv.record_export` (who, report, filters). What is still missing is the row count in that line, and the same call on any new XLSX/PDF route. CSV cells starting with `= + - @` are prefixed with `'` (formula-injection guard). |
| Naming | `{campus-slug}-{report}-{from}_{to}.csv` |
| File content | First rows (CSV): campus, report, period, filters, generated at; then a blank row, then the data. |
| Print | "Print dashboard" uses a print stylesheet (tiles + charts, no nav). |
| Feedback | Button shows progress; failure shows the server's reason (already done by `ReportButton`). |

Server change: every `*.csv` route accepts the same query contract (`from`, `to`, `batch_ids`, `status`, `q`, `format=csv|xlsx|pdf`) so the filter bar and the export menu share one parameter set. XLSX and PDF writers go in one `campus_export.py` helper.

### 4.3 Quick wins (low effort, no new design)

1. ~~Add the Hostel occupancy and Transport roster buttons~~ (both already existed; they were unified onto `ReportButton` in Phase 2).
2. Make the Attendance CSV period follow the page filter instead of fixed 30 days.
3. Add a download to the staff leave report table and the Admissions applications table.
4. Add a day-sheet export to the cash desk.
5. Make the dashboard period select a range and put it in the URL.

---

## 5. Dashboard templates

Each template lists: purpose, the question it answers, a layout (top row = the first thing seen), tiles with formula and drill-down, charts, tables, filters, exports, alerts, and what moves *out* of the page to remove duplicates. Tile formulas reuse what `campus_metrics.py` already computes unless marked **new**.

Common rules for all templates:

- Row 1: filter bar. Row 2: **alerts strip** (only items that need action, max 3, each with a button). Row 3: 4-6 tiles. Then charts, then tables.
- A tile = label, value, delta vs previous period, one-line detail, link. Tone colours follow the existing `neutral / success / warning / danger`.
- A tile that opens a section carries the filter with it.
- One fact appears once on the dashboard page. Lists belong on the section page; the dashboard shows the top 5 and "View all".
- Every chart has a data table equivalent (screen readers) and a CSV in the export menu.
- Loading skeleton, empty ("Nothing to show for this filter"), and error with retry, as `RoleDashboard` already does.

### 5.1 Superadmin: Platform dashboard

Purpose: is the platform healthy across all campuses, and where is attention needed.
Filters: Period · Plan · Region/Country · Campus (multi) · Status (active, trial, suspended).

| Block | Content |
|---|---|
| Tiles (new except first row) | Campuses (existing), Members (existing), Active last 7 days **new**, Students/Staff split (existing), Pending invites (existing), Over plan limit **new**, Billing past due **new** |
| Alerts | Campuses at >90% plan limit; failed payments; integrations erroring; campuses with zero sign-ins in 14 days |
| Charts | New campuses per month (line); members by role (stacked bar); plan mix (bar) |
| Table | Campus league: name, plan, members, active %, fee collection %, last sign-in, health badge. Click → that campus dashboard |
| Exports | Campus list CSV/XLSX, usage report PDF, plan-limit report |
| Remove | Nothing to remove (this is the only cross-campus view) |

### 5.2 Owner / Admin: Campus dashboard

Purpose: how is my campus doing today, and what needs a decision.
Filters: Period · Batch/Class (multi) · Programme · Compare toggle.

| Block | Content |
|---|---|
| Tiles | Active members (students · teachers), Attendance %, Fee collection %, Outstanding fees, Marks complete %, Leave waiting, Admissions converted %, Plan usage (all exist); **new**: Overdue > 30 days, Staff absent today, Open complaints/requests |
| Alerts | Attendance below 75% in N batches; leave requests older than 3 days; cash unverified; assessments past date with marks missing |
| Charts | Fees collected (trend, with compare), Attendance by batch (lowest first), Admissions funnel, Outstanding by age |
| Tables | Batches needing attention (attendance, marks, dues) top 5; Pending approvals (leave, passes, plan requests) top 5 |
| Role preview | Keep tabs Campus / Finance / Hostel / Transport |
| Exports | Executive summary PDF (all tiles and charts for the period), Attendance CSV, Fee collection CSV, Admissions CSV; scheduled weekly summary |
| Remove | `DashboardAnalytics` block, the four stat cards, the repeated banners on inner pages (O1-O6) |

### 5.3 Teacher: My classes

Purpose: what do I teach today, and who needs help.
Filters: Period · My batch (multi) · Subject.

| Block | Content |
|---|---|
| Tiles | My batches, Attendance in my batches, Marks complete, Need follow-up (<75%), My leave left; **new**: Classes today, Assignments to grade |
| Alerts | Attendance not marked for today's classes; marks due this week; substitution assigned to me |
| Charts | Attendance by batch; Marks distribution of the last assessment **new**; Attendance trend per batch |
| Tables | Today's timetable (time, class, room); Students needing follow-up (name, batch, attendance, days marked, last contact **new**) |
| Exports | Class attendance sheet CSV/PDF (printable register), Marks sheet CSV, Follow-up list CSV |
| Remove | Teacher Today metrics "Attendance recorded" and "Teaching actions" (shown once) |

### 5.4 Student: My campus

Purpose: my day, my dues, my progress.
Filters: Period only (keep it simple).

| Block | Content |
|---|---|
| Tiles | Attendance, Fees due (with next due date), Exams ahead, Marks average **new**, My bus, My room |
| Alerts | Fee due in 7 days; attendance below 75%; exam tomorrow |
| Tables | Today's timetable; Upcoming exams; Recent results **new**; Announcements top 3 |
| Exports | My attendance PDF, My fee statement PDF (exists), My report card PDF (exists) |
| Remove | Duplicate bus/room tiles when not applicable (show only if assigned) |

### 5.5 Guardian (Camp-Parent): Family dashboard

Purpose: how is my child doing; what do I owe or sign.
Filters: Child select (as today) · Period.

Same as the student template plus: a fee-payment button on the Fees tile, "Requests waiting for my consent" (guardian requests), and last 5 notices. Exports: child's report card PDF, fee statements. Must never show another child's data (server rule already exists).

### 5.6 Finance: Fee desk dashboard

Purpose: how much is owed, how much came in, what is unreconciled.
Filters: Period · Plan · Class/Batch · Payment method · Status (due, overdue, paid, waived) · Academic year.

| Block | Content |
|---|---|
| Tiles | Collected (period) **new split**, Outstanding, Overdue (with count), Received today, Cash to verify, Discounts and waivers, Reminders sent; **new**: Collection efficiency % (collected ÷ due in period), Refunds |
| Alerts | Cash unverified from earlier days; installments due in 3 days with no reminder; failed online payments |
| Charts | Collection trend (with compare); Payments by method; Aging buckets (0-30, 31-60, 61-90, 90+); Collection by class **new** |
| Tables | Largest overdue balances (top 10) with Remind / Record payment; Today's receipts; Cash desk status |
| Exports | Aging CSV/XLSX (exists), Collection CSV (exists), Discounts CSV (exists), **new**: Day sheet (cash desk close), Defaulters list, Receipts register, Class-wise dues, Statement PDF bulk (zip) |
| Remove | The duplicate "Outstanding / Overdue / Outstanding by age" on the Finance page's first screen; keep the page for work (accounts, plans, cash desk) |

### 5.7 Warden: Hostel dashboard

Purpose: who is in, who is out, what needs approval.
Filters: Period · Block (multi) · Room type · Gender · Pass status.

| Block | Content |
|---|---|
| Tiles | Occupancy %, Residents, Passes waiting, Pass turnaround, Visitors today; **new**: Students out now, Overdue returns (past return time), Vacant beds |
| Alerts | Pass overdue for return (urgent); passes waiting > 2 h; visitor still inside after hours |
| Charts | Beds in use by block (with capacity); Passes per day (trend); Pass reasons mix **new** |
| Tables | Passes waiting (approve/reject inline); Out now (name, room, due back) **new**; Visitors today |
| Exports | Occupancy CSV (button missing today), Pass log (exists), Visitor log (exists), **new**: Room allocation sheet PDF, Out-now list PDF for the gate |
| Remove | Hostel page "Occupancy" panel (now the dashboard), Today's "Passes waiting" metric |

### 5.8 Transport Manager (`manager` and `transport`): Transport dashboard

Purpose: are the buses full, boarded and on time.
Filters: Period · Route (multi) · Vehicle · Shift (morning/evening).

| Block | Content |
|---|---|
| Tiles | Active routes, Seats used %, Boarding recorded today, Not boarded today; **new**: Routes over capacity, Vehicles without driver, Students without a route, Fee collected for transport |
| Alerts | Route with no boarding record by 9:00 (configurable); route over capacity; stop with no pickup time |
| Charts | Seats used by route; Boarding rate per day (trend) **new**; Students per stop |
| Tables | Routes (vehicle, driver, seats, boarding today, state), Unassigned students |
| Exports | Occupancy CSV (exists), Boarding log (exists, add range and all-routes option), Route roster CSV (button missing), **new**: Route sheet PDF for the driver (stops, times, student names), Transport fee dues |
| Remove | Transport page "Routes" list as first screen; Today "Routes without boarding" metric |

### 5.9 Section page template (applies to Admissions, Finance, Academics, Exams, Staff, Transport, Hostel, Daily campus)

```
[Section title]                                   [Primary action]
[ Filter bar ........................ ][ Export ▾ ]
[ Alerts (0-3) ]
[ 3-4 section KPIs, each clickable = sets a filter ]
[ Tabs: Work queue | All records | Reports | Setup ]
[ Table: sortable, sticky header, row actions, bulk actions, pagination (25/50/100) ]
```

Rules: KPIs here are *section-only* numbers (not on the dashboard); the work queue is the default tab; Setup (plans, leave types, routes) is the last tab; bulk actions (approve, remind, assign) appear when rows are ticked.

---

## 6. Rollout plan

| Phase | Work | Effort | Risk |
|---|---|---|---|
| 1. De-duplicate | Remove `DashboardAnalytics` from Overview; delete the stat cards; fix "Academic batches"; drop "Open actions" metric; delete `CampusServiceOverview`; extract shared `MetricTile`/`Panel` | 1-2 days | Low. Tests in `institutions-hidden` and page-map need updating |
| 2. Quick-win exports | Hostel occupancy and Transport roster buttons; attendance period follows filter; cash-desk day sheet | 1 day | Low |
| 3. Filter bar | `CampusFilterBar`, URL state, period presets and range, chips, clear all; adopt on dashboard first, then Finance, Hostel, Transport | 3-4 days | Medium |
| 4. Export contract | Shared query contract on CSV routes, `campus_export.py`, XLSX/PDF, export menu, audit log, formula guard | 4-5 days | Medium (permissions and audit) |
| 5. Templates | Build 5.1-5.9 role by role; new tiles need new queries in `campus_metrics.py` | 8-10 days | Medium |
| 6. Extras | Saved views, scheduled email, background exports, compare toggle | 4-5 days | Medium |

Keep both permission files (`config/permissions.ts` and `backend/app/services/campus_permissions.py`) in step when a role gets a new export; add a row for each new route to `test_rbac_seven_roles.py`.

## 7. Acceptance checks

1. Open each role's Overview: no number or chart appears twice on the page.
2. Every dashboard tile that links to a section lands on it with the filter applied, and the filter chip is visible.
3. Reload with a filtered URL: same view. Copy the link to another user of the same role: same view.
4. Export with a filter on: file rows equal "Showing N of M"; header rows state the period and filters.
5. A teacher cannot export another batch; a warden cannot export fees; manager exports only transport (server returns 403, UI shows the reason).
6. Export over 5,000 rows does not freeze the page.
7. Export writes an audit row.
8. Keyboard-only: tab through filter bar, remove a chip, open the export menu, download.
9. Phone width: filter sheet works, tables scroll inside their box, no horizontal page scroll.

## 8. Open questions for the owner

1. Should the Executive analytics block stay (as a campus-comparison view) or go entirely?
2. Is XLSX needed, or are CSV and PDF enough?
3. Which exports must be scheduled by email first (finance weekly dues is the likely one)?
4. Is "Students out now" and "overdue returns" wanted on the hostel dashboard (needs the return time to be enforced)?
5. Should a guardian be able to download the report card without a school approval step?

## 9. Phase 1 status (2026-12-12)

Done: O1-O3 (Executive analytics block and the four stat cards removed from the owner/admin Overview; `DashboardAnalytics.tsx` deleted), T1 (the "Open actions" and "Teaching actions" metrics removed from Today in `campus_action_center.py`), N1-N3 (`CampusServiceOverview` deleted; `isServiceRole` now lives in `utils/campus-roles.ts`, and service roles land straight on their dashboard), S5 (one `CampusOsMetric` and one `CampusOsPanel` in `CampusOsPrimitives.tsx`, used by the role dashboard, Today, Admissions and the Finance summary).

Side effect that is also a fix: Today tiles with the server tones "green", "amber" and "blue" had no matching colour and showed the default orange glow; the shared tile maps them to success, warning and neutral.

Decision taken without an answer to open question 1: Executive analytics was removed, not repurposed. A cross-campus comparison view can come back in Phase 5 if wanted.

Not done in Phase 1 (they stay open): O4, O5, O6, T2-T6, the per-role dashboard vs section overlap in 2.3, S1-S4.

## 10. Phase 2 status (2026-12-12)

The audit's Phase 2 list was wrong on three of four items (see the corrected tables in 3.2): the Hostel occupancy CSV, the Transport roster CSV and the cash-desk CSV all had buttons, and every CSV route already writes an audit line. What was really missing, and is now done:

- Attendance CSV on the Progress page: a period select (7 / 30 / 90 days, last year) and it now follows the batch chosen in the page's batch filter (the API already accepted `batch_id`). Before it was fixed at 30 days for all batches.
- Transport boarding log: a per-route period select (the API already accepted `start`/`end`). Before it was fixed at 30 days.
- Hostel occupancy and Transport roster downloads now use `ReportButton` (busy spinner, same error message) instead of hand-written buttons; labels are consistent ("Download ...").
- Cash desk tiles use the shared `CampusOsMetric`.
- New helper `utils/campus-range.ts` (periods and date ranges) for the shared filter bar in Phase 3.

Not done: a day filter on the visitor log (the API accepts `day`), and the row count in the audit line. Both are small and fit Phase 4.

## 11. Phase 3 status (2026-12-12)

Built: `CampusFilterBar` (`components/institutions/CampusFilterBar.tsx`) and `useUrlFilters` (`hooks/use-url-filters.ts`). Controls are declared by the page (a debounced search box and select lists), values live in the URL, a value equal to its default is left out of the URL, and every changed filter shows as a removable chip with "Clear all" and a "Showing N of M" line (read out politely to screen readers). Below 640 px the controls fold behind a "Filters (n)" button. Moving to another section drops that section's filters, because the nav links carry no query string.

Adopted on:

| Page | Filters (URL name) |
|---|---|
| Role dashboard (all roles) | Period `period` (7/30/90/365 days, as the server allows), student `child` for guardians, and the Campus/Finance/Hostel/Transport tabs `view`. A value the server would refuse falls back to 30 days. |
| Finance, accounts needing attention | Search `q` (student or plan), overdue age `age` (1-30, 31-60, 61-90, over 90 days) |
| Hostel, out-passes | Status `status` (server side), search `q` (resident or reason) |
| Transport, routes | Search `q` (route, vehicle, driver), seats `seats` (available / full) |

Not done in this cut, on purpose:

- **Custom date range and "This month"/"Last month" presets.** The dashboard API takes only a number of days (7 to 365), so these need a backend change. They belong with the Phase 4 query contract.
- **Remembering the last-used filters** per user, and **saved views** (Phase 6).
- **Tile-to-section links that carry a filter** (acceptance check 2). The dashboard tables link to the section without a filter, and the section filters above are ready to receive one.
- **The other sections** (Admissions already has its own stage/search/intake filters, Staff, Exams, Academics, Progress). They keep their own controls until moved onto the shared bar.

## 12. Phase 4 status (2026-12-12)

### What exists now

**`backend/app/services/campus_export.py`** is the one way a Campus report leaves the server. Each report service still builds its CSV with `campus_csv.build`; `campus_export.respond(...)` takes that body and:

- picks CSV, Excel (`xlsx`) or PDF from the `format` query value (CSV is the default and comes back byte for byte as before);
- refuses a file that is too big for the format with a 413 and the message "This report has N rows, too many for XLSX. Narrow the filters or choose CSV." (limits: 50,000 rows for Excel, 3,000 for PDF; CSV has none);
- writes the audit line once the file is built, now with the format and the row count: `<filters>; xlsx; 12 row(s)`. A refused download still logs nothing;
- sends `Cache-Control: private, no-store` and `nosniff`.

Excel: bold header, frozen first row, filters on, column widths, and an "About" sheet (campus, filters, rows, generated at, generated by). Money columns become numbers; phone, reference, number, id, code, pin, roll and admission columns stay text so leading zeros survive. Text that starts like a formula (`= + - @`) is stored as plain text; the guard apostrophe that `campus_csv.cell` adds for CSV is dropped there. PDF: landscape A4, title, the same "about" line, repeated header row, page numbers.

**Query contract.** These routes accept `format=csv|xlsx|pdf` next to their existing filters (a wrong value is a 422):

| Route | Filters it already took |
|---|---|
| `/attendance.csv` | `start`, `end`, `batch_id` |
| `/report.csv` (progress) | none |
| `/hostel/occupancy.csv` | none |
| `/hostel/passes.csv` | `status` |
| `/hostel/visitors.csv` | `day` |
| `/transport/occupancy.csv` | none |
| `/transport/routes/{id}/roster.csv` | none |
| `/transport/routes/{id}/boarding.csv` | `start`, `end` |
| `/fees/collection.csv`, `/fees/discounts.csv` | `start`, `end` |
| `/fees/aging.csv` | `as_of` |
| `/fees/cash/csv` | `day` |
| `/staff/leave/report` | `academic_year` (`format` already existed with `json` and `csv`; now also `xlsx` and `pdf`) |

The route names and the `start` / `end` parameter names were kept, not renamed, so nothing that already calls them breaks. The permission each route checks is unchanged and runs before the file is built.

**`CampusExportMenu`** (`components/institutions/CampusExportMenu.tsx`): one "Export" button with CSV, Excel and PDF. Used for the Hostel occupancy, pass and visitor logs, the Transport occupancy, roster and boarding log, the Finance aging, discounts and collection reports, the cash-desk day sheet, the attendance report and "Export all batches" (progress). A refusal, including the "too many rows" message, is shown as a message. `ReportButton` stays for single PDF documents (fee statements).

### Not done in this cut

- **Staff leave report:** the API takes Excel and PDF, but the Staff page still has its own CSV button.
- **Background export for large files, "email me this", scheduled reports:** Phase 6. Today a file over the limit is refused with advice instead.
- **Choosing columns:** reports have fixed columns.
- **Metadata rows at the top of the CSV:** left out on purpose so that CSV files keep their exact shape for anyone already importing them. Excel and PDF carry that information.
- **Dashboard export and print stylesheet**, and the **custom date range** on the dashboard (it needs a `start` / `end` on the dashboard API).
- **A real file-size check.** The row limit is a proxy for it.

## 13. Phase 5 status (2026-12-12)

Phase 5 was cut down after checking the section 5 templates against the code. Rule applied: a dashboard figure must come from the same service function the section page uses, an alert must say something the tiles and the Today list do not already say, and the dashboard must not show a number the viewer's role cannot open the page for.

### Built

**Alerts strip.** The dashboard response has an `alerts` list (`key`, `tone` amber or red, `text`, `href`), at most three, drawn above the tiles as links. None when there is nothing to do.

| Role | Alert | Opens |
|---|---|---|
| Owner, admin | Fees overdue more than 60 days (amount) | Finance, filtered to over 60 days |
| Owner, admin | Leave requests waiting more than 3 days | Staff |
| Owner, admin | Batches under 75% attendance (at least 3 marks) | Academics |
| Finance | Fees overdue more than 60 days | Finance, over 60 days |
| Finance | Fee reminders that failed to send in the period | Finance |
| Warden | Students not back after the time on their pass (red) | Out-passes, status approved |
| Transport, manager | Routes with no driver named | Transport |
| Student, guardian | Fee instalments falling due within 7 days | Finance |
| Student, guardian | An exam paper today or tomorrow (red) | Exams |

**Tile links.** A tile can carry `href` (a section and its filters); it then opens that page. Done for the owner/admin, finance, warden, transport and learner tiles that have a page. Filters used: Finance `age` (a new "Over 60 days" option), Transport `seats=full`, Hostel `tab` and `status` (the Hostel tab is now kept in the URL, so a link can open the Out-passes list).

**New tiles.** Warden: "Out now" (approved passes that have begun and are not marked back) and "Overdue returns" (red when above zero). Transport: "Full routes" and "Routes without a driver". Both pairs are the same data as the Out-passes list and the route list; tests compare them. All earlier tile keys are unchanged.

### Dropped from the section 5 templates, and why

| Item in section 5 | Why |
|---|---|
| Open complaints, Staff absent today, Refunds | No data source exists. |
| Transport manager: transport fee collected, transport fee dues | The `manager` role may not open Finance; the dashboard would show what the page refuses. A test now checks the manager dashboard has no fee figures or fee links. |
| Warden: Vacant beds | It repeats the Occupancy tile ("N of M beds"). |
| Transport: Over capacity | Assignment enforces capacity, so it cannot happen; replaced by Full routes. |
| Transport: Students without a route | Most students do not ride, so it would always be noise. |
| Finance: Collection efficiency | Needs a "due in this period" query that does not exist, and two collection figures that disagree is the duplication Phase 1 removed. |
| Owner/admin: Overdue over 30 days tile | Duplicates the aging bar. The over-60 alert covers the case that needs action. |
| Teacher: Classes today, Assignments to grade; student: Marks average | Need data the dashboard code does not read yet. Not started. |
| Teacher alerts | The "Need follow-up" tile and table already say it. |
| Alerts for cash to verify, hostel passes waiting, boarding not recorded | The Today list already raises these (`system-cash-verification`, `system-hostel-passes`, `system-transport`). |

### Not done in this cut

- **Superadmin platform dashboard** (a separate endpoint and page): active members in 7 days, campuses over their plan limit, past-due billing.
- **Compare with the previous period**, marks distribution and trend per batch.
- **The section-page template (5.9):** section KPIs, a work-queue tab first, bulk actions. Each section still has its own layout.
- **Role dashboards and PDF/Excel summaries of the dashboard itself.**
- **Warden now shows seven tiles** (the five that existed plus two), one more than the six suggested; `residents` stayed because a test depends on it.

## 14. Phase 6 status (2026-12-12)

### Built

**Compare with the previous period** (owner/admin and finance dashboards, the two with a trend).
- A "Compare" control (No comparison or Previous period) appears only when the dashboard has a trend. It is a URL filter (`compare=previous`), so it survives reload and can be saved in a view.
- The fees-collected chart draws the previous period as a dashed line behind the current one, on the same scale, aligned point for point, with "Previous period: N (+x%)" under the total. The owner/admin Attendance tile shows "+N points vs the previous 30 days" (green up, red down, grey flat). Nothing is shown when either period has no marks.
- Backend: `GET /institutions/{id}/dashboard?compare=true`. Without it the response is unchanged. A test checks every tile value is identical with and without compare.

**Saved views** (Overview, Finance accounts, Hostel out-passes, Transport routes).
- A view is a name plus the page's own filters (`status=approved&q=raj`). Opening it resets every filter on the page to its default, then applies the view, so it never mixes with what was on screen. The dashboard's preview tab and chosen child are never stored.
- Personal by default. Owners and admins can share a view with the whole campus; everyone then sees it, only its author or an owner/admin can delete it. Saving under an existing name replaces that view. Limit 20 per person per page.
- Stored as plain `key=value` pairs only (lower-case keys, 12 at most, values 80 characters): a view cannot hold a path, host or script, and the page is chosen from a fixed list.
- New table `campus_saved_views` (migration `0055`; created at startup in dev). Routes `GET/POST/DELETE /institutions/{id}/saved-views`.

### Not built, and why

| Item | Reason it was held back |
|---|---|
| Scheduled email of a report | Sends campus data outside the app on a timer. Needs decisions first: who may be a recipient (members only, or any address), whether an attachment is allowed, and what happens when the person who set it up loses their role. `EmailService` has no attachment support and the campus mail queue is built for invitations only. |
| Background exports | Today's limits (50,000 rows Excel, 3,000 PDF) are refused with a clear message and no export in testing took more than a few seconds, so a job queue would add storage, expiry and download links for no current case. Worth building when a campus reaches those limits. |
| Saved views for Staff leave, People, Academics | Those pages do not use the shared filter bar yet. |
| Default view per person, "remember my last filters" | Not asked for; a saved view covers it with one click. |

### 14.1 Scheduled report email (built after the first cut, 2026-12-12)

Decision from the owner: reports go to **campus members only**.

- **Where:** Finance page, "Scheduled reports" panel, owners and admins only. Reports: Outstanding fees by age (as of the day it is sent) and Fees collected (last 7 days for weekly, the previous calendar month for monthly). Weekly means every Monday and monthly the 1st, both at 7:00 campus time. Format Excel, PDF or CSV.
- **Recipients:** picked from a list of active owners, admins and finance staff of the campus (up to 5). There is no field to type an address. A student, teacher or warden cannot be chosen, because they cannot open fee reports.
- **Checked again at send time:** the person who set it up must still be an owner or admin, otherwise the schedule pauses with a note. A recipient who left, was suspended or lost fee access is skipped; if none remain the run is recorded as "not sent".
- **Mail:** one message per person, so no one sees another's address. The text holds no figures, only the attachment (8 MB limit; larger is recorded as not sent and the owner is told to use CSV or download it).
- **Safety:** the next run time is moved forward before sending, so a crash means one missed report, never a repeat every minute. Resuming a paused schedule does not send for the weeks missed. "Send now" is limited to once per 10 minutes. Every send writes an audit line (`export.scheduled_aging` or `export.scheduled_collection`: format, rows, how many were sent); creating, pausing, resuming and deleting are audited too. Five schedules per campus.
- **Outcome** of the last run (Sent, Partly sent, Not sent, Paused) with a plain note is shown on each schedule.
- **Code:** `models/campus_action_center.py` (`CampusReportSchedule`, table `campus_report_schedules`, migration `0056`), `services/campus_report_schedules.py`, routes `/institutions/{id}/report-schedules`, run from the existing campus worker tick (same advisory lock as the other mail and reminders). `EmailService._send_smtp_email` gained an optional `attachments` argument, and `campus_export.render` was split out of `respond` so the same Excel/PDF builder serves downloads and mail.
- **Needs before it works in production:** migration `0056` (with `0055`), and working SMTP settings. If mail is not set up the run is recorded as "Email is not set up on this server" and nothing is sent.

## 15. Phase 7 status (2026-12-12)

Phase 7 was not in the original plan. It took the leftovers the owner chose: section-page template, superadmin dashboard, custom date range, and the filter bar on the remaining pages.

### Built

**Filter bar on more pages.** *People* (search, role, status, count, saved views). *Staff*: the tab is now in the URL (`tab=approvals`), Leave approvals has status and staff-name filters with saved views, Substitutions has a status filter, and the leave report downloads as CSV, Excel or PDF (the server already supported it). The dashboard's "Leave waiting" tile and old-leave alert now open Approvals on the pending list. *Academics* was left alone: its two selects (batch, day) choose what to mark, they do not filter a list.

**Custom date range.** The dashboard Period control now offers This month, Last month and Custom range (From, To). `GET /dashboard?start=&end=` replaces `days`; both dates are required, the end cannot be in the future, at most 366 days. Every figure moves together (rates, trend, payment mix, reminders), titles show the dates ("Fees collected, 01 Dec to 12 Dec"), and compare uses the same-length period before. Finance payment mix and reminders now count whole campus-local days like the trend does, instead of a rolling 24-hour window. A half-filled custom range asks nothing and says "Choose both dates".

**Teacher and student tiles.** Student and guardian: "Average mark", the mean of each assessment's percentage (not points summed), shown only when marks exist. Teacher: an alert when a batch that is normally marked (3 of the last 7 days) has no attendance today.

**Superadmin platform dashboard.** The existing `GET /institutions/platform/rollup` grew rather than adding a second endpoint: members active in the last 7 days, pending plan requests, and the campuses at 90% or more of their plan's member limit (fullest five listed). The old four-card strip only ever showed four of its five numbers (Pending invites was cut off); the rollup now draws two rows of four.

### Decided against

- **Section-page template (KPI strip on every section).** The numbers a section strip would show are the ones the role dashboard and the section's own panels already show; adding them again is the duplication Phase 1 removed. The parts that were not duplicates are done above (filters, saved views, export menu on every list). Revisit only if a section has a figure that appears nowhere else.
- **Past-due billing on the platform dashboard.** No subscription or invoice status exists on the campus model, so there is nothing true to count.
- **Remembered last-used filters.** A saved view does this in one click, and remembering silently would make a shared link show different things to different people.
