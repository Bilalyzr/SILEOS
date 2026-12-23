"""Phase SA4: on-demand database snapshots. Files hold the whole Campus database, so they are private to the server
user, kept outside every web-served folder, and each download is audited."""
import logging
import os
import shutil
import subprocess
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.campus_governance import GovBackupSnapshot
from app.services import governance
from app.services.governance_audit import record_audit_event

logger = logging.getLogger(__name__)
SNAPSHOT_DIR = Path(os.getenv("GOV_SNAPSHOT_DIR", "/var/log/sasha_lms/gov_snapshots"))  # ./logs on the host
KEEP = 5
MIN_FREE_BYTES = 2 * 1024 ** 3
STALE = timedelta(minutes=30)


def _path(row) -> Path | None:
    return SNAPSHOT_DIR / row.download_token if row.download_token else None


def _dict(db, row):
    path = _path(row)
    present = row.status == "COMPLETED" and path is not None and path.is_file()
    return {"id": row.id, "type": row.type, "sizeMb": round(path.stat().st_size / 1_048_576, 2) if present else 0, "status": row.status,
            "createdBy": governance._name(db, row.created_by), "createdAt": governance.iso(row.created_at), "downloadable": present}


def listing(db):
    cutoff = datetime.now(timezone.utc) - STALE
    rows = db.query(GovBackupSnapshot).order_by(GovBackupSnapshot.id.desc()).limit(50).all()
    for row in rows:  # a restart kills a running dump; do not leave it RUNNING for ever
        started = row.created_at.replace(tzinfo=row.created_at.tzinfo or timezone.utc)
        if row.status == "RUNNING" and started < cutoff:
            row.status = "FAILED"
            db.commit()
            for partial in SNAPSHOT_DIR.glob(f"campus-*-{row.id}.sql.gz"):  # half a dump is still private data
                partial.unlink(missing_ok=True)
    return [_dict(db, r) for r in rows]


def dump(parsed, target: Path) -> None:
    """Writes a gzip SQL dump of `parsed` (a SQLAlchemy URL), readable only by this user. The password travels in the environment."""
    env = {**os.environ, "PGPASSWORD": parsed.password or ""}
    command = ["pg_dump", "-h", parsed.host or "localhost", "-p", str(parsed.port or 5432), "-U", parsed.username or "", "-d", parsed.database,
               "--no-owner", "--no-privileges", "-Z", "6"]
    handle = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(handle, "wb") as out:
        subprocess.run(command, stdout=out, stderr=subprocess.PIPE, env=env, check=True, timeout=STALE.total_seconds())


def _prune(db):
    done = db.query(GovBackupSnapshot).filter_by(status="COMPLETED").order_by(GovBackupSnapshot.id.desc()).all()
    for row in done[KEEP:]:
        path = _path(row)
        if path:
            path.unlink(missing_ok=True)
        row.download_token = None
    db.commit()


def _run(engine, snapshot_id: int, name: str) -> None:
    db = Session(bind=engine)
    try:
        row = db.get(GovBackupSnapshot, snapshot_id)
        try:
            dump(engine.url, SNAPSHOT_DIR / name)
            row.status, row.download_token = "COMPLETED", name
            row.size_mb = int((SNAPSHOT_DIR / name).stat().st_size / 1_048_576)
        except Exception:  # noqa: BLE001 - never log the command: it names the database account
            logger.error("Snapshot %s failed", snapshot_id)
            (SNAPSHOT_DIR / name).unlink(missing_ok=True)
            row.status = "FAILED"
        db.commit()
        _prune(db)
    finally:
        db.close()


def create(db, user):
    engine = db.get_bind()  # the database this request is using, never a configured default
    if engine.dialect.name != "postgresql" or not shutil.which("pg_dump"):
        raise HTTPException(501, "Manual snapshots are not available on this server.")
    SNAPSHOT_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    if shutil.disk_usage(SNAPSHOT_DIR).free < MIN_FREE_BYTES:
        raise HTTPException(507, "Not enough free disk space for a snapshot.")
    listing(db)  # clears stale RUNNING rows
    if db.query(GovBackupSnapshot).filter_by(status="RUNNING").first():
        raise HTTPException(409, "A snapshot is already being made.")
    row = GovBackupSnapshot(type="MANUAL", status="RUNNING", created_by=user.id, created_at=datetime.now(timezone.utc))
    db.add(row)
    db.flush()
    name = f"campus-{datetime.now(timezone.utc):%Y%m%d-%H%M%S}-{row.id}.sql.gz"
    record_audit_event(db, actor=user, module="SYSTEM", action="snapshot.created", severity="WARNING", target_type="snapshot",
                       target_id=row.id, target_label=name)
    db.commit()
    threading.Thread(target=_run, args=(engine, row.id, name), daemon=True).start()
    return _dict(db, row)


def open_for_download(db, user, snapshot_id):
    row = db.get(GovBackupSnapshot, snapshot_id)
    path = _path(row) if row else None
    if not row or row.status != "COMPLETED" or not path or not path.is_file():
        raise HTTPException(404, "Snapshot file not found.")
    record_audit_event(db, actor=user, module="SYSTEM", action="snapshot.downloaded", severity="CRITICAL", target_type="snapshot",
                       target_id=row.id, target_label=path.name)
    db.commit()
    return path
