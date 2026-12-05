# Campus OS: Warden role plan

Date: 2026-12-05. Plan only. Nothing is built yet. Same structure as `docs/CAMPUS_OS_FINANCE_ROLE_PLAN.md`. Companion to `docs/CAMPUS_OS_ROLES_AND_PAGES.md`.

Status key: **Confirmed** = checked in code. **Reported** = found by review, not re-checked. **Proposed** = a choice this plan makes, to confirm.

---

## 1. Purpose

Add a membership role `warden` (account role `camp_warden`) that runs hostel operations for one campus: blocks, rooms, residents, out-passes and visitors. No fee-plan ownership, no campus settings, no people management, no admissions.

Proposed sign-in: a `camp_warden` account, minted by owner or admin, like `camp_teacher`.

---

## 2. What the warden manages

| Service | Endpoints (`routers/campus_hostel.py`) | Who has it today | Proposed for warden |
|---|---|---|---|
| Blocks: list, create, edit | `GET/POST /hostel/blocks`, `PATCH /hostel/blocks/{id}` | list: STAFF; create and edit: MANAGERS (owner, admin) | Yes: list, create, edit (fee amount: decision W2) |
| Rooms (replace list for a block) | `PUT /hostel/blocks/{id}/rooms` | MANAGERS | Yes |
| Occupancy and CSV | `GET /hostel/occupancy`, `occupancy.csv` | STAFF | Yes |
| Allocate bed to a student | `POST /hostel/rooms/{id}/allocations` | MANAGERS | Yes |
| Check out a student | `POST /hostel/allocations/{id}/checkout` | MANAGERS | Yes |
| Out-passes: list | `GET /hostel/passes` | STAFF (any staff, all passes) | Yes |
| Out-passes: approve, reject, return | `POST /hostel/passes/{id}/approve`, `reject`, `return` | STAFF (any staff) | Yes, for blocks the warden covers (decision W3) |
| Visitors: list, log, check out | `GET/POST /hostel/visitors`, `POST .../checkout` | STAFF | Yes |
| Student's own room and pass requests | `GET /hostel/me`, `POST /hostel/passes` | students only | No change |

### 2.1 Not managed by warden

- Fee plans and assignments, payments. Hostel fee amounts flow into the finance system (see section 3). Finance owns collection.
- Transport.
- Campus settings, trust, plan, billing.
- People: invite, change member role, create Camp IDs.
- Admissions, exams, staff leave.

---

## 3. Current gating and the warden field

### 3.1 Facts found in code

| Fact | Evidence | Status |
|---|---|---|
| The block's `warden_member_id` is a plain link to an active STAFF member (owner, admin or teacher). It is validated on create and edit (422 otherwise). | `services/campus_hostel.py:131, 157`; column `models/campus_hostel.py:29` | Confirmed |
| `warden_member_id` is **not used for authorization**. Pass decisions check STAFF, not "this block's warden". | `services/campus_hostel.py:328-345` (`decide_pass` scope STAFF) | Confirmed |
| Any teacher can approve or reject any student's out-pass, in any block. | `services/campus_hostel.py:329, 345` | Confirmed |
| Creating a block with a fee amount creates a fee plan (`HOSTEL`), and allocating a bed creates a fee assignment. | `services/campus_hostel.py:138-145`; `campus_transport._ensure_fee_plan`, `_assign_fee` | Confirmed |
| Students can request a pass only when they hold an active allocation. | `services/campus_hostel.py:287-296` | Confirmed |
| Hostel page is visible to every membership except parent. Edit actions are manager-only in UI. | `pages/institutions.tsx:108`; audit section B | Reported |

### 3.2 What has to change

| Code | Today | Change |
|---|---|---|
| `institution_service.py` | No `warden` membership. `STAFF = (owner, admin, teacher)` | Add `WARDEN_OPS = (owner, admin, warden)` for block, room, allocation and checkout |
| `campus_hostel.py` `create_block`, `update_block`, `put_rooms`, `allocate`, `checkout` | `MANAGERS` | Use `WARDEN_OPS` |
| `campus_hostel.py` `create_block`, `update_block` warden check | `warden.role in STAFF` | Accept `warden` as well (or require the warden role, decision W1) |
| `campus_hostel.py` `decide_pass`, `mark_returned`, `list_visitors`, `log_visitor`, `visitor_checkout`, `occupancy` | `STAFF` | Use `WARDEN_OPS` for warden; teacher behaviour per W4 |
| `schemas/institution.py` | `InviteCreate.role`, `CampAccountCreate.role`, `MemberUpdate.role` literals | Add `warden` |
| `CAMP_ACCOUNT_ROLES` | No warden | Add `"warden": "camp_warden"` |
| `CAMP_ID_HIERARCHY` | — | Owner and admin mint warden (Proposed, W5) |
| Frontend `pages/institutions.tsx:108` | Hostel visible to all except parent | Hostel visible to warden; manager-only UI stays for edit |
| Frontend `utils/campus-nav.ts` | — | Add `warden` layout: Overview, Today, Daily · Hostel (Blocks, Rooms, Residents, Passes, Visitors, Occupancy) · Resources |

No database migration is needed. `institution_members.role` is text with no check constraint (Reported), and `users.role` is `String(50)`.

---

## 4. Permissions to add

| Action | Warden | Notes |
|---|---|---|
| View blocks, rooms, occupancy, CSV | ✓ | |
| Create or edit block and rooms | ✓ | Fee amount: decision W2 |
| Allocate bed, check out | ✓ | Creates or ends the fee assignment through the existing hostel link |
| Approve, reject, return passes | ✓ for its blocks (W3) | Teacher behaviour per W4 |
| Log and check out visitors | ✓ | |
| Campus fee plans, payments, adjustments | ✗ | Finance |
| Transport | ✗ | |
| Settings, trust, plan, billing | ✗ | |
| Invite members, change roles, Camp IDs | ✗ | |
| Admissions, exams, staff leave | ✗ | |

---

## 5. Frontend changes

1. `pages/institutions.tsx`: make Hostel visible to `warden`. Keep manager-only edit buttons for owner and admin only, unless W2 gives warden the edit rights.
2. `utils/campus-nav.ts`: new `warden` layout (section 3.2).
3. Pass queue: a visible count of pending passes on the overview for warden (already exists as `pending_pass_count`, Reported).
4. Tests in `campus-sections.test.ts` and `campus-nav.test.ts`.

---

## 6. Backend tests (new file `backend/tests/test_campus_warden_role.py`)

| Test | Expected |
|---|---|
| Warden creates block, edits rooms, allocates bed, checks out | 200 / 201 |
| Warden approves, rejects, returns a pass (in a covered block) | 200 |
| Warden logs and checks out a visitor | 201 / 200 |
| Warden cannot change fee plans, payments, adjustments | 403 |
| Warden cannot invite members, change roles, mint Camp IDs, touch settings or plan | 403 |
| Warden cannot approve leave or admissions | 403 |
| Student requests pass only when allocated; other students cannot see it | 200 / 409 / 404 |
| Block warden field accepts only the warden role (W1) | 422 otherwise |
| Teacher pass decision follows W4 | per decision |
| Outsider or another campus's warden | 404 |

Also run the existing `test_campus_role_permissions.py` and `test_institutions.py` after the change.

---

## 7. Release steps

1. Check the live database: `SELECT role, COUNT(*) FROM institution_members GROUP BY role;` (no `warden` rows yet).
2. Dev first: create a `camp_warden` test account, verify each row of section 4 through the API, then the UI.
3. Backend suites in the container, then the frontend tests.
4. Update `SILEOS_KNOWLEDGE_BASE.md` and `CAMPUS_OS_ROLES_AND_PAGES.md`.
5. Commit and push only when you say so.

---

## 8. Decisions (confirm before building)

| # | Question | Recommendation |
|---|---|---|
| W1 | Should a block's warden be a warden role only, or any staff member (today: owner, admin, teacher)? | Warden role only, for new blocks. Keep existing links until reassigned |
| W2 | Can the warden set hostel fee amounts (which create fee plans), or only finance? | Warden sets the room and block data; fee amount stays with owner, admin or finance |
| W3 | Pass approval: any warden for any block, or only the block's own warden? | The block's own warden; owner and admin can override |
| W4 | Should teachers keep pass approval rights after the warden role exists? | Keep as a fallback until every block has a warden, then remove |
| W5 | Who mints a `camp_warden` account: owner only, or owner and admin? | Owner and admin, like Camp-Teacher |
| W6 | Membership name: `warden`, or `hostel_warden`? | `warden` for membership and `camp_warden` for the account, to match the existing pattern |
| W7 | Can a warden see every student's room and pass history, or only the blocks it covers? | Blocks it covers, once W3 is in place |
| W8 | Does the warden also own visitor logs and their checkout? | Yes |

---

## 9. Risks

| Risk | Mitigation |
|---|---|
| `warden_member_id` looks like authorization but is not (today any teacher can decide any pass) | Confirm W3 and W4; add a test that a warden of block A cannot decide a pass in block B |
| Warden gains fee power by accident through the hostel fee link | Test that a warden cannot change a fee amount (W2) |
| Teachers lose pass decisions before every block has a warden | Keep W4 fallback until reassignment is done |
| Hostel page shows edit controls to a warden the server then refuses | Hide edit controls per role, and test the 403 path |

---

## 10. Uncertainties

1. Only the hostel routes and checks listed in section 2 were read in full. Other hostel helpers were not checked.
2. The frontend hostel page gating was taken from the review (Reported). The `pending_pass_count` location was not confirmed.
3. Whether a hostel-related fee plan can be edited directly in the finance area (not checked here).
4. Whether existing blocks on the live database have a `warden_member_id` set (not checked; the live database was not inspected).
