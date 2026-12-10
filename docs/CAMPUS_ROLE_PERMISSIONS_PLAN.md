# Campus Management: Role-Based Access Plan

Scope: SILEOS Campus module only (`/campus`, `/campus/login`, `/institutions/...`). Not the LMS.
Status key: **Enforced** = already checked by backend code today. **Proposed** = recommended rule, to confirm before building.
**2026-12-03 role structure:** the platform role was renamed `camp_superadmin`, institution creation became exclusive to it, a `camp_parent` account role was added, and Teachers/Parents may now create and manage student Camp IDs. The matrices below reflect the implemented state.

## 1. Roles

| Role | Account type | What it is |
|---|---|---|
| Campus Superadmin | Platform account role `camp_superadmin` (created by `backend/scripts/create_camp_superadmin.py`; the old `campus_admin` role is renamed on startup) | The only account that may create institutions. Acts as Owner in every campus (stand-in, never a member row), oversees all campus-level accounts, runs the plan queue and billing recovery. |
| Owner | Institution membership `owner` — the first Camp-Admin minted in a campus without a human owner becomes the Owner | Full control of one campus. |
| Admin | Membership `admin` (account role `camp_admin` when created via "Create Camp IDs") | Runs day-to-day operations. Cannot do owner-only actions. |
| Teacher | Membership `teacher` (account role `camp_teacher`) | Teaches and records for their own batches; creates and manages student Camp IDs. |
| Parent | Membership `parent` (account role `camp_parent`) | Manages only its own linked children's Camp IDs. Never mirrored into the platform tenant. |
| Student | Membership `student` (account role `camp_student`) | Sees and does only their own things. |
| Manager | Membership `manager` (account role `camp_manager`) | Runs daily operations — admissions, people, batches, exams, staff leave, finance oversight, hostel, transport, campaigns. No Settings, Plan or Trust. |
| Finance | Membership `finance` (account role `camp_finance`) | The fee office: fee plans, assignments, payments, cash desk, reminders, collection reports — plus hostel-fee reads. |
| Hostel Warden | Membership `warden` (account role `camp_warden`) | Hostel blocks, rooms, allocations, out-passes and visitors for its own blocks. |
| Transport | Membership `transport` (account role `camp_transport`) | Transport routes, stops, assignments and boarding. |

Rules that hold for every role (Enforced):
- Access is per institution. A role in one campus gives nothing in another.
- Camp accounts (`camp_*`, `camp_superadmin`) see only the Campus dashboard, never LMS pages.
- LMS admins/superadmins have no automatic Campus access.
- **Only the Campus superadmin can create institutions.** No "Create institution" button for anyone else; the API answers 403.
- Camp ID hierarchy (Enforced): Owner → everything (Camp-Admin, Manager, Camp-Teacher, Camp-Parent, Camp-Student, Finance, Warden, Transport). Admin → Manager, Camp-Teacher, Camp-Parent, Camp-Student, Finance, Warden, Transport. Manager → Camp-Teacher, Camp-Parent, Camp-Student, Finance, Warden, Transport. Teacher → Student. Parent → Student (and the minted student is linked as its own child). Only the Owner mints a Camp-Admin or a Manager.
- The first Camp-Admin minted in a campus without a human owner becomes that campus's Owner.

Permission groups used below: **Owner only** = `("owner",)`. **Managers** = Owner + Admin. **Staff** = Owner + Admin + Teacher. **Camp ID creators** = Staff + Parent. **Everyone** = any member (data filtered to what that person may see).

## 2. Page access matrix

V = view, – = hidden/blocked, "own" = only own records.

| Page (sidebar) | Student | Teacher | Parent | Admin | Owner | Basis |
|---|---|---|---|---|---|---|
| Overview | V (own summary) | V (my batches) | V | V (campus) | V (campus) | Everyone |
| Today | V | V | – | V | V | Everyone except parent |
| Daily campus | V (own) | V | – | V | V | Everyone except parent |
| Admissions | – | – | – | V | V | Enforced in UI (manager only) |
| Finance | V (own fees) | – | – | V | V | Proposed: teachers hidden |
| People | – | V | – | V | V | Enforced (staff only) |
| My students | – | V (institution students) | V (own children only) | – (uses People) | – (uses People) | Enforced: new 2026-12-03 endpoint |
| Batches | V (own) | V (own) | – | V | V | Everyone except parent, filtered |
| Courses | V (assigned) | V | – | V | V | Everyone except parent, filtered |
| Progress (reports) | V (own) | V (own batches) | – | V | V | Enforced: report rows scoped by role |
| Academics (calendar, timetable) | V | V | – | V | V | Everyone except parent |
| Exams | V (own) | V | – | V | V | Everyone except parent; staff create |
| Staff (leave, duty) | – | V (own leave) | – | V | V | Enforced (staff only) |
| Transport | V (own route) | V | – | V | V | Everyone except parent; managers edit |
| Hostel | V (own room) | V | – | V | V | Everyone except parent; managers edit |
| Resources | V | V | – | V | V | Everyone except parent |
| Plan & usage | – | – | – | V | V (only Owner can request a plan) | Enforced |
| Settings | – | – | – | V | V | Enforced (manager only) |
| Trust & integrations | – | – | – | V | V | Enforced (manager only) |
| Create Camp IDs (button) | – | V (students only) | V (students only) | V (not Camp-Admin) | V | Enforced: CAMP_ID_HIERARCHY |
| Platform plan queue / billing reconcile | – | – | – | – | Camp superadmin only | Enforced |

## 3. Actions by role

### Student
- View: own profile, batches, assigned courses, timetable, exam schedule and results, own attendance, own fees, transport route, hostel room, announcements, resources.
- Do: submit/attend assigned work, view receipts, raise own requests (Proposed).
- Cannot: see other students, edit any record, see staff pages, admissions, settings, billing.

### Teacher
- View: People, own batches and their students, courses, progress for own batches, own leave and duty, My students (all institution students).
- Do (Enforced as Staff): connect an available course to the campus, create exams and draft papers (publishing is Owner/Admin only), download the progress CSV, mark attendance and enter marks for own batches, post to the daily campus feed, apply for leave, edit own notes and learning items. **New (2026-12-03): create student Camp IDs and reset student passwords.**
- Cannot: invite or remove members, create teacher/parent/admin Camp IDs, create batches, assign courses to batches, change fees, transport, hostel, settings, plan; edit learning/pilot items created by others (Enforced: only creator or managers edit).

### Parent (new, 2026-12-03)
- View: Overview and My children — the Camp-Student IDs linked to it. A parent mints a student and is linked to it automatically; managers link existing students.
- Do: create student Camp IDs; reset the password of its own linked children.
- Cannot: see or manage unlinked students, other campus roles, campus-life pages (batches, courses, exams, transport, hostel, finance…), any administrative setting. Parents are not mirrored into the platform tenant.

### Admin
- Everything a Teacher can do, plus (Enforced as Managers): invite members, create Camp-Teacher/Camp-Parent/Camp-Student IDs, change member roles and status (cannot touch Admin rows, owner-only), create batches, add members to batches, assign courses to batches, manage admissions, finance, transport, hostel (including wardens), staff leave approval, settings, integrations/trust, control-plane items. **New: link/unlink a Camp-Parent to a Camp-Student.**
- Cannot: create or demote a Camp-Admin, request or change the plan, create institutions, transfer or delete the campus.

### Owner
- Everything an Admin can do, plus (Enforced): create Camp-Admin IDs, manage Admin members, request plan upgrades.
- Proposed additions: transfer ownership, delete/archive the campus, view audit log in full, billing details.

### Campus Superadmin
- Creates institutions (exclusive). Acts as Owner in every campus without a member row, oversees every campus-level account, approves the plan queue, runs billing reconcile. Cannot be an LMS admin; lives only in Campus.

## 4. Action matrix

| Action | Student | Teacher | Parent | Admin | Owner |
|---|---|---|---|---|---|
| View own data | Y | Y | Y | Y | Y |
| View all students | N | Y | Own children | Y | Y |
| Create student Camp ID | N | Y | Y | Y | Y |
| Reset student password | N | Y (any student) | Y (own children) | Y | Y |
| Link parent ↔ student | N | N | N | Y | Y |
| Mark attendance | N | Own batches | N | Y | Y |
| Create exam / enter marks | N | Y | N | Y | Y |
| Publish / unpublish exam | N | N | N | Y | Y |
| Connect course | N | Y | N | Y | Y |
| Assign course to batch | N | N | N | Y | Y |
| Create batch / add batch members | N | N | N | Y | Y |
| Invite member | N | N | N | Y | Y |
| Create Camp-Teacher / Camp-Parent / Camp-Student | N | Student only | Student only | Y | Y |
| Create Camp-Admin | N | N | N | N | Y |
| Change member role/status | N | N | N | Y (not admins) | Y |
| Admissions, finance, fees | N | N | N | Y | Y |
| Transport, hostel edit | N | N | N | Y | Y |
| Approve staff leave | N | N | N | Y | Y |
| Settings, integrations | N | N | N | Y | Y |
| Request plan change | N | N | N | N | Y |
| Create institution | N | N | N | N | Camp superadmin only |
| Delete/transfer campus | N | N | N | N | Y (Proposed) |

## 5. How it is enforced

1. **Backend (source of truth):** every Campus endpoint calls `institution_service.scope(db, institution_id, user, roles)` with `MANAGERS`, `STAFF`, `CAMP_ID_CREATORS` or `("owner",)`. A non-member or wrong role gets 403/404. Institution creation checks `INSTITUTION_CREATORS` (superadmin only). The Camp ID hierarchy lives in `CAMP_ID_HIERARCHY`.
2. **Account separation:** Camp roles blocked from LMS routes by `CampusRoute` and role routing; LMS roles blocked from `/institutions`.
3. **Frontend:** sidebar items flagged per role (`sectionsForRole`); the Create-institution and Create-Camp-IDs buttons render only for the roles that may use them. Hiding is convenience only.
4. **Audit:** member and account changes write audit events (`member.account_created`, `member.password_reset`, `member.parent_linked`, `member.parent_unlinked`).

## 6. Gaps to decide or fix

1. Finance visibility for Teacher and Student is inferred from the UI, not confirmed per endpoint. Confirm before sign-off.
2. Parents: `camp_parent` now exists for Campus. The separate LMS `parent` role and `/parents/*` portal keep their own student-approved link flow.
3. Known limit: some LMS API endpoints open to any signed-in user are still reachable directly by Camp accounts. The role checks and routes separate them in the UI but not at the API.
4. No bulk Camp ID creation yet.
5. Owner-only items marked Proposed (transfer, delete, full audit log) are not built.
6. Parents are not mirrored into the platform tenant (no `parent` role in the tenant kernel); they hold no licences, so nothing depends on it today.

## 7. Test coverage

`backend/tests/test_campus_role_permissions.py` (133 tests, all passing on 2026-12-03) checks 23 endpoints across Owner, Admin, Teacher, Parent, Student and a non-member: forbidden roles must get 403, allowed roles must not, outsiders must get 404. It also covers Camp-Admin creation (Owner only), admin-row protection, the platform plan queue (Camp superadmin only), superadmin owner powers, Camp roles being unable to create campuses, and the superadmin-only creation guard (`strict_institution_creation`). `backend/tests/test_institutions.py` adds the hierarchy (each actor × each Camp ID kind), the first-Camp-Admin-becomes-Owner rule, parent auto-link on minting, student lists and password resets (teacher any student, parent own children) and manager-only parent↔student linking. Not yet covered: finance, admissions, academics, resources and learning endpoints.

## 8. Delivery plan

| Step | Work | Output |
|---|---|---|
| 1 | Confirm this matrix, resolve section 6 items 1 and 2 | Signed-off matrix |
| 2 | Write a test per cell group (roles × endpoint groups) asserting 200 vs 403 | Backend permission test suite |
| 3 | Fix any endpoint that does not match the matrix | Small backend patches |
| 4 | Align sidebar/button visibility with the matrix | Frontend changes plus tests |
| 5 | Extend `e2e/campus` with Admin, Teacher, Student, Parent blocked-page checks | Browser verification on dev |
| 6 | Build Proposed owner actions if wanted | Transfer/delete/audit view |
| 7 | Update `SILEOS_KNOWLEDGE_BASE.md` | Documentation |
