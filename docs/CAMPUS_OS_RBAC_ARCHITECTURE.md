# Campus OS RBAC architecture

Status: 2026-12-10. Describes the code as it is, with the open issues listed in section 7.

## 1. The seven roles

One canonical key per login account (`CampusRoleKey`, `frontend/src/config/roles.ts`).

| Key | Label in config | Session role string | Backend membership role | Landing route |
|---|---|---|---|---|
| `superadmin` | Super Admin | `camp_superadmin` | none (stand-in owner in every campus) | `/admin/dashboard` |
| `admin` | Camp-Admin (Owner) | `camp_admin` (and `owner` normalises here) | `admin` (or `owner`) | `/admin/dashboard` |
| `camp_teacher` | Camp-Teacher | `camp_teacher` | `teacher` | `/teacher/dashboard` |
| `camp_student` | Camp-Student | `camp_student` | `student` | `/student/dashboard` |
| `finance` | Finance Manager | `camp_finance` | `finance` | `/finance/dashboard` |
| `hostel` | Hostel Warden | `camp_warden` | `warden` | `/hostel/dashboard` |
| `manager` | Transport Manager | `camp_manager` | `manager` (runs transport only) | `/transport/dashboard` |

**Decision (2026-12-10): `manager` is the Transport Manager.** It runs routes, assignments and boarding (`TRANSPORT_OPS`, `TRANSPORT_STAFF`) and nothing else. It has no fee, hostel, staff, exam, batch, invitation or people power, and it cannot mint Camp IDs. Its dashboard is the transport dashboard, and its sidebar is the transport workspace only.

The live router still lands Campus accounts on `/institutions` (`utils/role-routing.ts`). The landing routes above are the dedicated workspace dashboards, ready for the switch-over noted in `config/roles.ts`.

## 2. Configuration structure

Client side (the contract both sides must agree on):

| File | What it holds |
|---|---|
| `config/roles.ts` | The seven keys, labels, landing routes, and `normalizeCampusRole()` (alias map from any backend string to a key). |
| `config/permissions.ts` | `CAMPUS_MODULES` and each module's pages and actions. Permission keys are `module.page.action`. `ROLE_PERMISSIONS` gives each role's exact key set. `hasPermission()` is the single check. |
| `config/navigation.ts` | `WORKSPACE_BRANCHES` (one branch per workspace, with items that each carry a route and a permission), the teacher and student portal branches, `branchesForRole()`, and `SECTION_PERMISSIONS` (the key that guards each institution section). |
| `components/layout/CampusWorkspaceShell.tsx` | `itemsForRole()` builds the sidebar. It keeps only the items whose permission the role holds. |
| `auth/rbac/` | `RbacProtectedRoute` (route guard, shows the 403 panel), `PermissionGate` (hides a button), `usePermission`, `resolveLandingRoute`. |
| `App.tsx` | Each workspace route is wrapped in `CampusRoute` (Campus accounts only) and then `RbacProtectedRoute` (permission). |

Server side (the source of truth at runtime):

| File | What it holds |
|---|---|
| `backend/app/services/campus_permissions.py` | Permission groups (`MANAGERS`, `STAFF`, `FEE_OPS`, `WARDEN_OPS`, `HOSTEL_STAFF`, `TRANSPORT_OPS`, ...) and `ENDPOINT_AUDIENCE`: the audience of every campus route. |
| `backend/app/services/institution_service.py` | `scope()` decides membership and role for each request. `CAMP_ACCOUNT_ROLES` maps membership to account role. |
| `backend/app/services/campus_metrics.py` | Dashboard builders per role (`_manager`, `_teacher`, `_learner`, `_guardian`, `_finance`, `_warden`, `_transport`). |

Institution sections (the tab bar inside a campus) are a third, smaller list: `sectionsForRole()` in `pages/institutions.tsx`, based on membership roles and `SERVICE_ROLE_SECTIONS`. It is generated into `docs/CAMPUS_OS_PAGE_MAP.md`.

## 3. How a request is decided

1. Sign-in: `/campus/login` accepts any account (decision R6, changed 2026-12-09). The account is then sent to `/institutions`.
2. Campus routes: `CampusRoute` sends any non-`camp_*` account to its own home.
3. Workspace routes: `RbacProtectedRoute` checks the permission key. A missing key shows the 403 panel with a link back to the role's landing route.
4. Buttons: `PermissionGate` hides a control. This is convenience only.
5. API: each endpoint checks its audience from `campus_permissions.py`. A role outside the audience gets 403, a non-member gets 404.

The backend is the enforcement. Steps 2 to 4 keep the screen honest.

## 4. Adding a page

1. Add the page's permission key to `CAMPUS_MODULES` in `config/permissions.ts`, if it is new.
2. Add the key to each role's set in `ROLE_PERMISSIONS` (the set is built from module lists).
3. Add the item (label, route, permission) to the right branch in `WORKSPACE_BRANCHES` (`config/navigation.ts`). If it is a section inside a campus, add it to `sections` in `pages/institutions.tsx` and to `SECTION_PERMISSIONS`.
4. Add the route in `App.tsx`, wrapped in `CampusRoute` and `RbacProtectedRoute` with that key.
5. Add the endpoint, if any, to `ENDPOINT_AUDIENCE` in `campus_permissions.py`, and to the route test in `backend/tests/test_campus_permission_map.py`.
6. Tests: the route guard and sidebar tests in `frontend/src/auth/rbac/__tests__/seven-role-guards.test.tsx` cover every workspace item automatically. Regenerate the page map with `UPDATE_PAGE_MAP=1 npx vitest run src/pages/__tests__/campus-page-map.test.ts`.

## 5. Adding a chart

Charts on a role's dashboard come from the server, so a chart never shows numbers the server would refuse to send.

1. Add the figure to the role's builder in `backend/app/services/campus_metrics.py` (a tile, a bar, a trend or a funnel). Use the same KPI function as the report or page it summarises, so the numbers match.
2. The response shape is `{tiles, bars, trends, funnels, tables}`. Render it in `frontend/src/components/institutions/RoleDashboard.tsx`; it already handles progress bars, SVG trends, funnels, bars and tables.
3. Tests: `backend/tests/test_campus_dashboards.py` (numbers and role limits) and `frontend/src/components/institutions/__tests__/RoleDashboard.test.tsx` (rendering).

## 6. Test coverage for the seven roles

| Check | File | Count |
|---|---|---|
| Sidebar: finance, Hostel and Manager render only their own items; no duplicates; LMS accounts are not Campus accounts | `frontend/src/pages/__tests__/rbac-seven-roles.test.ts` | 9 |
| Route guard: every sidebar link opens for its role (all seven); cross-role URLs are refused; admin is refused the superadmin-only Administration keys | `frontend/src/auth/rbac/__tests__/seven-role-guards.test.tsx` | 19 |
| Legacy redirects: every `Navigate` in `App.tsx` points at a route that exists | `frontend/src/__tests__/legacy-redirects.test.ts` | 20 |
| Matrix: every campus endpoint, allowed and refused, for the seven roles; outsiders get 404; platform routes are superadmin-only; cross-role URLs get 403 | `backend/tests/test_rbac_seven_roles.py` | see the release run |
| Existing role suites (service roles, dashboards, permission map, reports) | `backend/tests/test_campus_*.py` | 320 across the Campus suites in phase 9 |

## 7. Open issues found while writing this

1. **Resolved (2026-12-10): `manager` is the Transport Manager.** Backend groups (`campus_permissions.py`), the minting hierarchy, the dashboard, and the frontend mirrors (`campus-roles.ts`, `campus-nav.ts`, `CampusServiceOverview`, `sectionsForRole`) were all aligned to it. The `OPERATIONS` group is now the same as `MANAGERS`.
2. **Unknown roles fall back to student.** `normalizeCampusRole()` maps `camp_parent`, `parent`, `instructor` and bare `superadmin` to `camp_student`. A Camp-Parent therefore gets student-level client permissions. The backend still refuses anything it should, but the client guard should not be generous by default. Fix: an explicit `parent` key, and an unknown role should land on a sign-in error, not on a student workspace.
3. **Legacy alias `campus_admin` maps to `superadmin`.** The backend migrates that string to `camp_superadmin` at start-up (`core/database.py:119`), so nothing issues it now. Remove the alias once the migration has run everywhere.
4. **Finance also sees Hostel.** The finance sidebar includes the hostel section (hostel fees), so it is not only its own workspace. This is intentional (decision in `CAMPUS_OS_ROLES_AND_PAGES.md`), but it is more than the request's "only their dedicated items".
5. **Admin and the plan page.** The client config hides `administration.plan` from `admin`. The backend matrix allows admin to view the plan (roles doc §8.2). Pick one.
6. **Two permission systems.** Page keys (client) and endpoint audiences (server) are maintained by hand. Nothing checks that they agree. A check that every route's key is also allowed on its endpoint would catch drift.
7. **`/today`, `/daily-campus`, `/overview` are not routes.** They do not exist in `App.tsx`, so there is no legacy redirect for them. Add redirects only if those URLs were ever public.
