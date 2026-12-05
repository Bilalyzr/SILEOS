# Campus OS: roles and pages

Date: 2026-12-05. Companion to `docs/CAMPUS_OS_AUDIT.md`. Covers the complete Campus OS page flow, including hidden and unlinked pages, and a proposed role-based access design.

**Update 2026-12-05 (gap analysis group F):** §2 and §4 now include the Camp-Finance, Camp-Warden and Camp-Transport roles built in phases 3 to 5. Other sections (3, 5 to 11) are the original audit and have not been rewritten; where they say "no finance, warden or driver role" or list the hidden-page bugs, read them as the state before phases 1 to 5.

Status key: **Confirmed** = checked in code by hand. **Reported** = found by code review, not re-checked. **Proposed** = a design choice, not built. **Uncertain** = not settled from the code.

---

## 1. Two role families (never mix them)

| | LMS (course platform) | Campus OS (SILEOS Campus) |
|---|---|---|
| Account role (`users.role`) | `student`, `instructor`, `admin`, `superadmin`, `spoc`, `company`, `company_manager`, `parent` (guardian) | `camp_superadmin`, `camp_admin`, `camp_teacher`, `camp_student`, `camp_parent` |
| Membership role (inside one campus) | none | `owner`, `admin`, `teacher`, `parent`, `student` |
| Sign-in page | `/login` | `/campus/login` |
| Landing after login | LMS dashboards | `/institutions` (campus list) |

Naming used below: **Camp-Student**, **Camp-Teacher**, **Camp-Parent**, **Camp-Admin** (membership `admin`), **Owner** (membership `owner`), **Campus superadmin** (`camp_superadmin`). Plain "student" or "instructor" means the LMS role.

Mapping inside Campus (Confirmed, `institution_service.py:48-53`): membership `student` = `camp_student`, `teacher` = `camp_teacher`, `parent` = `camp_parent`, `admin` = `camp_admin`. `owner` is a Camp-Admin who holds the owner membership.

**Exception found while writing this (Confirmed, dev database):** the owner membership of "green college" (campus id 2) belongs to `admin@dev.sashainfinity.com`, an **LMS** `admin` account. So an owner membership can sit on an LMS account. The Campus role model assumes owners are `camp_admin`. See section 9.

---

## 2. Role catalogue

### 2.1 Account roles

| Account role | Created by | Campus scope | Lands on | Notes |
|---|---|---|---|---|
| `camp_superadmin` | `scripts/create_camp_superadmin.py` | Acts as owner in every campus, with no member row | `/institutions` (list, create button, plan queue, billing recovery) | The only role that can create institutions (Confirmed, `institution_service.py:209`) |
| `camp_admin` | Owner mints via "Create Camp IDs"; the first one minted becomes owner if none | Membership `admin` or `owner` | `/institutions` | |
| `camp_teacher` | Owner or admin mints | Membership `teacher` | `/institutions` | Can mint and reset student Camp IDs (2026-12-03) |
| `camp_parent` | Owner or admin mints; a parent mints its own student | Membership `parent` | `/institutions` | Sees only linked children (Campus overview and My children) |
| `camp_student` | Owner, admin, teacher or parent mints | Membership `student` | `/institutions` | |
| `camp_finance` | Owner or admin mints (F3) | Membership `finance` | `/institutions`, Finance overview page | Takes cash and online fees, sees every student's fee account (F5), sets hostel block fees (W1). Cannot manage people, plans or settings |
| `camp_warden` | Owner or admin mints (N2) | Membership `warden` | `/institutions`, Hostel overview page | Runs rooms, passes and visitors for the blocks it covers (N3, N4). Does not set fees |
| `camp_transport` | Owner or admin mints (N5) | Membership `transport` | `/institutions`, Transport overview page | Runs routes, stops, assignments and boarding. Sees stop names, not contact details or fee status (N6, T2). No driver login (T3) |

### 2.2 Membership roles and what the code allows (Confirmed unless marked)

| Membership role | Who can assign it | Can mint Camp IDs | Can invite | Can approve |
|---|---|---|---|---|
| owner | not assignable; from creation or first Camp-Admin | Camp-Admin, Camp-Teacher, Camp-Parent, Camp-Student | Yes | Leave, plan request, admissions, exams, fees |
| admin | owner | Camp-Teacher, Camp-Parent, Camp-Student | Yes (admin not assignable by admin) | Same as owner except owner-only actions |
| teacher | owner, admin | Camp-Student only | No | Hostel passes (staff) |
| parent | owner, admin, parent (own child) | Camp-Student only | No | None |
| student | owner, admin, teacher, parent | No | No | None |
| finance | owner, admin | No | No | Cash receipts and fee verification by a second fee manager (never its own receipt), discounts up to 5,000 (F1, F2) |
| warden | owner, admin | No | No | Hostel passes of its own blocks (W2); owner and admin may override, teachers decide only where a block has no warden (W3) |
| transport | owner, admin | No | No | None; records boarding and ends route assignments (teachers may also record boarding, T4) |

Permission groups (Confirmed, `institution_service.py:25-71`):

- `MANAGERS` = owner, admin.
- `STAFF` = owner, admin, teacher.
- `CAMP_ID_CREATORS` = owner, admin, teacher, parent.
- `PLATFORM_ADMIN_ROLES` = camp_superadmin.
- Since phases 3 to 5: `FEE_OPS` = owner, admin, finance; `WARDEN_OPS` = owner, admin, warden; `HOSTEL_STAFF` = owner, admin, teacher, warden; `TRANSPORT_OPS` = owner, admin, transport; `TRANSPORT_STAFF` = owner, admin, teacher, transport; `SERVICE_ROLES` = finance, warden, transport.
- All groups now live in `backend/app/services/campus_permissions.py`, which also lists the intended audience of every campus route; `tests/test_campus_permission_map.py` checks it. The frontend copy is `frontend/src/utils/campus-roles.ts`.

Fee managers: now `FEE_OPS` (owner, admin, finance). Cash receivers are owner, admin and finance; teachers lost cash rights (decision R2). Original audit text: `FEE_MANAGERS` = owner, admin; `RECEIVER_ROLES` = owner, admin, teacher.

Name clash (Confirmed): `STAFF` in `services/exam_paper_service.py:15` is an LMS set `{instructor, admin, superadmin}`. It is not the Campus set. Nothing imports it from the Campus code, so it was left alone.

### 2.3 Roles that do not exist (Confirmed)

- **Built in phases 3 to 5:** finance, warden and transport (above). Still not roles: accountant, driver (free text on the route), HR and payroll.
- No `departments` or `academic_years` table. Both are free-text columns.

---

## 3. Page inventory (all Campus pages)

All Campus sections are one component, `frontend/src/pages/institutions.tsx`, selected by the URL tail after `/institutions/:id/`. Routes from `App.tsx`:

| Route | Component | Guard | Who can open |
|---|---|---|---|
| `/campus` | marketing page | none (public) | everyone |
| `/campus/login` | login (portal `campus`) | none | everyone; LMS student and instructor also get in (Reported) |
| `/institutions` | campus list, superadmin home | `CampusRoute` | every signed-in account except LMS admin and superadmin (see section 7) |
| `/institutions/:id` | redirects to `/overview` | `CampusRoute` | same |
| `/institutions/:id/<section>` | section renderer | `CampusRoute` + section role | section list in section 4 |

### 3.1 Section pages (per campus)

Each row is one page inside a campus. "Sidebar" = the section list in `sectionsForRole` (Confirmed, `pages/institutions.tsx:87-123`).

| Key (URL tail) | Label | Sidebar roles | Backend permission (Reported unless marked) | Notes |
|---|---|---|---|---|
| `overview` | Overview | every membership; parent too | any active member; managers see extra blocks | Payload includes members, invites, activity, plan requests for every member (Reported) |
| `today` | Today | all except parent | any member | |
| `daily` | Daily campus | all except parent | any member | |
| `admissions` | Admissions | owner, admin | MANAGERS | |
| `finance` | Finance | owner, admin, student | FEE_MANAGERS; learner or linked parent may view own fee accounts | **Teacher has no Finance** (Confirmed, `roles: ["owner","admin","student"]`) |
| `people` | People | owner, admin, teacher | STAFF; invitations and Revoke visible to teacher (Reported) | |
| `students` | My students | teacher, parent | CAMP_ID_CREATORS; emails returned to every creator (Confirmed) | **Owner and admin cannot open it** (Confirmed: not in their list) |
| `batches` | Batches | all except parent | any member; create only for managers | |
| `courses` | Courses | all except parent | any member; write needs STAFF | Editor branch for `admin` is dead (Reported) |
| `reports` | Progress | all except parent | any member; export for STAFF | |
| `academics` | Academics | all except parent | any member; marks need STAFF | |
| `exams` | Exams | all except parent | non-staff see only scheduled or published exams; publish needs MANAGERS | |
| `staff` | Staff (leave, duty) | owner, admin, teacher | STAFF; approve leave needs MANAGERS | Teacher sees own leave only (Reported) |
| `transport` | Transport | all except parent | any member; edit for managers | |
| `hostel` | Hostel | all except parent | any member; edit and passes for managers or staff | Pass request only for students |
| `resources` | Resources | all except parent | any member | |
| `plan` | Plan & usage | owner, admin | MANAGERS view; request is owner-only | Request button disabled for admin with no inline reason (Reported) |
| `settings` | Settings | owner, admin | MANAGERS | |
| `trust` | Trust & integrations | owner, admin | MANAGERS | |

Sections not in the list above: none. All 19 keys in the code have a renderer (Reported).

### 3.2 Campus superadmin home

`/institutions` when the account is `camp_superadmin` shows:
- Create campus (hero "Set up your campus").
- Plan requests queue (`InstitutionPlanQueue`).
- Billing recovery (`BillingRecovery`).

All rendered only for `camp_superadmin` (Confirmed, `institutions.tsx:305-333`).

### 3.3 Parent-only view

A Camp-Parent sees only `overview` and `students` (My children) (Confirmed, `sectionsForRole`). Overview "Open courses" links to `courses`, which the parent cannot open. That link is dead (Reported).

---

## 4. Role × page matrix (current behaviour)

Legend: **V** = page visible in sidebar and opens. **M** = opens, but only manager-level actions inside. **H** = hidden in sidebar; typing the URL shows "This section isn't available". **-** = never offered to this role.

| Page | Camp-Student | Camp-Teacher | Camp-Parent | Admin | Owner | Campus superadmin | Camp-Finance | Camp-Warden | Camp-Transport |
|---|---|---|---|---|---|---|---|---|---|
| overview | V (own) | V | V | V | V | V (as owner) | V | V | V |
| today | V | V | H | V | V | V | V | V | V |
| daily | V | V | H | V | V | V | V | V | V |
| admissions | H | H | H | V (M) | V (M) | V | - | - | - |
| finance | V (own fees) | H | H | V | V | V | V | - | - |
| people | H | V | H | V | V | V | - | - | - |
| students (My students) | H | V (all students) | V (own children) | **H (bug: should be V)** | **H (bug: should be V)** | V | - | - | - |
| batches | V (own) | V | H | V (M) | V (M) | V | - | - | - |
| courses | V | V | H | V | V | V | - | - | - |
| reports (Progress) | V (own) | V | H | V | V | V | - | - | - |
| academics | V | V | H | V | V | V | - | - | - |
| exams | V (own) | V | H | V | V | V | - | - | - |
| staff | H | V (own leave) | H | V (M) | V (M) | V | - | - | - |
| transport | V | V | H | V | V | V | - | - | V |
| hostel | V | V | H | V | V | V | V (hostel fees) | V | - |
| resources | V | V | H | V | V | V | V | V | V |
| plan | H | H | H | V (view) | V (request) | V (review queue) | - | - | - |
| settings | H | H | H | V (M) | V (M) | V | - | - | - |
| trust | H | H | H | V (M) | V (M) | V | - | - | - |
| Campus list `/institutions` | V (own list) | V | V | V | V | V (create) | V | V | V |

Notes:
- The matrix shows the **frontend** view (Confirmed, `sectionsForRole`). Backend rules are in section 3.1.
- Since phases 1 to 5: owner and admin no longer have a My students page (decision R4; use People), so the two "bug" cells for it are closed by design. Camp-Student and Camp-Parent no longer see Plan & usage (R7). The Camp-Student Finance cell is their own fees only; a Camp-Parent sees a linked child's fees through the parent dashboard (R3).
- The three service roles open only the pages in their columns (`SERVICE_ROLE_SECTIONS` in `pages/institutions.tsx`), plus a role landing page (`CampusServiceOverview`) and a role-specific Today. Camp-Finance also gets a Hostel fees view of the hostel page, not occupancy or passes.
- Campus accounts opening an LMS page are sent to `/institutions`; Profile and Settings stay open to them (`ProtectedRoute allowCampus`).
- Campus superadmin is an owner stand-in in every campus (Confirmed, `institution_service.py:74-88`).

---

## 5. Hidden and unlinked pages

### 5.1 Hidden inside a campus (URL works, sidebar does not show it)

| URL | Who sees "not available" | Reason |
|---|---|---|
| `/institutions/:id/students` | Owner, admin | Not in their section list (Confirmed) |
| `/institutions/:id/finance` | Teacher | Not in section list (Confirmed) |
| `/institutions/:id/people` | Student, parent | Not in list (Confirmed) |
| `/institutions/:id/admissions` | everyone except owner and admin | Manager only (Confirmed) |
| `/institutions/:id/<any>` | parent (outside overview, students) | Parent list (Confirmed) |
| `/institutions/:id/plan`, `settings`, `trust` | student, teacher, parent | Manager only (Confirmed) |

Behaviour (Done, phase 7): the tab bar renders, then "This section isn't available". No section data is requested: no branding, dashboard or invitations call, and the section hero is not drawn. Checked for every role and every hidden URL in `institutions-hidden.test.tsx`. The full role by page table is generated: see [CAMPUS_OS_PAGE_MAP.md](CAMPUS_OS_PAGE_MAP.md).

### 5.2 Hidden controls inside pages

| Control | Who can see it | Expected | Source |
|---|---|---|---|
| Create campus / "Set up your campus" hero | camp_superadmin only | Yes | Confirmed |
| Create Camp IDs | owner, admin, teacher, parent | Owner/admin dialog offers admin options only for owner | Reported (`CampAccountDialog.tsx:9-35`) |
| Invite people, Create batch, Add students, Assign course, Bulk invites | owner, admin | Yes | Reported |
| Revoke invitation | **every staff member, including teacher** | Managers only | Reported (`institutions.tsx:803-846`) |
| Connect course, Export report | owner, admin, teacher | Yes | Reported |
| Manage member | managers, not on owner rows | Yes | Reported |
| Plan request | owner only; disabled for admin | Yes, but with an inline reason | Reported (`institutions.tsx:1296`) |
| Open editor link | account role `instructor`, `admin`, `superadmin` (LMS roles) | Dead for admin and superadmin (they are redirected) | Reported (`institutions.tsx:996-1007`) |
| Parent "Open courses" | parent | Dead, parent cannot open courses | Reported |

### 5.3 Routes and fallbacks

| URL | Behaviour |
|---|---|
| `/institutions/:id` (no tail) | Redirects to `overview` (Confirmed, `institutions.tsx:1164`) |
| `/institutions/abc` | Error page with a link back to the campus list (Done, group B) |
| `/institutions/:id` where user is not a member | "We couldn't open this institution" with retry (Reported) |
| `/campus/login` for a logged-in `camp_*` | Lands on `/institutions` (Reported) |

### 5.4 LMS pages reachable by Campus accounts (Done, phase 7 check)

Status: every path below is wrapped in `ProtectedRoute`, which sends `camp_*` to `/institutions`; only `/profile` and `/settings` opt in (`allowCampus`) and use the Campus account menu. `lms-routes-refuse-campus.test.ts` reads `App.tsx` and fails if one loses the wrapper. The list is kept for reference (it was the unguarded set before phase 1):

`/my-courses`, `/wishlist`, `/checkout`, `/checkout/:courseId`, `/profile`, `/settings`, `/business-services`, `/school`, `/math-pilot`, `/learn-with-sasha`, `/coding`, `/leaderboard`, `/games/:id/play`, `/exam-papers`, `/my-grades`, `/my-plan`, `/my-mastery`, `/my-library`, `/my-3d-models`, `/courses/:id/learn`, `/quiz/:quizId`, `/certificates/:courseId`, `/recordings/:classId`, `/parent` (LMS parent dashboard), `/dashboard/messages`, `/dashboard/my-vouchers`, `/dashboard/my-internships`, `/communication-preferences`.

Blocked for Campus: `/dashboard` and `/dashboard/analytics` (`StudentRoute` bounces `camp_*`) (Confirmed, `App.tsx:1079-1098`).

Layout leak (Reported): `AutoRoleLayout` (`components/dashboard/RoleLayouts.tsx:38-60`) has no `camp_*` case. `camp_teacher` and `camp_parent` get the LMS **student** navigation on `/profile` and `/settings`.

### 5.5 Unlinked or dead pages (Reported)

Decision (2026-12-05): keep all three below. They are LMS pages, not Campus, and generated manifests reference them.

- `pages/quiz.tsx` (replaced by `QuizTaking` on `/quiz/:quizId`).
- `pages/instructor/create-course.tsx` (replaced by `CourseStartPage`).
- `pages/server-down.tsx` (no route; falls to NotFound unless nginx serves it).
- `GuardianRequests` renders on the LMS student dashboard only when `user.role` is `student`. It is a Campus-related component in the LMS area.

### 5.6 Backend endpoints with no frontend caller (Reported)

- Admissions offer POST and offer PDF GET (`routers/admissions.py:274, 287`).
- Client functions with no callers: `recordFeeAdjustment`, `saveWhatsAppConsent`, `removeWhatsAppConsent`, `updatePaper`, `updateBlock`, `saveRooms`, `updateRoute`, `linkParentChild`, `unlinkParentChild`.

---

## 6. Page flow

### 6.1 Entry and login

```
/campus (public marketing)
   └─ /campus/login
        ├─ camp_* account ─────────────► /institutions (campus list)
        ├─ LMS student/instructor ─────► /institutions (allowed, Reported)
        ├─ LMS admin / superadmin ─────► /admin/dashboard or /superadmin/dashboard
        └─ other ──────────────────────► /institutions
/login (LMS)
   └─ camp_* account ─────────────────► /institutions (Reported, login-form.tsx)
```

### 6.2 Inside the campus shell

```
/institutions (list of campuses this account belongs to)
   └─ /institutions/:id  → /overview
        ├─ sidebar: sectionsForRole(membership role)
        ├─ tab bar: same visible sections
        └─ section renderer (URL tail)
              ├─ visible for role → page
              └─ not visible    → "This section isn't available" + Back to overview
```

Sidebar layout by membership (Confirmed, `utils/campus-nav.ts`):

- **Camp-Student**: Overview, Today, Daily · My learning (My courses, My batches, My progress, Timetable & calendar, My exams) · My services (My fees, My transport, My hostel) · Resources.
- **Camp-Teacher**: Overview, Today, Daily · Teaching (My batches, Courses, Student progress, Academics, Exams) · Campus (My students, Students & staff, My leave & duty, Transport, Hostel) · Resources.
- **Camp-Parent**: Overview · Family (My children).
- **Owner / Admin** (`manager` layout): Overview, Today, Daily · People (Admissions, People, Batches, Staff) · Academics (Courses, Academics, Exams, Progress) · Services (Finance, Transport, Hostel, Resources) · Administration (Plan & usage, Settings, Trust & integrations).

Note: the `students` section for owner and admin is missing from the manager layout, so the owner and admin sidebars never show My students.

### 6.3 Journeys by role

**Camp-Student:** login → campus list → campus overview → My courses / My batches / My progress / Timetable / My exams / My fees / My transport / My hostel / Resources. Can request a hostel pass (students only). Cannot see People, Staff, Admissions, Plan, Settings or Trust.

**Camp-Teacher:** login → campus list → overview → Today / Daily → My batches / Courses / Progress / Academics / Exams → My students (can reset student passwords and mint students) → Students & staff, My leave & duty, Transport, Hostel, Resources. No Finance. Cannot mint teachers, parents or admins.

**Camp-Parent:** login → campus list → overview → My children (mint student, link own child, reset own child's password). Nothing else in Campus. Fee view of the child is blocked by the guardian bug (see section 9).

**Owner / Admin:** login → campus list → overview → People (invite, Camp IDs, batches) → Admissions → Academics → Staff (approve leave) → Services (Finance, Transport, Hostel) → Plan (owner requests, admin views) → Settings → Trust. **My students is not reachable.** Owner and admin can still open the Create Camp IDs dialog (Reported at `institutions.tsx:531-539`); which page it sits on was not confirmed.

**Campus superadmin:** login → `/institutions` → create campus, plan queue, billing recovery → enter any campus as owner stand-in.

---

## 7. Guard and enforcement points

| Layer | What it checks today | File | Status |
|---|---|---|---|
| `CampusRoute` (frontend) | Only blocks `admin` and `superadmin` LMS roles | `components/routing/campus-route.tsx:15-30` | Confirmed; allows every other account, including LMS students and instructors |
| `StudentRoute` (frontend) | Blocks `camp_*` on `/dashboard` | `App.tsx:1079-1098` | Confirmed |
| `ProtectedRoute` (frontend) | Requires sign-in; optional role | `components/routing/protected-route.tsx` | Confirmed; many LMS pages use it with no role |
| `AutoRoleLayout` (frontend) | Picks sidebar by role; no `camp_*` case | `components/dashboard/RoleLayouts.tsx:38-60` | Confirmed (grep) |
| `scope()` (backend) | Membership lookup, role group check, 404 for non-member, 403 for wrong role; camp_superadmin stand-in | `services/institution_service.py:102-131` | Reported; used by Campus routers |
| Role constants (backend) | `MANAGERS`, `STAFF`, `CAMP_ID_CREATORS`, `FEE_MANAGERS`, `RECEIVER_ROLES`, `CAMP_ID_HIERARCHY` | `institution_service.py:25-71`, `tuition_service.py:37-39` | Confirmed |
| Guardian checks (backend) | Compare the bare string `"parent"` (LMS) | `tuition_service.py:590, 614, 1241`; others Reported | **Camp-Parent does not match** (confirmed by test: `backend/tests/test_institutions.py`, xfail) |
| LMS admin guard | `require_admin` accepts `admin` and `superadmin`, not `camp_superadmin` | `services/auth_service.py:191-201` | Confirmed |

---

## 8. Proposed role-based access design

This is a proposal to confirm before building. It builds on the matrix in section 4 and fixes the gaps found.

### 8.1 Principles

1. **Two families, separated at the door.** LMS routes accept only LMS account roles. Campus routes accept only `camp_*` account roles. An LMS account gets into a campus only if it holds a membership, and then only that membership's permissions.
2. **Membership decides what happens inside a campus.** The account role decides which front door and which family.
3. **Backend is the source of truth.** Every page shows only what its endpoints allow. Sidebar and buttons are convenience.
4. **Hidden means not fetched.** A page the role cannot open must not request its data.
5. **Every cell is tested.** One test per role × page group (already started in `test_campus_role_permissions.py`).

### 8.2 Target page permissions

| Page | Camp-Student | Camp-Teacher | Camp-Parent | Camp-Admin (admin) | Owner | Campus superadmin |
|---|---|---|---|---|---|---|
| overview | own summary | my batches | linked children | campus summary | campus summary | campus summary |
| today | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ |
| daily | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ |
| admissions | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ |
| finance | own fees | ✗ (proposed: cash receipt only) | linked child's fees (after guardian fix) | ✓ | ✓ | ✓ |
| people | ✗ | ✓ (students and staff, no emails) | ✗ | ✓ | ✓ | ✓ |
| my students | ✗ | ✓ | linked children | **✓ (currently hidden)** | **✓ (currently hidden)** | ✓ |
| batches | own | own | ✗ | ✓ | ✓ | ✓ |
| courses | assigned | ✓ | ✗ | ✓ | ✓ | ✓ |
| progress | own | own batches | ✗ | ✓ | ✓ | ✓ |
| academics | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ |
| exams | own | ✓ | ✗ | ✓ | ✓ | ✓ |
| staff (leave) | ✗ | own leave | ✗ | ✓ approve | ✓ approve | ✓ |
| transport | own route | ✓ | ✗ | ✓ edit | ✓ edit | ✓ |
| hostel | own room | ✓ | ✗ | ✓ edit | ✓ edit | ✓ |
| resources | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ |
| plan | ✗ | ✗ | ✗ | view | request | review queue |
| settings | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ |
| trust | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ |
| create Camp-Admin | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ |
| create institution | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ |

The "proposed" entries (teacher cash receipt, parent fee view) are decisions, marked in section 10.

### 8.3 Route and account guard

- `CampusRoute`: allow only `camp_*` account roles, and LMS accounts that hold a membership. Redirect everything else to the LMS home. Replace the current "block admin and superadmin only" rule.
- LMS routes listed in section 5.4: add a role guard that refuses `camp_*`. Layout: `AutoRoleLayout` gets a `camp_*` case with the Campus sidebar.
- `/campus/login`: refuse LMS-only accounts (or redirect them to `/login`), decision in section 10.

### 8.4 Backend enforcement

- Each Campus endpoint maps to exactly one permission group from section 8.2. The group is named in code and in the test.
- Fix the guardian check to accept `camp_parent` in Campus paths (see section 9, item 1).
- Filter the overview payload by role. Managers only get members, invitations, activity and plan requests.
- Remove emails from `list_students` for everyone except managers, matching the overview endpoint.
- Block self-approval of leave.
- Restrict Revoke invitation to managers at the API.

### 8.5 Hidden pages policy

- Sections a role may not open: keep the "not available" panel, but send no data requests and show no section header.
- Owner and admin: add `students` to the manager layout, or remove the section entirely (decision in section 10).

---

## 9. Gaps found while writing this document

| # | Gap | Evidence | Status |
|---|---|---|---|
| 1 | Camp-Parent cannot see the child's fee account (guardian check compares `"parent"`) | `tuition_service.py:574-603`; xfail test | Confirmed by test |
| 2 | Owner and admin cannot open My students | `pages/institutions.tsx:100` vs `sectionsForRole` | Confirmed |
| 3 | An owner membership can belong to an LMS account (`admin@dev`, "green college") | dev database | Confirmed |
| 4 | `CampusRoute` lets LMS students and instructors into the Campus shell | `campus-route.tsx:25-27` | Confirmed (frontend). Backend membership check not verified for every endpoint |
| 5 | Student emails returned to every Camp-ID creator | `list_students` | Confirmed |
| 6 | Teacher sees Revoke invitation | `institutions.tsx:803-846` | Reported |
| 7 | Campus parent and teacher see LMS student navigation on `/profile` and `/settings` | `RoleLayouts.tsx` | Confirmed (no `camp_` case) |
| 8 | About 25 LMS pages reachable by Campus accounts with no role check, plus `/parent` | section 5.4 | Reported |
| 9 | Managers can approve their own leave | `campus_staff.py:288-290, 329` | Reported |
| 10 | Demo data and mock payment endpoint in the production bundle | `api/campus-os.ts:718, 797-870`; `routers/orders.py:209-212` | Reported |

---

## 10. Decisions needed before building

1. **Owner account:** must the owner be a `camp_admin`? If yes, migrate `admin@dev` ownership of "green college" to a Camp-Admin account. If no, define LMS-account owners and their rules.
2. **Teacher and finance:** should a teacher take cash receipts (`RECEIVER_ROLES` allows it, the sidebar hides Finance)? Pick one.
3. **Parent and fees:** should a Camp-Parent see the child's fee account? (Expected yes; needs the guardian fix.)
4. **Owner and admin and My students:** add to the manager sidebar, or remove the section and use People?
5. **Camp-Student and plan:** keep plan hidden from students (current) and admins view only (current)?
6. **LMS users in Campus:** keep allowing LMS student and instructor accounts to sign in at `/campus/login` and enter the list, or refuse them?
7. **Self-approval:** block managers from approving their own leave (recommended)?
8. **Revoke:** managers only (recommended)?

---

## 11. Uncertainties

1. Backend membership check on every Campus endpoint was sampled, not exhaustive.
2. Whether a `camp_superadmin` also has a membership row in each campus (frontend cannot tell).
3. Exact list of endpoints that return data before the frontend "not available" check (Reported as "some").
4. Whether `/server-down` is served by nginx.
5. Whether any LMS admin dashboard page has a per-route role check (not found in reviewed files).
6. Sections for Learning, Pilot, Tools, Hostel, Transport and Resources were checked by grep only, not read in full.
7. Campus frontend tests (`campus-sections.test.ts`, `campus-nav.test.ts`) were not compared with current code.
8. Some line numbers in review notes are approximate.
