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
