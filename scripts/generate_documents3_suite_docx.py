# -*- coding: utf-8 -*-
"""
Compile the 3 enterprise architecture & modeling Markdown specifications in documents3/
into polished corporate Microsoft Word (.docx) deliverables:
  1. Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.docx (Business Design)
  2. So_Do_Use_Case_Cac_Role_Rikkei_Post.docx          (11 Role Use Cases — 1 diagram per role)
  3. Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.docx     (18 Feature Sequence Diagrams — 1 per feature)

Uses Playwright Chromium + Mermaid v11 with dynamic bounding-box viewport expansion
to guarantee zero text clipping and zero aspect-ratio distortion.
"""

from __future__ import annotations

import hashlib
import html
import re
import sys
from dataclasses import dataclass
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
DOCS3_DIR = ROOT_DIR / "documents3"
DIAGRAM_DIR = Path(
    r"C:\Users\Admin\.gemini\antigravity\brain\4b0b0f98-9895-4406-8094-d0957910cc8a\scratch\doc3_suite_diagrams"
)
DIAGRAM_DIR.mkdir(parents=True, exist_ok=True)

NAVY = RGBColor(0x1F, 0x4E, 0x78)
DARK_SLATE = RGBColor(0x0F, 0x17, 0x2A)
CRIMSON = RGBColor(0xB9, 0x1C, 0x1C)
STEEL = RGBColor(0x2E, 0x75, 0xB6)
DARK_TEXT = RGBColor(0x1E, 0x29, 0x3B)
MUTED_TEXT = RGBColor(0x55, 0x5E, 0x68)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)


@dataclass
class DocConfig:
    slug: str
    md_name: str
    docx_name: str
    kicker: str
    title: str
    subtitle: str
    toc_heading: str
    toc_col_label: str
    toc_prefix: str
    kpis: List[Tuple[str, str, str]]


DOC_CONFIGS = [
    DocConfig(
        slug="bdd",
        md_name="Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.md",
        docx_name="Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.docx",
        kicker="RIKKEI_POST  •  ENTERPRISE BUSINESS DESIGN SPECIFICATION",
        title="THIẾT KẾ NGHIỆP VỤ TOÀN BỘ DỰ ÁN",
        subtitle="Đặc tả 10 Phân hệ Vận hành Chuyển phát Nhanh Hub-and-Spoke, WMS/TMS, Last-Mile, Tài chính COD/3P, Vật tư, AI & Cơ sở dữ liệu 49 Entities",
        toc_heading="MỤC LỤC 10 PHẦN THIẾT KẾ NGHIỆP VỤ",
        toc_col_label="Phần",
        toc_prefix="Phần",
        kpis=[
            ("49 Entities", "CSDL PostgreSQL Code-First", "1F4E78"),
            ("32 / 38", "REST Controllers / Pages UI", "B91C1C"),
            ("11 Scopes", "Ma trận Phân quyền RBAC", "0F766E"),
            ("15 / 52 PASS", "JUnit Suites / Test Cases", "1E293B"),
        ],
    ),
    DocConfig(
        slug="usecase",
        md_name="So_Do_Use_Case_Cac_Role_Rikkei_Post.md",
        docx_name="So_Do_Use_Case_Cac_Role_Rikkei_Post.docx",
        kicker="RIKKEI_POST  •  UML USE CASE ARCHITECTURE BY ROLE",
        title="SƠ ĐỒ USE CASE TOÀN BỘ CÁC ROLE",
        subtitle="Phân rã Thẩm quyền & Biểu đồ Use Case Độc lập cho Tất cả 11 Vai trò Nghiệp vụ trong Hệ thống Rikkei_Post (Mỗi Role 1 Sơ đồ Chuyên biệt)",
        toc_heading="DANH MỤC 11 ROLE & SƠ ĐỒ USE CASE TƯƠNG ỨNG",
        toc_col_label="Role",
        toc_prefix="Role",
        kpis=[
            ("11 Roles", "Phạm vi Nghiệp vụ Hệ thống", "1F4E78"),
            ("11 Sơ đồ", "Mỗi Role 1 Sơ đồ Use Case", "B91C1C"),
            ("100% RBAC", "Khớp @PreAuthorize Backend", "0F766E"),
            ("32 APIs", "Toàn bộ Controllers Hiện hành", "1E293B"),
        ],
    ),
    DocConfig(
        slug="sequence",
        md_name="Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.md",
        docx_name="Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.docx",
        kicker="RIKKEI_POST  •  UML SEQUENCE DIAGRAMS BY FEATURE",
        title="BIỂU ĐỒ TUẦN TỰ CÁC CHỨC NĂNG HỆ THỐNG",
        subtitle="Đặc tả Tương tác Thời gian thực Frontend — Spring Boot Controller — Service — PostgreSQL / AI / Cloud cho 18 Chức năng Toàn dự án",
        toc_heading="DANH MỤC 18 CHỨC NĂNG & BIỂU ĐỒ TUẦN TỰ UML",
        toc_col_label="Mục",
        toc_prefix="CN",
        kpis=[
            ("18 Chức năng", "Bao phủ 32 REST Controllers", "1F4E78"),
            ("18 Sơ đồ UML", "Mỗi Chức năng 1 Biểu đồ Tuần tự", "B91C1C"),
            ("49 Entities", "Truy vết Tầng Dữ liệu Thật", "0F766E"),
            ("Real-time + AI", "STOMP WS, Kafka, PayOS, R2, RAG", "1E293B"),
        ],
    ),
]


def set_cell_background(cell, fill_hex: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:shd")):
        tc_pr.remove(old)
    tc_pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))


def set_cell_margins(cell, top=95, bottom=95, left=130, right=130) -> None:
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


def set_row_cant_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:cantSplit")) is None:
        tr_pr.append(OxmlElement("w:cantSplit"))


def set_row_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:tblHeader")) is None:
        tr_pr.append(OxmlElement("w:tblHeader"))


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


def add_word_field(paragraph, field_name: str, color: RGBColor = MUTED_TEXT, size_pt: int = 9, bold: bool = False) -> None:
    r = paragraph.add_run()
    r.font.name = "Calibri"
    r.font.size = Pt(size_pt)
    r.font.bold = bold
    r.font.color.rgb = color
    r._r.append(parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w")))
    r._r.append(parse_xml(r'<w:instrText %s xml:space="preserve"> %s </w:instrText>' % (nsdecls("w"), field_name)))
    r._r.append(parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w")))
    r._r.append(parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w")))


def normalize_latex(expr: str) -> str:
    s = expr.strip()
    for k, v in [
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
    ]:
        s = s.replace(k, v)
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"([A-Za-z])_\{([^}]*)\}", r"\1(\2)", s)
    return s.replace("{", "").replace("}", "")


def preprocess_inline_text(text: str) -> str:
    def _link_sub(m: re.Match) -> str:
        label = m.group(1).strip()
        target = m.group(2).strip()
        if target.startswith("file:///"):
            return f"**{label}**"
        if label == target or target in label:
            return target
        return f"{label} ({target})"

    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _link_sub, text)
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
    base_size: Pt = Pt(10.2),
    force_bold: bool = False,
) -> None:
    text = preprocess_inline_text(text)
    pattern = re.compile(r"(`[^`]+?`|\*\*.*?\*\*|\*[^*\n]+?\*)")
    for part in pattern.split(text):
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
            r.font.size = Pt(max(8.2, base_size.pt - 1.0))
            r.bold = force_bold
            r.font.color.rgb = WHITE if base_color == WHITE else CRIMSON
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
    if level == 1:
        p.paragraph_format.page_break_before = True
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(7)
        p_pr = p._p.get_or_add_pPr()
        p_pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="1F4E78"/>'))
        r = p.add_run("  " + clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(13.5)
        r.font.bold = True
        r.font.color.rgb = WHITE
    elif level == 2:
        p.paragraph_format.space_before = Pt(11)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run(clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(12)
        r.font.bold = True
        r.font.color.rgb = NAVY
        p_pr = p._p.get_or_add_pPr()
        p_pr.append(
            parse_xml(f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="6" w:space="2" w:color="2E75B6"/></w:pBdr>')
        )
    elif level == 3:
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(2.5)
        r = p.add_run(clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = STEEL
    else:
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(clean_text)
        r.font.name = "Calibri"
        r.font.size = Pt(10.2)
        r.font.bold = True
        r.font.color.rgb = DARK_TEXT


def add_callout_box(doc: docx.Document, lines_list: List[str], border_color: str = "D97706", fill_color: str = "FFFBEB") -> None:
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tbl.columns[0].width = Inches(6.7)
    cell = tbl.cell(0, 0)
    cell.width = Inches(6.7)
    set_row_cant_split(tbl.rows[0])
    set_cell_background(cell, fill_color)
    set_cell_margins(cell, top=95, bottom=95, left=160, right=140)
    set_callout_borders(tbl, border_color=border_color)
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)
    add_inline_runs(p, " ".join(x.strip() for x in lines_list if x.strip()), base_size=Pt(9.8))
    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(3)


def add_code_block(doc: docx.Document, lines_list: List[str]) -> None:
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tbl.columns[0].width = Inches(6.7)
    cell = tbl.cell(0, 0)
    cell.width = Inches(6.7)
    set_row_cant_split(tbl.rows[0])
    set_cell_background(cell, "F8FAFC")
    set_cell_margins(cell, top=80, bottom=80, left=120, right=120)
    set_table_borders(tbl, color="CBD5E1", sz="4")
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)
    r = p.add_run("\n".join(lines_list))
    r.font.name = "Consolas"
    r.font.size = Pt(8.6)
    r.font.color.rgb = DARK_SLATE
    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(3)


def parse_pipe_row(line: str) -> List[str]:
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def is_separator_row(cells: List[str]) -> bool:
    return all(bool(re.match(r"^:?-{2,}:?$", c.strip())) for c in cells if c.strip())


def add_markdown_table(doc: docx.Document, rows: List[List[str]]) -> None:
    if len(rows) < 2:
        return
    header = rows[0]
    body = rows[2:] if is_separator_row(rows[1]) else rows[1:]
    cols = len(header)
    if cols == 0:
        return

    tbl = doc.add_table(rows=1 + len(body), cols=cols)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl, color="CBD5E1", sz="4")

    total_w = 6.7
    col_widths = [total_w / cols] * cols
    if cols == 2:
        col_widths = [2.1, 4.6]
    elif cols == 3:
        if any("ID" in h or "STT" in h or "Mã" in h for h in header[:1]):
            col_widths = [1.05, 2.25, 3.40]
        else:
            col_widths = [1.55, 2.75, 2.40]
    elif cols == 4:
        if any("STT" in h or "Mã" in h or "UC" in h or "Bước" in h for h in header[:1]):
            col_widths = [0.85, 1.85, 2.15, 1.85]
        else:
            col_widths = [1.45, 1.85, 1.70, 1.70]
    elif cols == 5:
        col_widths = [0.55, 1.55, 1.65, 1.55, 1.40]

    hdr_row = tbl.rows[0]
    set_row_cant_split(hdr_row)
    set_row_header(hdr_row)
    for c_idx, cell_text in enumerate(header):
        cell = hdr_row.cells[c_idx]
        cell.width = Inches(col_widths[c_idx])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_background(cell, "1F4E78")
        set_cell_margins(cell, top=80, bottom=80, left=90, right=90)
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(1)
        add_inline_runs(p, cell_text, base_color=WHITE, base_size=Pt(9.2), force_bold=True)

    for r_idx, row_data in enumerate(body):
        row = tbl.rows[r_idx + 1]
        set_row_cant_split(row)
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx in range(cols):
            val = row_data[c_idx] if c_idx < len(row_data) else ""
            cell = row.cells[c_idx]
            cell.width = Inches(col_widths[c_idx])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            set_cell_background(cell, bg)
            set_cell_margins(cell, top=65, bottom=65, left=90, right=90)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(1)
            p.paragraph_format.space_after = Pt(1)
            add_inline_runs(p, val.replace("<br/>", "\n").replace("<br>", "\n"), base_size=Pt(9.0))

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(4)


def render_fallback_diagram(diagram_code: str, out_path: Path) -> None:
    lines = [ln.strip() for ln in diagram_code.splitlines() if ln.strip()][:20]
    width = 1280
    line_h = 32
    height = 110 + len(lines) * line_h
    img = Image.new("RGB", (width, height), (248, 250, 252))
    draw = ImageDraw.Draw(img)
    draw.rectangle([16, 16, width - 16, height - 16], outline=(31, 78, 120), width=3)
    draw.rectangle([16, 16, width - 16, 68], fill=(31, 78, 120))
    try:
        font_hdr = ImageFont.truetype("C:/Windows/Fonts/calibrib.ttf", 21)
        font_body = ImageFont.truetype("C:/Windows/Fonts/consola.ttf", 16)
    except Exception:
        font_hdr = ImageFont.load_default()
        font_body = ImageFont.load_default()
    draw.text((34, 30), "Rikkei_Post Architecture / UML Diagram", fill=(255, 255, 255), font=font_hdr)
    y = 86
    for ln in lines:
        draw.text((34, y), ln[:115], fill=(30, 41, 59), font=font_body)
        y += line_h
    img.save(out_path, "PNG")


def render_mermaid_batch(blocks: Dict[str, str]) -> Dict[str, Path]:
    paths: Dict[str, Path] = {}
    if not blocks:
        return paths

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=2)
            for key, code in blocks.items():
                digest = hashlib.sha256(code.encode("utf-8")).hexdigest()[:12]
                out_png = DIAGRAM_DIR / f"{key}_{digest}.png"
                if out_png.exists() and out_png.stat().st_size > 4000:
                    paths[key] = out_png
                    continue

                escaped = html.escape(code)
                doc_html = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  body {{ margin: 0; padding: 20px; background: #ffffff; font-family: "Segoe UI", Arial, sans-serif; }}
  #wrap {{ display: inline-block; width: max-content; padding: 16px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; }}
  .mermaid svg {{ max-width: none !important; height: auto !important; }}
</style>
</head>
<body>
  <div id="wrap"><div class="mermaid">{escaped}</div></div>
  <script type="module">
    import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
    mermaid.initialize({{
      startOnLoad: true,
      theme: 'base',
      flowchart: {{ useMaxWidth: false, htmlLabels: true, nodeSpacing: 40, rankSpacing: 55 }},
      sequence: {{ useMaxWidth: false, diagramMarginX: 25, diagramMarginY: 16, actorMargin: 45, width: 155, height: 52, boxMargin: 10, messageMargin: 34, mirrorActors: true }},
      state: {{ useMaxWidth: false }},
      themeVariables: {{
        primaryColor: '#EEF4FA',
        primaryTextColor: '#0F172A',
        primaryBorderColor: '#1F4E78',
        lineColor: '#334155',
        secondaryColor: '#FEF2F2',
        tertiaryColor: '#F0FDFA',
        actorBkg: '#EEF4FA',
        actorBorder: '#1F4E78',
        actorTextColor: '#0F172A',
        signalColor: '#1E293B',
        signalTextColor: '#0F172A',
        labelBoxBkgColor: '#FFFBEB',
        labelBoxBorderColor: '#D97706',
        fontSize: '14px'
      }}
    }});
    await mermaid.run();
    window.__mermaidDone = true;
  </script>
</body>
</html>"""
                try:
                    page.set_viewport_size({"width": 1600, "height": 1000})
                    page.set_content(doc_html, wait_until="networkidle", timeout=25000)
                    page.wait_for_function("window.__mermaidDone === true", timeout=18000)
                    dims = page.evaluate("""() => {
                      const el = document.getElementById('wrap');
                      const r = el.getBoundingClientRect();
                      return { w: Math.ceil(r.width + 64), h: Math.ceil(r.height + 64) };
                    }""")
                    page.set_viewport_size({"width": max(1100, dims["w"]), "height": max(500, dims["h"])})
                    page.locator("#wrap").screenshot(path=str(out_png))
                    paths[key] = out_png
                except Exception as ex:
                    print(f"[WARN] Mermaid render failed for {key}: {ex}", file=sys.stderr)
                    render_fallback_diagram(code, out_png)
                    paths[key] = out_png
            browser.close()
    except Exception as ex:
        print(f"[WARN] Playwright failed ({ex})", file=sys.stderr)
        for key, code in blocks.items():
            out_png = DIAGRAM_DIR / f"{key}_fallback.png"
            render_fallback_diagram(code, out_png)
            paths[key] = out_png

    return paths


def build_cover_and_toc(doc: docx.Document, cfg: DocConfig, toc_entries: List[str]) -> None:
    banner = doc.add_table(rows=1, cols=1)
    banner.alignment = WD_TABLE_ALIGNMENT.CENTER
    banner.autofit = False
    banner.columns[0].width = Inches(6.7)
    cell = banner.cell(0, 0)
    cell.width = Inches(6.7)
    set_cell_background(cell, "1F4E78")
    set_cell_margins(cell, top=180, bottom=180, left=210, right=210)
    set_table_borders(banner, color="1F4E78", sz="6")

    p0 = cell.paragraphs[0]
    p0.paragraph_format.space_before = Pt(0)
    p0.paragraph_format.space_after = Pt(4)
    r0 = p0.add_run(cfg.kicker)
    r0.font.name = "Calibri"
    r0.font.size = Pt(9.2)
    r0.font.bold = True
    r0.font.color.rgb = RGBColor(0xFD, 0xE6, 0x8A)

    p1 = cell.add_paragraph()
    p1.paragraph_format.space_before = Pt(2)
    p1.paragraph_format.space_after = Pt(5)
    r1 = p1.add_run(cfg.title)
    r1.font.name = "Calibri"
    r1.font.size = Pt(19.5)
    r1.font.bold = True
    r1.font.color.rgb = WHITE

    p2 = cell.add_paragraph()
    p2.paragraph_format.space_before = Pt(0)
    p2.paragraph_format.space_after = Pt(2)
    r2 = p2.add_run(cfg.subtitle)
    r2.font.name = "Calibri"
    r2.font.size = Pt(10.2)
    r2.font.color.rgb = RGBColor(0xE2, 0xE8, 0xF0)

    sp = doc.add_paragraph()
    sp.paragraph_format.space_after = Pt(6)

    meta_rows = [
        ("Dự án & Hệ thống", "Rikkei_Post — Nền tảng Quản lý Bưu chính & Chuyển phát nhanh Thông minh"),
        ("Người thực hiện", "Nguyễn Công Hưởng (Solo Fullstack Lead, Microservices & AI Architect)"),
        ("Tài khoản / Liên hệ", "admin_rikkei  |  huongcaoha1994@gmail.com  |  Cập nhật ngày 11/12/2026"),
        ("Kho mã nguồn GitHub", "https://github.com/huongcaoha/Rikkei_Post"),
        ("Web Production", "https://huongcaoha.site"),
    ]
    meta_tbl = doc.add_table(rows=len(meta_rows), cols=2)
    meta_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta_tbl.autofit = False
    set_table_borders(meta_tbl, color="CBD5E1", sz="4")
    for idx, (k, v) in enumerate(meta_rows):
        row = meta_tbl.rows[idx]
        set_row_cant_split(row)
        c0, c1 = row.cells[0], row.cells[1]
        c0.width = Inches(1.85)
        c1.width = Inches(4.85)
        set_cell_background(c0, "EEF4FA")
        set_cell_background(c1, "FFFFFF")
        set_cell_margins(c0, top=65, bottom=65, left=100, right=95)
        set_cell_margins(c1, top=65, bottom=65, left=100, right=95)
        pk = c0.paragraphs[0]
        pk.paragraph_format.space_after = Pt(0)
        rk = pk.add_run(k)
        rk.font.name = "Calibri"
        rk.font.size = Pt(9.2)
        rk.font.bold = True
        rk.font.color.rgb = NAVY
        pv = c1.paragraphs[0]
        pv.paragraph_format.space_after = Pt(0)
        add_inline_runs(pv, v, base_size=Pt(9.2))

    sp2 = doc.add_paragraph()
    sp2.paragraph_format.space_after = Pt(6)

    kpi_tbl = doc.add_table(rows=1, cols=4)
    kpi_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    kpi_tbl.autofit = False
    set_table_borders(kpi_tbl, color="FFFFFF", sz="8")
    set_row_cant_split(kpi_tbl.rows[0])
    for idx, (val, lbl, bg) in enumerate(cfg.kpis):
        c = kpi_tbl.rows[0].cells[idx]
        c.width = Inches(1.675)
        set_cell_background(c, bg)
        set_cell_margins(c, top=100, bottom=100, left=75, right=75)
        pv = c.paragraphs[0]
        pv.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pv.paragraph_format.space_after = Pt(2)
        rv = pv.add_run(val)
        rv.font.name = "Calibri"
        rv.font.size = Pt(12)
        rv.font.bold = True
        rv.font.color.rgb = WHITE
        pl = c.add_paragraph()
        pl.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pl.paragraph_format.space_after = Pt(0)
        rl = pl.add_run(lbl)
        rl.font.name = "Calibri"
        rl.font.size = Pt(8.3)
        rl.font.color.rgb = RGBColor(0xE2, 0xE8, 0xF0)

    toc_hdr = doc.add_paragraph()
    toc_hdr.paragraph_format.space_before = Pt(10)
    toc_hdr.paragraph_format.space_after = Pt(4)
    toc_hdr.paragraph_format.keep_with_next = True
    rh = toc_hdr.add_run(cfg.toc_heading)
    rh.font.name = "Calibri"
    rh.font.size = Pt(11.2)
    rh.font.bold = True
    rh.font.color.rgb = NAVY

    toc_tbl = doc.add_table(rows=len(toc_entries) + 1, cols=2)
    toc_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    toc_tbl.autofit = False
    set_table_borders(toc_tbl, color="CBD5E1", sz="4")
    set_row_cant_split(toc_tbl.rows[0])
    set_row_header(toc_tbl.rows[0])
    for ci, htxt, cw in [(0, cfg.toc_col_label, 0.85), (1, "Nội dung chi tiết trong tài liệu", 5.85)]:
        cell = toc_tbl.rows[0].cells[ci]
        cell.width = Inches(cw)
        set_cell_background(cell, "0F172A")
        set_cell_margins(cell, top=60, bottom=60, left=95, right=95)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(htxt)
        r.font.name = "Calibri"
        r.font.size = Pt(9.2)
        r.font.bold = True
        r.font.color.rgb = WHITE

    for idx, entry in enumerate(toc_entries, 1):
        row = toc_tbl.rows[idx]
        set_row_cant_split(row)
        bg = "F8FAFC" if idx % 2 == 0 else "FFFFFF"
        c0, c1 = row.cells[0], row.cells[1]
        c0.width = Inches(0.85)
        c1.width = Inches(5.85)
        set_cell_background(c0, bg)
        set_cell_background(c1, bg)
        set_cell_margins(c0, top=48, bottom=48, left=95, right=95)
        set_cell_margins(c1, top=48, bottom=48, left=95, right=95)
        p0 = c0.paragraphs[0]
        p0.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p0.paragraph_format.space_after = Pt(0)
        r0 = p0.add_run(f"{cfg.toc_prefix} {idx:02d}")
        r0.font.name = "Calibri"
        r0.font.size = Pt(8.8)
        r0.font.bold = True
        r0.font.color.rgb = CRIMSON
        p1 = c1.paragraphs[0]
        p1.paragraph_format.space_after = Pt(0)
        add_inline_runs(p1, entry, base_size=Pt(8.8))


def compile_one_document(cfg: DocConfig) -> None:
    md_path = DOCS3_DIR / cfg.md_name
    out_path = DOCS3_DIR / cfg.docx_name
    raw = md_path.read_text(encoding="utf-8")
    lines = raw.splitlines()

    mermaid_blocks: Dict[str, str] = {}
    toc_entries: List[str] = []
    idx = 0
    m_count = 0
    while idx < len(lines):
        s = lines[idx].strip()
        if s.startswith("## "):
            toc_entries.append(s[3:].strip())
        if s.lower() == "```mermaid":
            m_count += 1
            idx += 1
            buf = []
            while idx < len(lines) and not lines[idx].strip().startswith("```"):
                buf.append(lines[idx])
                idx += 1
            mermaid_blocks[f"{cfg.slug}_m{m_count}"] = "\n".join(buf)
        idx += 1

    print(f"[{cfg.slug}] Rendering {len(mermaid_blocks)} diagrams via Playwright + Mermaid...")
    diagram_map = render_mermaid_batch(mermaid_blocks)

    doc = docx.Document()
    for section in doc.sections:
        section.top_margin = Inches(0.70)
        section.bottom_margin = Inches(0.70)
        section.left_margin = Inches(0.85)
        section.right_margin = Inches(0.85)
        section.different_first_page_header_footer = True

        hdr = section.header.paragraphs[0]
        hdr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        rh = hdr.add_run(f"Rikkei_Post  |  {cfg.title}")
        rh.font.name = "Calibri"
        rh.font.size = Pt(8.5)
        rh.font.color.rgb = MUTED_TEXT

        ftr = section.footer.paragraphs[0]
        ftr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        rf = ftr.add_run("Nguyễn Công Hưởng  •  github.com/huongcaoha/Rikkei_Post   |   Trang ")
        rf.font.name = "Calibri"
        rf.font.size = Pt(8.5)
        rf.font.color.rgb = MUTED_TEXT
        add_word_field(ftr, "PAGE", color=DARK_TEXT, size_pt=9, bold=True)
        rs = ftr.add_run(" / ")
        rs.font.name = "Calibri"
        rs.font.size = Pt(8.5)
        rs.font.color.rgb = MUTED_TEXT
        add_word_field(ftr, "NUMPAGES", color=MUTED_TEXT, size_pt=8.5, bold=False)

    build_cover_and_toc(doc, cfg, toc_entries)

    i = 0
    n = len(lines)
    while i < n and not lines[i].strip().startswith("## "):
        i += 1

    diagram_counter = 0
    pending_caption: str | None = None

    while i < n:
        ln = lines[i]
        stripped = ln.strip()

        m_cap = re.match(r"^<!--\s*CAPTION:\s*(.+?)\s*-->$", stripped)
        if m_cap:
            pending_caption = m_cap.group(1).strip()
            i += 1
            continue

        if not stripped or stripped.startswith("<!--") or stripped == "---":
            i += 1
            continue

        if stripped.startswith("$$") and stripped.endswith("$$") and len(stripped) > 4:
            eq = normalize_latex(stripped[2:-2])
            add_callout_box(doc, [f"**Công thức:** `{eq}`"], border_color="1F4E78", fill_color="EEF4FA")
            i += 1
            continue

        if stripped.startswith("```"):
            lang = stripped[3:].strip().lower()
            block_lines: List[str] = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                block_lines.append(lines[i])
                i += 1
            i += 1
            if lang == "mermaid":
                diagram_counter += 1
                key = f"{cfg.slug}_m{diagram_counter}"
                img_path = diagram_map.get(key)
                cap_text = pending_caption or f"Hình {diagram_counter}: Sơ đồ minh họa hệ thống Rikkei_Post"
                pending_caption = None
                if img_path and img_path.exists():
                    p_img = doc.add_paragraph()
                    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_img.paragraph_format.space_before = Pt(5)
                    p_img.paragraph_format.space_after = Pt(2)
                    p_img.paragraph_format.keep_with_next = True
                    with Image.open(img_path) as im:
                        px_w, px_h = im.size
                    max_w_in, max_h_in = 6.65, 5.6
                    width_in = min(max_w_in, max(4.2, px_w / 215.0))
                    aspect = px_h / max(1, px_w)
                    height_in = width_in * aspect
                    if height_in > max_h_in:
                        height_in = max_h_in
                        width_in = height_in / max(0.01, aspect)
                    p_img.add_run().add_picture(str(img_path), width=Inches(width_in))

                    cap = doc.add_paragraph()
                    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    cap.paragraph_format.space_before = Pt(0)
                    cap.paragraph_format.space_after = Pt(7)
                    rc = cap.add_run(cap_text)
                    rc.font.name = "Calibri"
                    rc.font.size = Pt(9)
                    rc.font.italic = True
                    rc.font.color.rgb = MUTED_TEXT
                else:
                    add_code_block(doc, block_lines)
            else:
                add_code_block(doc, block_lines)
            continue

        hm = re.match(r"^(#{2,4})\s+(.*)$", stripped)
        if hm:
            hashes = len(hm.group(1))
            htext = hm.group(2).strip()
            add_heading(doc, 1 if hashes == 2 else hashes - 1, htext)
            i += 1
            continue

        if stripped.startswith(">"):
            q_lines: List[str] = []
            while i < n and lines[i].strip().startswith(">"):
                q_lines.append(lines[i].strip()[1:].strip())
                i += 1
            add_callout_box(doc, q_lines)
            continue

        if "|" in stripped and stripped.startswith("|") and i + 1 < n and "|" in lines[i + 1]:
            tbl_rows: List[List[str]] = []
            while i < n and lines[i].strip().startswith("|"):
                tbl_rows.append(parse_pipe_row(lines[i]))
                i += 1
            add_markdown_table(doc, tbl_rows)
            continue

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
            rp.font.size = Pt(10.2)
            rp.bold = marker.endswith(".")
            rp.font.color.rgb = NAVY
            add_inline_runs(p, content)
            i += 1
            continue

        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(3.5)
        add_inline_runs(p, stripped)
        i += 1

    doc.save(out_path)
    print(f"[{cfg.slug}] Generated {out_path.name} ({out_path.stat().st_size:,} bytes)")


def main() -> int:
    targets = sys.argv[1:] if len(sys.argv) > 1 else [c.slug for c in DOC_CONFIGS]
    for cfg in DOC_CONFIGS:
        if cfg.slug in targets:
            md_path = DOCS3_DIR / cfg.md_name
            if not md_path.exists():
                print(f"[SKIP] Missing {md_path}", file=sys.stderr)
                continue
            compile_one_document(cfg)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
