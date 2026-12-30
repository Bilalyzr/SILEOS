"""Record every existing account's product memberships. Safe to run any number of times.

    python -m scripts.backfill_product_memberships            # apply
    python -m scripts.backfill_product_memberships --dry-run  # report only
"""
import sys
from collections import Counter

from app.core.database import Base, SessionLocal, engine
from app.models.product_membership import ProductMembership
from app.models.user import User
from app.services import product_scope as scope


def run(db, dry_run: bool = False) -> Counter:
    counts: Counter = Counter()
    for user in db.query(User).order_by(User.id):
        found = [m for m in (scope.derive(db, user, p) for p in scope.PRODUCTS) if m]
        counts["accounts"] += 1
        counts["without_membership"] += not found
        for member in found:
            counts[member.product] += 1
            counts["changed"] += scope.record(db, user, member)
        db.flush()
    if dry_run:
        db.rollback()
    else:
        db.commit()
    return counts


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine, tables=[ProductMembership.__table__])
    session = SessionLocal()
    try:
        print(dict(run(session, "--dry-run" in sys.argv)))
    finally:
        session.close()
