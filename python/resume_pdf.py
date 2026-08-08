"""
resume_pdf.py — VidyGuide PDF Resume Generator
Renders resume text into 5 templates (professional, modern, minimal, google,
microsoft) with 6 color themes, matching the live preview template value.
Requires: reportlab (pip install reportlab)
"""

from io import BytesIO
import re

try:
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, HRFlowable, Table, TableStyle,
    )
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.units import mm
    from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT
    REPORTLAB_OK = True
except ImportError:
    REPORTLAB_OK = False


# ── Color themes (match apps/web/components/resume/ResumePreview.tsx) ───────
THEMES = {
    "emerald":  "#059669",
    "blue":     "#2563eb",
    "purple":   "#7c3aed",
    "rose":     "#e11d48",
    "amber":    "#d97706",
    "slate":    "#334155",
}

MUTED = "#64748b"
TEXT = "#1e293b"
BORDER = "#e2e8f0"
WHITE = colors.white

SECTION_ORDER = [
    ("objective", "Career Objective"),
    ("summary", "Professional Summary"),
    ("profile", "Profile"),
    ("career objective", "Career Objective"),
    ("education", "Education"),
    ("experience", "Work Experience"),
    ("work experience", "Work Experience"),
    ("skills", "Skills"),
    ("technical skills", "Technical Skills"),
    ("projects", "Projects"),
    ("internships", "Internships"),
    ("certifications", "Certifications"),
    ("achievements", "Achievements & Awards"),
    ("awards", "Awards"),
    ("languages", "Languages"),
    ("activities", "Activities"),
    ("hobbies", "Hobbies & Interests"),
]

SKIP_KEYS = {"header", "contact", "contact information", "personal information",
             "personal details", "contact details", "about"}


def _parse_resume_sections(text: str) -> dict:
    """Parse plain-text resume into sections (ALL CAPS / Title Case /
    markdown / colon-terminated headers all supported)."""
    sections = {}
    current_key = "header"
    current_lines = []

    SECTION_KEYWORDS = {
        "objective", "summary", "education", "skills", "experience",
        "projects", "internships", "certifications", "achievements",
        "awards", "hobbies", "languages", "activities", "profile",
        "work experience", "technical skills", "career objective",
        "professional summary", "professional experience", "key skills",
        "personal information", "contact", "contact information",
        "about me", "declaration", "references",
    }

    def _normalise(raw: str) -> str:
        s = raw.strip()
        s = re.sub(r"[*_#]+", "", s)
        s = re.sub(r"^[-•→▸]+\s*", "", s)
        s = s.rstrip(":").strip()
        return s.lower()

    for line in text.split("\n"):
        stripped = line.strip()
        if not stripped:
            current_lines.append("")
            continue

        norm = _normalise(stripped)

        is_header = (
            (re.sub(r"[*_#:\s]", "", stripped).isupper()
             and 3 < len(re.sub(r"\s", "", stripped)) < 50) or
            (norm in SECTION_KEYWORDS and len(stripped) < 60) or
            (norm.rstrip(":") in SECTION_KEYWORDS and len(stripped) < 60)
        )

        if is_header:
            if current_lines:
                sections[current_key] = "\n".join(current_lines).strip()
            current_key = norm.rstrip(":").strip()
            current_lines = []
        else:
            current_lines.append(stripped)

    if current_lines:
        sections[current_key] = "\n".join(current_lines).strip()

    return sections


def _ordered_sections(sections: dict) -> list:
    """Flatten parsed sections into (display_title, content) in a fixed order."""
    rendered = set()
    items = []
    for key, display_title in SECTION_ORDER:
        if key in sections and key not in rendered:
            items.append((display_title, sections[key]))
            rendered.add(key)
    for key, content in sections.items():
        if key in rendered or key.lower() in SKIP_KEYS:
            continue
        if len(key.split()) == 2 and key.replace(" ", "").isalpha():
            continue  # looks like a person's name
        items.append((key.title(), content))
    return items


def _split_lines(content: str):
    """Yield (kind, text) for body lines: bullet / paragraph / empty."""
    for line in content.split("\n"):
        line = line.strip()
        if not line:
            yield ("empty", "")
            continue
        if line.startswith(("-", "•", "*", "→", "▸")):
            yield ("bullet", line.lstrip("-•*→▸ ").strip())
        elif re.match(r"^\d+[\.\)]\s", line):
            yield ("bullet", re.sub(r"^\d+[\.\)]\s*", "", line))
        else:
            yield ("paragraph", line)


def _build_styles(theme_hex):
    primary = colors.HexColor(theme_hex)
    muted = colors.HexColor(MUTED)
    text = colors.HexColor(TEXT)
    border = colors.HexColor(BORDER)

    def P(name, **kw):
        defaults = dict(fontName="Helvetica", fontSize=9, leading=13,
                        textColor=text, spaceAfter=4)
        defaults.update(kw)
        return ParagraphStyle(name, **defaults)

    s = {}
    s["name"] = P("name", fontName="Helvetica-Bold", fontSize=22,
                  textColor=primary, spaceAfter=2, leading=26)
    s["contact"] = P("contact", fontSize=8.5, textColor=muted, spaceAfter=8, leading=13)
    s["section_head"] = P("section_head", fontName="Helvetica-Bold", fontSize=10,
                          textColor=primary, spaceBefore=9, spaceAfter=3,
                          leading=14, textTransform="uppercase")
    s["body"] = P("body")
    s["bullet"] = P("bullet", leftIndent=12, bulletIndent=4, bulletText="•")

    # Minimal (serif, letterspaced uppercase)
    s["min_name"] = P("min_name", fontName="Times-Bold", fontSize=22,
                      textColor=text, spaceAfter=2, leading=26)
    s["min_contact"] = P("min_contact", fontName="Times-Roman", fontSize=8.5,
                         textColor=muted, spaceAfter=8, leading=13)
    s["min_head"] = P("min_head", fontName="Helvetica-Bold", fontSize=9,
                      textColor=text, spaceBefore=10, spaceAfter=4,
                      leading=12, textTransform="uppercase", letterSpacing=2)
    s["min_body"] = P("min_body", fontName="Times-Roman", fontSize=9.5,
                      leading=14, spaceAfter=4)
    s["min_bullet"] = P("min_bullet", fontName="Times-Roman", fontSize=9.5,
                        leading=14, leftIndent=12, bulletIndent=4, bulletText="•")

    # Modern sidebar
    s["side_name"] = P("side_name", fontName="Helvetica-Bold", fontSize=15,
                       leading=18, textColor=WHITE, spaceAfter=2)
    s["side_meta"] = P("side_meta", fontSize=8, leading=11, textColor=WHITE, spaceAfter=4)
    s["side_head"] = P("side_head", fontName="Helvetica-Bold", fontSize=8.5,
                       leading=11, spaceBefore=8, spaceAfter=3, textColor=WHITE,
                       textTransform="uppercase")
    s["side_body"] = P("side_body", fontSize=8, leading=11, textColor=WHITE, spaceAfter=3)

    # Google banner
    s["banner_name"] = P("banner_name", fontName="Helvetica-Bold", fontSize=24,
                         leading=28, textColor=WHITE, spaceAfter=2)
    s["banner_contact"] = P("banner_contact", fontSize=9, leading=13,
                            textColor=WHITE, spaceAfter=2)

    # Microsoft
    s["ms_name"] = P("ms_name", fontName="Helvetica", fontSize=20,
                     leading=24, textColor=WHITE, spaceAfter=1)
    s["ms_contact"] = P("ms_contact", fontSize=8.5, leading=12,
                        textColor=WHITE, spaceAfter=2)
    s["ms_head"] = P("ms_head", fontName="Helvetica-Bold", fontSize=10,
                     textColor=primary, spaceBefore=8, spaceAfter=3,
                     leading=13, textTransform="uppercase")
    return s


def _add_section(story, styles, title, content, theme_hex, variant):
    """Append one labeled section in the given style variant."""
    if variant == "minimal":
        story.append(Paragraph(title.upper(), styles["min_head"]))
        style_body, style_bullet = styles["min_body"], styles["min_bullet"]
    elif variant == "side":
        story.append(Paragraph(title.upper(), styles["side_head"]))
        style_body = style_bullet = styles["side_body"]
    elif variant == "ms":
        story.append(Paragraph(title.upper(), styles["ms_head"]))
        style_body, style_bullet = styles["body"], styles["bullet"]
    else:
        story.append(Paragraph(title.upper(), styles["section_head"]))
        story.append(HRFlowable(width="100%", thickness=0.5,
                                color=colors.HexColor(BORDER), spaceAfter=4))
        style_body, style_bullet = styles["body"], styles["bullet"]

    for kind, text in _split_lines(content):
        if kind == "empty":
            story.append(Spacer(1, 2))
        else:
            story.append(Paragraph(text, style_bullet if kind == "bullet" else style_body))
    story.append(Spacer(1, 2))


FULL_WIDTH = 194 * mm


def _render_professional(story, styles, sections, name, contact_str, theme_hex):
    story.append(Paragraph(name.title(), styles["name"]))
    if contact_str:
        story.append(Paragraph(contact_str, styles["contact"]))
    story.append(HRFlowable(width="100%", thickness=1.5,
                            color=colors.HexColor(theme_hex), spaceAfter=8))
    for title, content in _ordered_sections(sections):
        _add_section(story, styles, title, content, theme_hex, "standard")


def _render_minimal(story, styles, sections, name, contact_str, theme_hex):
    story.append(Paragraph(name.upper(), styles["min_name"]))
    if contact_str:
        story.append(Paragraph(contact_str, styles["min_contact"]))
    story.append(HRFlowable(width="100%", thickness=0.8,
                            color=colors.HexColor(TEXT), spaceAfter=8))
    for title, content in _ordered_sections(sections):
        _add_section(story, styles, title, content, theme_hex, "minimal")
        story.append(HRFlowable(width="100%", thickness=0.4,
                                color=colors.HexColor(BORDER), spaceAfter=2))


def _render_modern(story, styles, sections, name, contact_str, theme_hex):
    left, right = [], []
    left.append(Paragraph(name, styles["side_name"]))
    for part in [p.strip() for p in contact_str.split("|")]:
        if part:
            left.append(Paragraph(part, styles["side_meta"]))

    for title, content in _ordered_sections(sections):
        if title.lower() in {"skills", "technical skills", "languages", "education"}:
            _add_section(left, styles, title, content, theme_hex, "side")
        else:
            _add_section(right, styles, title, content, theme_hex, "standard")

    tbl = Table([[left, right]], colWidths=[78 * mm, 116 * mm])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), colors.HexColor(theme_hex)),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (0, 0), 12),
        ("RIGHTPADDING", (0, 0), (0, 0), 12),
        ("LEFTPADDING", (1, 0), (1, 0), 14),
        ("RIGHTPADDING", (1, 0), (1, 0), 2),
    ]))
    story.append(tbl)


def _render_google(story, styles, sections, name, contact_str, theme_hex):
    header_flow = [Paragraph(name, styles["banner_name"])]
    if contact_str:
        header_flow.append(Paragraph(contact_str, styles["banner_contact"]))
    header = Table([[header_flow]], colWidths=[FULL_WIDTH])
    header.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(theme_hex)),
        ("LEFTPADDING", (0, 0), (-1, -1), 18),
        ("RIGHTPADDING", (0, 0), (-1, -1), 18),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
    ]))
    story.append(header)
    story.append(Spacer(1, 6))
    for title, content in _ordered_sections(sections):
        story.append(Paragraph(title.upper(), styles["section_head"]))
        story.append(HRFlowable(width="100%", thickness=2,
                                color=colors.HexColor(theme_hex), spaceAfter=4))
        for kind, text in _split_lines(content):
            story.append(Paragraph(text, styles["bullet"] if kind == "bullet" else styles["body"]))
        story.append(Spacer(1, 4))


def _render_microsoft(story, styles, sections, name, contact_str, theme_hex):
    header_flow = [Paragraph(name, styles["ms_name"])]
    if contact_str:
        header_flow.append(Paragraph(contact_str, styles["ms_contact"]))
    header = Table([[header_flow]], colWidths=[FULL_WIDTH])
    header.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(TEXT)),
        ("LEFTPADDING", (0, 0), (-1, -1), 16),
        ("RIGHTPADDING", (0, 0), (-1, -1), 16),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(header)
    story.append(Spacer(1, 6))

    left, right = [], []
    for title, content in _ordered_sections(sections):
        if title.lower() in {"skills", "technical skills", "languages", "education",
                             "certifications", "achievements"}:
            _add_section(left, styles, title, content, theme_hex, "ms")
        else:
            _add_section(right, styles, title, content, theme_hex, "standard")

    body = Table([[left, right]], colWidths=[66 * mm, 128 * mm])
    body.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(body)


RENDERERS = {
    "professional": _render_professional,
    "minimal": _render_minimal,
    "modern": _render_modern,
    "google": _render_google,
    "microsoft": _render_microsoft,
}


def generate_resume_pdf(
    resume_text: str,
    name: str = "",
    phone: str = "",
    email: str = "",
    location: str = "",
    linkedin: str = "",
    template: str = "professional",
    color_theme: str = "emerald",
) -> bytes:
    """Render resume text into a PDF using the given template/theme."""
    if not REPORTLAB_OK:
        raise ImportError("reportlab not installed. Run: pip install reportlab")

    template = template if template in RENDERERS else "professional"
    theme_hex = THEMES.get(color_theme, THEMES["emerald"])
    styles = _build_styles(theme_hex)

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
    )

    story = []

    lines = [l.strip() for l in resume_text.split("\n") if l.strip()]
    display_name = name if name else (lines[0] if lines else "Your Name")

    contact_parts = [p for p in [phone, email, location, linkedin] if p and p.strip()]
    contact_str = "  |  ".join(contact_parts)

    sections = _parse_resume_sections(resume_text)

    RENDERERS[template](story, styles, sections, display_name, contact_str, theme_hex=theme_hex)

    doc.build(story)
    return buf.getvalue()


if __name__ == "__main__":
    import sys
    import json
    try:
        data = json.load(sys.stdin)
        pdf_bytes = generate_resume_pdf(
            resume_text=data.get("resume_text", ""),
            name=data.get("name", ""),
            phone=data.get("phone", ""),
            email=data.get("email", ""),
            location=data.get("location", ""),
            linkedin=data.get("linkedin", ""),
            template=data.get("template", "professional"),
            color_theme=data.get("color_theme", "emerald"),
        )
        sys.stdout.buffer.write(pdf_bytes)
    except Exception as e:
        sys.stderr.write(str(e))
        sys.exit(1)