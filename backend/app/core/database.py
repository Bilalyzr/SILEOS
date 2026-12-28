"""
Database configuration and connection management
"""
from contextlib import contextmanager
from sqlalchemy import create_engine, MetaData, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session
from .config import get_settings

settings = get_settings()
DATABASE_URL = settings.DATABASE_URL

# PostgreSQL connection pool settings
is_postgres = "postgresql" in DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    echo=settings.DEBUG,
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {},
    # Pool settings (PostgreSQL only)
    pool_size=10,               # Maintain 10 persistent connections
    max_overflow=20,            # Allow 20 extra connections under load
    pool_pre_ping=True,         # Test connection before using (fixes dropped connections)
    pool_recycle=1800,          # Recycle connections every 30 min (prevents stale connections)
    pool_timeout=30,            # Wait up to 30s for a connection from pool
) if is_postgres else create_engine(
    DATABASE_URL,
    echo=settings.DEBUG,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()
metadata = MetaData()

def get_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def ensure_schema():
    """
    Idempotently reconcile known schema drift.

    `create_all` adds missing *tables* but never missing *columns*, so when a
    column is added to a model after its table already exists (the recurring
    "UndefinedColumn 500" problem on this project), the table stays behind and
    every query against that model 500s. These statements bring drift-prone
    tables back in line and backfill NULL timestamps that would otherwise fail
    strict response schemas. Each runs in its own transaction so one failure
    can't abort the rest. Postgres-only (uses ADD COLUMN IF NOT EXISTS).
    """
    if not is_postgres:
        return

    statements = [
        # Phase SA1: the system audit log is append only at the database too
        """CREATE OR REPLACE FUNCTION gov_audit_is_append_only() RETURNS trigger AS $$
           BEGIN RAISE EXCEPTION 'gov_audit_logs is append only'; END $$ LANGUAGE plpgsql""",
        "DROP TRIGGER IF EXISTS gov_audit_no_change ON gov_audit_logs",
        "CREATE TRIGGER gov_audit_no_change BEFORE UPDATE OR DELETE ON gov_audit_logs FOR EACH ROW EXECUTE FUNCTION gov_audit_is_append_only()",
        # Institution provisioning wizard: per-campus quotas, billing terms and onboarding fields
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS max_members INTEGER",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS max_batches INTEGER",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS max_courses INTEGER",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS max_campuses INTEGER",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS plan_preset VARCHAR(12)",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS is_customized BOOLEAN",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS currency VARCHAR(3)",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS start_date DATE",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS notes VARCHAR(500)",
        "ALTER TABLE gov_institution_extras ADD COLUMN IF NOT EXISTS profile JSON",
        "ALTER TABLE gov_institution_extras ADD COLUMN IF NOT EXISTS custom_attributes JSON",
        # Parent portal (migration 0066): guardian rights on the link, and the guardian's gate pass decision
        "ALTER TABLE parent_students ADD COLUMN IF NOT EXISTS relation VARCHAR(8) NOT NULL DEFAULT 'GUARDIAN'",
        "ALTER TABLE parent_students ADD COLUMN IF NOT EXISTS is_primary_contact BOOLEAN NOT NULL DEFAULT false",
        "ALTER TABLE parent_students ADD COLUMN IF NOT EXISTS can_approve_gate_pass BOOLEAN NOT NULL DEFAULT false",
        "ALTER TABLE parent_students ADD COLUMN IF NOT EXISTS can_pay_fees BOOLEAN NOT NULL DEFAULT true",
        "ALTER TABLE parent_students ADD COLUMN IF NOT EXISTS status VARCHAR(8) NOT NULL DEFAULT 'ACTIVE'",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS guardian_decision VARCHAR(10) NOT NULL DEFAULT ''",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS guardian_decision_reason VARCHAR(500) NOT NULL DEFAULT ''",
        # Phase T1 — transport fleet domain columns on the operational tables
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS route_code VARCHAR(40) DEFAULT ''",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS shift VARCHAR(10) DEFAULT 'BOTH'",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS start_point VARCHAR(160) DEFAULT ''",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS end_point VARCHAR(160) DEFAULT ''",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS total_distance_km NUMERIC(8,2)",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS estimated_minutes INTEGER",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS assigned_vehicle_id INTEGER",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS primary_driver_id INTEGER",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS attendant_id INTEGER",
        "ALTER TABLE campus_transport_routes ADD COLUMN IF NOT EXISTS route_status VARCHAR(16) DEFAULT 'ACTIVE'",
        "ALTER TABLE campus_transport_stops ADD COLUMN IF NOT EXISTS distance_from_campus_km NUMERIC(8,2)",
        "ALTER TABLE campus_transport_stops ADD COLUMN IF NOT EXISTS fee_zone_id INTEGER",
        "ALTER TABLE campus_transport_stops ADD COLUMN IF NOT EXISTS monthly_fee NUMERIC(13,2)",
        "ALTER TABLE campus_transport_assignments ADD COLUMN IF NOT EXISTS pass_number VARCHAR(40) DEFAULT ''",
        "ALTER TABLE campus_transport_assignments ADD COLUMN IF NOT EXISTS shift VARCHAR(10) DEFAULT 'BOTH'",
        "ALTER TABLE campus_transport_assignments ADD COLUMN IF NOT EXISTS valid_to DATE",
        "ALTER TABLE campus_transport_assignments ADD COLUMN IF NOT EXISTS fee_zone_id INTEGER",
        "ALTER TABLE campus_transport_vehicles ADD COLUMN IF NOT EXISTS asset_cost NUMERIC(13,2)",
        "ALTER TABLE campus_transport_staff ADD COLUMN IF NOT EXISTS monthly_salary NUMERIC(13,2)",
        "ALTER TABLE campus_transport_vehicle_documents ADD COLUMN IF NOT EXISTS premium_cost NUMERIC(13,2)",
        # courses — columns added to the model after the initial deploy
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS num_offline_workshops INTEGER DEFAULT 0",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS num_hours INTEGER DEFAULT 0",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS institution VARCHAR(255) DEFAULT ''",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS course_type VARCHAR(50) DEFAULT ''",
        "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS geogebra_applet_id INTEGER",
        "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS three_d_model_id INTEGER",
        "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS virtual_lab_sim VARCHAR(50)",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS is_library BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS purpose VARCHAR(24)",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS mode VARCHAR(24)",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS audience VARCHAR(16)",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS recording_policy VARCHAR(12)",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS retention_until TIMESTAMPTZ",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS recording_deleted_at TIMESTAMPTZ",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS recording_deleted_by INTEGER",
        "ALTER TABLE live_classes ADD COLUMN IF NOT EXISTS recording_delete_reason VARCHAR(300)",
        "ALTER TABLE user_game_stats ADD COLUMN IF NOT EXISTS streak_freeze_month VARCHAR(7)",
        "ALTER TABLE user_game_stats ADD COLUMN IF NOT EXISTS streak_freezes_used INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS is_template BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE coupons ADD COLUMN IF NOT EXISTS razorpay_offer_id VARCHAR(64)",
        "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS quiz_available_from TIMESTAMPTZ",
        "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS quiz_available_until TIMESTAMPTZ",
        "ALTER TABLE quiz_questions ADD COLUMN IF NOT EXISTS is_retired BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS tier_files JSON",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS enabled_tools JSON",
        "ALTER TABLE games ADD COLUMN IF NOT EXISTS is_listed BOOLEAN DEFAULT 0",
        "CREATE TABLE IF NOT EXISTS type_profiles (type VARCHAR(20) PRIMARY KEY, label VARCHAR(100), default_enabled_tools JSON, default_assessment_weights JSON, learner_path_template JSON)",
        "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS interactive_modules JSON DEFAULT '[]'",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS total_reviews INTEGER DEFAULT 0",
        # total times any lesson video in a course has been viewed
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS video_view_count INTEGER DEFAULT 0",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS certificate_design JSON DEFAULT '{}'::json",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now()",
        "ALTER TABLE courses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now()",
        # backfill NULL timestamps so admin/course responses don't 500
        "UPDATE courses SET created_at = now() WHERE created_at IS NULL",
        "UPDATE courses SET updated_at = now() WHERE updated_at IS NULL",
        # assignment_submissions — approver audit trail (instructor vs admin)
        "ALTER TABLE assignment_submissions ADD COLUMN IF NOT EXISTS graded_by INTEGER",
        "ALTER TABLE assignment_submissions ADD COLUMN IF NOT EXISTS graded_by_role VARCHAR(20)",
        # admin_messages — email delivery outcome per recipient
        "ALTER TABLE admin_messages ADD COLUMN IF NOT EXISTS email_status VARCHAR(20)",
        # coding_submissions — practice runs (Run before Submit) share the
        # submissions table but must not count as attempts
        "ALTER TABLE coding_submissions ADD COLUMN IF NOT EXISTS is_practice BOOLEAN NOT NULL DEFAULT FALSE",
        # three_d_models / orders / order_items — 3D model pricing (alembic 0054)
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS price_inr INTEGER",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS discount_price_inr INTEGER",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS campus_price_inr INTEGER",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS is_for_sale BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS three_d_model_id INTEGER REFERENCES three_d_models(id)",
        "ALTER TABLE order_items ADD COLUMN IF NOT EXISTS three_d_model_id INTEGER REFERENCES three_d_models(id)",
        "CREATE INDEX IF NOT EXISTS ix_orders_three_d_model_id ON orders (three_d_model_id)",
        "CREATE INDEX IF NOT EXISTS ix_order_items_three_d_model_id ON order_items (three_d_model_id)",
        # three_d_models — public showroom collections (Meiporul AR gallery)
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS collection VARCHAR(40)",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS category VARCHAR(60)",
        "ALTER TABLE three_d_models ADD COLUMN IF NOT EXISTS description TEXT",
        # campus role structure (2026-12-03): the platform role campus_admin is
        # renamed camp_superadmin; idempotent data patch for existing installs
        "UPDATE users SET role = 'camp_superadmin' WHERE role = 'campus_admin'",
        # the Superadmin can raise a hostel complaint without being campus staff (migration 0063)
        "ALTER TABLE campus_hostel_complaints ALTER COLUMN raised_by_member_id DROP NOT NULL",
        # SILEOS subscription control (migration 0064)
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS tier VARCHAR(12)",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS price NUMERIC(13,2)",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS grace_ends_on DATE",
        "ALTER TABLE gov_subscription_plans ADD COLUMN IF NOT EXISTS primary_admin_id INTEGER",
        "ALTER TABLE gov_override_logs ADD COLUMN IF NOT EXISTS institution_id INTEGER",
        # Campus hostel domain (migration 0057): new columns on existing tables. The new tables come
        # from create_all; beds are backfilled lazily by services.campus_hostel.sync_room_beds.
        "ALTER TABLE campus_hostel_mess_rebates ADD COLUMN IF NOT EXISTS amount NUMERIC(13,2)",
        "ALTER TABLE campus_hostel_mess_rebates ADD COLUMN IF NOT EXISTS credited NUMERIC(13,2)",
        "ALTER TABLE campus_hostel_mess_rebates ADD COLUMN IF NOT EXISTS credit_status VARCHAR(16) NOT NULL DEFAULT 'none'",
        "ALTER TABLE campus_hostel_mess_rebates ADD COLUMN IF NOT EXISTS adjustment_id INTEGER",
        "ALTER TABLE campus_hostel_blocks ADD COLUMN IF NOT EXISTS curfew_time VARCHAR(5)",
        "ALTER TABLE campus_hostel_blocks ADD COLUMN IF NOT EXISTS total_floors INTEGER",
        "ALTER TABLE campus_hostel_rooms ADD COLUMN IF NOT EXISTS ac_type VARCHAR(10) NOT NULL DEFAULT 'non_ac'",
        "ALTER TABLE campus_hostel_rooms ADD COLUMN IF NOT EXISTS fee_plan_id INTEGER REFERENCES tuition_fee_plans(id)",
        "ALTER TABLE campus_hostel_rooms ADD COLUMN IF NOT EXISTS amenities JSON",
        "ALTER TABLE campus_hostel_allocations ADD COLUMN IF NOT EXISTS bed_id INTEGER",
        "ALTER TABLE campus_hostel_allocations ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(13,2)",
        "ALTER TABLE campus_hostel_allocations ADD COLUMN IF NOT EXISTS handover_items JSON",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS destination VARCHAR(200) NOT NULL DEFAULT ''",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS guardian_verified BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS guardian_verified_by INTEGER",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS guardian_verified_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS actual_out_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_hostel_passes ADD COLUMN IF NOT EXISTS actual_in_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_hostel_visitors ADD COLUMN IF NOT EXISTS id_proof_type VARCHAR(30) NOT NULL DEFAULT ''",
        "ALTER TABLE institution_members ADD COLUMN IF NOT EXISTS gender VARCHAR(10)",
        # Teacher courses workspace (migration 0060): syllabus, material publishing, assignment lifecycle
        "ALTER TABLE course_materials ADD COLUMN IF NOT EXISTS unit_id INTEGER",
        "ALTER TABLE course_materials ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE campus_assignments ADD COLUMN IF NOT EXISTS batch_id INTEGER",
        "ALTER TABLE campus_assignments ADD COLUMN IF NOT EXISTS status VARCHAR(12) NOT NULL DEFAULT 'PUBLISHED'",
        "ALTER TABLE campus_assignment_submissions ADD COLUMN IF NOT EXISTS needs_revision BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE campus_assignment_submissions ALTER COLUMN marks_obtained TYPE DOUBLE PRECISION",
        # The Postgres enum `submissionstatus` belongs to the LMS model and lacks ASSIGNED / LATE_SUBMITTED.
        "ALTER TABLE campus_assignment_submissions ALTER COLUMN submission_status TYPE VARCHAR(20) USING submission_status::text",
        # Teacher operations (migration 0061): paper locking, class notices, re-evaluation marks
        "ALTER TABLE campus_exam_papers ADD COLUMN IF NOT EXISTS locked_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_exam_papers ADD COLUMN IF NOT EXISTS locked_by INTEGER",
        "ALTER TABLE campus_announcements ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL'",
        "ALTER TABLE campus_announcements ADD COLUMN IF NOT EXISTS course_id INTEGER",
        "ALTER TABLE campus_announcements ADD COLUMN IF NOT EXISTS attachment_url VARCHAR(500)",
        "ALTER TABLE exam_reeval_requests ADD COLUMN IF NOT EXISTS revised_marks DOUBLE PRECISION",
        # Phase A1 admin domain: columns added to existing Campus tables
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS code VARCHAR(30) NOT NULL DEFAULT ''",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS program_id INTEGER",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS department_id INTEGER",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS academic_year_id INTEGER",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS max_capacity INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS current_strength INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE institution_batch_members ADD COLUMN IF NOT EXISTS roll_no VARCHAR(40) NOT NULL DEFAULT ''",
        "ALTER TABLE campus_learning_courses ADD COLUMN IF NOT EXISTS code VARCHAR(30) NOT NULL DEFAULT ''",
        "ALTER TABLE campus_learning_courses ADD COLUMN IF NOT EXISTS credits INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE campus_learning_courses ADD COLUMN IF NOT EXISTS department_id INTEGER",
        "ALTER TABLE campus_learning_courses ADD COLUMN IF NOT EXISTS total_units INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE campus_exam_papers ADD COLUMN IF NOT EXISTS seating_capacity INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE campus_exam_papers ADD COLUMN IF NOT EXISTS course_id INTEGER",
        "ALTER TABLE campus_exam_papers ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_exam_papers ADD COLUMN IF NOT EXISTS approved_by INTEGER",
        "ALTER TABLE exam_reeval_requests ADD COLUMN IF NOT EXISTS original_marks DOUBLE PRECISION",
        "ALTER TABLE exam_reeval_requests ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS mentor_member_id INTEGER",
        "ALTER TABLE institution_batches ADD COLUMN IF NOT EXISTS status VARCHAR(12) NOT NULL DEFAULT 'ACTIVE'",
        "ALTER TABLE campus_staff_profiles ADD COLUMN IF NOT EXISTS department_id INTEGER",
        "ALTER TABLE campus_staff_profiles ADD COLUMN IF NOT EXISTS staff_type VARCHAR(14) NOT NULL DEFAULT 'TEACHING'",
        "ALTER TABLE campus_staff_profiles ADD COLUMN IF NOT EXISTS role_key VARCHAR(30) NOT NULL DEFAULT ''",
        "ALTER TABLE campus_staff_profiles ADD COLUMN IF NOT EXISTS assigned_course_ids JSON",
        "ALTER TABLE campus_staff_profiles ADD COLUMN IF NOT EXISTS max_weekly_hours INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE campus_staff_profiles ADD COLUMN IF NOT EXISTS status VARCHAR(10) NOT NULL DEFAULT 'ACTIVE'",
        "ALTER TABLE exam_cycles ADD COLUMN IF NOT EXISTS term_label VARCHAR(60) NOT NULL DEFAULT ''",
        "ALTER TABLE exam_cycles ADD COLUMN IF NOT EXISTS academic_year_id INTEGER",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS target_roles JSON",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS target_batch_ids JSON",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS published_by INTEGER",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE campus_notices ADD COLUMN IF NOT EXISTS mirror_ids JSON",
        "ALTER TABLE campus_library_transactions ADD COLUMN IF NOT EXISTS borrow_id INTEGER",
        "ALTER TABLE campus_library_transactions ADD COLUMN IF NOT EXISTS fine_invoice_id INTEGER",
        "ALTER TABLE institutions ADD COLUMN IF NOT EXISTS code VARCHAR(24)",
        "ALTER TABLE institutions ADD COLUMN IF NOT EXISTS address VARCHAR(300)",
        "ALTER TABLE institutions ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30)",
        "ALTER TABLE institutions ADD COLUMN IF NOT EXISTS contact_email VARCHAR(160)",
        "ALTER TABLE institutions ADD COLUMN IF NOT EXISTS logo_url VARCHAR(500)",
        "ALTER TABLE admission_applications ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32) NOT NULL DEFAULT ''",
        "ALTER TABLE admission_applications ADD COLUMN IF NOT EXISTS entrance_score NUMERIC(6,2)",
        "ALTER TABLE admission_applications ADD COLUMN IF NOT EXISTS fee_paid BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE admission_applications ADD COLUMN IF NOT EXISTS created_student_id INTEGER",
        "ALTER TABLE campus_exams ADD COLUMN IF NOT EXISTS cycle_id INTEGER",
        # finance_expenses was created before the approve/pay columns existed
        "ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS paid_by INTEGER",
        "ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS bank_ref VARCHAR(80) NOT NULL DEFAULT ''",
        # The database itself refuses a double booking, whatever the application does.
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_hostel_active_bed ON campus_hostel_allocations (bed_id) WHERE status = 'active' AND bed_id IS NOT NULL",
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_hostel_active_member ON campus_hostel_allocations (member_id) WHERE status = 'active'",
    ]

    for stmt in statements:
        try:
            with engine.begin() as conn:
                conn.execute(text(stmt))
        except Exception as e:
            print(f"[ensure_schema] skipped ({e}): {stmt[:70]}")


@contextmanager
def _one_worker_at_a_time():
    """Every uvicorn worker runs init_db; without this they race to create a new table and some die."""
    if engine.dialect.name != "postgresql":
        yield
        return
    with engine.connect() as conn:
        conn.execute(text("SELECT pg_advisory_lock(727274)"))
        try:
            yield
        finally:
            conn.execute(text("SELECT pg_advisory_unlock(727274)"))


async def init_db():
    print("Initializing database...")
    with _one_worker_at_a_time():
        Base.metadata.create_all(bind=engine)
        # Self-heal known column drift on existing tables (create_all won't).
        ensure_schema()
    print("Database initialized successfully")

def create_tables():
    Base.metadata.create_all(bind=engine)
    print("All tables created successfully")
