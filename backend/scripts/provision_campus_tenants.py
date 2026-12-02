"""Give every existing campus its platform workspace (tenant) and mirror its members into it.

New campuses get this when they are created. This script fills in the campuses made before
that was restored, so they can receive licences and commercial plans. It is safe to run
more than once: a campus that already has a tenant is left as it is, and its members are
synced again (a no-op when they already match).

Usage (inside the backend container):
  python scripts/provision_campus_tenants.py            # do it
  python scripts/provision_campus_tenants.py --dry-run  # only say what would happen
"""
import sys

from app.core.database import SessionLocal
from app.models.institution import Institution, InstitutionMember
from app.models.user import User
from app.services.platform_tenant_service import provision_institution, sync_institution_member

dry_run = "--dry-run" in sys.argv
db = SessionLocal()
created = synced = skipped = 0
for institution in db.query(Institution).order_by(Institution.id).all():
    owner_row = (
        db.query(InstitutionMember)
        .filter_by(institution_id=institution.id, role="owner", status="active")
        .order_by(InstitutionMember.id)
        .first()
    )
    owner = db.query(User).filter(User.id == owner_row.user_id).first() if owner_row else None
    if owner is None:
        print(f"skip   campus {institution.id} {institution.name!r}: no active owner")
        skipped += 1
        continue
    had_tenant = bool(institution.tenant_id)
    members = db.query(InstitutionMember).filter_by(institution_id=institution.id).all()
    print(f"{'keep ' if had_tenant else 'new  '}  campus {institution.id} {institution.name!r}: {len(members)} members")
    if dry_run:
        continue
    provision_institution(db, institution, owner)
    db.flush()  # this session does not auto-flush; make the owner's tenant row visible before syncing
    for member in members:
        sync_institution_member(
            db, institution=institution, user_id=member.user_id, role=member.role, status=member.status
        )
        synced += 1
    created += 0 if had_tenant else 1
if dry_run:
    db.rollback()
    print("dry run: nothing changed")
else:
    db.commit()
    print(f"done: {created} tenants created, {synced} member rows synced, {skipped} campuses skipped")
