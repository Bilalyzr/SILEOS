# Campus OS page map

Generated from `sectionsForRole` in `frontend/src/pages/institutions.tsx` (the function behind the tab bar and the sidebar). Do not edit the table by hand: run `UPDATE_PAGE_MAP=1 npx vitest run src/pages/__tests__/campus-page-map.test.ts` in `frontend`, and a test fails whenever the table and the app disagree.

**V** = in the sidebar and the tab bar, and it opens. **H** = not offered to that role: typing the URL shows "This section isn’t available" and sends no data requests (checked for every H cell in `institutions-hidden.test.tsx`).

The Campus superadmin acts as owner in every campus, so its column is the owner column. A page that is V still limits what each role sees inside it; see `CAMPUS_OS_ROLES_AND_PAGES.md` for that and `backend/app/services/campus_permissions.py` for the server rules, which are the real enforcement.
<!-- page-map:start -->
| Page (URL tail) | Label | owner | admin | teacher | parent | student | finance | warden | transport | manager |
|---|---|---|---|---|---|---|---|---|---|---|
| `overview` | Overview | V | V | V | V | V | V | V | V | V |
| `today` | Today | V | V | V | H | V | V | V | V | V |
| `daily` | Daily campus | V | V | V | H | V | V | V | V | V |
| `admissions` | Admissions | V | V | H | H | H | H | H | H | H |
| `finance` | Finance | V | V | H | H | V | V | H | H | H |
| `people` | People | V | V | V | H | H | H | H | H | H |
| `batches` | Batches | V | V | V | H | V | H | H | H | H |
| `courses` | Courses | V | V | V | H | V | H | H | H | H |
| `reports` | Progress | V | V | V | H | V | H | H | H | H |
| `academics` | Academics | V | V | V | H | V | H | H | H | H |
| `exams` | Exams | V | V | V | H | V | H | H | H | H |
| `staff` | Staff | V | V | V | H | H | H | H | H | H |
| `transport` | Transport | V | V | V | H | V | H | H | V | V |
| `hostel` | Hostel | V | V | V | H | V | V | V | H | H |
| `resources` | Resources | V | V | V | H | V | V | V | V | V |
| `plan` | Plan & usage | V | V | H | H | H | H | H | H | H |
| `settings` | Settings | V | V | H | H | H | H | H | H | H |
| `trust` | Trust & integrations | V | V | H | H | H | H | H | H | H |
| `students` | My students | H | H | V | V | H | H | H | H | H |
<!-- page-map:end -->
