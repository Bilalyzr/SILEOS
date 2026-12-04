# Campus database: fix list

Source: `docs/CAMPUS_DATA_MODEL_AUDIT.md` (2026-12-03). Nothing here is done yet. Each item says what to change, how to prove it, and what needs your decision.

Sizes: **S** under half a day, **M** about a day, **L** several days. Risk is the risk of breaking live data or pages if done carelessly.

## Before starting

- [ ] **0.1 Settle the working tree.** Another session has uncommitted changes in `backend/app/core/database.py`, `backend/app/models/campus_operations.py` and the institution routers, services and schemas (parent role, renamed Campus super admin, Camp ID panel). Every item below edits `database.py` or the models. Get those committed first so the changes don't collide. *(S)*
- [ ] **0.2 Decisions needed from you** (the items marked **DECIDE** below): where SILEOS runs for real (A1), how far to go on campus separation (D2), what deleting a campus should mean (E1), and what to do with the four unused tables (F1).
- [ ] **0.3 Rule for every schema change:** take a database backup or snapshot first, rehearse the change on a throwaway copy, apply it, check it, and keep the way back (the migration's downgrade or the backup). No change goes straight to a live database.

---

## Phase A: Fix the one thing that can break (do first) · Risk: high if skipped

- [ ] **A1. DECIDE: where does SILEOS run for real, and how is its database created?** (migrations, startup schema build, or both). Everything in phase A depends on it. *(you)*
- [ ] **A2. Run the diagnostics on that database** and record the results in the audit report:
  `SELECT column_name FROM information_schema.columns WHERE table_name='institutions' AND column_name='tenant_id';`
  `SELECT to_regclass('platform_tenants'), to_regclass('platform_tenant_memberships');`
  `python -m alembic current` *(S)*
- [ ] **A3. If `institutions.tenant_id` or the tenant tables are missing** (database already at the latest revision):
  - add `ALTER TABLE institutions ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES platform_tenants(id) ON DELETE RESTRICT` and `CREATE INDEX IF NOT EXISTS ix_institutions_tenant_id ...` to `ensure_schema` in `backend/app/core/database.py`;
  - add a new migration `0055` doing the same idempotently (so a migrated database gets it too);
  - **proof:** rehearse on a throwaway database at the latest revision with the column removed; the app must start and `compare_metadata` must show no difference for `institutions`. *(M)*
- [ ] **A4. Run `backend/scripts/provision_campus_tenants.py --dry-run`, then for real,** on that database, so older campuses get a tenant. Check the counts match the dry run. *(S)*
- [ ] **A5. Verify end to end** on that database: open a campus, create a campus, confirm the new campus has a tenant. *(S)*

## Phase B: Make migrations trustworthy · Risk: low (tooling only)

- [ ] **B1. Fix the staging `migrate` command** (`docker-compose.staging.yml`): it runs a bare `python -c "... init_db()"` that loads no models and builds one table. Make it load the app's models first (the same import the real app uses). *(S)*
- [ ] **B2. DECIDE: what is the source of truth for the schema?** Today it is "startup schema build plus migrations", and migrations alone cannot build an empty database. Options: (a) keep that and document it; (b) add a baseline migration so migrations alone can build a database. Recommend (a) for now, (b) only if you want clean new environments. *(you)*
- [ ] **B3. If (b): find the migration that assumes `users` already exists** (the cause of `NoSuchTableError: users`) and add the base tables ahead of it. The 3 failing `test_live_class_migration` tests must then pass. *(L)*
- [ ] **B4. Add a rehearsal check that runs on every change to the schema:** build a database the way the app does, stamp it one revision back, run `alembic upgrade head`, then `compare_metadata` against the code for the Campus tables. Fail if anything differs. This is the check I ran by hand during the audit. *(M)*
- [ ] **B5. Cosmetic:** align the name of the unique constraint on `platform_tenants.slug` between the migration and the model. *(S, optional)*

## Phase C: Add the missing indexes · Risk: low to medium (can lock big tables)

- [ ] **C1. Create one migration (`0056`) with the 14 priority indexes** (a campus or member is looked up through them, and they grow daily):
  `campus_transport_logs(institution_id)`, `campus_transport_logs(member_id)`, `campus_scores(member_id)`, `campus_notice_reads(member_id)`, `campus_learner_profiles(member_id)`, `campus_whatsapp_messages(member_id)`, `whatsapp_messages(user_id)`, `campus_events(batch_id)`, `campus_events(teacher_id)`, `campus_announcements(batch_id)`, `institution_courses(course_id)`, `campus_leave_requests(type_id)`, `tuition_online_orders(payment_id)`, `tuition_online_orders(installment_id)`. *(M)*
- [ ] **C2. Then the other 31 lookup columns** from the audit (finding 4). Skip the 59 audit columns (`created_by`, `recorded_by` and similar): they cost writes and help nothing. *(M)*
- [ ] **C3. Apply safely on a big live table:** create the index `CONCURRENTLY` (inside an autocommit block in the migration) so writes are not blocked. *(S)*
- [ ] **C4. Keep the code and database in step:** add `index=True` on those model columns, and matching `CREATE INDEX IF NOT EXISTS` lines to `ensure_schema` so dev and new databases get them. *(S)*
- [ ] **C5. Proof:** `compare_metadata` shows no difference; on a copy with realistic row counts, `EXPLAIN` on a member lookup (for example a student's scores) uses the new index. *(S)*

## Phase D: Make the database enforce the rules it only trusts the code for · Risk: medium

- [ ] **D1. One active transport route and one active hostel bed per student.**
  - First run, on the real database: duplicates of `(member_id)` where `status='active'` in `campus_transport_assignments` and `campus_hostel_allocations`; fix any found by hand.
  - Add partial unique indexes on active rows only (past, ended assignments stay allowed).
  - **Proof:** a test that a second active assignment is refused by the database, and an ended one then a new active one still works. *(M)*
- [ ] **D2. DECIDE: how far to enforce campus separation in the database.** Today 57 links between Campus tables have no composite key, so only code stops a row in one campus pointing at another campus's member, batch or fee plan. Options:
  - (a) do nothing, keep the scheduled check in D4;
  - (b) composite keys only on the highest-risk links: member, batch, fee plan, course (recommended);
  - (c) composite keys on all 57 (and add `institution_id` to child tables that lack it, such as attendance and batch members). *(you)*
- [ ] **D3. If (b) or (c):** for each link, (1) run the violation query on the real database first, (2) add a unique key `(id, institution_id)` on the parent, (3) add the composite foreign key `NOT VALID`, then `VALIDATE` it in a second step so it doesn't lock, (4) update the model with the matching `ForeignKeyConstraint`, (5) add a test that a cross-campus insert is refused. *(L for (b), larger for (c))*
- [ ] **D4. Scheduled integrity check:** add `backend/scripts/check_campus_integrity.py` running the cross-campus queries from the audit (the 57 direct links and the 10 indirect chains) plus the duplicate-active checks, printing any offending rows and exiting non-zero. Run it from the end-to-end suites or a cron. This is the safety net for (a) and a backstop for (b). *(M)*

## Phase E: Decide what "delete" means · Risk: medium

- [ ] **E1. DECIDE: what should deleting a campus or a campus member do?** Today most links block it, there is no way to delete a campus, and the admin "delete user" endpoint does not clear campus rows. Options:
  - (a) never hard delete: add **archive campus** and **deactivate user** (recommended: safest, keeps fee and audit history);
  - (b) a supported hard delete that clears everything in the right order, with an audit entry. *(you)*
- [ ] **E2. If (a):** add the archive and deactivate actions, make the admin "delete user" refuse (with a clear message) for anyone who is in a campus, and hide archived campuses from lists. Tests for each. *(M)*
- [ ] **E3. If (b):** add `delete_institution` and a campus-aware user delete as services, reusing the ordered purge from the cleanup scripts, writing an audit entry first, and requiring a typed confirmation. Tests that nothing from another campus is touched. *(L)*

## Phase F: The four unused tables · Risk: low

- [ ] **F1. DECIDE: wire in or remove** `institution_automation_rules`, `automation_dispatches`, `communication_outbox`, `campus_whatsapp_contacts` (no code uses them, 0 rows). *(you)*
- [ ] **F2. If removing:** check the real database has 0 rows in each, drop the models and add a migration dropping the tables. *(S)*
- [ ] **F3. If wiring in:** this is feature work (campus automation and message outbox) and needs its own plan. *(L)*

## Phase G: Release and record · every phase

- [ ] **G1. For each phase:** rehearse on a throwaway copy, back up, apply during low traffic, check the pages that use the changed tables, keep the way back.
- [ ] **G2. Add a permanent test** that the Campus tables match the code (`compare_metadata` shows no difference), so drift is caught by the test run. *(S)*
- [ ] **G3. After each phase:** update `docs/CAMPUS_DATA_MODEL_AUDIT.md` (mark the finding fixed with the proof), add a knowledge base line, and commit one phase per commit.

---

## Suggested order and what it unlocks

| Order | Phase | Why this order | Needs from you |
|---|---|---|---|
| 1 | 0.1 and A | The only item that can break live pages | A1: where it runs |
| 2 | B1, B4 | Cheap, and makes every later schema change safer to prove | none |
| 3 | C | Biggest everyday benefit, lowest risk | none |
| 4 | D1, D4 | Cheap safety nets | none |
| 5 | D2 then D3 | Strongest protection, most work | D2 decision |
| 6 | E | Needed before anyone must delete a campus or person | E1 decision |
| 7 | F, B2/B3 | Tidying | F1, B2 decisions |
