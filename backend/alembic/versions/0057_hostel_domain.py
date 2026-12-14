"""Hostel domain: beds, clearance, transfers, roll call, mess, complaints, gate-pass fields.

Revision ID: 0057
Revises: 0056

Additive only: every new column on an existing table is nullable or has a default, so the
running application keeps working before and after this runs. Existing rooms get one bed per
unit of capacity and every active allocation is attached to a bed.
"""

from alembic import op
import sqlalchemy as sa


revision = "0057"
down_revision = "0056"
branch_labels = None
depends_on = None

NEW_TABLES = (
    "campus_hostel_roll_call_entries",
    "campus_hostel_roll_calls",
    "campus_hostel_mess_rebates",
    "campus_hostel_guest_meals",
    "campus_hostel_meal_plans",
    "campus_hostel_mess_menus",
    "campus_hostel_transfers",
    "campus_hostel_clearances",
    "campus_hostel_beds",
    "campus_hostel_complaints",
)

COLUMNS = (
    ("campus_hostel_blocks", sa.Column("curfew_time", sa.String(5), nullable=True)),
    ("campus_hostel_blocks", sa.Column("total_floors", sa.Integer(), nullable=True)),
    ("campus_hostel_rooms", sa.Column("ac_type", sa.String(10), nullable=False, server_default="non_ac")),
    ("campus_hostel_rooms", sa.Column("fee_plan_id", sa.Integer(), nullable=True)),
    ("campus_hostel_rooms", sa.Column("amenities", sa.JSON(), nullable=True)),
    ("campus_hostel_allocations", sa.Column("bed_id", sa.Integer(), nullable=True)),
    ("campus_hostel_allocations", sa.Column("security_deposit", sa.Numeric(13, 2), nullable=True)),
    ("campus_hostel_allocations", sa.Column("handover_items", sa.JSON(), nullable=True)),
    ("campus_hostel_passes", sa.Column("destination", sa.String(200), nullable=False, server_default="")),
    ("campus_hostel_passes", sa.Column("guardian_verified", sa.Boolean(), nullable=False, server_default=sa.false())),
    ("campus_hostel_passes", sa.Column("guardian_verified_by", sa.Integer(), nullable=True)),
    ("campus_hostel_passes", sa.Column("guardian_verified_at", sa.DateTime(timezone=True), nullable=True)),
    ("campus_hostel_passes", sa.Column("actual_out_at", sa.DateTime(timezone=True), nullable=True)),
    ("campus_hostel_passes", sa.Column("actual_in_at", sa.DateTime(timezone=True), nullable=True)),
    ("campus_hostel_visitors", sa.Column("id_proof_type", sa.String(30), nullable=False, server_default="")),
    ("institution_members", sa.Column("gender", sa.String(10), nullable=True)),
)

INDEXES = (
    ("uq_hostel_active_bed", "campus_hostel_allocations", ["bed_id"], "status = 'active' AND bed_id IS NOT NULL"),
    ("uq_hostel_active_member", "campus_hostel_allocations", ["member_id"], "status = 'active'"),
)


def _created(name):
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now())


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    for table, column in COLUMNS:
        existing = {c["name"] for c in inspector.get_columns(table)}
        if column.name not in existing:
            op.add_column(table, column)

    if not inspector.has_table("campus_hostel_complaints"):
        op.create_table(
            "campus_hostel_complaints",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("category", sa.String(40), nullable=False),
            sa.Column("title", sa.String(160), nullable=False),
            sa.Column("description", sa.String(1000), nullable=False, server_default=""),
            sa.Column("priority", sa.String(10), nullable=False, server_default="medium"),
            sa.Column("room_id", sa.Integer(), sa.ForeignKey("campus_hostel_rooms.id"), nullable=True),
            sa.Column("bed_id", sa.Integer(), nullable=True),
            sa.Column("raised_by_member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False),
            sa.Column("assigned_to_member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="open", index=True),
            sa.Column("sla_due_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("resolution_note", sa.String(500), nullable=False, server_default=""),
            sa.Column("blocks_bed", sa.Boolean(), nullable=False, server_default=sa.false()),
            _created("complaints"),
        )

    if not inspector.has_table("campus_hostel_beds"):
        op.create_table(
            "campus_hostel_beds",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("room_id", sa.Integer(), sa.ForeignKey("campus_hostel_rooms.id"), nullable=False, index=True),
            sa.Column("bed_code", sa.String(20), nullable=False),
            sa.Column("status", sa.String(20), nullable=False, server_default="available"),
            sa.Column("current_member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=True),
            sa.Column("maintenance_complaint_id", sa.Integer(), sa.ForeignKey("campus_hostel_complaints.id"), nullable=True),
            sa.UniqueConstraint("room_id", "bed_code", name="uq_campus_hostel_bed"),
        )

    if not inspector.has_table("campus_hostel_clearances"):
        op.create_table(
            "campus_hostel_clearances",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("allocation_id", sa.Integer(), sa.ForeignKey("campus_hostel_allocations.id"), nullable=False, unique=True),
            sa.Column("key_returned", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("room_inspected", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("damage_charges", sa.Numeric(13, 2), nullable=False, server_default="0"),
            sa.Column("damage_settled", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("finance_dues_cleared", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("dues_balance", sa.Numeric(13, 2), nullable=False, server_default="0"),
            sa.Column("note", sa.String(500), nullable=False, server_default=""),
            sa.Column("cleared_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("vacated_at", sa.DateTime(timezone=True), nullable=True),
            _created("clearances"),
        )

    if not inspector.has_table("campus_hostel_transfers"):
        op.create_table(
            "campus_hostel_transfers",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False, index=True),
            sa.Column("from_allocation_id", sa.Integer(), sa.ForeignKey("campus_hostel_allocations.id"), nullable=False),
            sa.Column("to_allocation_id", sa.Integer(), sa.ForeignKey("campus_hostel_allocations.id"), nullable=False),
            sa.Column("from_bed_id", sa.Integer(), nullable=True),
            sa.Column("to_bed_id", sa.Integer(), nullable=False),
            sa.Column("reason", sa.String(300), nullable=False, server_default=""),
            sa.Column("transferred_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            _created("transfers"),
        )

    if not inspector.has_table("campus_hostel_roll_calls"):
        op.create_table(
            "campus_hostel_roll_calls",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("block_id", sa.Integer(), sa.ForeignKey("campus_hostel_blocks.id"), nullable=False, index=True),
            sa.Column("call_date", sa.Date(), nullable=False),
            sa.Column("session_type", sa.String(20), nullable=False),
            sa.Column("locked_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            _created("roll_calls"),
            sa.UniqueConstraint("block_id", "call_date", "session_type", name="uq_campus_hostel_roll_call"),
        )
        op.create_table(
            "campus_hostel_roll_call_entries",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("roll_call_id", sa.Integer(), sa.ForeignKey("campus_hostel_roll_calls.id"), nullable=False, index=True),
            sa.Column("member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False),
            sa.Column("status", sa.String(12), nullable=False),
            sa.Column("remarks", sa.String(300), nullable=False, server_default=""),
            sa.Column("auto", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.UniqueConstraint("roll_call_id", "member_id", name="uq_campus_hostel_roll_entry"),
        )

    if not inspector.has_table("campus_hostel_mess_menus"):
        op.create_table(
            "campus_hostel_mess_menus",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("day_of_week", sa.Integer(), nullable=False),
            sa.Column("breakfast", sa.String(300), nullable=False, server_default=""),
            sa.Column("lunch", sa.String(300), nullable=False, server_default=""),
            sa.Column("snacks", sa.String(300), nullable=False, server_default=""),
            sa.Column("dinner", sa.String(300), nullable=False, server_default=""),
            sa.UniqueConstraint("institution_id", "day_of_week", name="uq_campus_hostel_menu_day"),
        )
        op.create_table(
            "campus_hostel_meal_plans",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False),
            sa.Column("diet_type", sa.String(10), nullable=False, server_default="veg"),
            sa.Column("note", sa.String(200), nullable=False, server_default=""),
            sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.UniqueConstraint("member_id", name="uq_campus_hostel_meal_plan"),
        )
        op.create_table(
            "campus_hostel_guest_meals",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("block_id", sa.Integer(), sa.ForeignKey("campus_hostel_blocks.id"), nullable=True),
            sa.Column("meal_date", sa.Date(), nullable=False, index=True),
            sa.Column("meal", sa.String(12), nullable=False),
            sa.Column("guests", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("host_member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=True),
            sa.Column("note", sa.String(200), nullable=False, server_default=""),
            sa.Column("recorded_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            _created("guest_meals"),
        )
        op.create_table(
            "campus_hostel_mess_rebates",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("institution_id", sa.Integer(), sa.ForeignKey("institutions.id"), nullable=False, index=True),
            sa.Column("member_id", sa.Integer(), sa.ForeignKey("institution_members.id"), nullable=False, index=True),
            sa.Column("from_date", sa.Date(), nullable=False),
            sa.Column("to_date", sa.Date(), nullable=False),
            sa.Column("reason", sa.String(300), nullable=False, server_default=""),
            sa.Column("status", sa.String(12), nullable=False, server_default="pending", index=True),
            sa.Column("decided_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("decision_note", sa.String(300), nullable=False, server_default=""),
            _created("rebates"),
        )

    # One bed per unit of room capacity, then attach each active allocation to the first free bed.
    beds = sa.table(
        "campus_hostel_beds",
        sa.column("room_id", sa.Integer), sa.column("bed_code", sa.String), sa.column("status", sa.String),
        sa.column("current_member_id", sa.Integer),
    )
    has_beds = bind.execute(sa.text("SELECT COUNT(*) FROM campus_hostel_beds")).scalar()
    if not has_beds:
        rooms = bind.execute(sa.text("SELECT id, capacity FROM campus_hostel_rooms")).fetchall()
        rows = [{"room_id": r[0], "bed_code": f"B{n}", "status": "available", "current_member_id": None} for r in rooms for n in range(1, int(r[1] or 0) + 1)]
        for start in range(0, len(rows), 500):
            op.bulk_insert(beds, rows[start:start + 500])
        active = bind.execute(sa.text(
            "SELECT id, room_id, member_id FROM campus_hostel_allocations WHERE status = 'active' ORDER BY id"
        )).fetchall()
        for allocation_id, room_id, member_id in active:
            bed = bind.execute(sa.text(
                "SELECT id FROM campus_hostel_beds WHERE room_id = :r AND status = 'available' ORDER BY id LIMIT 1"
            ), {"r": room_id}).first()
            if bed is None:  # more active students than capacity: add a bed rather than lose the allocation
                count = bind.execute(sa.text("SELECT COUNT(*) FROM campus_hostel_beds WHERE room_id = :r"), {"r": room_id}).scalar()
                bind.execute(sa.text("INSERT INTO campus_hostel_beds (room_id, bed_code, status) VALUES (:r, :c, 'available')"), {"r": room_id, "c": f"B{count + 1}"})
                bed = bind.execute(sa.text("SELECT id FROM campus_hostel_beds WHERE room_id = :r AND bed_code = :c"), {"r": room_id, "c": f"B{count + 1}"}).first()
            bind.execute(sa.text("UPDATE campus_hostel_beds SET status = 'occupied', current_member_id = :m WHERE id = :b"), {"m": member_id, "b": bed[0]})
            bind.execute(sa.text("UPDATE campus_hostel_allocations SET bed_id = :b WHERE id = :a"), {"b": bed[0], "a": allocation_id})

    for name, table, columns, where in INDEXES:
        existing = {i["name"] for i in sa.inspect(bind).get_indexes(table)}
        if name not in existing:
            op.create_index(name, table, columns, unique=True, sqlite_where=sa.text(where), postgresql_where=sa.text(where))


def downgrade():
    for name, table, _columns, _where in INDEXES:
        op.drop_index(name, table_name=table)
    for table in NEW_TABLES:
        op.drop_table(table)
    for table, column in reversed(COLUMNS):
        with op.batch_alter_table(table) as batch:
            batch.drop_column(column.name)
