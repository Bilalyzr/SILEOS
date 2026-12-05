# Campus OS: discovery and security audit

Date: 2026-12-05. Scope: SILEOS Campus OS (`/campus`, `/campus/login`, `/institutions/...`) and the LMS routes that Campus accounts can reach. Read-only: no application code was changed.
Method: four read-only code reviews (backend roles, frontend routes, data model, hidden features), then spot checks by hand for the highest-risk claims. The live database was **not** inspected, so anything about row counts or real constraints is unverified.

Status key: **Confirmed** = checked by hand against the code. **Reported** = found by a code review, not re-checked. **Uncertain** = could not be settled from the code.

---

## Role families (read first)

Two separate role systems live in this app. This audit keeps them apart.

| Family | Product | Account role (`users.role`) | Campus membership role (one campus only) | Sign-in |
|---|---|---|---|---|
| **LMS** (course platform) | Courses, learning, LMS parent portal | `student`, `instructor`, `admin`, `superadmin`, `spoc`, `company`, `company_manager`, `parent` (guardian) | none | `/login` |
| **Campus OS** | SILEOS Campus | `camp_superadmin`, `camp_admin`, `camp_teacher`, `camp_student`, `camp_parent` | `owner`, `admin`, `teacher`, `parent`, `student` | `/campus/login` |

Naming rules used in this document:
- Plain **student**, **instructor**, **teacher** in LMS sections means the LMS roles.
- **Camp-Student**, **Camp-Teacher**, **Camp-Parent**, **Camp-Admin** mean the Campus OS accounts (`camp_student`, `camp_teacher`, `camp_parent`, `camp_admin`).
- Campus membership role `student` = account `camp_student`; `teacher` = `camp_teacher`; `parent` = `camp_parent`; `admin` = `camp_admin`. `owner` is a Camp-Admin that holds the owner membership.
- LMS and Campus roles are never the same thing, even when the word matches. Where code compares a bare string such as `"parent"`, that is an LMS role check; Campus parents hold `camp_parent`.

## 0. Summary

- **Two role axes.** Account role (`users.role`, e.g. `camp_teacher`) controls the route guard, the landing page and a few buttons. Membership role (`institution_members.role`: owner, admin, teacher, parent, student) controls the sidebar and in-page actions. Backend data access is decided by membership role through `institution_service.scope()`.
- **Biggest risk: the frontend guard lets almost any signed-in account into `/institutions`.** `CampusRoute` only redirects `admin` and `superadmin` (Confirmed, `frontend/src/components/routing/campus-route.tsx:25-27`). Everything else, including LMS students and instructors, reaches the Campus shell. Data isolation then depends on the backend membership check, which was **not** verified for every endpoint.
- **Parent role mismatch.** Campus parents are minted as `camp_parent` (Confirmed, `institution_service.py:52`), but several guardian checks compare against the plain string `"parent"` (Confirmed for `tuition_service.py:590, 614`). Those branches probably never match Campus parents (Reported for exam, transport and LMS parent checks; not re-checked).
- **Personal data leak to staff.** `list_students` returns every student's email to all Camp-ID creators, including teachers and parents (Confirmed, `institution_service.py` around line 416-445, `"email": u.user_email`). The overview endpoint returns emails only to managers, so the two endpoints are inconsistent.
- **Self-approval of leave.** Managers can approve their own leave: approve does not compare the approver with the requester (Reported, `campus_staff.py:288-290, 329`).
- **Schema is loosely enforced.** No campus table has ORM relationships, composite foreign keys, or cascade rules. Cross-campus links are enforced only by code (Reported, data model review).
- **Other LMS pages leak into Campus.** Campus accounts reach about 25 LMS routes that have no role check, and the LMS student navigation is shown to `camp_teacher` and `camp_parent` accounts on `/profile` and `/settings` (Reported; the `camp_` case is absent from `RoleLayouts.tsx` per grep, Confirmed).

---

## A. Role matrix

Membership roles are what a user does inside one campus. Account roles are what the platform sees.

### A1. Account roles (`users.role`), by family

| Role | Defined | Who | Notes |
|---|---|---|---|
| student, instructor, admin, superadmin, spoc, company, company_manager | `models/user.py:28` (comment, no enum) | LMS users (course platform) | Plain `String(50)`, no constraint |
| parent | not defined; used as a literal | LMS guardians (not Campus) | Used in guardian checks (see section D) |
| camp_superadmin | `institution_service.py:39` | Campus platform admin | Created by `scripts/create_camp_superadmin.py`. Replaces `campus_admin` (renamed in `database.py:117-119`) |
| camp_admin, camp_teacher, camp_student, camp_parent | `institution_service.py:48-53` (`CAMP_ACCOUNT_ROLES`) | Campus accounts | Maps membership admin/teacher/student/parent |
| `CAMP_ONLY_ROLES` | `institution_service.py:54-60` | Nothing | **Dead constant** (Reported; never referenced) |
| `campus_admin` | `database.py:117-119` | Legacy | Only an idempotent rename |
| Platform tenant roles (LMS side) | `models/platform_tenant.py:29-40` | Tenant memberships | owner, admin, teacher, instructor, student, learner, finance, operations, support, analyst. Includes both `teacher`/`instructor` and `student`/`learner` (duplicates) |
| WhatsApp audience | `schemas/whatsapp.py:10-18` | Messaging | Includes LMS `parent`, not `camp_parent` |

### A2. Campus membership roles and permission groups (Campus OS only)

Stored in `InstitutionMember.role` (`String(20)`) and `InstitutionInvite.role`. No database check constraint on the campus tables (Reported).

| Membership role | Can be assigned by API? | Notes |
|---|---|---|
| owner | No | From creating the institution, or the first Camp-Admin minted (`institution_service.py:209-240`) |
| admin (Camp-Admin) | Yes (invite: admin/teacher/student; Camp ID: admin/teacher/parent/student) | |
| teacher (Camp-Teacher) | Yes | |
| parent (Camp-Parent) | Yes (Camp ID only) | |
| student (Camp-Student) | Yes | |
| finance, warden, manager, accountant, driver | **No** | No such membership role exists. Driver is free text on transport records |

Permission groups (`institution_service.py`, Confirmed unless noted):

| Group | Members | Line |
|---|---|---|
| `MANAGERS` | owner, admin | :25 |
| `STAFF` | owner, admin, teacher | :26 |
| `PLATFORM_ADMIN_ROLES` | camp_superadmin | :39 |
| `INSTITUTION_CREATORS` | = PLATFORM_ADMIN_ROLES | :44 |
| `CAMP_ID_CREATORS` | owner, admin, teacher, parent | :71 |
| `CAMP_ID_HIERARCHY` | owner → admin, teacher, parent, student; admin → teacher, parent, student; teacher and parent → student | :65-70 |
| `FEE_MANAGERS` (tuition) | owner, admin | `tuition_service.py:37` |
| `RECEIVER_ROLES` (cash) | owner, admin, teacher | `tuition_service.py:39` |

Name clash: `STAFF` in `services/exam_paper_service.py:15` is an LMS set `{instructor, admin, superadmin}`. The Campus `STAFF` above is `{owner, admin, teacher}`. Same name, different systems (Reported).

### A3. Permission matrix by role (Campus)

Actions the code allows. "M" = MANAGERS, "S" = STAFF, "C" = CAMP_ID_CREATORS, "P" = camp_superadmin only.

| Action | Camp-Student | Camp-Teacher | Camp-Parent | Camp-Admin | Owner | camp_superadmin |
|---|---|---|---|---|---|---|
| Create institution | N | N | N | N | N | **P** (Confirmed) |
| Create Camp-Admin ID | N | N | N | N | Y | Y (as owner stand-in) |
| Create Camp-Teacher/Parent/Student ID | N | student only | student only | Y | Y | Y |
| Invite member (admin/teacher/student) | N | N | N | M | M | Y |
| Change role/status of member (not admin rows) | N | N | N | M | Y | Y |
| Link/unlink parent to student | N | N | N | M | M | Y |
| Create batch, assign course to batch | N | N | N | M | M | Y |
| Attendance, assessments, marks | N | S (own batches) | N | Y | Y | Y |
| Publish/unpublish exam | N | N | N | M | M | Y |
| Create exam paper, enter marks | N | S | N | S | S | Y |
| Admissions stages, offers, conversion | N | N | N | M | M | Y |
| Fee plans, payments, discounts, waivers | N | cash receipt only (RECEIVER) | N | M | M | Y |
| Approve staff leave | N | N | N | M | M | Y |
| Hostel pass approve/reject/return | N | S | N | S | S | Y |
| Transport and hostel edit | N | read | N | M | M | Y |
| Plan request | N | N | N | N | Y (create) | P (review) |
| Billing reconcile | N | N | N | N | N | P |
| Settings, integrations, privacy decisions | N | N | N | M | M | Y |

Note: the matrix shows backend intent from the code. The frontend hides buttons per role, but hiding is not access control.

---

## B. Page inventory

Routes from `frontend/src/App.tsx`. All Campus sections are in one component (`pages/institutions.tsx`), selected by the URL tail, so there are no separate routes per section.

| Module | Page | URL | Who sees it in sidebar | Guard | Status |
|---|---|---|---|---|---|
| Campus | Marketing | `/campus` | everyone (public) | none | Live |
| Campus | Login | `/campus/login` | public | none | Live. Allows LMS student and instructor too (Reported) |
| Campus | Campus list / Superadmin home | `/institutions` | all | `CampusRoute` (only blocks admin, superadmin) | Live. Create button, plan queue, billing recovery for camp_superadmin |
| Campus | Overview | `/institutions/:id/overview` | all | `CampusRoute` | Live |
| Campus | Today | `.../today` | all except parent | `CampusRoute` | Live |
| Campus | Daily campus | `.../daily` | all except parent | `CampusRoute` | Live |
| Campus | Admissions | `.../admissions` | owner, admin | manager check in UI and backend | Live |
| Campus | Finance | `.../finance` | owner, admin, Camp-Student | UI; backend `FEE_MANAGERS` plus learner/parent view | Live. Teacher has no Finance entry |
| Campus | People | `.../people` | owner, admin, teacher | staff check | Live. Teacher sees invitations and Revoke (Reported) |
| Campus | My students | `.../students` | teacher, parent (in tab set) | Camp-ID creator | **Unreachable for owner/admin** (Reported): not in their section list |
| Campus | Batches | `.../batches` | all except parent | `CampusRoute` | Live |
| Campus | Courses | `.../courses` | all except parent | `CampusRoute` | Live. Editor link for `admin` role is a dead branch (Reported) |
| Campus | Progress | `.../reports` | all except parent | `CampusRoute` | Live |
| Campus | Academics | `.../academics` | all except parent | `CampusRoute` | Live |
| Campus | Exams | `.../exams` | all except parent | `CampusRoute` | Live |
| Campus | Staff | `.../staff` | owner, admin, teacher | staff check | Live. Manager tabs inside |
| Campus | Transport | `.../transport` | all except parent | `CampusRoute` | Live |
| Campus | Hostel | `.../hostel` | all except parent | `CampusRoute` | Live |
| Campus | Resources | `.../resources` | all except parent | `CampusRoute` | Live |
| Campus | Plan & usage | `.../plan` | owner, admin | manager | Live. Request only for owner |
| Campus | Settings | `.../settings` | owner, admin | manager | Live |
| Campus | Trust & integrations | `.../trust` | owner, admin | manager | Live |
| Campus | Parent home | `.../overview` (parent) | parent: Overview, My children only | `CampusRoute` | Live. "Open courses" link is dead (Reported) |
| LMS (reachable by Campus) | `/dashboard`, `/dashboard/analytics` | | | StudentRoute bounces camp_* | Blocked for Campus |
| LMS (reachable by Campus) | `/parent` | | | `ProtectedRoute` only | **Reachable by any signed-in account** (Reported) |
| LMS (reachable by Campus) | About ~25 student pages (`/my-courses`, `/checkout`, `/profile`, `/settings`, `/leaderboard`, `/my-grades`, `/recordings/:classId`, etc.) | | | `ProtectedRoute` only | **Reachable by Campus accounts** (Reported) |

Dead or unlinked pages (Reported): `pages/quiz.tsx` (replaced by `QuizTaking`), `pages/instructor/create-course.tsx` (replaced by `CourseStartPage`), `pages/server-down.tsx` (not routed; falls to NotFound unless nginx serves it).

Reports pages: Progress (`.../reports`) and Exports (`report.csv`, staff only). Configuration pages: Settings, Trust & integrations, Plan & usage (owner/admin). Hidden pages: `.../students` for owner/admin (unreachable), Revoke invitation.

CRUD by page is in the role matrix (section A3). Parent and child page relationships are in section C.

---

## C. Module hierarchy

```
Campus
├─ Campus list (/institutions)                 [camp_superadmin: create campus, plan queue, billing recovery]
│  └─ Campus shell (/institutions/:id/...)
│     ├─ Overview
│     ├─ Today                                  (not parent)
│     ├─ Daily campus                           (not parent)
│     ├─ People                                 (owner, admin, teacher)
│     │  ├─ Members, invitations, Camp IDs      (managers / Camp-ID creators)
│     │  └─ My students                         (teacher, parent; unreachable owner/admin)
│     ├─ Admissions                             (owner, admin)
│     │  ├─ Programs, intakes, applications
│     │  └─ Learner profiles, lifecycle
│     ├─ Academics                              (not parent)
│     │  ├─ Terms, timetable (events), attendance, assessments
│     │  └─ Report comments, goals, grade policy
│     ├─ Courses / Batches / Progress           (not parent)
│     ├─ Exams                                  (not parent)
│     │  └─ Papers, marks, hall tickets, publish
│     ├─ Finance                                (owner, admin, student; not teacher)
│     │  └─ Fee plans, assignments, payments, adjustments, receipts, reminders, online orders
│     ├─ Transport                              (not parent)
│     │  └─ Routes, stops, assignments, boarding logs
│     ├─ Hostel                                 (not parent)
│     │  └─ Blocks, rooms, allocations, passes, visitors
│     ├─ Staff                                  (owner, admin, teacher)
│     │  └─ Leave types, leave requests, substitutions, duty
│     ├─ Resources                              (not parent)
│     ├─ Plan & usage                           (owner, admin; request owner only)
│     ├─ Settings                               (owner, admin)
│     └─ Trust & integrations                   (owner, admin)
│        └─ Domains, integrations, privacy requests, consent, retention
└─ LMS pages reachable by Campus accounts (Reported; see section B)
```

---

## D. Navigation flow

**Login.** Campus account → `/campus/login` → role routing → `/institutions` (list). Camp-Parent and Camp-Student accounts land on the same list. The list then links to the campus shell. LMS student and instructor can also sign in at `/campus/login` and reach the list (Reported; `routeCampusLogin` refuses only admin and superadmin).

**Sidebar by membership role (Reported, `pages/institutions.tsx:87-123`, `utils/campus-nav.ts`):**

- Camp-Student (membership `student`): Overview, Today, Daily; My learning (courses, batches, progress, timetable, exams); My services (fees, transport, hostel); Resources.
- Camp-Teacher (membership `teacher`): Overview, Today, Daily; Teaching (batches, courses, progress, academics, exams); Campus (My students, People, Staff, Transport, Hostel); Resources. No Finance.
- Camp-Parent (membership `parent`): Overview; Family (My children). Sections filtered to overview and students.
- Owner/Admin: Overview, Today, Daily; People (admissions, people, batches, staff); Academics (courses, academics, exams, progress); Services (finance, transport, hostel, resources); Administration (plan, settings, trust).

**Dashboard flow.** Overview is fetched for every member (`institutions.tsx:216-220`). The UI hides manager-only blocks, but the payload still carries members, invitations, activity and plan requests (Reported). That is a data exposure, not just a display issue.

**Deep links (Reported):**
- `/institutions/abc` renders the campus list under an invalid id (no redirect).
- A section the role cannot see (e.g. teacher opening `/finance`) shows the header, then "This section isn't available".
- A non-member opening a campus sees "We couldn't open this institution".
- `/institutions/:id` with no tail redirects to `/overview`.

---

## E. Workflow discovery

Only workflows the code actually implements are listed.

| Workflow | Steps in code | Who acts |
|---|---|---|
| Campus creation | camp_superadmin creates institution (`institution_service.py:209`) → owner is the creator | camp_superadmin |
| Camp ID minting | owner/admin/teacher/parent mints under `CAMP_ID_HIERARCHY`; a parent is auto-linked to a student it mints | staff, parent |
| Plan change | owner requests (`institution_service.py:1019`) → camp_superadmin reviews (`institutions.py:59-67`) | owner, camp_superadmin |
| Admissions | program → intake → application → documents → stage changes → offer → conversion (`admissions_service.py`) | MANAGERS. No separate approver |
| Fee management | fee plan → assignment → installments → payment (cash: RECEIVER; online: Razorpay order) → adjustments (discount, waiver) → receipt | FEE_MANAGERS. No second approver for discounts/waivers |
| Exam | create exam → papers → marks entry → publish (manager) → results to learners | staff enter, managers publish |
| Staff leave | staff request → manager approve/reject; quota override needs a note | managers. **Self-approval possible** |
| Hostel pass | student requests → staff approve/reject/return | staff. Self-approval blocked (requester must be a student) |
| Transport | route → stops → assignment → boarding logs. Assignment creates a fee plan entry | managers edit; staff read |
| Parent link | manager links; parent-minted child auto-links | managers; parent |
| Privacy request | any member creates → manager decides | managers |
| HR / payroll | **Not implemented**. No salary or payroll fields exist | — |
| Communication | announcements, notice reads, WhatsApp contacts/campaigns/messages/webhooks, mail jobs | managers/staff. Automation rules, dispatch and outbox tables are unused |

Not found: a student admission-to-enrolment flow beyond the admissions pipeline, and faculty payroll. Those are documented as missing rather than assumed.

---

## F. Database relationship map

Campus tables, grouped as in the data model audit (`docs/CAMPUS_DATA_MODEL_AUDIT.md`). Confirmed by the model review; not checked against the live database.

| Entity | Table | Scope | Keys |
|---|---|---|---|
| Users | `users` | global | `role` is a free string |
| Roles | `user_roles` (global); `users.role`; `institution_members.role` | — | **No roles table**; role values are strings and constants in code |
| Permissions | — | — | **No permissions table**. Only `platform_tenant_memberships.permissions` JSON, which is not used for Campus authorization |
| Campuses | `institutions` (`tenant_id` nullable FK to `platform_tenants`) | root | slug unique |
| Membership | `institution_members` | per campus | `UNIQUE(institution_id, user_id)` |
| Students | — | — | **No students table.** Students are `institution_members` rows plus `campus_learner_profiles` |
| Staff/teachers | — | — | **No staff table.** Campus teachers (membership `teacher`) are `institution_members` rows. `campus_events.teacher_id` points at `institution_members.id` |
| Courses | `courses` (LMS, global); `institution_courses` (link); `campus_learning_courses` (Campus-only) | — | LMS course has no `institution_id` |
| Batches | `institution_batches`, `institution_batch_members` | per campus | `UNIQUE(institution_id, name, academic_year)` |
| Departments | — | — | **No table.** `department` is free text on members, invites, batches and admission programs |
| Academic years | — | — | **No table.** `academic_year` is a string on several tables. `campus_terms` has dates, no year link |
| Terms | `campus_terms` | per campus | dates only |

Integrity (Reported, model review):
- No ORM relationships on campus, institution or tuition tables.
- No composite foreign keys. Cross-campus links (for example `campus_attendance.batch_id` and `member_id`) are enforced only by code.
- No `ondelete` in campus tables (except `institutions.tenant_id` RESTRICT). Default is NO ACTION.
- Missing uniqueness: `campus_transport_assignments` and `campus_hostel_allocations` have no unique constraint on the active row.
- Unindexed lookups: `campus_scores.member_id`, `campus_transport_logs.member_id`, `campus_transport_logs.institution_id`.
- `ensure_schema()` in `database.py` does not add `institutions.tenant_id` (Reported; the model declares it nullable).
- Unused tables (no references in `backend/app` outside the model file): `institution_automation_rules`, `automation_dispatches`, `communication_outbox`, `campus_whatsapp_contacts` (referenced only by migrations and one test), `communication_profiles` (user-level, not Campus).

---

## G. Hidden components and feature flags

- **Feature flags:** none gate any Campus screen (Reported; no `VITE_*` or `import.meta.env` in Campus files). The only Campus-related conditional is chunked upload import (`main.py:55-59`).
- **Entitlements:** `DEFAULT_INSTITUTION_ENTITLEMENTS` seeds a `campuses: 1` quota (`platform_tenant_service.py:25-29`). `is_entitled` has **no call sites** in `backend/app` (Reported). The runtime plan limit is therefore not enforced.
- **Plan IDs:** `CAMPUS_CAMPUS_PLAN_ID` and `CAMPUS_ENTERPRISE_PLAN_ID` (`campus_billing.py:21`) are not in `env.example`. Unset, every campus is "starter" (Reported).
- **Demo data in production bundle:** `api/campus-os.ts:718, 797-870` contains demo applications, programs, intakes, fee summary and aging. No caller passes `demo` today (Reported), but the data ships in the bundle.
- **Mock payments:** `routers/orders.py:209-212` completes a `payment_method="mock"` order instantly. Guarded by a check that rejects it when the amount is above zero (Reported; the full guard body was not read). `services/payment_service.py:31-65` has no callers.
- **Unfinished:** image resizing TODO (`main.py:1262`; every image redirects to one URL), password history not implemented (`core/auth_security.py:291`), `video_progress` legacy (`routers/progress.py:12`).
- **Unused client functions (Reported, no production caller):** `recordFeeAdjustment`, `saveWhatsAppConsent`, `removeWhatsAppConsent`, `updatePaper`, `updateBlock`, `saveRooms`, `updateRoute`, `linkParentChild`, `unlinkParentChild`. The backend route for `recordFeeAdjustment` was not found.
- **Backend routes without a frontend caller (Reported):** admissions offer POST and offer PDF GET (`routers/admissions.py:274, 287`).
- **Alternate entry points:** `main_simple.py`, `main_test.py`, `main_payment_test.py`, `main_email_test.py`, `main_frontend_integration.py`. Production runs `app.main:app` (`supervisord.conf:7`). `core/config_broken.py` and `migration/legacy_extractor.py` exist.

---

## H. Security audit

### H1. Permission gaps

| # | Finding | Evidence | Status |
|---|---|---|---|
| 1 | Any authenticated non-admin account can open the Campus shell. Only the backend membership check stops data access. | `campus-route.tsx:25-27` | Confirmed (frontend). Backend coverage **Uncertain** |
| 2 | Overview payload (members, invites, activity, plan requests) is sent to every member, students included. UI hides it; API does not | `institutions.tsx:216-220` | Reported |
| 3 | Student emails returned to every Camp-ID creator (teachers, parents) through `list_students`. Overview returns emails only to managers | `institution_service.py` (`list_students`, `"email": u.user_email`) | Confirmed |
| 4 | Teachers see Revoke invitation | `institutions.tsx:803-846` | Reported |
| 5 | Managers can approve their own leave | `campus_staff.py:288-290, 329` | Reported |
| 6 | Tuition discounts and waivers need no second approver | `tuition_service.py:915-916` | Reported |
| 7 | Admissions stage changes and conversion have no separate approver | `admissions_service.py:577-580, 714-717, 831-834` | Reported |
| 8 | Guardian access request checks `verified` but not the role | `routers/parents.py:189-209` | Reported |
| 9 | Campus-admin CRM endpoints (`list_leads`, `set_lead_status`) use `require_admin`, which admits LMS admin and superadmin, not camp_superadmin | `campus_growth.py` ~60-80 | Reported |
| 10 | Public lead intake and `/plans` need no login | `campus_growth.py:45, ~50-58` | Reported (intentional intake, confirm) |

### H2. Duplicate and inconsistent roles

- `parent` (LMS, Campus `camp_parent`) mismatch: **confirmed by test** in `backend/tests/test_institutions.py` (`test_camp_parent_linked_to_child_can_view_child_fee_account`, marked xfail strict). A camp_parent linked through `ParentStudent` cannot see the child's fee account, because `_can_view_assignment` (`tuition_service.py:574-603`) checks `user.role == "parent"` and the LMS `ParentLinkRequest` table. `tuition_service.py:590, 614, 1241` compare `user.role == "parent"`. Campus parents have `camp_parent`, so these branches likely fail for them. `campus_exams.py`, `campus_transport.py` and LMS `routers/parents.py`, `routers/mastery.py`, `services/parent_portal.py` show the same pattern (Reported). **Needs a test to confirm.**
- `STAFF` means different sets in two files (`institution_service.py:26`, `exam_paper_service.py:15`).
- `ADMIN_ROLES = (admin, superadmin)` is copy-pasted in six or more router and service files.
- Platform tenant (LMS side) roles include both `teacher` and `instructor`, and both `student` and `learner`.
- `CAMP_ONLY_ROLES` is unused.

### H3. Unused or dead permissions and code

- `CAMP_ONLY_ROLES` (`institution_service.py:54`).
- Dead admin branch in Open editor (`institutions.tsx:1002`), since CampusRoute redirects admin.
- Unreachable "manager" layout key (`campus-nav.ts:25` vs `133`).
- Unused `is_entitled` (platform entitlements not enforced).

### H4. Unauthorized access paths

- **Frontend guard gap:** LMS student and instructor accounts reach `/institutions`, and from there the Campus shell (`campus-route.tsx`). Backend returns 404 for non-members (`institution_service.scope`), so the practical risk depends on the membership check holding everywhere. Not verified endpoint by endpoint.
- **LMS pages reachable by Campus accounts:** about 25 routes with bare `ProtectedRoute` (listed in section B). `camp_teacher` and `camp_parent` accounts get the LMS student navigation on `/profile` and `/settings` (`RoleLayouts.tsx` has no `camp_` case; Confirmed by grep).
- **`/parent`** (LMS parent dashboard) is reachable by any signed-in account (`App.tsx:1566-1573`).
- **Login redirect** honours any `from` path (`login-form.tsx` ~88-101).
- **Mock payment** endpoint exists in production code, guarded only by the amount check.
- **Admin route guards:** no per-route `requiredRole` for `/admin/*` was found (Uncertain); `/superadmin/*` uses `requiredRole="superadmin"`.
- **Backend superadmin:** `require_superadmin` accepts only LMS `superadmin`, not `camp_superadmin` (`auth_service.py:204-213`), which is the intended separation.

### H5. Orphan pages and routes

- Orphan frontend pages: `pages/quiz.tsx`, `pages/instructor/create-course.tsx`, `pages/server-down.tsx`.
- Orphan backend routes: admissions offer POST and offer PDF GET (no frontend caller).
- Orphan client functions: section G list.

---

## I. Recommendations

### I1. Missing roles

- No **finance** or **warden** membership role exists, but Finance and Hostel pages are gated by owner/admin and staff only. Decide whether a finance or warden role is needed, or whether owner/admin cover it.
- No **driver** role; driver is free text on transport.
- No **HR / payroll** role or data. Leave is the only HR feature.
- No **parent** account for LMS-side Campus parents; `camp_parent` exists but is not matched by the code (H2).

### I2. Duplicate roles

- Merge `teacher`/`instructor` and `student`/`learner` in the platform tenant, or document why both exist.
- Replace copy-pasted `ADMIN_ROLES` with one constant.
- Rename one of the two `STAFF` constants.
- Delete `CAMP_ONLY_ROLES` or use it.

### I3. Permission issues (priority order)

1. Fix the parent role check: compare against `camp_parent` in Campus paths (`tuition_service.py:590, 614, 1241`, exam and transport equivalents). Add a test first.
2. Restrict `list_students` emails to managers, matching the overview endpoint.
3. Block self-approval of leave (`approver != requester`).
4. Restrict the overview payload to managers, or return only the caller's own section data.
5. Hide Revoke invitation from teachers at the API as well as the UI.
6. Add a second approver or a threshold for fee discounts and waivers (business decision).
7. Require `role` (not only `verified`) for guardian access requests (`routers/parents.py:189-209`).

### I4. Navigation improvements

- Gate `CampusRoute` on the Campus roles: allow only `camp_*` account roles (and LMS users only when they hold a membership), and redirect the rest.
- Make `AutoRoleLayout` return a Campus sidebar for `camp_*` accounts, not the LMS student nav.
- Remove or redirect the unreachable students panel for owner/admin (or add it to their sidebar).
- Fix the dead parent "Open courses" link and the `/institutions/abc` non-numeric id.
- Remove the dead admin branch in Open editor.

### I5. Security risks (priority order)

1. Campus accounts reaching LMS pages with no role check (about 25 routes, plus `/parent`).
2. Student email exposure to Camp-ID creators (`list_students`).
3. Frontend Campus shell open to all LMS accounts. Confirm every Campus endpoint enforces membership.
4. Database does not enforce campus separation (no composite keys). A single bad write can cross campuses.
5. Mock payment endpoint in production. Confirm it is disabled in production configuration.
6. Demo data shipped in the production bundle (`api/campus-os.ts`).
7. Public lead intake and `/plans` endpoints: confirm rate limiting.
8. Plan limit not enforced at runtime (`is_entitled` unused).

---

## J. Missing documentation report

| Missing or unverified item | Why it matters |
|---|---|
| Live database schema and row counts | Every data statement here is from the code only |
| Backend membership check for every Campus endpoint | Only a sample was checked; the frontend guard is wide open |
| The mock-payment guard body (`orders.py:172` onward) | Decides whether mock payments are reachable |
| Whether `recordFeeAdjustment` has a backend route | Client exists with no caller |
| Campus login behaviour for `camp_*` accounts on LMS login | Documented as blocked in code comments; no endpoint found that enforces it |
| `ADMIN_ROLES` constants in services outside the reviewed set | Possible further copies |
| Per-route role checks on `/admin/*` | Not found in reviewed files |
| Whether `/server-down` is served by nginx | Affects error page behaviour |
| Campus frontend tests (`campus-sections.test.ts`, `campus-nav.test.ts`) against current code | Not compared |
| Payroll, staff salary, warden, driver role definitions | Not present; only mentioned in a non-goal in `docs/superpowers` |
| Full section-by-section review of Learning, Pilot, Tools, Hostel, Transport and Resources components | Checked by grep for role branching only |
| Dynamic URL building for API calls | Only literal paths were matched |
| Whether any caller passes the `demo` prop | Only the reviewed files were searched |

---

## K. Uncertainties (kept separate, as requested)

1. Whether the Campus backend enforces membership on every endpoint (sampled, not exhaustive).
2. Whether `camp_parent` is ever matched by the parent-role branches in practice (needs a test).
3. Whether a camp_superadmin has a membership row in each campus or is only the stand-in owner (frontend cannot tell).
4. Whether the frontend `/admin/*` routes have any role guard (not found in the reviewed files).
5. Whether the nginx setup serves `/server-down` itself.
6. Whether `is_entitled` is reached through a dynamic import (no match found).
7. Whether any `campus_*` table has data that contradicts the code's assumptions (live database not inspected).
8. Some line numbers in the reviews are approximate (marked `~`).
