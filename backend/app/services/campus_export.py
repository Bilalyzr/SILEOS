"""One way to hand a Campus report to the browser: CSV, Excel or PDF.

Every report service already builds a CSV (`campus_csv.build`). `respond` takes that
body, so a report gains Excel and PDF without each service being rewritten, and it
is the single place that:

* picks the format from the `format` query value,
* refuses a file that is too big for a spreadsheet or a page (the CSV has no limit),
* writes the audit line, now with the format and the number of rows,
* sends the file with headers that keep it out of caches.

CSV bodies come back byte for byte as before.
"""
import csv
import io
import re
from datetime import datetime, timezone
from typing import Literal
from xml.sax.saxutils import escape

from fastapi import HTTPException, Response, status

from app.services import campus_csv

Format = Literal["csv", "xlsx", "pdf"]
FORMATS: tuple[str, ...] = ("csv", "xlsx", "pdf")
# Above these a spreadsheet gets slow to open and a PDF runs to hundreds of pages.
MAX_ROWS = {"xlsx": 50_000, "pdf": 3_000}
_MEDIA = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pdf": "application/pdf",
}
# A column with these words in its heading is text even when it looks like a number
# (phone numbers, receipt numbers, references keep their leading zeros).
_TEXT_COLUMN = re.compile(r"phone|reference|number|\bid\b|code|pin|roll|admission", re.I)
_PLAIN_NUMBER = re.compile(r"^-?(0|[1-9]\d{0,14})(\.\d+)?$")


def _read(body: bytes | str) -> tuple[list[str], list[list[str]]]:
    text = body.decode("utf-8-sig") if isinstance(body, bytes) else body.lstrip("﻿")
    table = list(csv.reader(io.StringIO(text, newline="")))
    return (table[0], table[1:]) if table else ([], [])


def _unguard(value: str) -> str:
    """`campus_csv.cell` puts a ' in front of text that starts like a formula. Excel and PDF
    do not run formulas from text cells, so the mark would only be noise there."""
    return value[1:] if value.startswith("'") and value[1:].startswith(campus_csv._FORMULA_START) else value


def _title(stem: str) -> str:
    return re.sub(r"[-_]+", " ", stem).strip().capitalize() or "Report"


def _context(db, institution_id: int) -> str:
    from app.models.institution import Institution

    institution = db.get(Institution, institution_id)
    return institution.name if institution else "Campus"


def _xlsx(header, rows, title, about) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    book = Workbook()
    sheet = book.active
    sheet.title = "Report"
    sheet.append(header)
    numeric = [not _TEXT_COLUMN.search(name) for name in header]
    for row in rows:
        out = []
        for index, raw in enumerate(row):
            value = _unguard(raw)
            if numeric[index] if index < len(numeric) else False:
                if _PLAIN_NUMBER.match(value):
                    out.append(float(value) if "." in value else int(value))
                    continue
            out.append(value)
        sheet.append(out)
    # Text written by a person must stay text: openpyxl turns a value that starts with "=" into a formula.
    for line in sheet.iter_rows(min_row=2):
        for cell in line:
            if isinstance(cell.value, str):
                cell.data_type = "s"
    fill = PatternFill("solid", fgColor="FFF1E8")
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="7C3410")
        cell.fill = fill
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    sheet.freeze_panes = "A2"
    if rows:
        sheet.auto_filter.ref = sheet.dimensions
    for index, name in enumerate(header, start=1):
        longest = max([len(str(name))] + [len(str(r[index - 1])) for r in rows[:200] if index - 1 < len(r)])
        sheet.column_dimensions[get_column_letter(index)].width = min(48, max(10, longest + 2))
    info = book.create_sheet("About")
    info.append(["Report", title])
    for key, value in about:
        info.append([key, value])
    info.column_dimensions["A"].width = 18
    info.column_dimensions["B"].width = 60
    for line in info.iter_rows():
        for cell in line:
            if isinstance(cell.value, str):
                cell.data_type = "s"
        line[0].font = Font(bold=True)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def _pdf(header, rows, title, about) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    styles = getSampleStyleSheet()
    cell_style = ParagraphStyle("cell", parent=styles["BodyText"], fontSize=7.5, leading=9.5)
    head_style = ParagraphStyle("head", parent=cell_style, fontName="Helvetica-Bold", textColor=colors.HexColor("#7c3410"))
    meta_style = ParagraphStyle("meta", parent=styles["BodyText"], fontSize=8, textColor=colors.HexColor("#6f6258"))

    def para(value, style):
        return Paragraph(escape(_unguard(str(value))), style)

    page = landscape(A4)
    buffer = io.BytesIO()
    document = SimpleDocTemplate(buffer, pagesize=page, leftMargin=12 * mm, rightMargin=12 * mm, topMargin=14 * mm, bottomMargin=14 * mm, title=title)
    story = [Paragraph(escape(title), styles["Title"]), Paragraph(escape(" · ".join(f"{k}: {v}" for k, v in about)), meta_style), Spacer(1, 6 * mm)]
    if not header:
        story.append(Paragraph("There is nothing to show.", styles["BodyText"]))
    else:
        data = [[para(h, head_style) for h in header]] + [[para(c, cell_style) for c in row] for row in rows]
        if not rows:
            story.append(Paragraph("No rows match these filters.", styles["BodyText"]))
        table = Table(data, repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#fff1e8")),
                    ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#dfd9d4")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#faf7f4")]),
                ]
            )
        )
        story.append(table)

    def footer(canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(colors.HexColor("#847269"))
        canvas.drawRightString(page[0] - 12 * mm, 8 * mm, f"Page {doc.page}")
        canvas.restoreState()

    document.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()


def render(db, institution_id, user, *, body, stem, fmt="csv", detail="", title=None):
    """Build the file for one report. Returns (content, media type, file name, row count)."""
    if fmt not in FORMATS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Choose csv, xlsx or pdf.")
    header, rows = _read(body)
    limit = MAX_ROWS.get(fmt)
    if limit and len(rows) > limit:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"This report has {len(rows):,} rows, too many for {fmt.upper()}. Narrow the filters or choose CSV.",
        )
    title = title or _title(stem)
    stamp = datetime.now(timezone.utc)
    about = [
        ("Campus", _context(db, institution_id)),
        ("Filters", detail or "none"),
        ("Rows", str(len(rows))),
        ("Generated", stamp.strftime("%d %b %Y %H:%M UTC")),
        ("Generated by", getattr(user, "display_name", None) or f"user {user.id}"),
    ]
    if fmt == "xlsx":
        content = _xlsx(header, rows, title, about)
    elif fmt == "pdf":
        content = _pdf(header, rows, title, about)
    else:
        content = body if isinstance(body, bytes) else body.encode("utf-8")
    safe = re.sub(r"[^A-Za-z0-9._-]+", "-", stem).strip("-") or "report"
    return content, _MEDIA[fmt], f"{safe}.{fmt}", len(rows)


def respond(db, institution_id, user, *, report, body, stem, fmt="csv", detail="", title=None, disposition="attachment") -> Response:
    """Send one report in the requested format and write its audit line.

    `report` names it in the audit log, `stem` is the file name without extension,
    `body` is the CSV the report service built. Raises 413 before anything is logged
    when the file would be too large for Excel or PDF.
    """
    content, media_type, file_name, count = render(db, institution_id, user, body=body, stem=stem, fmt=fmt, detail=detail, title=title)
    campus_csv.record_export(db, institution_id, user, report, f"{detail or 'all'}; {fmt}; {count} row(s)")
    return Response(
        content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'{disposition}; filename="{file_name}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
