"""CSV helpers for Campus reports.

Free text (names, references, notes) can start with = + - @ and then runs as a
formula when the file is opened in a spreadsheet. `cell` defuses those; use it
on text, never on money or dates.
"""
import csv
import io

_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def cell(value):
    text = "" if value is None else str(value)
    return "'" + text if text.startswith(_FORMULA_START) else text


def build(header, rows):
    """UTF-8 with a byte-order mark, so Excel reads non-Latin names correctly."""
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer)
    writer.writerow(header)
    writer.writerows(rows)
    return buffer.getvalue().encode("utf-8-sig")


def record_export(db, institution_id, user, report, detail=""):
    """Write one audit line for a report that left the system (who, which, filters).

    Call it after the file is built, so a refused or failed export is not logged as one.
    """
    from app.services import institution_service as institution_svc

    institution_svc.audit(db, institution_id, user, f"export.{report}", detail or report)
    institution_svc.save(db)
