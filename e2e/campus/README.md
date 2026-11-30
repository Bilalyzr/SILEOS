# Campus end-to-end suite

Drives a real institution owner and the three Campus roles in separate browsers against the dev site
(`https://sileos.sashainfinity.com`). Each step is recorded PASS, FAIL or SKIP with evidence (screenshot and page text on
failure) and the run keeps going after a failure so one problem does not hide the next.

| Step | Checks |
|---|---|
| C01–C04 | Owner signs in at `/campus/login`, lands on the Campus dashboard, creates the institution, sees all 18 sections; the server confirms |
| C05–C09 | Owner creates a Camp-Teacher, Camp-Student and Camp-Admin ID (password shown once), a duplicate email is refused, People lists all three |
| C10–C12 | Owner creates a batch and adds the Camp-Student; the server confirms roles, status and batch membership |
| C13–C15 | Camp-Teacher signs in, sees exactly 14 sections, manager sections are closed, sees the batch, cannot create IDs |
| C16–C20 | Camp-Student signs in, sees exactly 12 sections, staff and manager sections are closed, sees the batch, is kept out of the LMS dashboard and out of another institution |
| C21–C23 | Camp-Admin signs in with all 18 sections, cannot create another Camp-Admin, cannot create institutions |
| C24 | The server counts four members (owner plus three IDs) |

## Running it

```bash
bash e2e/campus/run.sh
```

It creates a throwaway owner, runs the suite in the Playwright image, copies `report.json` to `/tmp/campus_report.json`
(failure screenshots to `/tmp/campus_shots/`) and then removes everything it made with
`e2e/live-class/cleanup_campus_check.py` (institutions named `Campus flow check %`, users `campchk-%` and the Camp IDs
created inside them). It never prints passwords. Exit code 0 means every step passed.

The site allows 5 sign-ins per address per 5 minutes and the suite uses 4, so wait 5 minutes between runs.
