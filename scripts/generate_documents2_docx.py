# -*- coding: utf-8 -*-
"""
Compile the 9 Markdown research reports in documents2/ (01_*.md .. 09_*.md)
into corporate-styled Microsoft Word (.docx) documents in documents2/.

Mermaid code blocks are rendered to high-DPI PNGs using Playwright Chromium
(with a deterministic Pillow fallback if offline) and stored outside
documents2/ inside scratch so documents2/ stays strictly 9 .md + 9 .docx.
"""

from __future__ import annotations

import hashlib
import html
import os
import re
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import docx
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent
DOCS2_DIR = ROOT_DIR / "documents2"
DIAGRAM_DIR = Path(
    r"C:\Users\Admin\.gemini\antigravity\brain\4b0b0f98-9895-4406-8094-d0957910cc8a\scratch\doc2_diagrams"
)
DIAGRAM_DIR.mkdir(parents=True, exist_ok=True)

NAVY = RGBColor(0x1F, 0x4E, 0x78)
STEEL = RGBColor(0x2E, 0x75, 0xB6)
DARK_TEXT = RGBColor(0x22, 0x22, 0x22)
MUTED_TEXT = RGBColor(0x55, 0x5E, 0x68)
CODE_RED = RGBColor(0xB9, 0x1C, 0x1C)
LINK_BLUE = RGBColor(0x1D, 0x4E, 0xD8)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)


def set_cell_background(cell, fill_hex: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:shd")):
        tc_pr.remove(old)
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tc_pr.append(shd)


def set_cell_margins(cell, top=100, bottom=100, left=140, right=140) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:tcMar")):
        tc_pr.remove(old)
    tc_mar = OxmlElement("w:tcMar")
    for margin, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{margin}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def set_table_borders(table, color="CBD5E1", sz="4") -> None:
    tbl_pr = table._tbl.tblPr
    for old in tbl_pr.findall(qn("w:tblBorders")):
        tbl_pr.remove(old)
    borders = parse_xml(
        f"""
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideH w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideV w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>
        </w:tblBorders>
        """
    )
    tbl_pr.append(borders)


def set_callout_borders(table, border_color="1F4E78") -> None:
    tbl_pr = table._tbl.tblPr
    for old in tbl_pr.findall(qn("w:tblBorders")):
        tbl_pr.remove(old)
    borders = parse_xml(
        f"""
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
            <w:bottom w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
            <w:left w:val="single" w:sz="24" w:space="0" w:color="{border_color}"/>
            <w:right w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
            <w:insideH w:val="none"/>
            <w:insideV w:val="none"/>
        </w:tblBorders>
        """
    )
    tbl_pr.append(borders)


def add_page_number_field(paragraph) -> None:
    run1 = paragraph.add_run("Trang ")
    run1.font.name = "Calibri"
    run1.font.size = Pt(9)
    run1.font.color.rgb = MUTED_TEXT

    fld_char1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w"))
    instr = parse_xml(r'<w:instrText %s xml:space="preserve"> PAGE </w:instrText>' % nsdecls("w"))
    fld_char2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w"))
    fld_char3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w"))

    r_page = paragraph.add_run()
    r_page.font.name = "Calibri"
    r_page.font.size = Pt(9)
    r_page.font.color.rgb = MUTED_TEXT
    r_page._r.append(fld_char1)
    r_page._r.append(instr)
    r_page._r.append(fld_char2)
    r_page._r.append(fld_char3)


def normalize_latex(expr: str) -> str:
    s = expr.strip()
    replacements = [
        (r"\times", "×"),
        (r"\rightarrow", "→"),
        (r"\to", "→"),
        (r"\le", "≤"),
        (r"\ge", "≥"),
        (r"\approx", "≈"),
        (r"\max", "max"),
        (r"\left(", "("),
        (r"\right)", ")"),
        (r"\left", ""),
        (r"\right", ""),
        (r"\frac", ""),
    ]
    for k, v in replacements:
        s = s.replace(k, v)
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"([A-Za-z])_\{([^}]*)\}", r"\1(\2)", s)
    s = s.replace("{", "").replace("}", "")
    return s


def preprocess_inline_text(text: str) -> str:
    # Convert markdown links cleanly: [name](file:///...) -> name ; [name](https://...) -> name (https://...)
    def _link_sub(m: re.Match) -> str:
        label = m.group(1).strip()
        target = m.group(2).strip()
        if target.startswith("file:///"):
            return f"**{label}**"
        if label == target or target in label:
            return target
        return f"{label} ({target})"

    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _link_sub, text)
    # Clean inline LaTeX $...$ (non-greedy, avoid dollar currency like $12 or $50)
    text = re.sub(
        r"\$([^$\n]*[\\×_={}][^$\n]*)\$",
        lambda m: normalize_latex(m.group(1)),
        text,
    )
    return text


def add_inline_runs(
    paragraph,
    text: str,
    base_color: RGBColor = DARK_TEXT,
    base_size: Pt = Pt(10.5),
    force_bold: bool = False,
) -> None:
    text = preprocess_inline_text(text)
    pattern = re.compile(r"(\*\*[^*]+?\*\*|`[^`]+?`|\*[^*\n]+?\*)")
    parts = pattern.split(text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            r = paragraph.add_run(part[2:-2])
            r.bold = True
            r.font.name = "Calibri"
            r.font.size = base_size
            r.font.color.rgb = base_color
        elif part.startswith("`") and part.endswith("`") and len(part) >= 2:
            r = paragraph.add_run(part[1:-1])
            r.font.name = "Consolas"
            r.font.size = Pt(max(8.5, base_size.pt - 1.0))
            r.bold = True if force_bold else False
            r.font.color.rgb = WHITE if base_color == WHITE else CODE_RED
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            r = paragraph.add_run(part[1:-1])
            r.italic = True
            r.bold = force_bold
            r.font.name = "Calibri"
            r.font.size = base_size
            r.font.color.rgb = base_color
        else:
            r = paragraph.add_run(part)
            r.bold = force_bold
            r.font.name = "Calibri"
            r.font.size = base_size
            r.font.color.rgb = base_color


def add_heading(doc: docx.Document, level: int, text: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    clean_text = preprocess_inline_text(text).replace("**", "").replace("`", "")
    if level == 2:
        p.paragraph_format.space_before = Pt(14)
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run(clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(14)
        r.font.bold = True
        r.font.color.rgb = NAVY
        # Add subtle bottom border to H2
        p_pr = p._p.get_or_add_pPr()
        p_bdr = parse_xml(
            f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="6" w:space="3" w:color="2E75B6"/></w:pBdr>'
        )
        p_pr.append(p_bdr)
    elif level == 3:
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(3)
        r = p.add_run(clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(12)
        r.font.bold = True
        r.font.color.rgb = STEEL
    else:
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = DARK_TEXT


def add_divider(doc: docx.Document) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(6)
    p_pr = p._p.get_or_add_pPr()
    p_bdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="4" w:space="1" w:color="CBD5E1"/></w:pBdr>'
    )
    p_pr.append(p_bdr)


def add_callout_box(doc: docx.Document, lines: List[str]) -> None:
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_callout_borders(table, "1F4E78")
    cell = table.cell(0, 0)
    cell.width = Inches(6.8)
    set_cell_background(cell, "F1F5F9")
    set_cell_margins(cell, top=110, bottom=110, left=160, right=140)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    for idx, line in enumerate(lines):
        if idx > 0:
            p = cell.add_paragraph()
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(0)
        add_inline_runs(p, line, base_color=NAVY, base_size=Pt(10))

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_code_block(doc: docx.Document, lines: List[str]) -> None:
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table, color="E2E8F0", sz="4")
    cell = table.cell(0, 0)
    cell.width = Inches(6.8)
    set_cell_background(cell, "F8FAFC")
    set_cell_margins(cell, top=100, bottom=100, left=140, right=140)
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run("\n".join(lines))
    r.font.name = "Consolas"
    r.font.size = Pt(9)
    r.font.color.rgb = DARK_TEXT
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def add_markdown_table(doc: docx.Document, rows: List[List[str]]) -> None:
    if len(rows) < 2:
        return
    headers = rows[0]
    body_rows = [r for r in rows[2:]] if re.match(r"^[:\-|\s]+$", "".join(rows[1])) else rows[1:]
    num_cols = len(headers)
    if num_cols == 0:
        return

    table = doc.add_table(rows=1 + len(body_rows), cols=num_cols)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table, color="CBD5E1", sz="4")

    # Header row
    hdr_cells = table.rows[0].cells
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    tr_pr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
    tr_pr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))

    for c_idx, text in enumerate(headers):
        cell = hdr_cells[c_idx]
        set_cell_background(cell, "1F4E78")
        set_cell_margins(cell, top=100, bottom=100, left=110, right=110)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        add_inline_runs(p, text.strip(), base_color=WHITE, base_size=Pt(9.5), force_bold=True)

    for r_idx, row in enumerate(body_rows):
        row_obj = table.rows[r_idx + 1]
        row_obj._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx in range(num_cols):
            val = row[c_idx].strip() if c_idx < len(row) else ""
            cell = row_obj.cells[c_idx]
            set_cell_background(cell, bg)
            set_cell_margins(cell, top=80, bottom=80, left=110, right=110)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            segments = re.split(r"<br\s*/?>", val, flags=re.IGNORECASE)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(1)
            for s_idx, seg in enumerate(segments):
                if s_idx > 0:
                    p = cell.add_paragraph()
                    p.paragraph_format.space_before = Pt(1)
                    p.paragraph_format.space_after = Pt(1)
                add_inline_runs(p, seg.strip(), base_color=DARK_TEXT, base_size=Pt(9.5))

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(0)
    spacer.paragraph_format.space_after = Pt(4)


def fallback_pillow_diagram(mermaid_code: str, out_path: Path) -> None:
    lines = [ln.strip() for ln in mermaid_code.splitlines() if ln.strip()][:16]
    w, h = 1100, max(240, 70 + len(lines) * 30)
    img = Image.new("RGB", (w, h), (248, 250, 252))
    draw = ImageDraw.Draw(img)
    draw.rectangle([10, 10, w - 11, h - 11], outline=(31, 78, 120), width=3)
    draw.rectangle([10, 10, w - 11, 52], fill=(31, 78, 120))
    font = ImageFont.load_default()
    draw.text((28, 24), "RIKKEI_POST ARCHITECTURE / WORKFLOW DIAGRAM", fill=(255, 255, 255), font=font)
    y = 72
    for ln in lines:
        draw.text((28, y), ln[:120], fill=(34, 34, 34), font=font)
        y += 28
    img.save(out_path, format="PNG")


def render_mermaid_diagrams(mermaid_blocks: Dict[str, str]) -> Dict[str, Path]:
    rendered: Dict[str, Path] = {}
    if not mermaid_blocks:
        return rendered

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1600, "height": 1200}, device_scale_factor=2)
            for key, code in mermaid_blocks.items():
                out_path = DIAGRAM_DIR / f"{key}.png"
                escaped_code = html.escape(code)
                doc_html = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
<style>
  body {{ margin: 0; padding: 20px; background: #ffffff; font-family: 'Segoe UI', Arial, sans-serif; }}
  .mermaid {{ display: inline-block; min-width: 720px; }}
</style>
</head>
<body>
  <div class="mermaid" id="diag">{escaped_code}</div>
  <script>
    mermaid.initialize({{
      startOnLoad: true,
      theme: 'default',
      securityLevel: 'loose',
      flowchart: {{ htmlLabels: true, curve: 'basis' }}
    }});
  </script>
</body>
</html>"""
                try:
                    page.set_content(doc_html, wait_until="networkidle", timeout=20000)
                    page.wait_for_selector("#diag svg", timeout=15000)
                    page.wait_for_timeout(300)
                    svg_box = page.locator("#diag svg").bounding_box()
                    if svg_box and svg_box["width"] > 20 and svg_box["height"] > 20:
                        page.locator("#diag svg").screenshot(path=str(out_path))
                        rendered[key] = out_path
                        continue
                except Exception as exc:
                    print(f"[WARN] Mermaid render fallback for {key}: {exc}")
                fallback_pillow_diagram(code, out_path)
                rendered[key] = out_path
            browser.close()
    except Exception as exc:
        print(f"[WARN] Playwright failed, using Pillow fallback: {exc}")
        for key, code in mermaid_blocks.items():
            out_path = DIAGRAM_DIR / f"{key}.png"
            fallback_pillow_diagram(code, out_path)
            rendered[key] = out_path

    return rendered


def parse_pipe_row(line: str) -> List[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [c.strip() for c in stripped.split("|")]


def build_banner(doc: docx.Document, title: str, subtitle: str, filename: str) -> None:
    table = doc.add_table(rows=2, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table, color="1F4E78", sz="6")

    c0 = table.cell(0, 0)
    c0.width = Inches(6.8)
    set_cell_background(c0, "1F4E78")
    set_cell_margins(c0, top=140, bottom=140, left=180, right=180)
    p0 = c0.paragraphs[0]
    p0.paragraph_format.space_before = Pt(0)
    p0.paragraph_format.space_after = Pt(2)
    r_tag = p0.add_run("RIKKEI_POST — HỒ SƠ BÁO CÁO NGHIÊN CỨU & THỰC NGHIỆM LOGISTICS\n")
    r_tag.font.name = "Calibri"
    r_tag.font.size = Pt(9)
    r_tag.font.bold = True
    r_tag.font.color.rgb = RGBColor(0xBF, 0xDB, 0xFE)

    r_title = p0.add_run(title)
    r_title.font.name = "Calibri"
    r_title.font.size = Pt(16)
    r_title.font.bold = True
    r_title.font.color.rgb = WHITE

    c1 = table.cell(1, 0)
    c1.width = Inches(6.8)
    set_cell_background(c1, "EEF4FA")
    set_cell_margins(c1, top=80, bottom=80, left=180, right=180)
    p1 = c1.paragraphs[0]
    p1.paragraph_format.space_before = Pt(0)
    p1.paragraph_format.space_after = Pt(0)
    meta = f"{subtitle}  |  Tác giả: Nguyễn Công Hưởng  |  Ngày chốt: 02/12/2026  |  Tệp: {filename}" if subtitle else f"Tác giả: Nguyễn Công Hưởng  |  Ngày chốt: 02/12/2026  |  Tệp: {filename}"
    r_sub = p1.add_run(meta)
    r_sub.font.name = "Calibri"
    r_sub.font.size = Pt(9.5)
    r_sub.font.italic = True
    r_sub.font.color.rgb = NAVY

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(6)


def compile_markdown_to_docx(md_path: Path, diagram_map: Dict[str, Path]) -> Path:
    raw = md_path.read_text(encoding="utf-8")
    lines = raw.splitlines()

    doc = docx.Document()
    for section in doc.sections:
        section.top_margin = Inches(0.75)
        section.bottom_margin = Inches(0.75)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)

        # Header & Footer
        hdr = section.header.paragraphs[0]
        hdr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        rh = hdr.add_run("Rikkei_Post Smart Logistics R&D Suite  |  documents2")
        rh.font.name = "Calibri"
        rh.font.size = Pt(8.5)
        rh.font.color.rgb = MUTED_TEXT

        ftr = section.footer.paragraphs[0]
        ftr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        add_page_number_field(ftr)

    # Extract Title and Subtitle
    title = md_path.stem
    subtitle = ""
    start_idx = 0
    if lines and lines[0].startswith("# "):
        title = lines[0][2:].strip()
        start_idx = 1
        if start_idx < len(lines) and lines[start_idx].startswith("**") and lines[start_idx].endswith("**"):
            subtitle = lines[start_idx].strip("*").strip()
            start_idx += 1
        while start_idx < len(lines) and lines[start_idx].strip() in ("", "---"):
            start_idx += 1

    out_path = md_path.with_suffix(".docx")
    build_banner(doc, title, subtitle, out_path.name)

    diagram_counter = 0
    i = start_idx
    n = len(lines)
    while i < n:
        ln = lines[i]
        stripped = ln.strip()

        if not stripped:
            i += 1
            continue

        if stripped == "---":
            add_divider(doc)
            i += 1
            continue

        # Display math $$ ... $$
        if stripped.startswith("$$") and stripped.endswith("$$") and len(stripped) > 4:
            eq = normalize_latex(stripped[2:-2])
            add_callout_box(doc, [f"**Công thức:** `{eq}`"])
            i += 1
            continue

        # Fenced code or Mermaid
        if stripped.startswith("```"):
            lang = stripped[3:].strip().lower()
            block_lines: List[str] = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                block_lines.append(lines[i])
                i += 1
            i += 1  # consume closing ```
            if lang == "mermaid":
                diagram_counter += 1
                key = f"{md_path.stem}_m{diagram_counter}"
                img_path = diagram_map.get(key)
                if img_path and img_path.exists():
                    p_img = doc.add_paragraph()
                    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_img.paragraph_format.space_before = Pt(6)
                    p_img.paragraph_format.space_after = Pt(2)
                    p_img.paragraph_format.keep_with_next = True
                    with Image.open(img_path) as im:
                        px_w, px_h = im.size
                    max_w_in, max_h_in = 6.4, 5.8
                    width_in = min(max_w_in, max(3.6, px_w / 180.0))
                    aspect = px_h / max(1, px_w)
                    height_in = width_in * aspect
                    if height_in > max_h_in:
                        height_in = max_h_in
                        width_in = height_in / max(0.01, aspect)
                    p_img.add_run().add_picture(str(img_path), width=Inches(width_in))

                    cap = doc.add_paragraph()
                    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    cap.paragraph_format.space_before = Pt(0)
                    cap.paragraph_format.space_after = Pt(8)
                    rc = cap.add_run(f"Hình {diagram_counter}: Sơ đồ minh họa quy trình / kiến trúc ({md_path.stem})")
                    rc.font.name = "Calibri"
                    rc.font.size = Pt(9)
                    rc.font.italic = True
                    rc.font.color.rgb = MUTED_TEXT
                else:
                    add_code_block(doc, block_lines)
            else:
                add_code_block(doc, block_lines)
            continue

        # Headings
        hm = re.match(r"^(#{2,4})\s+(.*)$", stripped)
        if hm:
            add_heading(doc, len(hm.group(1)), hm.group(2).strip())
            i += 1
            continue

        # Blockquotes
        if stripped.startswith(">"):
            q_lines: List[str] = []
            while i < n and lines[i].strip().startswith(">"):
                q_lines.append(lines[i].strip()[1:].strip())
                i += 1
            add_callout_box(doc, q_lines)
            continue

        # Tables
        if "|" in stripped and stripped.startswith("|") and i + 1 < n and "|" in lines[i + 1]:
            tbl_rows: List[List[str]] = []
            while i < n and lines[i].strip().startswith("|"):
                tbl_rows.append(parse_pipe_row(lines[i]))
                i += 1
            add_markdown_table(doc, tbl_rows)
            continue

        # Bullet / Numbered lists
        bm = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", ln)
        if bm:
            indent_spaces = len(bm.group(1))
            marker = bm.group(2)
            content = bm.group(3).strip()
            p = doc.add_paragraph()
            left_in = 0.22 + (0.22 if indent_spaces >= 2 else 0.0)
            p.paragraph_format.left_indent = Inches(left_in)
            p.paragraph_format.first_line_indent = Inches(-0.16)
            p.paragraph_format.space_before = Pt(1.5)
            p.paragraph_format.space_after = Pt(2)
            prefix = f"{marker} " if marker.endswith(".") else "•  "
            rp = p.add_run(prefix)
            rp.font.name = "Calibri"
            rp.font.size = Pt(10.5)
            rp.bold = marker.endswith(".")
            rp.font.color.rgb = NAVY
            add_inline_runs(p, content)
            i += 1
            continue

        # Regular paragraph
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(4)
        add_inline_runs(p, stripped)
        i += 1

    doc.save(out_path)
    return out_path


def main() -> int:
    md_files = sorted(DOCS2_DIR.glob("[0-9][0-9]_*.md"))
    if len(md_files) != 9:
        print(f"ERROR: Expected 9 markdown files in {DOCS2_DIR}, found {len(md_files)}", file=sys.stderr)
        return 1

    mermaid_blocks: Dict[str, str] = {}
    for md in md_files:
        lines = md.read_text(encoding="utf-8").splitlines()
        idx = 0
        count = 0
        while idx < len(lines):
            if lines[idx].strip().lower() == "```mermaid":
                count += 1
                idx += 1
                buf = []
                while idx < len(lines) and not lines[idx].strip().startswith("```"):
                    buf.append(lines[idx])
                    idx += 1
                key = f"{md.stem}_m{count}"
                mermaid_blocks[key] = "\n".join(buf)
            idx += 1

    print(f"Found {len(mermaid_blocks)} Mermaid diagrams across {len(md_files)} reports. Rendering...")
    diagram_map = render_mermaid_diagrams(mermaid_blocks)

    for md in md_files:
        out = compile_markdown_to_docx(md, diagram_map)
        print(f"Generated: {out.name} ({out.stat().st_size:,} bytes)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
