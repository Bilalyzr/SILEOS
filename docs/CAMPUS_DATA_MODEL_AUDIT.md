# Campus OS: data model audit

Date: 2026-12-03. Read-only: nothing in the schema or the data was changed. Checked against the dev database and, for the migration path, a throwaway database (since deleted). Run against the working tree as it was on 2026-12-03 afternoon, which includes another session's uncommitted role changes (parent role, renamed Campus super admin, Camp ID panel).

## 0. Read this first: one thing to check on the real database before the next deploy

The code I pushed (`b847ff4`) makes every campus read `institutions.tenant_id` and creates a tenant for every new campus. That column exists only if the database got it from migration `0044_platform_tenant_kernel.py`. An old commit (`a5e0665`) deleted that migration and dropped the column from the model, so a database that went through that period may have been stamped past `0044` **without** the column.

| Database state | What happens with the current code |
|---|---|
| Behind `0044` (before tenants) | Safe. I rehearsed this: the real migrations ran from `0043` to `0054` and recreated all six tenant tables and `institutions.tenant_id` with its foreign key. |
| Already at the latest revision **and** has the column | Safe. |
| Already at the latest revision **but no `institutions.tenant_id`** | **Breaks.** Migrations add nothing, the app's startup patch list has no `tenant_id` line, and every campus page and campus creation fails with a missing-column error. I could not rehearse or rule this out. |

Where SILEOS runs for real, and what its database looks like, is not visible from this server (the site I have been deploying to is the dev site, which builds its schema from the code and is not under migrations). Please tell me where it runs. On that database, run once:

```sql
SELECT column_name FROM information_schema.columns
WHERE table_name = 'institutions' AND column_name = 'tenant_id';
SELECT to_regclass('platform_tenants'), to_regclass('platform_tenant_memberships');
```

and `python -m alembic current`. If the column or either table is missing, the safe fix is one line in `ensure_schema` in `backend/app/core/database.py`, the same way the pricing columns were handled:
`ALTER TABLE institutions ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES platform_tenants(id) ON DELETE RESTRICT` plus an index. It is not applied: you asked for a check, and a schema change needs your go-ahead.

## 1. What was checked, and how much each check proves

| Check | Method | Weight of the evidence |
|---|---|---|
| Code vs database: tables, columns, foreign keys, delete rules | Compared **108 tables** with the dev database: the 89 Campus tables found by following foreign keys from `institutions`, plus 19 more that the section services use (see section 3; one of them, `tuition_installments`, is a Campus finance table my first pass missed) | **Weak.** The dev database is built from the same code (`create_all` plus the startup patch list), so a match is expected. It rules out drift on dev only. |
| Migration path | Built a database, removed the tenant tables and `institutions.tenant_id`, stamped it at `0043`, ran the real migrations to the latest, and compared the result with the code | **Strong** for the "behind `0044`" case in section 0 only. |
| Links across campuses | Counted rows whose campus differs across 57 direct foreign keys and 10 indirect chains | Dev data is tiny (largest Campus table: 44 rows), so zero proves little. The finding is the design. |
| Duplicates, delete rules, ORM, unused tables, indexes | Queries and introspection on dev | Strong for the rules; data counts are small. |

## 2. Findings, most serious first

### 1. The tenant column on the real database (see section 0) (potentially blocking)

Beyond section 0:
- The migrated rehearsal database had two small differences from the code. One was caused by how I stripped it (my cascade drop removed one foreign key from `immersive_lab_sites`). The other is real but cosmetic: a unique constraint on `platform_tenants.slug` is named `platform_tenants_slug_key` by the migration and differently by the code, so it would appear on any database built by migrations.
- **Ops weakness:** the staging `migrate` service starts with `python -c "from app.core.database import init_db; ..."`. That bare command loads no models and builds **one** table, so migrations only work on a database that already has its base tables. The same cause makes three `test_live_class_migration` tests fail on an empty database (`NoSuchTableError: users`). The database depends on the app's startup schema build plus migrations; migrations alone are not a complete source of truth.

### 2. Campus separation is enforced only in code, not in the database (Medium-High, design)

- 57 foreign keys link one campus table to another campus table that has its own `institution_id`, and **none is a composite key** (`institution_id` plus the id). So the database cannot stop a row in campus A pointing at a member, batch or fee plan in campus B; only the service code prevents it.
- Rows crossing a campus today: 0 across the 57 direct links, and 0 across 10 indirect chains I tested (batch vs member, attendance, batch members, exam marks, scores, transport, hostel, fee installments). The indirect chains cover only the ones I chose, not every child table.
- Suggested fix if you want it: composite keys for the highest-risk links (member, batch, fee plan, course), or a periodic check query.

### 3. Duplicate active transport routes or hostel rooms are blocked only by code (Low-Medium)

- `campus_transport_assignments` and `campus_hostel_allocations` have no uniqueness rule. The services check "already has an active assignment" under a per-campus lock, so duplicates are unlikely, but nothing in the database stops one.
- Other natural keys are properly unique, with 0 duplicate rows: campus members, batch members, institution courses, batch assignments, attendance (batch, member, day), scores, exam marks, hall tickets, notice reads, fee assignments (student, plan).
- Suggested fix: a partial unique index on active rows.

### 4. 45 lookup columns have no index (Medium for large campuses)

- 240 foreign keys across 89 tables; 104 have no leading index. 59 are audit columns (`created_by`, `recorded_by` and similar) and do not matter. 45 are real lookup columns.
- Index these first (a campus or member is looked up through them, and they grow daily): `campus_transport_logs.institution_id`, `campus_transport_logs.member_id`, `campus_scores.member_id`, `campus_notice_reads.member_id`, `campus_learner_profiles.member_id`, `campus_whatsapp_messages.member_id`, `whatsapp_messages.user_id`, `campus_events.batch_id`, `campus_events.teacher_id`, `campus_announcements.batch_id`, `institution_courses.course_id`, `campus_leave_requests.type_id`, `tuition_online_orders.payment_id`, `tuition_online_orders.installment_id`.
- Without them, lookups scan the table and parent deletes are slow. Dev tables are too small to show it.

### 5. Deleting a campus or a user mostly fails today (Info)

| Parent | NO ACTION | RESTRICT | CASCADE | SET NULL |
|---|---|---|---|---|
| `institutions` | 35 | 8 | 7 | 1 |
| `users` | 191 | 23 | 13 | 20 |
| `platform_tenants` | 3 | 9 | 3 | 3 |

- There is an admin "delete user" endpoint (`DELETE /admin/users/{id}`) and an old `delete_user.py` script. By reading the code, the endpoint clears learning-side data only, not campus rows, and `institution_members.user_id`, `institution_audit.actor_id` and the fee-payment columns all block the delete. So for anyone who is in a campus, the delete is expected to fail. I did not call it. There is no endpoint at all to delete a campus.
- This is safe against accidents. The cleanup scripts needed a recursive purge for this reason. No change suggested without a decision.

### 6. Four tables are built but not used (Info)

`institution_automation_rules`, `automation_dispatches`, `communication_outbox`, `campus_whatsapp_contacts`: defined in the models, used by no service, router or worker, 0 rows. Wire them in or remove them.

### 7. The Campus tables have no ORM relationships (Info)

Mappers configure without error, and there are 0 `relationship()` declarations on the 89 tables. Every link is a plain foreign-key column checked by services, so there is no cascade or `back_populates` to be misconfigured. Correctness lives in the foreign keys and the service checks above.

### 8. Where code and database agree (no action)

Across the 108 tables: no missing tables, no missing or extra columns, no foreign key present in only one of them, no delete-rule mismatch. Zero orphan rows (the database enforces all 240 foreign keys on the 89 core tables).

## 3. Section to table map (19 sections)

How each row was made: **traced** = the tables are used by that section's own router or service (matched by the model classes the file uses). **Inferred** = I assigned the table from the section's purpose or a shared service, without tracing it from that section's code. Tables outside the 89-table scope are marked †.

| Section | How | Tables |
|---|---|---|
| **Overview** | traced | `institutions`, `institution_members`, `institution_batches`, `institution_courses`, `institution_audit`, `institution_plan_requests` |
| **Today** | traced | `campus_action_items`, `campus_announcements`, `campus_attendance`, `campus_events`, `campus_assessments`, `campus_scores`, `campus_goals`, `campus_notice_reads`, `campus_whatsapp_campaigns`, `campus_whatsapp_messages` |
| **Daily campus** | traced | `campus_announcements`, `campus_attendance`, `campus_events`, `campus_goals`, `campus_notice_reads`, `campus_onboarding_states`, `campus_branding`, `whatsapp_contacts` |
| **Admissions** | traced | `admission_programs`, `admission_intakes`, `admission_applications`, `admission_documents`, `admission_notes`, `admission_tasks`, `admission_stage_history`, `campus_learner_profiles`, `campus_learner_lifecycle_history`, `institution_invites` |
| **Finance** | traced | `tuition_fee_plans`, `tuition_fee_assignments`, `tuition_installments` †, `tuition_invoices`, `tuition_ledger_entries`, `tuition_payments`, `tuition_receipts`, `tuition_online_orders`, `tuition_reminder_policies`, `tuition_reminders`; online payments also write `orders` † and `payments` † (LMS) |
| **People** | traced | `institution_members`, `institution_invites`, `users` †, `platform_tenant_memberships` (mirror) |
| **My students** | traced | It is the Camp ID panel for teachers and parents (not the parent portal): the page calls `GET /institutions/{id}/students`, which reads `institution_members`, `users` † and `parent_students`; creating a student as a parent also writes a `parent_students` link |
| **Batches** | traced | `institution_batches`, `institution_batch_members`, `institution_assignments` |
| **Courses** | traced | `institution_courses`, `campus_learning_courses`, `campus_lessons`, `campus_lesson_progress`, `courses` †, `lessons` † |
| **Progress** | inferred | `enrollments` † and lesson progress (LMS) through the report query, plus `campus_report_comments`, `campus_grade_policies`, `campus_scores` |
| **Academics** | traced | `campus_terms`, `campus_assessments`, `campus_scores`, `campus_events`, `campus_attendance`, `campus_grade_policies`, `campus_report_comments` |
| **Exams** | traced | `campus_exams`, `campus_exam_papers`, `campus_exam_marks`, `campus_hall_tickets`, `campus_events`, `campus_terms`, `parent_link_requests` |
| **Staff** | traced | `campus_leave_types`, `campus_leave_requests`, `campus_substitutions`, `campus_events` |
| **Transport** | traced | `campus_transport_routes`, `campus_transport_stops`, `campus_transport_assignments`, `campus_transport_logs`, `tuition_fee_plans` |
| **Hostel** | traced | `campus_hostel_blocks`, `campus_hostel_rooms`, `campus_hostel_allocations`, `campus_hostel_passes`, `campus_hostel_visitors` |
| **Resources** | inferred | `campus_resources`, and `campus_lessons.resource_id` |
| **Plan & usage** | traced for `campus_subscriptions`; inferred for the commercial tables | `campus_subscriptions`, `institution_plan_requests`, `institutions.plan`; the commercial plan reads `platform_tenants`, `commercial_invoices` †, `growth_deliveries` †, `commercial_contracts` † |
| **Settings** | inferred | `institutions` (name, kind, year), `campus_branding`, `campus_domains` |
| **Trust & integrations** | traced | `campus_integrations`, `campus_consent_receipts`, `campus_privacy_requests`, `campus_retention_policies`, `institution_audit` |

Observations on the map:
- Every table a section uses exists in the database and matches the code (108 tables compared). No section depends on a missing table.
- Today and Daily campus share the same announcement, attendance and event tables on purpose.
- Several sections cross into LMS tables (`users`, `courses`, `lessons`, `enrollments`, `orders`, `payments`, `class_reports`, `live_classes`, `cohort_sessions`, `quiz_attempts`, `student_risk_flags`, `memberships`). Finance's online payments are recorded in the same `orders` and `payments` tables as LMS purchases, so Campus and LMS are not separate at the data level, even though their sign-ins are.
- The licence and commercial-plan path depends on a campus having a tenant (`institutions.tenant_id`). New campuses get one again; older campuses need `provision_campus_tenants.py` (done on dev; see section 0 for the real database).
- **Roles:** the campus membership schema now allows a `parent` role and the code has a `camp_parent` account role. That comes from another session's uncommitted work today; it is not part of the committed code and was not audited as a role design.

## 4. Suggested next steps (none done)

1. Check the real database for `institutions.tenant_id` (section 0), and tell me where SILEOS runs. If the column is missing, add the one-line patch.
2. Add indexes for the lookup columns in finding 4 (one migration plus the dev startup patches).
3. Decide whether campus separation should also be enforced by composite keys (finding 2).
4. Add the partial unique index for active transport and hostel assignments (finding 3).
5. Decide on the four unused tables (finding 6).
