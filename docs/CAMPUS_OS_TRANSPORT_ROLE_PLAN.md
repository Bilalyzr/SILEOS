# Campus OS: Transport role plan

Date: 2026-12-05. Plan only. Nothing is built yet. Same structure as the finance and warden plans. Companion to `docs/CAMPUS_OS_ROLES_AND_PAGES.md`.

Status key: **Confirmed** = checked in code. **Reported** = found by review, not re-checked. **Proposed** = a choice this plan makes, to confirm.

---

## 1. Purpose

Add a membership role `transport` (account role `camp_transport`) that runs the bus service for one campus: routes, stops, student assignments, boarding and rosters. No fee plans, no people management, no campus settings.

Proposed names (T1): membership `transport`, account `camp_transport`, to match `finance` and `warden`.

Who mints it (T2, proposed): owner and admin, like Camp-Teacher.

---

## 2. What the transport role manages

| Service | Endpoints (`routers/campus_transport.py`) | Today | Proposed for transport role |
|---|---|---|---|
| Routes: list | `GET /transport/routes` | STAFF (owner, admin, teacher) | Yes |
| Routes: create, edit (name, vehicle, driver, stops) | `POST /transport/routes`, `PATCH /transport/routes/{id}` | MANAGERS (owner, admin) | Yes |
| Assign student to route | `POST /transport/routes/{id}/assignments` | MANAGERS | Yes |
| End an assignment | `POST /transport/assignments/{id}/end` | MANAGERS | Yes |
| Roster and roster CSV | `GET .../roster`, `.../roster.csv` | STAFF | Yes |
| Record boarding (stop times) | `PUT .../boarding` | STAFF | Yes |
| Student's own route | `GET /transport/me` | students | No change |

### 2.1 Not managed by transport

- Transport fee plans and fee assignments: finance (see section 4, the fee link problem).
- Hostel, people, settings, trust, plan, billing, admissions, exams, staff leave.

---

## 3. Current facts

| Fact | Evidence | Status |
|---|---|---|
| Owner and admin manage routes and assignments; owner, admin and teacher can view rosters and record boarding. | `services/campus_transport.py:217, 241, 278, 308` (MANAGERS); `:170, 325, 344` (STAFF) | Confirmed |
| Assigning a student to a route creates a transport fee plan and a fee assignment, through the tuition service. | `campus_transport.py:100-138` (`_ensure_fee_plan`, `_assign_fee`) | Confirmed |
| The tuition service's `create_plan`, `publish_plan` and `assign_plan` check `FEE_MANAGERS` (owner, admin) internally. | `services/tuition_service.py:126-127, 201-202, 262-263` → `_manager_scope` (`FEE_MANAGERS`) | Confirmed |
| So a transport role that assigns a student would be refused at the fee step (403), unless the fee link is changed. | Follows from the two facts above | Confirmed by reading; not yet run as a test |
| Driver is a free-text field on the route. No driver login. | `campus_transport.py` (route model, earlier audit) | Reported |
| Frontend: "New route" and edit controls are shown only to owner and admin; roster and boarding shown to owner, admin and teacher. | `components/institutions/CampusTransport.tsx:24, 31, 65, 168` | Confirmed |
| Transport page is visible to every membership except parent. | `pages/institutions.tsx` sections (no `roles` on transport) | Confirmed |
| Membership role is text with no check constraint, so `transport` needs no migration. | `models/institution.py:41` | Reported in audit |
| Schemas for invite, Camp ID and member update list roles as literals. | `schemas/institution.py:31, 42, 47` | Confirmed |

---

## 4. The fee link problem (must fix first)

Assigning a student to a route runs `_ensure_fee_plan` and `_assign_fee`. Both call `create_plan`, `publish_plan` and `assign_plan` in the tuition service, which accept only owner and admin. A transport user would therefore be able to start an assignment and then fail at the fee step.

Options (T3, decision):

| Option | What it does | Trade-off |
|---|---|---|
| A. Fee-system service account | The transport assignment runs the fee steps as an internal call that skips the role check, but only for the transport fee plan | Keeps the fee rules in one place. Needs a clear internal entry point |
| B. Add `transport` to `FEE_MANAGERS` | Transport can create any fee plan and assignment | Too broad: transport could then collect or adjust fees |
| C. Transport only sets the route; a fee manager creates the fee | Assignment succeeds without a fee; fee manager adds it later | Two steps; fees can be missed |

Recommendation: **A**. The transport user may assign students, and the fee rules stay in the tuition service, which only the internal link uses. The new internal entry point must check that the actor has `transport` or fee rights for the institution before doing anything.

---

## 5. Permissions to add

| Action | Transport | Notes |
|---|---|---|
| View routes, stops, rosters, roster CSV | ✓ | |
| Create and edit routes and stops | ✓ | Driver name and vehicle are free text (see T5) |
| Assign and end student assignments | ✓ | Fee step per option T3 |
| Record boarding | ✓ | |
| Fee plans, payments, adjustments | ✗ | Finance |
| Hostel | ✗ | Warden |
| Invite members, change roles, Camp IDs | ✗ | |
| Settings, trust, plan, billing | ✗ | |
| Admissions, exams, staff leave | ✗ | |

---

## 6. Changes required

### 6.1 Backend

1. `services/institution_service.py`: add `TRANSPORT_OPS = (owner, admin, transport)` for route edits and assignments; add `TRANSPORT_STAFF = (owner, admin, teacher, transport)` for roster and boarding. Add `"transport": "camp_transport"` to `CAMP_ACCOUNT_ROLES`.
2. `services/campus_transport.py`: `create_route`, `update_route`, `assign_student`, `end_assignment` use `TRANSPORT_OPS`; `list_routes`, `roster`, `put_boarding`, `roster_csv` use `TRANSPORT_STAFF`.
3. `services/campus_transport.py` fee link: implement option T3 (recommended A).
4. `schemas/institution.py`: add `transport` to the role literals at lines 31, 42, 47.
5. `CAMP_ID_HIERARCHY` (`institution_service.py:65-70`): owner and admin mint transport (T2).
6. `CAMP_ID_CREATORS`: unchanged. Transport does not mint Camp IDs.

### 6.2 Frontend

1. `components/institutions/CampusTransport.tsx:24, 31`: add `transport` to the staff list; add it to the manager list for route and assignment edits.
2. `pages/institutions.tsx`: transport section stays visible to transport; hidden from parent as today.
3. `utils/campus-nav.ts`: new `transport` layout: Overview, Today, Daily · Transport (Routes, Rosters, Boarding, Assignments) · Resources. No Finance, Admissions, Plan, Settings, Trust.
4. Tests: `components/institutions/__tests__/campus-transport-hostel.test.tsx` and `utils/__tests__/campus-nav.test.ts`.

### 6.3 Tests (new file `backend/tests/test_campus_transport_role.py`)

| Test | Expected |
|---|---|
| Transport creates and edits a route, with stops | 200 / 201 |
| Transport assigns a student and creates the transport fee (option A) | 201 |
| Transport ends an assignment | 200 |
| Transport views a roster and records boarding | 200 |
| Transport cannot read or change fee plans, payments, adjustments | 403 |
| Transport cannot invite members, change roles or mint Camp IDs | 403 |
| Transport cannot change settings, plan or trust | 403 |
| Transport cannot approve leave or admissions, or decide hostel passes | 403 |
| Student sees only own route; parent sees nothing of transport | 200 / 404 |
| Other campus's transport user | 404 |

Also run `test_campus_role_permissions.py` and `test_institutions.py` after the change.

---

## 7. Release steps

1. Check the live database: `SELECT role, COUNT(*) FROM institution_members GROUP BY role;` (no `transport` rows yet).
2. Dev only first: create one `camp_transport` test account; verify the rows in section 5 through the API, then the UI, including the fee step.
3. Run the backend suites in the container, then the frontend tests.
4. Update `SILEOS_KNOWLEDGE_BASE.md` and `CAMPUS_OS_ROLES_AND_PAGES.md`.
5. Commit and push only when you say so.

---

## 8. Decisions (confirm before building)

| # | Question | Recommendation |
|---|---|---|
| T1 | Names: membership `transport`, account `camp_transport`? | Yes |
| T2 | Who mints a transport account: owner and admin, or owner only? | Owner and admin |
| T3 | Fee step for transport assignments: A (internal service call), B (add to FEE_MANAGERS), or C (fee added later by finance)? | A |
| T4 | Can transport see the students' fee status on the roster (paid or due)? | No. Show only the route and boarding |
| T5 | Driver: keep as free text, or give each driver a login (a new role)? | Keep free text for now; a driver login is a separate decision |
| T6 | Should a teacher keep boarding rights once transport exists? | Yes (already allowed today), so teachers can cover a missed boarding record |
| T7 | Should transport see students' home address or contact details? | Only the stop name, unless you say otherwise |

---

## 9. Risks

| Risk | Mitigation |
|---|---|
| The fee step refuses transport assignments (403), so the assignment half-fails | Fix T3 first; test the full assign flow end to end |
| Transport gains fee power by accident through the internal fee call | Internal call only for the transport fee plan; test that transport cannot list or change other fee plans |
| Transport and warden both touch students' movements, so duplicate records | Keep route/boarding data (transport) separate from hostel passes (warden) |
| Frontend shows edit buttons the server refuses | Hide per role; test the 403 path |

---

## 10. Uncertainties

1. Only the transport routes and the tuition functions listed above were read. Other transport helpers were not checked.
2. Whether the fee step actually fails today for a non-owner, non-admin caller was reasoned from the code, not run as a test.
3. Whether the live database has transport routes with fee plans attached (not checked; the live database was not inspected).
4. Driver fields and their use in boarding reports were not read in full.
