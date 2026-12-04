# Campus end-to-end suite

Drives a real institution owner and the four Campus roles (Camp-Admin, Camp-Teacher, Camp-Parent, Camp-Student) in
separate browsers against the dev site (`https://sileos.sashainfinity.com`). Each step is recorded PASS, FAIL or SKIP
with evidence (screenshot and page text on failure) and the run keeps going after a failure so one problem does not
hide the next. Since the 2026-12-03 role structure only the Campus superadmin may create institutions, so setup.py
provisions the campus through the service as a throwaway camp_superadmin and hands the suite an existing workspace.

| Step | Checks |
|---|---|
| C01–C04 | Owner signs in at `/campus/login`, lands on the Campus dashboard, opens the provisioned institution, sees all 19 sections; the server confirms |
| C05–C09 | Owner creates Camp-Teacher, Camp-Student, Camp-Admin and Camp-Parent IDs (password shown once), a duplicate email is refused, People lists all four |
| C10–C12 | Owner creates a batch and adds the Camp-Student; the server confirms roles, status and batch membership |
| C13–C15 | Camp-Teacher signs in, sees exactly 15 sections, manager sections are closed, sees the batch and mints a student ID (students only) |
| C16–C20 | Camp-Student signs in, sees exactly 12 sections, staff and manager sections are closed, sees the batch, is kept out of the LMS dashboard and out of another institution |
| C21–C23 | Camp-Admin signs in with all 19 sections, can create teachers/parents/students but not another Camp-Admin, cannot create institutions (no button, API 403) |
| C25–C27 | Camp-Parent signs in, sees only Overview + My children, campus-life pages are closed, and manages only its linked child (owner links them, reset password shows the one-time notice) |
| C24 | The server counts six members (owner plus four IDs plus the teacher's student) |

## Running it

```bash
bash e2e/campus/run.sh
```

It creates a throwaway owner and superadmin, provisions the campus, runs the suite in the Playwright image, copies
`report.json` to `/tmp/campus_report.json` (failure screenshots to `/tmp/campus_shots/`) and then removes everything it
made with `e2e/live-class/cleanup_campus_check.py` (institutions named `Campus flow check %`, users `campchk-%` and the
Camp IDs created inside them). It never prints passwords. Exit code 0 means every step passed.

The site allows 5 sign-ins per address per 5 minutes and the suite uses all 5 (owner, teacher, student, admin, parent),
so wait 5–10 minutes between runs.
