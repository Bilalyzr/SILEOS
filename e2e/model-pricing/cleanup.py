"""Remove everything the 3D model pricing suite made (run inside the backend container).

Only touches rows named "PRICING E2E ..." (library models, their lessons, the throwaway campus and its tenant) and users
pricing-e2e-...@example.com. Related rows (grants, enrolments, orders, memberships, audit entries) go with them.
"""
import os
from sqlalchemy import text
from app.core.database import SessionLocal
from app.routers import three_d as storage

db = SessionLocal()
FK = """select cl.relname, att.attname, rf.relname from pg_constraint c
  join pg_class cl on cl.oid=c.conrelid join pg_class rf on rf.oid=c.confrelid
  join pg_attribute att on att.attrelid=c.conrelid and att.attnum=c.conkey[1]
  where c.contype='f' and array_length(c.conkey,1)=1"""
fks = db.execute(text(FK)).fetchall()


def purge(table, ids, seen=()):
    if not ids or table in seen:
        return
    for child, col, parent in fks:
        if parent != table or child == table:
            continue
        has_id = db.execute(text("select 1 from information_schema.columns where table_name=:t and column_name='id'"), {"t": child}).first()
        rows = [r[0] for r in db.execute(text(f'select id from "{child}" where "{col}" = any(:i)'), {"i": ids})] if has_id else None
        if rows:
            purge(child, rows, seen + (table,))
        db.execute(text(f'delete from "{child}" where "{col}" = any(:i)'), {"i": ids})
    db.execute(text(f'delete from "{table}" where id = any(:i)'), {"i": ids})


ids = lambda sql: [r[0] for r in db.execute(text(sql))]
lessons = ids("select id from lessons where post_title like 'PRICING E2E lesson%'")
models = db.execute(text("select id, file_path from three_d_models where title like 'PRICING E2E %'")).fetchall()
campuses = ids("select id from institutions where name like 'PRICING E2E campus%'")
tenants = ids("select tenant_id from institutions where name like 'PRICING E2E campus%' and tenant_id is not null")
users = ids("select id from users where user_email like 'pricing-e2e-%@example.com'")
purge("lessons", lessons)
purge("three_d_models", [m[0] for m in models])
purge("institutions", campuses)
purge("platform_tenants", tenants)
purge("users", users)
db.commit()
for _, path in models:
    try:
        os.remove(os.path.join(storage.BASE_DIR, path))
    except OSError:
        pass
print(f"removed lessons {len(lessons)}, models {len(models)}, campuses {len(campuses)}, tenants {len(tenants)}, users {len(users)}")
