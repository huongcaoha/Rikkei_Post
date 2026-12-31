# -*- coding: utf-8 -*-
import sys, os, re
import docx
from docx.shared import Inches
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls
from docx.text.paragraph import Paragraph

ROOT = r"d:\My_Project\Logistics_research_project"
SRC = ROOT + r"\documents4\Bao_Cao_Nghien_Cuu_Tuan_4_Rikkei_Post.docx"
OUT = ROOT + r"\documents5\Bao_Cao_Nghien_Cuu_Tuan_5_Rikkei_Post.docx"
IMG = ROOT + r"\documents5\_build"

BE_SUITES, BE_TESTS, GO_PKGS, GO_TESTS, MOB_TESTS, MOBDRV_TESTS = sys.argv[1:7]

d = docx.Document(SRC)
body = d.element.body
sect = body.find(qn("w:sectPr"))
for el in list(body):
    if el is not sect:
        body.remove(el)

BLUE = "1F4E78"


def rpr(bold=False, color=BLUE, sz=21, italic=False, mono=False):
    x = '<w:rPr %s><w:rFonts w:ascii="%s" w:hAnsi="%s" w:cs="%s"/>' % (
        nsdecls("w"),
        "Consolas" if mono else "Calibri",
        "Consolas" if mono else "Calibri",
        "Calibri",
    )
    if bold:
        x += "<w:b/>"
    if italic:
        x += "<w:i/>"
    x += '<w:color w:val="%s"/><w:sz w:val="%d"/></w:rPr>' % (color, sz)
    return parse_xml(x)


def add_run(p, text, **kw):
    r = OxmlElement("w:r")
    r.append(rpr(**kw))
    t = OxmlElement("w:t")
    t.set(qn("xml:space"), "preserve")
    t.text = text
    r.append(t)
    p.append(r)


def rich(p, text, color="1E293B", sz=21, bold=False):
    """`code` -> mono, **bold** -> bold (supports nested `code` inside **bold**)."""
    for part in re.split(r"(\*\*.+?\*\*|`.+?`)", text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            inner = part[2:-2]
            for sub in re.split(r"(`.+?`)", inner):
                if not sub:
                    continue
                if sub.startswith("`") and sub.endswith("`"):
                    add_run(p, sub[1:-1], mono=True, color="0F766E", sz=sz - 2, bold=True)
                else:
                    add_run(p, sub, bold=True, color=BLUE, sz=sz)
        elif part.startswith("`") and part.endswith("`"):
            add_run(p, part[1:-1], mono=True, color="0F766E", sz=sz - 2, bold=bold)
        else:
            add_run(p, part, color=color, sz=sz, bold=bold)


def new_p(ppr_xml=""):
    p = parse_xml('<w:p %s><w:pPr>%s</w:pPr></w:p>' % (nsdecls("w"), ppr_xml))
    sect.addprevious(p)
    return p


def H1(text):
    p = new_p('<w:keepNext/><w:pageBreakBefore/><w:shd w:val="clear" w:color="auto" w:fill="1F4E78"/><w:spacing w:before="80" w:after="160"/>')
    add_run(p, "  " + text, bold=True, color="FFFFFF", sz=29)


def H2(text):
    p = new_p('<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="2E75B6"/></w:pBdr><w:spacing w:before="260" w:after="100"/>')
    add_run(p, text, bold=True, color=BLUE, sz=26)


def H3(text):
    p = new_p('<w:keepNext/><w:spacing w:before="160" w:after="60"/>')
    add_run(p, text, bold=True, color="2E75B6", sz=22)


def B(text):
    p = new_p('<w:spacing w:before="30" w:after="40"/><w:ind w:left="317" w:hanging="230"/>')
    add_run(p, "•  ", color=BLUE, sz=21)
    rich(p, text)


def P(text):
    p = new_p('<w:spacing w:before="40" w:after="80"/>')
    rich(p, text)


def NOTE(text):
    p = new_p('<w:shd w:val="clear" w:color="auto" w:fill="FEF3C7"/><w:spacing w:before="80" w:after="120"/><w:ind w:left="100" w:right="100"/>')
    rich(p, text, color="78350F", sz=19)


def SP():
    new_p('<w:spacing w:after="0"/>')


def cell(text, w, fill, color="1E293B", bold=False, sz=19, align=None):
    jc = '<w:jc w:val="%s"/>' % align if align else ""
    tc = parse_xml(
        '<w:tc %s><w:tcPr><w:tcW w:w="%d" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="%s"/>'
        '<w:tcMar><w:top w:w="75" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="75" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>'
        '<w:p><w:pPr><w:spacing w:after="0"/>%s</w:pPr></w:p></w:tc>' % (nsdecls("w"), w, fill, jc)
    )
    p = tc.find(qn("w:p"))
    lines = text.split("\n")
    for i, ln in enumerate(lines):
        if i:
            r = OxmlElement("w:r")
            r.append(OxmlElement("w:br"))
            p.append(r)
        rich(p, ln, color=color, sz=sz, bold=bold)
    return tc


def table(widths, rows, header=True, firstcol_bold=True):
    borders = "".join('<w:%s w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>' % s for s in ("top", "left", "bottom", "right", "insideH", "insideV"))
    grid = "".join('<w:gridCol w:w="%d"/>' % w for w in widths)
    tbl = parse_xml('<w:tbl %s><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:jc w:val="center"/><w:tblBorders>%s</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>%s</w:tblGrid></w:tbl>' % (nsdecls("w"), borders, grid))
    for ri, row in enumerate(rows):
        tr = parse_xml('<w:tr %s><w:trPr><w:cantSplit/><w:jc w:val="center"/></w:trPr></w:tr>' % nsdecls("w"))
        for ci, txt in enumerate(row):
            if header and ri == 0:
                tr.append(cell(txt, widths[ci], BLUE, color="FFFFFF", bold=True))
            else:
                fill = "FFFFFF" if (ri % 2) else "F8FAFC"
                tr.append(cell(txt, widths[ci], fill, bold=(ci == 0 and firstcol_bold), color=(BLUE if ci == 0 and firstcol_bold else "1E293B")))
        tbl.append(tr)
    sect.addprevious(tbl)
    SP()


def IMGP(path, caption, width=6.6):
    p = new_p('<w:jc w:val="center"/><w:spacing w:before="80" w:after="40"/>')
    para = Paragraph(p, d._body)
    para.add_run().add_picture(path, width=Inches(width))
    c = new_p('<w:jc w:val="center"/><w:spacing w:after="120"/>')
    add_run(c, caption, italic=True, color="555E68", sz=18)


def banner(lines):
    tbl = parse_xml('<w:tbl %s><w:tblPr><w:tblW w:w="9648" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="9648"/></w:tblGrid></w:tbl>' % nsdecls("w"))
    tr = parse_xml(
        '<w:tr %s><w:tc><w:tcPr><w:tcW w:w="9648" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="1F4E78"/>'
        '<w:tcMar><w:top w:w="200" w:type="dxa"/><w:left w:w="250" w:type="dxa"/><w:bottom w:w="200" w:type="dxa"/><w:right w:w="250" w:type="dxa"/></w:tcMar></w:tcPr></w:tc></w:tr>'
        % nsdecls("w")
    )
    tc = tr.find(qn("w:tc"))
    for text, color, sz, bold in lines:
        p = parse_xml('<w:p %s><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>' % nsdecls("w"))
        add_run(p, text, color=color, sz=sz, bold=bold)
        tc.append(p)
    tbl.append(tr)
    sect.addprevious(tbl)


# ===================== BÌA =====================
banner([
    ("RIKKEI_POST  •  SMART LOGISTICS & AI PLATFORM  |  BÁO CÁO NGHIÊN CỨU TUẦN 5", "FDE68A", 19, True),
    ("BÁO CÁO NGHIÊN CỨU & THỰC NGHIỆM TUẦN 5", "FFFFFF", 40, True),
    ("Kiến trúc Polyglot Go Dispatch & Mobile Driver App, Bộ 6 Module AI Suite Thực chiến & Bảo mật Prompt, Tối ưu Hạ tầng VPS 4 GB & Go-Live trên rikkei-avatar.online", "E2E8F0", 21, False),
])
SP()
table([2736, 6912], [
    ["Dự án & Hệ thống", "Rikkei_Post — Nền tảng Quản lý Bưu chính & Chuyển phát nhanh Thông minh"],
    ["Người thực hiện", "Nguyễn Công Hưởng (Solo Fullstack Lead, Microservices & AI Architect)"],
    ["Tài khoản / Liên hệ", "admin_rikkei  |  huongcaoha1994@gmail.com"],
    ["Kỳ báo cáo Tuần 5", "19/12/2026 – 31/12/2026 (nối tiếp Tuần 4: 12/12 – 18/12/2026)"],
    ["Giai đoạn thực hiện", "Giai đoạn 5 — Polyglot Giao hàng Hỏa tốc, AI Suite Thực chiến & Go-Live VPS 4 GB"],
    ["Kho mã nguồn GitHub", "https://github.com/huongcaoha/Rikkei_Post"],
    ["Web Production", "https://rikkei-avatar.online (VPS P4: 2 vCPU, 4 GB RAM, 30 GB NVMe, Cloudflare SSL + GitHub Actions)"],
], header=False)

total_mobile_tests = int(MOB_TESTS) + int(MOBDRV_TESTS)
total_be_go_tests = int(BE_TESTS) + int(GO_TESTS)
kpi = parse_xml('<w:tbl %s><w:tblPr><w:tblW w:w="9648" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>%s</w:tblGrid></w:tbl>' % (nsdecls("w"), "".join('<w:gridCol w:w="2412"/>' for _ in range(4))))
tr = parse_xml('<w:tr %s></w:tr>' % nsdecls("w"))
for big, small, fill in [
    ("37 / 56 / 17", "Ctrl BE / Entities / Go files", "1F4E78"),
    ("11 / %d" % total_mobile_tests, "Mobile + Driver (9+2 Suites) PASS", "B91C1C"),
    ("%s+%s / %d" % (BE_SUITES, GO_PKGS, total_be_go_tests), "BE (%s) + Go (%s) Tests PASS" % (BE_TESTS, GO_TESTS), "0F766E"),
    ("288 files", "+63,715 / -2,659 dòng (Tuần 5)", "1E293B"),
]:
    tc = parse_xml('<w:tc %s><w:tcPr><w:tcW w:w="2412" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="%s"/><w:tcMar><w:top w:w="120" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr></w:tc>' % (nsdecls("w"), fill))
    p1 = parse_xml('<w:p %s><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr></w:p>' % nsdecls("w")); add_run(p1, big, color="FFFFFF", bold=True, sz=24)
    p2 = parse_xml('<w:p %s><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr></w:p>' % nsdecls("w")); add_run(p2, small, color="E2E8F0", sz=17)
    tc.append(p1); tc.append(p2); tr.append(tc)
kpi.append(tr)
sect.addprevious(kpi)
SP()
