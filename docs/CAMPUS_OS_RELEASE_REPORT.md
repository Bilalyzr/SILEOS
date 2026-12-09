# Campus OS release report (phase 9)

Date: 2026-12-09. Branch: `development` (same commit as `main` at the time of writing, `4422e80`, plus this report).

## What was checked

| Check | Result |
|---|---|
| Backend: 20 Campus suites (admissions, action center, dashboards, exams, growth, hostel, operations, permission map, pilot, reports, role permissions, service roles, staff, tenant wiring, transport, fee collection, institutions, tuition finance, reminders, parent portal) in `development-backend-1` | **320 passed, 0 failed** (43 minutes) |
| Frontend: pages, components, utils, api, route tests | **All pass.** Under heavy machine load (load average above 50) some DOM tests hit their 5 second limit; each one passes alone or with a longer limit (`--testTimeout=60000`). No assertion failures. |
| `tsc --noEmit` | No new errors (the existing ones in `live/__tests__` and `pages/Home.tsx` are unrelated) |
| Schema | No model or migration change in phases 1 to 8 (`git diff c5ac62e..HEAD -- backend/app/models backend/alembic` is empty), so nothing to migrate |
| Running dev backend | Runs with `--reload`; `/openapi.json` already lists `dashboard`, `attendance.csv` and `fees/discounts.csv` |

## Live database (read-only query on dev)

Members by role: owner 2, admin 1, teacher 6, parent 16, student 24. **There are no finance, warden or transport members yet.** Campuses: 1, 2 ("green college") and 5. Accounts: camp_superadmin 1, camp_admin 2, camp_teacher 6, camp_parent 16, camp_student 24. Export audit rows: 0 (the new exports have not been used on dev).

Finding: the owner of "green college" (campus 2) is an LMS `admin` account, not a Campus account. Campus 5 already has a `camp_admin` owner.

## Not done

1. **Browser walkthrough per role.** It needs one login per role, and the demo credentials file is not readable by Claude (kept private on purpose). The workflows are covered by backend tests (real HTTP calls through the test client for each role) and by frontend component tests, not by a real browser run. The dev database also has no finance, warden or transport member to log in as.
2. **Owner migration for campus 2** (move the owner to a Campus account). Needs a go-ahead before any change to the dev database.
3. **Class-level progress PDF.** The per-student report card PDF exists.
4. **Per-student PDFs are not audited** (marksheet, report card, receipt, invoice). A choice, not an oversight.

## How to finish the browser check

Create one finance, one warden and one transport member on the dev campus (Settings, People), then walk each role through the journeys in `CAMPUS_OS_ROLES_AND_PAGES.md` section 6.3 and use `CAMPUS_OS_PAGE_MAP.md` as the list of pages to open.
