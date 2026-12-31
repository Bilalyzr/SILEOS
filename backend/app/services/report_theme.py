"""
Table styling for the learning platform's PDF exports.

The SILEOS header and footer are added to every download by
``services/pdf_stamp.py``, so a report only names itself here. Colours are the
SashaLMS product colours from ``core/brand.py``.
"""
import os
from typing import Optional

from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

from app.core import brand

# --------------------------------------------------------------------------
# Assets
# --------------------------------------------------------------------------

_ASSETS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "assets")
_FONT_DIR = os.path.join(_ASSETS_DIR, "fonts")

# Neutrals and the accents export tables pick from.
PALETTE = {
    "orange": "#f97316",
    "orange_dark": "#ea580c",
    "orange_soft": "#fff7ed",
    "navy": "#082a5e",
    "navy_soft": "#eef2f9",
    "teal": "#0f766e",
    "teal_soft": "#effcf9",
    "slate": "#334155",
    "slate_soft": "#f1f5f9",
    "ink": "#0f172a",
    "body": "#334155",
    "muted": "#64748b",
    "hairline": "#e2e8f0",
    "zebra": "#f8fafc",
}


# --------------------------------------------------------------------------
# Fonts
# --------------------------------------------------------------------------

# Static Inter instances cut from the variable font the site ships. Resolved
# once per process; if the files are ever missing we degrade to Helvetica
# rather than failing the export.
_FONTS_REGISTERED: Optional[tuple] = None


def register_fonts() -> tuple:
    """Register Inter with reportlab. Returns (regular_name, bold_name)."""
    global _FONTS_REGISTERED
    if _FONTS_REGISTERED is not None:
        return _FONTS_REGISTERED

    try:
        regular = os.path.join(_FONT_DIR, "Inter-Regular.ttf")
        bold = os.path.join(_FONT_DIR, "Inter-Bold.ttf")
        if not (os.path.exists(regular) and os.path.exists(bold)):
            raise FileNotFoundError(_FONT_DIR)

        pdfmetrics.registerFont(TTFont("Inter", regular))
        pdfmetrics.registerFont(TTFont("Inter-Bold", bold))
        # Lets <b> inside Paragraph markup resolve to the real bold cut.
        pdfmetrics.registerFontFamily(
            "Inter", normal="Inter", bold="Inter-Bold",
            italic="Inter", boldItalic="Inter-Bold",
        )
        _FONTS_REGISTERED = ("Inter", "Inter-Bold")
    except Exception:
        _FONTS_REGISTERED = ("Helvetica", "Helvetica-Bold")

    return _FONTS_REGISTERED


# --------------------------------------------------------------------------
# Per-role themes
# --------------------------------------------------------------------------

class ReportTheme:
    """Colours and copy for one login's reports."""

    def __init__(self, role: str, label: str, eyebrow: str, row_padding: int = 6,
                 body_size: int = 8):
        self.role = role
        self.label = label            # e.g. "Administrator Report"
        self.eyebrow = eyebrow        # small caps line above the title
        self.primary = colors.HexColor(brand.NAVY)
        self.accent = colors.HexColor(brand.PRODUCTS["SASHALMS"]["accent"])
        self.tint = colors.HexColor("#F0F9FF")
        self.header_text = colors.white
        self.row_padding = row_padding
        self.body_size = body_size

    @property
    def table_header_bg(self):
        return self.primary

    @property
    def on_light(self):
        """Title colour on a light background."""
        return self.primary


ROLE_THEMES = {
    "admin": ReportTheme("admin", "Administrator Report", "PLATFORM OPERATIONS"),
    "instructor": ReportTheme("instructor", "Instructor Report", "TEACHING & COURSE PERFORMANCE"),
    # Students read their own report rather than scan it, so the rows get air.
    "student": ReportTheme("student", "Learner Report", "YOUR LEARNING JOURNEY",
                           row_padding=9, body_size=9),
    "spoc": ReportTheme("spoc", "SPOC Report", "COLLEGE PLACEMENT DESK"),
    "company": ReportTheme("company", "Company Report", "INTERNSHIP PROGRAMME"),
}


def get_theme(role: Optional[str]) -> ReportTheme:
    return ROLE_THEMES.get((role or "admin").lower(), ROLE_THEMES["admin"])


# --------------------------------------------------------------------------
# Page furniture
# --------------------------------------------------------------------------

def make_page_decorator(theme: ReportTheme, subtitle: str = ""):
    """Build the onPage callback: one line naming the report, repeated on every page."""
    regular, bold = register_fonts()

    def decorate(canvas, doc):
        canvas.saveState()
        width, height = doc.pagesize
        y = height - 0.36 * inch
        canvas.setFillColor(theme.accent)
        canvas.setFont(bold, 9)
        canvas.drawString(0.4 * inch, y, theme.label.upper())
        if subtitle:
            canvas.setFillColor(colors.HexColor(PALETTE["muted"]))
            canvas.setFont(regular, 8)
            canvas.drawRightString(width - 0.4 * inch, y, subtitle)
        canvas.restoreState()

    return decorate


def top_margin_for(theme: ReportTheme) -> float:
    """Space the label line needs, so flowables start below it."""
    return 0.6 * inch
