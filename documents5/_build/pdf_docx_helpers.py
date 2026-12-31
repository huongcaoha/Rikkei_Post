# -*- coding: utf-8 -*-
"""
Word (.docx) styling & structural helpers replicating the academic RikkeiEdu
research monograph layout (Times New Roman, #1F3864/#2F5496/#C00000/#D9E2F3,
RikkeiEdu header + dynamic page numbers, native TOC, Portrait & Landscape sections).
"""
import os
import re
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

# Color tokens matching Báo cáo kết quả nghiên cứu dự án logistic.pdf
H1_BLUE = "1F3864"
H3_BLUE = "2F5496"
BRAND_RED = "C00000"
TBL_HDR_BG = "D9E2F3"
TBL_BORDER = "8C8C8C"
CALLOUT_BG = "F1F5F9"
HDR_GRAY = "595959"
BLACK = "000000"
CODE_DARK = "1F4E78"

# Printable widths (in twips/dxa) for A4 with 0.8" margins (2268 dxa)
# Portrait A4: 11906 - 2*1152 = 9602 dxa (keep ~9600 dxa cleanly)
# Landscape A4: 16838 - 2*1152 = 14534 dxa
PORTRAIT_W = 9600
LANDSCAPE_W = 14530


class MonographBuilder:
    def __init__(self, logo_path):
        self.doc = Document()
        self.logo_path = logo_path
        self.figures_registry = []  # (fig_label, caption_text, section_ref)
        self._init_document_settings()
        sec = self.doc.sections[0]
        self._configure_section_dims(sec, landscape=False)
        self._setup_header_footer(sec, landscape=False)

    def _init_document_settings(self):
        # Enable automatic TOC & field update upon opening in Microsoft Word
        settings = self.doc.settings.element
        if settings.find(qn("w:updateFields")) is None:
            upd = OxmlElement("w:updateFields")
            upd.set(qn("w:val"), "true")
            settings.append(upd)

        # Configure base Normal, Heading 1, Heading 2, Heading 3 styles to Times New Roman
        normal = self.doc.styles["Normal"]
        normal.font.name = "Times New Roman"
        normal.font.size = Pt(12)
        normal.font.color.rgb = RGBColor.from_string(BLACK)
        self._set_rfonts(normal._element.get_or_add_rPr(), "Times New Roman")

        h_specs = [
            ("Heading 1", 15, H1_BLUE),
            ("Heading 2", 14, H1_BLUE),
            ("Heading 3", 13, H3_BLUE),
        ]
        for sname, pt_sz, col in h_specs:
            st = self.doc.styles[sname]
            st.font.name = "Times New Roman"
            st.font.size = Pt(pt_sz)
            st.font.bold = True
            st.font.color.rgb = RGBColor.from_string(col)
            self._set_rfonts(st._element.get_or_add_rPr(), "Times New Roman")

    def _set_rfonts(self, rPr, font_name):
        rF = rPr.rFonts if rPr.rFonts is not None else OxmlElement("w:rFonts")
        for k in ("ascii", "hAnsi", "cs", "eastAsia"):
            rF.set(qn(f"w:{k}"), font_name)
        if rPr.rFonts is None:
            rPr.append(rF)

    def _configure_section_dims(self, sec, landscape=False):
        sec.orientation = WD_ORIENT.LANDSCAPE if landscape else WD_ORIENT.PORTRAIT
        if landscape:
            sec.page_width = Inches(11.69)
            sec.page_height = Inches(8.27)
        else:
            sec.page_width = Inches(8.27)
            sec.page_height = Inches(11.69)
        sec.top_margin = Inches(0.75)
        sec.bottom_margin = Inches(0.72)
        sec.left_margin = Inches(0.80)
        sec.right_margin = Inches(0.80)
        sec.header_distance = Inches(0.35)
        sec.footer_distance = Inches(0.35)

    def _setup_header_footer(self, sec, landscape=False, is_first_section=True):
        if is_first_section:
            sec.different_first_page_header_footer = True
        else:
            sec.different_first_page_header_footer = False
            sec.header.is_linked_to_previous = False
            sec.footer.is_linked_to_previous = False

        # Running Header (2 columns borderless table with bottom hairline rule)
        hdr = sec.header
        for p in list(hdr.paragraphs):
            p._element.getparent().remove(p._element)
        total_w = LANDSCAPE_W if landscape else PORTRAIT_W
        left_w = 2400
        right_w = total_w - left_w
        ht = hdr.add_table(rows=1, cols=2, width=Inches(total_w / 1440))
        ht.alignment = WD_TABLE_ALIGNMENT.CENTER
        tblPr = ht._tbl.tblPr
        for ch in list(tblPr):
            if ch.tag.endswith(("tblW", "tblLayout", "tblBorders")):
                tblPr.remove(ch)
        tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_w}" w:type="dxa"/>'))
        tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))

        c_logo, c_txt = ht.rows[0].cells[0], ht.rows[0].cells[1]
        for cell, cw in ((c_logo, left_w), (c_txt, right_w)):
            cell.vertical_alignment = WD_ALIGN_VERTICAL.BOTTOM
            tcPr = cell._tc.get_or_add_tcPr()
            tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{cw}" w:type="dxa"/>'))
            tcPr.append(parse_xml(
                f'<w:tcBorders {nsdecls("w")}>'
                f'<w:top w:val="none"/><w:left w:val="none"/><w:right w:val="none"/>'
                f'<w:bottom w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>'
                f'</w:tcBorders>'
            ))
            tcPr.append(parse_xml(
                f'<w:tcMar {nsdecls("w")}><w:top w:w="0" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/>'
                f'<w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>'
            ))

        p_logo = c_logo.paragraphs[0]
        p_logo.alignment = WD_ALIGN_PARAGRAPH.LEFT
        self._p_space(p_logo, 0, 0, 220)
        p_logo.add_run().add_picture(self.logo_path, width=Inches(1.02))

        p_htxt = c_txt.paragraphs[0]
        p_htxt.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        self._p_space(p_htxt, 0, 0, 220)
        self.add_run(p_htxt, "Báo cáo nghiên cứu — Hệ thống Quản lý Bưu chính & Giao hàng Hỏa tốc Rikkei_Post",
                     sz=18, italic=True, color=HDR_GRAY)

        # Running Footer: Centered numeric PAGE field (matches PDF cleanly)
        ftr = sec.footer
        for p in list(ftr.paragraphs)[1:]:
            p._element.getparent().remove(p._element)
        fp = ftr.paragraphs[0] if ftr.paragraphs else ftr.add_paragraph()
        fp.text = ""
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        self._p_space(fp, 0, 0, 220)
        self._append_field(fp, "PAGE", sz=20)

    def _append_field(self, p, field_name, sz=20):
        r1 = p.add_run()
        r1.font.name = "Times New Roman"
        r1.font.size = Pt(sz / 2)
        fld_begin = OxmlElement("w:fldChar")
        fld_begin.set(qn("w:fldCharType"), "begin")
        r1._r.append(fld_begin)

        r2 = p.add_run()
        r2.font.name = "Times New Roman"
        r2.font.size = Pt(sz / 2)
        instr = OxmlElement("w:instrText")
        instr.set(qn("xml:space"), "preserve")
        instr.text = f" {field_name} "
        r2._r.append(instr)

        r3 = p.add_run()
        r3.font.name = "Times New Roman"
        r3.font.size = Pt(sz / 2)
        fld_sep = OxmlElement("w:fldChar")
        fld_sep.set(qn("w:fldCharType"), "separate")
        r3._r.append(fld_sep)

        r4 = p.add_run("1")
        r4.font.name = "Times New Roman"
        r4.font.size = Pt(sz / 2)

        r5 = p.add_run()
        r5.font.name = "Times New Roman"
        r5.font.size = Pt(sz / 2)
        fld_end = OxmlElement("w:fldChar")
        fld_end.set(qn("w:fldCharType"), "end")
        r5._r.append(fld_end)

    def _p_space(self, p, before=0, after=80, line=276):
        sp = p._p.get_or_add_pPr().get_or_add_spacing()
        sp.set(qn("w:before"), str(before))
        sp.set(qn("w:after"), str(after))
        sp.set(qn("w:line"), str(line))
        sp.set(qn("w:lineRule"), "auto")

    def add_run(self, p, text, font="Times New Roman", sz=24, bold=False, italic=False, color=BLACK):
        r = p.add_run(text)
        r.bold = bold
        r.italic = italic
        r.font.name = font
        r.font.size = Pt(sz / 2)
        r.font.color.rgb = RGBColor.from_string(color)
        self._set_rfonts(r._r.get_or_add_rPr(), font)
        return r

    def rich(self, p, text, sz=24, color=BLACK, base_bold=False, base_italic=False):
        parts = re.split(r"(\*\*.*?\*\*|`[^`]+`)", text)
        for part in parts:
            if not part:
                continue
            if part.startswith("`") and part.endswith("`"):
                self.add_run(p, part[1:-1], font="Consolas", sz=sz - 3, bold=True, italic=base_italic, color=CODE_DARK)
            elif part.startswith("**") and part.endswith("**"):
                inner = part[2:-2]
                if "`" in inner:
                    sub = re.split(r"(`[^`]+`)", inner)
                    for s in sub:
                        if not s:
                            continue
                        if s.startswith("`") and s.endswith("`"):
                            self.add_run(p, s[1:-1], font="Consolas", sz=sz - 3, bold=True, color=CODE_DARK)
                        else:
                            self.add_run(p, s, font="Times New Roman", sz=sz, bold=True, italic=base_italic, color=color)
                else:
                    self.add_run(p, inner, font="Times New Roman", sz=sz, bold=True, italic=base_italic, color=color)
            else:
                self.add_run(p, part, font="Times New Roman", sz=sz, bold=base_bold, italic=base_italic, color=color)

    # ---------- Structural Sections & Headings ----------
    def new_section(self, landscape=False):
        sec = self.doc.add_section(WD_SECTION.NEW_PAGE)
        self._configure_section_dims(sec, landscape=landscape)
        self._setup_header_footer(sec, landscape=landscape, is_first_section=False)
        return sec

    def page_break(self):
        self.doc.add_page_break()

    def add_toc_section(self):
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        self._p_space(p, before=40, after=160, line=276)
        self.add_run(p, "MỤC LỤC", sz=32, bold=True, color=BLACK)

        p_toc = self.doc.add_paragraph()
        self._p_space(p_toc, before=0, after=120, line=260)
        r1 = p_toc.add_run()
        r1.font.name = "Times New Roman"
        r1.font.size = Pt(11.5)
        b = OxmlElement("w:fldChar")
        b.set(qn("w:fldCharType"), "begin")
        b.set(qn("w:dirty"), "true")
        r1._r.append(b)

        r2 = p_toc.add_run()
        r2.font.name = "Times New Roman"
        r2.font.size = Pt(11.5)
        it = OxmlElement("w:instrText")
        it.set(qn("xml:space"), "preserve")
        it.text = ' TOC \\o "1-3" \\h \\z \\u '
        r2._r.append(it)

        r3 = p_toc.add_run()
        s = OxmlElement("w:fldChar")
        s.set(qn("w:fldCharType"), "separate")
        r3._r.append(s)

        r_msg = self.add_run(p_toc, "(Mục lục tự động sẽ cập nhật đầy đủ số trang khi mở tài liệu bằng Word.)",
                             sz=22, italic=True, color=HDR_GRAY)

        r4 = p_toc.add_run()
        e = OxmlElement("w:fldChar")
        e.set(qn("w:fldCharType"), "end")
        r4._r.append(e)

    def H1(self, text, page_break=True):
        p = self.doc.add_paragraph(style="Heading 1")
        pPr = p._p.get_or_add_pPr()
        if page_break:
            pPr.append(OxmlElement("w:pageBreakBefore"))
        pPr.append(OxmlElement("w:keepNext"))
        self._p_space(p, before=140, after=100, line=276)
        self.add_run(p, text, sz=30, bold=True, color=H1_BLUE)
        return p

    def H2(self, text):
        p = self.doc.add_paragraph(style="Heading 2")
        p._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
        self._p_space(p, before=160, after=70, line=264)
        self.add_run(p, text, sz=28, bold=True, color=H1_BLUE)
        return p

    def H3(self, text):
        p = self.doc.add_paragraph(style="Heading 3")
        p._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
        self._p_space(p, before=120, after=50, line=260)
        self.add_run(p, text, sz=26, bold=True, color=H3_BLUE)
        return p

    def P(self, text, sz=23, align=WD_ALIGN_PARAGRAPH.LEFT, italic=False, after=60):
        p = self.doc.add_paragraph()
        p.alignment = align
        self._p_space(p, before=40, after=after, line=258)
        self.rich(p, text, sz=sz, base_italic=italic)
        return p

    def B(self, text, sz=23):
        p = self.doc.add_paragraph()
        p._p.get_or_add_pPr().append(parse_xml(f'<w:ind {nsdecls("w")} w:left="360" w:hanging="180"/>'))
        self._p_space(p, before=20, after=50, line=256)
        self.add_run(p, "•  ", sz=sz, bold=True, color=BLACK)
        self.rich(p, text, sz=sz)
        return p

    def N_item(self, num_str, text, sz=23):
        p = self.doc.add_paragraph()
        p._p.get_or_add_pPr().append(parse_xml(f'<w:ind {nsdecls("w")} w:left="360" w:hanging="220"/>'))
        self._p_space(p, before=20, after=50, line=256)
        self.add_run(p, f"{num_str}  ", sz=sz, bold=True, color=BLACK)
        self.rich(p, text, sz=sz)
        return p

    def CALLOUT(self, text, sz=21, landscape=False):
        w_tot = LANDSCAPE_W if landscape else PORTRAIT_W
        t = self.doc.add_table(rows=1, cols=1)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        tblPr = t._tbl.tblPr
        for ch in list(tblPr):
            if ch.tag.endswith(("tblW", "tblLayout", "tblBorders")):
                tblPr.remove(ch)
        tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{w_tot}" w:type="dxa"/>'))
        tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
        c = t.cell(0, 0)
        tcPr = c._tc.get_or_add_tcPr()
        tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{w_tot}" w:type="dxa"/>'))
        tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{CALLOUT_BG}"/>'))
        tcPr.append(parse_xml(
            f'<w:tcBorders {nsdecls("w")}>'
            f'<w:top w:val="none"/><w:right w:val="none"/><w:bottom w:val="none"/>'
            f'<w:left w:val="single" w:sz="24" w:space="0" w:color="{H3_BLUE}"/>'
            f'</w:tcBorders>'
        ))
        tcPr.append(parse_xml(
            f'<w:tcMar {nsdecls("w")}><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/>'
            f'<w:left w:w="150" w:type="dxa"/><w:right w:w="130" w:type="dxa"/></w:tcMar>'
        ))
        p = c.paragraphs[0]
        self._p_space(p, 0, 0, 248)
        self.rich(p, text, sz=sz, base_italic=True)

    def TABLE(self, caption, widths, rows, header=True, sz=20):
        # Caption centered italic ABOVE table matching exact PDF convention
        if caption:
            cp = self.doc.add_paragraph()
            cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
            cp._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
            self._p_space(cp, before=100, after=45, line=240)
            self.add_run(cp, caption, sz=23, italic=True, color=BLACK)

        w_sum = sum(widths)
        t = self.doc.add_table(rows=len(rows), cols=len(widths))
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        tblPr = t._tbl.tblPr
        for ch in list(tblPr):
            if ch.tag.endswith(("tblW", "tblLayout", "tblBorders")):
                tblPr.remove(ch)
        tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{w_sum}" w:type="dxa"/>'))
        tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))

        for ri, row in enumerate(rows):
            tr = t.rows[ri]
            trPr = tr._tr.get_or_add_trPr()
            trPr.append(OxmlElement("w:cantSplit"))
            if header and ri == 0:
                trPr.append(OxmlElement("w:tblHeader"))
            bg = TBL_HDR_BG if (header and ri == 0) else ("FFFFFF" if ri % 2 == 1 else "F9FAFB")
            for ci, val in enumerate(row):
                c = tr.cells[ci]
                c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                tcPr = c._tc.get_or_add_tcPr()
                tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{widths[ci]}" w:type="dxa"/>'))
                tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{bg}"/>'))
                tcPr.append(parse_xml(
                    f'<w:tcBorders {nsdecls("w")}>'
                    f'<w:top w:val="single" w:sz="4" w:space="0" w:color="{TBL_BORDER}"/>'
                    f'<w:left w:val="single" w:sz="4" w:space="0" w:color="{TBL_BORDER}"/>'
                    f'<w:bottom w:val="single" w:sz="4" w:space="0" w:color="{TBL_BORDER}"/>'
                    f'<w:right w:val="single" w:sz="4" w:space="0" w:color="{TBL_BORDER}"/>'
                    f'</w:tcBorders>'
                ))
                tcPr.append(parse_xml(
                    f'<w:tcMar {nsdecls("w")}><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/>'
                    f'<w:left w:w="95" w:type="dxa"/><w:right w:w="95" w:type="dxa"/></w:tcMar>'
                ))
                p = c.paragraphs[0]
                self._p_space(p, 0, 0, 232)
                if header and ri == 0:
                    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    self.add_run(p, val, sz=sz, bold=True, color=BLACK)
                else:
                    self.rich(p, str(val), sz=sz, color=BLACK)

    def FIGURE(self, path, fig_num, caption_desc, width_in=6.55, section_label=""):
        full_caption = f"{fig_num}. {caption_desc}"
        self.figures_registry.append((fig_num, caption_desc, section_label))
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
        self._p_space(p, before=80, after=35, line=240)
        p.add_run().add_picture(path, width=Inches(width_in))

        cp = self.doc.add_paragraph()
        cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        self._p_space(cp, before=15, after=110, line=240)
        self.add_run(cp, full_caption, sz=22, italic=True, color=BLACK)
