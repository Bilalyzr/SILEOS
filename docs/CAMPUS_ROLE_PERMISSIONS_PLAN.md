# Campus Management: Role-Based Access Plan

Scope: SILEOS Campus module only (`/campus`, `/campus/login`, `/institutions/...`). Not the LMS.
Status key: **Enforced** = already checked by backend code today. **Proposed** = recommended rule, to confirm before building.

## 1. Roles

| Role | Account type | What it is |
|---|---|---|
| Owner | Institution membership `owner` (also the platform Campus admin, who gets owner powers in every institution) | Created the campus. One or more per institution. Full control. |
| Admin | Membership `admin` (account role `camp_admin` when created via "Create Camp IDs") | Runs day-to-day operations. Cannot do owner-only actions. |
| Teacher | Membership `teacher` (account role `camp_teacher`) | Teaches and records for their own batches. |
| Student | Membership `student` (account role `camp_student`) | Sees and does only their own things. |

Rules that hold for every role (Enforced):
- Access is per institution. A role in one campus gives nothing in another.
- Camp accounts (`camp_*`, `campus_admin`) see only the Campus dashboard, never LMS pages.
- LMS admins/superadmins have no automatic Campus access.
- Only an Owner can create a Camp-Admin; Owner/Admin can create Camp-Teacher and Camp-Student.

Permission groups used below: **Owner only** = `("owner",)`. **Managers** = Owner + Admin. **Staff** = Owner + Admin + Teacher. **Everyone** = any member (data filtered to what that person may see).

## 2. Page access matrix

V = view, – = hidden/blocked, "own" = only own records.

| Page (sidebar) | Student | Teacher | Admin | Owner | Basis |
|---|---|---|---|---|---|
| Overview | V (own summary) | V (my batches) | V (campus) | V (campus) | Enforced: everyone, content varies by role |
| Today | V | V | V | V | Everyone |
| Daily campus | V (own) | V | V | V | Everyone |
| Admissions | – | – | V | V | Enforced in UI (manager only) |
| Finance | V (own fees) | – | V | V | Proposed: teachers hidden |
| People | – | V | V | V | Enforced (staff only) |
| Batches | V (own) | V (own) | V | V | Everyone, filtered |
| Courses | V (assigned) | V | V | V | Everyone, filtered |
| Progress (reports) | V (own) | V (own batches) | V | V | Enforced: report rows scoped by role |
| Academics (calendar, timetable) | V | V | V | V | Everyone |
| Exams | V (own) | V | V | V | Everyone; staff create |
| Staff (leave, duty) | – | V (own leave) | V | V | Enforced (staff only) |
| Transport | V (own route) | V | V | V | Everyone; managers edit |
| Hostel | V (own room) | V | V | V | Everyone; managers edit |
| Resources | V | V | V | V | Everyone |
| Plan & usage | – | – | V | V (only Owner can request a plan) | Enforced |
| Settings | – | – | V | V | Enforced (manager only) |
| Trust & integrations | – | – | V | V | Enforced (manager only) |
| Create Camp IDs (button) | – | – | V (not Camp-Admin) | V | Enforced |
| Platform plan queue / billing reconcile | – | – | – | Campus admin only | Enforced |

## 3. Actions by role

### Student
- View: own profile, batches, assigned courses, timetable, exam schedule and results, own attendance, own fees, transport route, hostel room, announcements, resources.
- Do: submit/attend assigned work, view receipts, raise own requests (Proposed).
- Cannot: see other students, edit any record, see staff pages, admissions, settings, billing.

### Teacher
- View: People, own batches and their students, courses, progress for own batches, own leave and duty.
- Do (Enforced as Staff): connect an available course to the campus, create exams and draft papers (publishing is Owner/Admin only), download the progress CSV, mark attendance and enter marks for own batches, post to the daily campus feed, apply for leave, edit own notes and learning items.
- Cannot: invite or remove members, create Camp IDs, create batches, assign courses to batches, change fees, transport, hostel, settings, plan; edit learning/pilot items created by others (Enforced: only creator or managers edit).

### Admin
- Everything a Teacher can do, plus (Enforced as Managers): invite members, create Camp-Teacher/Camp-Student IDs, change member roles and status (cannot touch Admin rows, owner-only), create batches, add members to batches, assign courses to batches, manage admissions, finance, transport, hostel (including wardens), staff leave approval, settings, integrations/trust, control-plane items.
- Cannot: create or demote a Camp-Admin, request or change the plan, transfer or delete the campus.

### Owner
- Everything an Admin can do, plus (Enforced): create Camp-Admin IDs, manage Admin members, request plan upgrades.
- Proposed additions: transfer ownership, delete/archive the campus, view audit log in full, billing details.
- The platform Campus admin acts as Owner in every campus and additionally handles the plan queue and billing reconcile.

## 4. Action matrix

| Action | Student | Teacher | Admin | Owner |
|---|---|---|---|---|
| View own data | Y | Y | Y | Y |
| View all students | N | Own batches | Y | Y |
| Mark attendance | N | Own batches | Y | Y |
| Create exam / enter marks | N | Y | Y | Y |
| Publish / unpublish exam | N | N | Y | Y |
| Connect course | N | Y | Y | Y |
| Assign course to batch | N | N | Y | Y |
| Create batch / add batch members | N | N | Y | Y |
| Invite member | N | N | Y | Y |
| Create Camp-Teacher / Camp-Student | N | N | Y | Y |
| Create Camp-Admin | N | N | N | Y |
| Change member role/status | N | N | Y (not admins) | Y |
| Admissions, finance, fees | N | N | Y | Y |
| Transport, hostel edit | N | N | Y | Y |
| Approve staff leave | N | N | Y | Y |
| Settings, integrations | N | N | Y | Y |
| Request plan change | N | N | N | Y |
| Delete/transfer campus | N | N | N | Y (Proposed) |

## 5. How it is enforced

1. **Backend (source of truth):** every Campus endpoint calls `institution_service.scope(db, institution_id, user, roles)` with `MANAGERS`, `STAFF` or `("owner",)`. A non-member or wrong role gets 403/404. This is the security boundary.
2. **Account separation:** Camp roles blocked from LMS routes by `CampusRoute` and role routing; LMS roles blocked from `/institutions`.
3. **Frontend:** sidebar items flagged `manager` / `staff` hide pages; buttons hide when the role lacks the action. Hiding is convenience only.
4. **Audit:** member and account changes write audit events (`member.account_created` etc.).

## 6. Gaps to decide or fix

1. Finance visibility for Teacher and Student is inferred from the UI, not confirmed per endpoint. Confirm before sign-off.
2. Parents: the code references a `parent` role in exams, transport and hostel. It is not in your four roles; decide whether it is in scope.
3. Known limit: some LMS API endpoints open to any signed-in user are still reachable directly by Camp accounts. The role checks and routes separate them in the UI but not at the API.
4. No bulk Camp ID creation yet.
5. Owner-only items marked Proposed (transfer, delete, full audit log) are not built.

## 7. Test coverage

`backend/tests/test_campus_role_permissions.py` (100 tests, all passing) checks 19 endpoints across Owner, Admin, Teacher, Student and a non-member: forbidden roles must get 403, allowed roles must not, outsiders must get 404. It also covers Camp-Admin creation (Owner only), admin-row protection, the platform plan queue (Campus admin only), Campus admin owner powers and Camp roles being unable to create campuses. Building it corrected three assumptions in this plan: the progress CSV is staff-only, exam publishing is Owner/Admin only, and ending a transport assignment is Owner/Admin only. Not yet covered: finance, admissions, academics, resources and learning endpoints.

## 8. Delivery plan

| Step | Work | Output |
|---|---|---|
| 1 | Confirm this matrix, resolve section 6 items 1 and 2 | Signed-off matrix |
| 2 | Write a test per cell group (4 roles × endpoint groups) asserting 200 vs 403 | Backend permission test suite |
| 3 | Fix any endpoint that does not match the matrix | Small backend patches |
| 4 | Align sidebar/button visibility with the matrix | Frontend changes plus tests |
| 5 | Extend `e2e/campus` with Admin, Teacher, Student blocked-page checks | Browser verification on dev |
| 6 | Build Proposed owner actions if wanted | Transfer/delete/audit view |
| 7 | Update `SILEOS_KNOWLEDGE_BASE.md` | Documentation |
