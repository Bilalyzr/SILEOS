# Campus OS: decision record

Recorded 2026-12-05 from the owner's answers in chat. Each entry links to the plan that raised it.

## Answered by the owner

| # | Question | Decision | Source |
|---|---|---|---|
| R1 | Must the owner be a camp_admin account? | **Yes.** Migrate the LMS-admin owner of "green college" (dev) to a camp_admin account. | Roles and pages §10.1 |
| R2 | Who may take cash fee receipts? | **Finance only.** Teachers lose cash receipt rights. | Roles and pages §10.2; Finance D2 |
| R3 | Can a Camp-Parent see its linked child's fee account? | **Yes.** Needs the guardian fix. | Roles and pages §10.3 |
| R4 | Owner and admin cannot open My students. | **Remove the page.** Use People instead. | Roles and pages §10.4 |
| R5 | Can managers approve their own leave? | **No.** Block self-approval. | Roles and pages §10.7 |
| R6 | Can LMS student and instructor accounts sign in at /campus/login? | **Yes (changed 2026-12-09).** /campus/login no longer refuses any account; every signed-in account is sent to /institutions, and the Campus workspace still sends non-Campus accounts to their own home. Previously: only camp_* accounts. | Roles and pages §10.6 |
| R7 | Can students see Plan & usage? | **No.** Hidden; owner and admin only. | Roles and pages §10.5 |
| R8 | Who may revoke a pending invitation? | **Managers only** (owner and admin). | Roles and pages §10.8 |
| F1 | Discounts and waivers | **Finance records; owner approves above a limit.** | Finance D1 |
| F2 | Approval limit | **Any discount over 5,000** (owner approval needed above this amount). | Finance D1 (amount) |
| F3 | Who may mint a Camp-Finance account? | **Owner and admin.** | Finance D3 |
| F4 | Finance page layout | **Sub-tabs.** | Finance D4 |
| F5 | Which student fees may finance see? | **Every student.** | Finance D5 |
| W1 | Hostel block fee amount: who may set it? | **Owner, admin and finance.** The warden sets rooms and beds, not the fee. | Warden W2 |
| W2 | Who decides a hostel out-pass? | **The block's own warden.** Owner and admin may override. | Warden W3 |
| W3 | Teacher pass decisions once wardens exist | **Keep as fallback** for blocks with no warden. | Warden W4 |
| T1 | Transport fee at assignment | **Internal fee call**, limited to the transport fee plan and checked against transport rights. | Transport T3 |
| T2 | Can transport see fee status on the roster? | **No.** Roster shows route, stop and boarding only. | Transport T4 |
| T3 | Driver login | **No.** Driver stays free text on the route. | Transport T5 |
| T4 | Teacher boarding rights | **Yes.** Teachers may record boarding. | Transport T6 |
| P1 | Can teachers see students' email addresses on the students list? | **Yes, keep visible.** No change to the current behaviour. | Raised during the phase 1–5 build (test_institutions.py) |

## Not answered: defaults applied (owner may change)

These were not asked in chat. The recommended default is used until the owner says otherwise.

| # | Question | Default applied |
|---|---|---|
| N1 | Role names (finance, warden, transport and their camp_ accounts) | `finance`/`camp_finance`, `warden`/`camp_warden`, `transport`/`camp_transport` |
| N2 | Who mints a Camp-Warden account (W5) | Owner and admin |
| N3 | Warden visibility of students' rooms and passes (W7) | Only blocks the warden covers |
| N4 | Warden owns visitor logs (W8) | Yes |
| N5 | Who mints a Camp-Transport account (T2 in transport plan) | Owner and admin |
| N6 | Transport sees students' contact details (T7) | No. Stop name only |
| N7 | Discount limit currency | Amount is in the campus currency |

## Not answered: still open

None for phase 1 and phase 2. The remaining open items are the warden and transport plan questions above that use defaults.
