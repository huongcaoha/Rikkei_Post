# -*- coding: utf-8 -*-
"""
Script sinh tài liệu Đặc tả Yêu cầu Phần mềm (SRS) chuyên nghiệp cho dự án Rikkei Post.
Tạo đồng bộ file Tai_Lieu_Dac_Ta_SRS.docx tại thư mục gốc và documents/Tai_Lieu_Dac_Ta_SRS.docx.
Phiên bản 4.0.0 Enterprise Unified Release (Hub-and-Spoke & On-Demand Instant Delivery Platform)
Tác giả: Nguyễn Công Hưởng
"""

import os
import re
import shutil
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn


def set_cell_background(cell, fill_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tcPr.append(shd)


def set_cell_margins(cell, top=120, bottom=120, left=160, right=160):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for margin, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{margin}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)


def set_table_borders(table, color="D3D3D3", sz="4", val="single"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:left w:val="none"/>
            <w:right w:val="none"/>
            <w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:insideV w:val="none"/>
        </w:tblBorders>
    ''')
    tblPr.append(borders)


def set_callout_borders(table, border_color="1F4E78"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="none"/>
            <w:bottom w:val="none"/>
            <w:left w:val="single" w:sz="24" w:space="0" w:color="{border_color}"/>
            <w:right w:val="none"/>
            <w:insideH w:val="none"/>
            <w:insideV w:val="none"/>
        </w:tblBorders>
    ''')
    tblPr.append(borders)


def add_styled_inline(paragraph, text):
    pattern = re.compile(r'(\*\*.*?\*\*|`.*?`|\*.*?\*)')
    parts = pattern.split(text)
    for part in parts:
        if not part:
            continue
        if part.startswith('**') and part.endswith('**') and len(part) >= 4:
            run = paragraph.add_run(part[2:-2])
            run.bold = True
            run.font.name = 'Calibri'
            run.font.color.rgb = RGBColor(0x26, 0x26, 0x26)
        elif part.startswith('`') and part.endswith('`') and len(part) >= 2:
            run = paragraph.add_run(part[1:-1])
            run.font.name = 'Consolas'
            run.font.size = Pt(9.5)
            run.font.color.rgb = RGBColor(0xC7, 0x25, 0x4E)
            run.bold = True
        elif part.startswith('*') and part.endswith('*') and len(part) >= 2 and not part.startswith('**'):
            run = paragraph.add_run(part[1:-1])
            run.italic = True
            run.font.name = 'Calibri'
            run.font.color.rgb = RGBColor(0x40, 0x40, 0x40)
        else:
            run = paragraph.add_run(part)
            run.font.name = 'Calibri'
            run.font.color.rgb = RGBColor(0x26, 0x26, 0x26)


def add_h1(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(18)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = 'Calibri'
    run.font.size = Pt(15)
    run.font.bold = True
    run.font.color.rgb = RGBColor(0x1F, 0x4E, 0x78)
    return p


def add_h2(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(13)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = 'Calibri'
    run.font.size = Pt(13)
    run.font.bold = True
    run.font.color.rgb = RGBColor(0x2E, 0x75, 0xB6)
    return p


def add_h3(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(9)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = 'Calibri'
    run.font.size = Pt(11.5)
    run.font.bold = True
    run.font.color.rgb = RGBColor(0x1F, 0x4E, 0x78)
    return p


def add_para(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    add_styled_inline(p, text)
    return p


def add_bullet(doc, text, level=0):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.left_indent = Inches(0.25 * (level + 1))
    add_styled_inline(p, text)
    return p


def add_callout(doc, title, text, kind="INFO"):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    color_map = {
        "INFO": ("1F4E78", "F0F4F8"),
        "WARNING": ("D97706", "FFFBEB"),
        "DANGER": ("DC2626", "FEF2F2"),
        "SUCCESS": ("16A34A", "F0FDF4"),
    }
    border_col, bg_col = color_map.get(kind, ("1F4E78", "F0F4F8"))

    set_callout_borders(table, border_col)
    cell = table.cell(0, 0)
    set_cell_background(cell, bg_col)
    set_cell_margins(cell, top=140, bottom=140, left=180, right=180)

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3)
    r_title = p.add_run(f"📌 {title}: ")
    r_title.bold = True
    r_title.font.name = 'Calibri'
    r_title.font.size = Pt(10.5)
    if kind == "DANGER":
        r_title.font.color.rgb = RGBColor(0xDC, 0x26, 0x26)
    elif kind == "WARNING":
        r_title.font.color.rgb = RGBColor(0xD9, 0x77, 0x06)
    elif kind == "SUCCESS":
        r_title.font.color.rgb = RGBColor(0x16, 0xA3, 0x4A)
    else:
        r_title.font.color.rgb = RGBColor(0x1F, 0x4E, 0x78)

    add_styled_inline(p, text)

    p_after = doc.add_paragraph()
    p_after.paragraph_format.space_before = Pt(0)
    p_after.paragraph_format.space_after = Pt(3)


def add_code_block(doc, code_str):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_callout_borders(table, "2E75B6")
    cell = table.cell(0, 0)
    set_cell_background(cell, "F8F9FA")
    set_cell_margins(cell, top=120, bottom=120, left=180, right=180)

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(code_str)
    run.font.name = 'Consolas'
    run.font.size = Pt(9.0)
    run.font.color.rgb = RGBColor(0x24, 0x29, 0x2E)

    p_after = doc.add_paragraph()
    p_after.paragraph_format.space_before = Pt(0)
    p_after.paragraph_format.space_after = Pt(3)


def add_table(doc, headers, data, col_widths=None):
    table = doc.add_table(rows=len(data) + 1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table, color="D3D3D3", sz="4", val="single")

    hdr_cells = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr_cells[i].text = ""
        p = hdr_cells[i].paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h)
        r.bold = True
        r.font.name = 'Calibri'
        r.font.size = Pt(10)
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        set_cell_background(hdr_cells[i], "1F4E78")
        set_cell_margins(hdr_cells[i], top=120, bottom=120, left=140, right=140)
        hdr_cells[i].vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    for r_idx, row in enumerate(data):
        row_cells = table.rows[r_idx + 1].cells
        bg_col = "F8F9FA" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row):
            row_cells[c_idx].text = ""
            p = row_cells[c_idx].paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.1
            add_styled_inline(p, str(val))
            set_cell_background(row_cells[c_idx], bg_col)
            set_cell_margins(row_cells[c_idx], top=100, bottom=100, left=140, right=140)
            row_cells[c_idx].vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    if col_widths and len(col_widths) == len(headers):
        for row in table.rows:
            for i, w in enumerate(col_widths):
                if isinstance(w, (int, float)):
                    row.cells[i].width = Inches(w)
                else:
                    row.cells[i].width = w

    p_after = doc.add_paragraph()
    p_after.paragraph_format.space_before = Pt(0)
    p_after.paragraph_format.space_after = Pt(4)


def build_srs_document():
    doc = docx.Document()

    # 1. Page Setup - Margins 2cm (0.78 Inches)
    for section in doc.sections:
        section.top_margin = Inches(0.78)
        section.bottom_margin = Inches(0.78)
        section.left_margin = Inches(0.78)
        section.right_margin = Inches(0.78)

        header = section.header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hrun = hp.add_run("RIKKEI POST — HỆ THỐNG BƯU CHÍNH HUB-AND-SPOKE & GIAO HÀNG HỎA TỐC | SRS v4.0.0")
        hrun.font.name = 'Calibri'
        hrun.font.size = Pt(8.5)
        hrun.font.color.rgb = RGBColor(0x88, 0x88, 0x88)

        footer = section.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        frun = fp.add_run("Tài liệu Đặc tả Yêu cầu Phần mềm (SRS v4.0.0) — Bảo mật Nội bộ | Rikkei Education © 2026")
        frun.font.name = 'Calibri'
        frun.font.size = Pt(8.5)
        frun.font.color.rgb = RGBColor(0x77, 0x77, 0x77)

    # --------------------------------------------------------------------------
    # TRANG BÌA (COVER PAGE)
    # --------------------------------------------------------------------------
    p_org = doc.add_paragraph()
    p_org.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_org.paragraph_format.space_before = Pt(24)
    p_org.paragraph_format.space_after = Pt(4)
    r_org = p_org.add_run("TẬP ĐOÀN CÔNG NGHỆ RIKKEISOFT — RIKKEI EDUCATION R&D")
    r_org.font.name = 'Calibri'
    r_org.font.size = Pt(12)
    r_org.font.bold = True
    r_org.font.color.rgb = RGBColor(0x59, 0x59, 0x59)

    p_proj = doc.add_paragraph()
    p_proj.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_proj.paragraph_format.space_before = Pt(12)
    p_proj.paragraph_format.space_after = Pt(8)
    r_proj = p_proj.add_run(
        "NỀN TẢNG BƯU CHÍNH LIÊN TỈNH HUB-AND-SPOKE &\nGIAO HÀNG HỎA TỐC NỘI ĐÔ THỜI GIAN THỰC\nRIKKEI POST v4.0 (UNIFIED LOGISTICS PLATFORM)"
    )
    r_proj.font.name = 'Calibri'
    r_proj.font.size = Pt(16.5)
    r_proj.font.bold = True
    r_proj.font.color.rgb = RGBColor(0xC0, 0x00, 0x00)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_before = Pt(14)
    p_title.paragraph_format.space_after = Pt(8)
    r_title = p_title.add_run("TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM\n(SOFTWARE REQUIREMENTS SPECIFICATION - SRS)")
    r_title.font.name = 'Calibri'
    r_title.font.size = Pt(20)
    r_title.font.bold = True
    r_title.font.color.rgb = RGBColor(0x1F, 0x4E, 0x78)

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_sub.paragraph_format.space_after = Pt(22)
    r_sub = p_sub.add_run(
        "Đặc tả toàn diện Kiến trúc Polyglot Microservices (Java Spring Boot 4.1 + Go 1.23 Redis GEO + React 18 + React Native Expo SDK 58), "
        "Điều phối Hỏa tốc Khóa bi quan 2 lớp, Đổ chuông nền 20s, Min cước 17.000đ & Surge Pricing, eKYC FaceID Liveness 2 bước, "
        "Khiếu nại CSKH ROLE_SUPPORT, Hub-and-Spoke Master Bag/Seal, 3P Payroll, PayOS VietQR, 6 luồng AI/RAG, Cloudinary CDN & Cloudflare R2 DR"
    )
    r_sub.font.name = 'Calibri'
    r_sub.font.size = Pt(10.5)
    r_sub.font.italic = True
    r_sub.font.color.rgb = RGBColor(0x59, 0x59, 0x59)

    meta_table_headers = ["Thuộc tính thông tin", "Giá trị đặc tả"]
    meta_table_data = [
        ["Tên dự án chính thức", "Rikkei Post v4.0 — Unified Hub-and-Spoke & On-Demand Instant Delivery Platform"],
        ["Mã định danh dự án", "RKP-LOGISTICS-UNIFIED-V4-2026"],
        ["Phiên bản tài liệu", "4.0.0 (Enterprise Unified Release — Production Ready)"],
        ["Tiêu chuẩn kỹ thuật", "Tuân thủ IEEE Std 830-1998 & ISO/IEC/IEEE 29148:2018"],
        ["Tác giả & Kiến trúc sư trưởng", "Nguyễn Công Hưởng (Lead Fullstack, Mobile, Cloud & AI Architect)"],
        ["Kiến trúc & Công nghệ", "Java 21 + Spring Boot 4.1, Go 1.23 (Redis GEO Dispatch), React 18 (39 pages), React Native Expo SDK 58 (11 screens), PostgreSQL 16 (56 Entities), Redis 7, Kafka 3.8 KRaft, Spring AI 2.0 RAG, Cloudinary & Cloudflare R2"],
        ["Quy mô kiểm chứng mã nguồn", "56 JPA Entities | 37 REST Controllers | 54 Repositories | 13 RBAC Roles | 16 Go Files | 150+ JUnit + Go + 39 Jest Tests PASS"],
        ["Ngày phát hành tài liệu", "27/12/2026"],
        ["Tình trạng phê duyệt", "APPROVED & OFFICIALLY BASELINED FOR PRODUCTION & CUSTOMER SHOWCASE"]
    ]
    add_table(doc, meta_table_headers, meta_table_data, [2.4, 4.4])

    doc.add_page_break()

    # --------------------------------------------------------------------------
    # BẢNG LỊCH SỬ THAY ĐỔI TÀI LIỆU (REVISION HISTORY)
    # --------------------------------------------------------------------------
    add_h1(doc, "LỊCH SỬ THAY ĐỔI TÀI LIỆU (DOCUMENT REVISION HISTORY)")
    rev_headers = ["Phiên bản", "Ngày", "Tác giả", "Mô tả thay đổi chi tiết"]
    rev_data = [
        ["1.0.0", "20/11/2026", "Nguyễn Công Hưởng", "Khởi tạo tài liệu đặc tả SRS ban đầu cho 5 phân hệ bưu chính MVP."],
        ["2.0.0", "22/11/2026", "Nguyễn Công Hưởng", "Bổ sung phân hệ TMS Vận tải đường trục, Shipper Portal và bằng chứng giao hàng điện tử POD."],
        ["3.0.0", "25/11/2026", "Nguyễn Công Hưởng", "Tích hợp quy trình Đóng bao Master Bag, Kẹp chì an ninh Seal, Tem nhãn nhiệt A6 và bộ quét mã vạch."],
        ["3.5.0", "27/11/2026", "Nguyễn Công Hưởng", "Bổ sung Quy tắc giao thất bại 3 lần (3-Strike Rule), khóa công nợ COD PayOS, chấm công FaceID AI, tính lương 3P và quản lý kho vật tư."],
        ["4.0.0", "27/12/2026", "Nguyễn Công Hưởng", "Hợp nhất nền tảng Giao hàng Hỏa tốc Nội đô (Instant On-Demand Delivery): Vi dịch vụ Go Dispatch + Redis GEO, App Mobile Tài xế React Native Expo, Min cước 17.000đ + Surge Pricing, eKYC & FaceID Liveness 2 bước kiểu Shopee, Đổ chuông 20s & chạy ngầm tắt màn hình, Khóa bi quan 2 lớp (Redis SET NX + Postgres PESSIMISTIC_WRITE), Quy tắc hủy đơn 5 lần/đơn & khóa tài xế hủy >5 lần/ngày, Gọi 1 chạm Shop/Khách, Upload ảnh POD qua Base64 Kafka -> Cloudinary CDN, Khiếu nại Shop & Trung tâm CSKH ROLE_SUPPORT, 6 luồng AI/RAG."]
    ]
    add_table(doc, rev_headers, rev_data, [0.85, 1.05, 1.5, 3.4])

    # --------------------------------------------------------------------------
    # BẢNG THUẬT NGỮ & TỪ VIẾT TẮT (GLOSSARY & ACRONYMS)
    # --------------------------------------------------------------------------
    add_h1(doc, "DANH MỤC THUẬT NGỮ & TỪ VIẾT TẮT (GLOSSARY & ACRONYMS)")
    glossary_headers = ["Thuật ngữ", "Tên đầy đủ (Tiếng Anh)", "Ý nghĩa và Định nghĩa nghiệp vụ"]
    glossary_data = [
        ["Hub-and-Spoke", "Hub-and-Spoke Logistics Network", "Mô hình vận tải bưu chính gom hàng từ Bưu cục (Spoke) về Trung tâm chia chọn (Hub) để luân chuyển liên tỉnh."],
        ["Instant Delivery", "On-Demand Point-to-Point Delivery", "Dịch vụ giao hàng hỏa tốc nội đô 1-2 giờ; gán trực tiếp từ Shop đến Tài xế xe máy hỏa tốc, bỏ qua trung chuyển bưu cục."],
        ["Go Dispatch", "Go Spatial Dispatch Microservice", "Vi dịch vụ viết bằng Go 1.23 (`:8085`) sử dụng Redis GEO để tìm tài xế bán kính 3km, đẩy WebSocket và đếm ngược 20 giây."],
        ["Pessimistic Lock", "Two-Layer Pessimistic Locking", "Cơ chế khóa bi quan 2 tầng (`Redis SET NX EX 30` + PostgreSQL `PESSIMISTIC_WRITE`) chống 2 tài xế nhận trùng 1 đơn trong cùng mili-giây."],
        ["Surge Pricing", "Dynamic Weather/Holiday Pricing", "Cơ chế nhân hệ số phụ thu tự động theo khung giờ cao điểm, mưa bão, lễ Tết với mức cước sàn tối thiểu 17.000 VNĐ."],
        ["Liveness FaceID", "2-Step Anti-Spoofing Face Check-in", "Xác thực sinh trắc học 2 bước (nhìn thẳng + quay nghiêng/nháy mắt) chống gian lận dùng ảnh tĩnh hoặc nhiều người chạy chung 1 tài khoản."],
        ["Master Bag & Seal", "Consolidated Master Bag & Seal", "Bao tải tổng gom nhiều kiện con cùng kho đích, khóa miệng bao bằng dây chì niêm phong có mã `SEAL` độc nhất."],
        ["POD", "Electronic Proof of Delivery", "Bằng chứng giao hàng điện tử (ảnh chụp thực tế upload qua Kafka lên Cloudinary CDN, chữ ký số, tọa độ GPS, OTP)."],
        ["Instant COD", "Driver Cash-Advance COD", "Cơ chế COD hỏa tốc: Tài xế tự ứng tiền mặt cho Shop khi lấy hàng và thu lại của Khách nhận (cộng cước tùy bên trả cước)."],
        ["PayOS VietQR", "NAPAS 24/7 Dynamic VietQR", "Cổng thanh toán tạo mã QR ngân hàng động và đối soát Webhook tự động cho nạp ví tài xế, thanh toán cước và nộp quỹ COD."],
        ["3P Payroll", "Position - Person - Performance", "Cơ chế tính lương nhân sự bưu cục kết hợp Lương vị trí (P1), Thâm niên/Chứng chỉ (P2) và KPI sản lượng thực tế (P3)."]
    ]
    add_table(doc, glossary_headers, glossary_data, [1.3, 2.1, 3.4])

    doc.add_page_break()

    # --------------------------------------------------------------------------
    # CHƯƠNG 1: GIỚI THIỆU TỔNG QUAN (INTRODUCTION)
    # --------------------------------------------------------------------------
    add_h1(doc, "CHƯƠNG 1: GIỚI THIỆU TỔNG QUAN (INTRODUCTION)")

    add_h2(doc, "1.1. Mục đích tài liệu (Purpose)")
    add_para(doc, "Tài liệu Đặc tả Yêu cầu Phần mềm (SRS v4.0.0) này quy định chuẩn mực, đầy đủ và chính xác 100% kiến trúc kỹ thuật, phân quyền 13 vai trò, quy trình nghiệp vụ toàn trình, cấu trúc 56 bảng thực thể cơ sở dữ liệu và tiêu chuẩn vận hành của nền tảng **Rikkei Post v4.0**. Tài liệu được đồng bộ trực tiếp với mã nguồn thực tế phục vụ công tác triển khai Production, kiểm thử tự động, đào tạo vận hành và trình bày giới thiệu sản phẩm cho khách hàng doanh nghiệp.")

    add_h2(doc, "1.2. Phạm vi sản phẩm hợp nhất 2 mô hình vận tải (Dual-Engine Product Scope)")
    add_para(doc, "Khác với các hệ thống đơn lẻ chỉ phục vụ bưu chính truyền thống hoặc chỉ gọi xe nội đô, **Rikkei Post v4.0** hợp nhất trọn vẹn **hai động cơ vận chuyển** trên cùng một nền tảng lõi duy nhất:")
    add_bullet(doc, "**Động cơ 1 — Bưu chính Chuyển phát Liên tỉnh Hub-and-Spoke (Tiết kiệm & Nhanh):** Bao quát khép kín 3 chặng First-Mile (Bưu tá quét lấy hàng tại Shop) -> Middle-Mile (Quét nhập kho Inbound, định tuyến Routing Code, đóng bao tải Master Bag, kẹp chì an ninh Seal, in tem nhiệt A6, lập lệnh điều vận xe tải đường trục, tài xế quét camera nạp bao lên xe) -> Last-Mile (Phân tuyến bưu tá phát hàng, POD chữ ký/ảnh/OTP, quy tắc giao thất bại tối đa 3 lần phải nhập lại kho `AT_SORTING_HUB`, khóa xuất kho nếu nợ COD ca cũ).")
    add_bullet(doc, "**Động cơ 2 — Giao hàng Hỏa tốc Nội đô Thời gian thực (Instant Point-to-Point 1-2h):** Khi Shop chọn gói **Hỏa tốc (INSTANT)**, đơn hàng **tuyệt đối không đẩy về bưu cục** mà kích hoạt luồng điều phối thời gian thực qua vi dịch vụ **Go Dispatch (`:8085`) + Redis GEO**. Hệ thống tìm tài xế xe máy hỏa tốc đang bật trực tuyến trong bán kính 3km, đổ nhạc chuông liên tục trong 20 giây (kể cả khi tắt màn hình điện thoại), hoặc đưa vào Dải đơn chờ vuốt ngang trên bản đồ Radar với khóa bi quan 2 lớp chống nhận trùng đơn.")
    add_bullet(doc, "**Hệ sinh thái Tài chính, CSKH & AI Quản trị Doanh nghiệp:** Ví điện tử nạp tiền tự động qua **PayOS VietQR** (khấu trừ chiết khấu 20% tự động vào quỹ công ty), Trung tâm tiếp nhận & giải quyết khiếu nại **CSKH (`ROLE_SUPPORT`)**, Chấm công **FaceID Liveness AI** & Tính lương **3P**, Quản lý vật tư thiết bị, **6 luồng AI & RAG Spring AI 2.0**, lưu trữ ảnh đám mây **Cloudinary CDN** và sao lưu thảm họa **Cloudflare R2**.")

    add_h2(doc, "1.3. Giá trị thương mại cốt lõi (Key Business Value Propositions)")
    add_bullet(doc, "**Một tài khoản Shop — Mọi nhu cầu vận chuyển:** Chủ Shop thương mại điện tử vừa gửi hàng sỉ/liên tỉnh giá rẻ, vừa gọi ship hỏa tốc đồ ăn/hàng gấp nội đô trong 1-2 giờ với bản đồ theo dõi GPS tài xế di chuyển trực tuyến như Grab/ShopeeFood.")
    add_bullet(doc, "**Không thất thoát dòng tiền & Không tranh chấp đơn hàng:** Khóa bi quan 2 tầng triệt tiêu 100% lỗi 2 tài xế nhận chung 1 đơn; đối soát PayOS tự động 24/7 không cần kế toán duyệt nạp ví thủ công; ảnh POD đẩy bất đồng bộ qua Kafka trong < 150ms.")
    add_bullet(doc, "**Chống gian lận vận hành cấp độ ngân hàng:** Tài xế hỏa tốc bắt buộc vượt qua eKYC CCCD/GPLX và quét khuôn mặt Liveness 2 bước mỗi lần bật Radar nhận đơn; giới hạn hủy đơn tối đa 5 lần/ngày tự động khóa tài khoản đến hết ngày.")

    # --------------------------------------------------------------------------
    # CHƯƠNG 2: KIẾN TRÚC TỔNG QUAN & PHÂN QUYỀN 13 VAI TRÒ
    # --------------------------------------------------------------------------
    add_h1(doc, "CHƯƠNG 2: KIẾN TRÚC POLYGLOT MICROSERVICES & MA TRẬN 13 VAI TRÒ")

    add_h2(doc, "2.1. Kiến trúc kỹ thuật đa ngôn ngữ (Polyglot Microservices Architecture)")
    arch_headers = ["Thành phần / Dịch vụ", "Công nghệ & Cổng mạng", "Trách nhiệm Kỹ thuật Cốt lõi"]
    arch_data = [
        ["Core Enterprise Backend (`backend/`)", "Java 21 LTS, Spring Boot 4.1.x, JPA/Hibernate, Spring AI 2.0 (`:8080`)", "Quản lý 56 JPA Entities, 37 REST Controllers, JWT RBAC 13 roles, Hub-and-Spoke WMS/TMS, Định giá Hỏa tốc, Khóa DB `PESSIMISTIC_WRITE`, PayOS Webhook, Khiếu nại CSKH, 3P Payroll, RAG AI, Kafka Producer/Consumer, Cloudinary & Cloudflare R2."],
        ["Instant Spatial Dispatch (`go-dispatch/`)", "Go 1.23, Gorilla WebSocket, go-redis v9, Kafka-go (`:8085`)", "Lưu định vị GPS tài xế thời gian thực bằng Redis GEO (`GEOADD`/`GEORADIUS` 3km), đẩy thông báo mời nhận đơn 20s qua WebSocket, đồng bộ `SYNC_CLOCK` khi tắt màn hình, khóa `Redis SET NX EX 30`, phát sóng danh sách đơn chờ (`WAITING_LIST`)."],
        ["Unified Web Portal (`frontend/`)", "React 18, TypeScript, Vite, Tailwind CSS, Ant Design, MapLibre (`:3000` / `:80`)", "39 trang giao diện phục vụ Chủ Shop, Admin, Quản lý Chi nhánh/Bưu cục, Thủ kho, Tài xế xe tải đường trục, Bưu tá bưu cục, Kế toán, Kho vật tư và Tổng đài viên CSKH (`ROLE_SUPPORT`)."],
        ["Instant Driver App (`mobile-driver/`)", "React Native, Expo SDK 58, Expo Router, MapLibre/OpenFreeMap, Expo Audio & Location", "11 màn hình di động cho Tài xế Hỏa tốc: Đăng ký SĐT + DatePicker + eKYC, Check-in FaceID Liveness 2 bước, Bản đồ Radar xe máy + Dải đơn chờ vuốt ngang, Đổ chuông nền 20s khi tắt màn hình, Chỉ đường Google Maps, Gọi 1 chạm Shop/Khách, Chụp POD Base64 Kafka, Ví PayOS & Thống kê thu nhập."],
        ["Hạ tầng Dữ liệu & Đám mây", "PostgreSQL 16 (`:5433`), Redis 7 (`:6379`), Kafka 3.8 KRaft (`:9092`), Cloudinary, Cloudflare R2", "CSDL giao dịch ACID; bộ nhớ đệm không gian GEO & Distributed Lock; hàng đợi sự kiện bất đồng bộ (`instant-order-dispatch`, `media-upload-events`); lưu trữ ảnh CDN toàn cầu và sao lưu `.sql.gz` an toàn."]
    ]
    add_table(doc, arch_headers, arch_data, [1.6, 1.9, 3.3])

    add_h2(doc, "2.2. Ma trận phân quyền 13 vai trò người dùng (13-Role RBAC Matrix)")
    rbac_headers = ["STT", "Mã Quyền (Role Code)", "Tên Vai Trò", "Phạm Vi Chức Năng & Quyền Hạn Tác Nghiệp"]
    rbac_data = [
        ["1", "`ROLE_ADMIN`", "Quản trị viên Hệ thống", "Toàn quyền hệ thống; quản lý 2 tab nhân sự (Nhân viên Bưu cục / Tài xế Hỏa tốc), khóa/mở tài khoản, duyệt eKYC 1 chiều, cập nhật ảnh gốc FaceID, cấu hình bảng giá Hỏa tốc & Surge, sao lưu Cloudflare R2."],
        ["2", "`ROLE_BRANCH_MANAGER`", "Giám đốc Chi nhánh", "Quản lý mạng lưới bưu cục và đội xe tải cấp Tỉnh/Thành phố, giám sát KPI sản lượng vùng và phê duyệt hạn mức công nợ."],
        ["3", "`ROLE_POST_OFFICE_MANAGER`", "Trưởng Bưu cục", "Điều hành bưu cục Spoke: lập lệnh điều vận xe tải trực thuộc, phân tuyến bưu tá, quyết toán quỹ COD cuối ca, duyệt phiếu vật tư và bảng lương 3P."],
        ["4", "`ROLE_WAREHOUSE_STAFF`", "Nhân viên Khai thác Kho", "Quét mã Inbound nhập kho, chia chọn theo Routing Code, đóng bao Master Bag, kẹp chì Seal, in tem nhiệt A6, dỡ bao và quét nhập lại kho đơn giao thất bại."],
        ["5", "`ROLE_DISPATCHER`", "Điều phối viên Vận tải", "Giám sát bản đồ Topology mạng lưới, theo dõi luồng xe tải đường trục, cảnh báo nghẽn kho và điều tiết tải trọng giữa các Hub."],
        ["6", "`ROLE_TRUCK_DRIVER`", "Tài xế Xe tải Đường trục", "Tiếp nhận lệnh điều vận được gán đích danh, dùng camera quét tem A6 nạp bao Master Bag lên xe, cập nhật `IN_TRANSIT` và hoàn thành chuyến khi 100% bao đã nhập kho đích."],
        ["7", "`ROLE_SHIPPER`", "Bưu tá Tuyến Bưu cục", "Quét lấy hàng tại Shop, quét xuất kho đi giao chặng cuối, thu COD tiền mặt/VietQR, ký nhận POD và tuân thủ quy tắc phát thất bại 3 lần."],
        ["8", "`ROLE_INSTANT_DRIVER`", "Tài xế Hỏa tốc Nội đô", "Sử dụng App Mobile React Native: Check-in khuôn mặt Liveness đầu ca, bật Radar nhận đơn 20s hoặc chọn đơn chờ, ứng tiền COD, giao hàng 1-2h, chụp POD, nạp/rút ví PayOS."],
        ["9", "`ROLE_SUPPORT`", "Nhân viên Hỗ trợ CSKH", "Trực tổng đài xử lý khiếu nại đơn hàng của Shop: tra cứu hồ sơ Shop & Tài xế liên quan, liên hệ xác minh, cập nhật kết quả giải quyết và đóng khiếu nại `RESOLVED`."],
        ["10", "`ROLE_ACCOUNTANT`", "Kế toán Đối soát", "Giám sát quỹ công ty từ DB thực, đối soát dòng tiền PayOS VietQR, chiết khấu 20% đơn hỏa tốc, cấn trừ cước COD và duyệt lệnh rút tiền của Shop."],
        ["11", "`ROLE_INVENTORY_MANAGER`", "Quản lý Kho Vật tư", "Quản lý nhập xuất tồn bao tải Master Bag, dây chì Seal, giấy in nhiệt, cấp phát & thu hồi súng mã vạch, đồng phục cho nhân sự."],
        ["12", "`ROLE_SECURITY_GUARD`", "Kiểm soát viên An ninh Cổng", "Kiểm tra niêm phong kẹp chì Seal thùng xe tải và xác nhận giờ xe ra/vào cổng trung tâm khai thác Hub."],
        ["13", "`ROLE_MERCHANT`", "Chủ Shop / Khách hàng", "Tạo đơn Thường/Nhanh/Hỏa tốc (tự động tính km bản đồ), theo dõi GPS tài xế trực tuyến, đối soát rút tiền COD và gửi khiếu nại sau giao hàng."]
    ]
    add_table(doc, rbac_headers, rbac_data, [0.45, 1.65, 1.5, 3.2])

    doc.add_page_break()

    # --------------------------------------------------------------------------
    # CHƯƠNG 3: QUY TRÌNH NGHIỆP VỤ HỎA TỐC NỘI ĐÔ & BƯU CHÍNH HUB-AND-SPOKE
    # --------------------------------------------------------------------------
    add_h1(doc, "CHƯƠNG 3: ĐẶC TẢ QUY TRÌNH NGHIỆP VỤ TRỌNG TÂM")

    add_h2(doc, "3.1. Quy trình Giao hàng Hỏa tốc Nội đô (Instant On-Demand Delivery)")
    add_para(doc, "Luồng Giao hàng Hỏa tốc được thiết kế theo tiêu chuẩn vận hành thực tế của các siêu ứng dụng gọi xe công nghệ (GrabExpress, ShopeeFood, Ahamove):")
    add_bullet(doc, "**1. Định giá tự động theo bản đồ & Min cước 17.000 VNĐ:** Trên giao diện tạo đơn của Shop, ô tự nhập số km thủ công đã được loại bỏ hoàn toàn để chống gian lận cước. Hệ thống tự động đo khoảng cách lộ trình thực tế qua bản đồ OSRM/Nominatim từ tọa độ Shop đến Khách nhận. Công thức tính cước: `Tổng cước = MAX(17.000 VNĐ, Cước_cơ_bản + Km_vượt * Đơn_giá_km) * Hệ_số_Surge`. Quản trị viên Admin có thể bật/tắt các quy tắc phụ thu (Mưa bão, Giờ cao điểm, Lễ Tết) theo thời gian thực.")
    add_bullet(doc, "**2. Tách biệt hoàn toàn khỏi Bưu cục:** Khi `serviceType = INSTANT`, Backend gán `assignedPostOfficeId = NULL`, không tạo tác vụ thu gom cho bưu tá tuyến mà bắn ngay sự kiện Kafka `instant-order-dispatch` sang `go-dispatch`.")
    add_bullet(doc, "**3. Tìm tài xế bán kính 3km & Đổ chuông xác nhận 20 giây (Chạy ngầm khi tắt màn hình):** `go-dispatch` truy vấn `GEORADIUS` bán kính 3km quanh Shop, loại trừ các tài xế đã từ chối hoặc có số dư ví không đủ mức chiết khấu 20% (với đơn tiền mặt). Tài xế gần nhất nhận gói tin `ORDER_OFFER` có `deadline_unix_ms = now + 20.000ms`. App Mobile phát nhạc chuông lặp liên tục (`order_ringtone.wav`) và duy trì **Android Foreground Service** kết hợp gói tin `SYNC_CLOCK` để kể cả khi tài xế khóa/tắt màn hình điện thoại thì chuông vẫn reo và đồng hồ vẫn đếm ngược chính xác. Hết 20s không bấm Nhận hoặc bấm Từ chối, hệ thống tự động dừng chuông và chuyển đơn cho tài xế tiếp theo.")
    add_bullet(doc, "**4. Dải đơn chờ vuốt ngang trên Radar & Khóa bi quan 2 lớp:** Nếu khu vực 3km chưa có tài xế hoặc các tài xế gần đều bận, đơn hàng được đưa vào **Danh sách đơn chờ (`WAITING_LIST`)** hiển thị dạng thẻ nhỏ gọn vuốt ngang (trái/phải) ngay dưới chân bản đồ Radar để các tài xế ở xa hơn vẫn nhìn thấy và chủ động bấm nhận (có hộp thoại xác nhận 2 bước chống bấm nhầm). Khi nhiều tài xế cùng bấm nhận trong cùng 1 mili-giây, hệ thống kích hoạt **Khóa bi quan 2 lớp**: Lớp 1 tại Redis (`SET instant:claim:lock:{orderId} {driverId} NX EX 30`) và Lớp 2 tại PostgreSQL (`SELECT ... FOR UPDATE` / `@Lock(LockModeType.PESSIMISTIC_WRITE)`), đảm bảo tuyệt đối 1 đơn hàng chỉ thuộc về duy nhất 1 tài xế.")
    add_bullet(doc, "**5. Tác nghiệp lấy/giao hàng, Gọi 1 chạm, Ứng tiền COD & Upload POD qua Kafka:** Trên màn hình *Đơn đang giao*, tài xế có nút **Chỉ đường Google Maps** tự động vạch tuyến và nút **Gọi Shop / Gọi Khách** 1 chạm mở ngay trình quay số điện thoại tại cả thẻ địa chỉ lấy hàng lẫn giao hàng. Với đơn có thu hộ COD, tài xế ứng trước tiền mặt trả cho Shop khi lấy hàng và thu lại của Khách nhận (cộng thêm cước ship vào bên trả cước tương ứng). Khi bấm *Đã giao hàng*, tài xế bắt buộc chụp ảnh thực tế (hỗ trợ khôi phục camera Android `getPendingResultAsync` + `CameraView` nội bộ) và xác nhận hộp thoại chống bấm nhầm. Ảnh Base64 được gửi vào Kafka topic `media-upload-events` để Worker chạy ngầm đẩy lên **Cloudinary CDN**, giúp tài xế hoàn tất đơn tức thì không phải chờ đợi mạng.")

    add_callout(doc, "QUY TẮC KIỂM SOÁT HỦY ĐƠN HỎA TỐC (5 LẦN/ĐƠN & 5 LẦN/NGÀY/TÀI XẾ)",
        "1) Tài xế chỉ được hủy đơn khi vừa nhận (`ASSIGNED`) với lý do bắt buộc (Xe hỏng, Hàng quá khổ/nặng sai khai báo, Không liên hệ được Shop...). Đơn sau khi hủy quay lại trạng thái `CREATED` để tìm tài xế khác. Nếu 1 đơn hàng bị quá **5 lần tài xế hủy**, hệ thống tự động chuyển đơn sang `CANCELLED` và hiển thị tổng hợp toàn bộ lý do của các tài xế trước cho Chủ Shop biết.\n"
        "2) Mỗi tài xế chỉ được phép hủy tối đa **5 đơn/ngày**. Ngay khi hủy đến **lần thứ 6 trong ngày**, hệ thống tự động khóa quyền nhận đơn của tài khoản tài xế đó đến hết ngày và tự động mở khóa lại vào `00:00` sáng ngày hôm sau.", "DANGER")

    add_h2(doc, "3.2. Quy trình Tuyển dụng eKYC 1 chiều & Check-in Khuôn mặt Liveness 2 bước")
    add_bullet(doc, "**Đăng ký tài khoản bằng Số điện thoại:** Tài xế mở App Mobile đăng ký không cần đặt username (hệ thống mặc định dùng Số điện thoại làm định danh đăng nhập), chọn ngày sinh bằng bộ lịch **Native DatePicker** chuẩn xác và tải ảnh CCCD 2 mặt + Bằng lái xe + Biển số xe (lưu thẳng lên Cloudinary CDN).")
    add_bullet(doc, "**Xét duyệt eKYC Máy trạng thái 1 chiều bất biến:** Màn hình chờ duyệt trên App áp dụng cơ chế chống spam request (Cooldown chống lỗi HTTP 429). Trên trang Admin, hồ sơ chỉ chuyển trạng thái 1 chiều duy nhất từ `PENDING_APPROVAL` sang `APPROVED` hoặc `REJECTED`. Khi đã Duyệt hoặc đã Từ chối, các nút thao tác ngược lại bị ẩn hoàn toàn trên giao diện và bị chặn cứng tại Backend.")
    add_bullet(doc, "**Ảnh mẫu Check-in kiêm Ảnh đại diện:** Admin tải ảnh chân dung chuẩn của tài xế lên hồ sơ; ảnh này vừa làm mẫu đối chiếu sinh trắc học, vừa tự động đồng bộ làm Ảnh đại diện trên App Tài xế và hiển thị cho Khách hàng/Shop nhận diện gương mặt shipper.")
    add_bullet(doc, "**Check-in vào ca Liveness 2 bước kiểu Shopee:** Mỗi lần tài xế gạt nút bật trực tuyến nhận đơn (có hiệu ứng loading chuyển trạng thái), hệ thống yêu cầu quét khuôn mặt trực tiếp qua khung Oval hướng dẫn: Bước 1 nhìn thẳng kiểm tra độ sáng (tự động bù sáng CLAHE/Gamma khi ánh sáng yếu) và Bước 2 thực hiện thử thách chuyển động ngẫu nhiên (quay nhẹ trái/phải hoặc nháy mắt), ngăn chặn triệt để hành vi đưa ảnh cũ trên điện thoại khác vào chụp hoặc nhiều người chạy chung 1 app.")

    add_h2(doc, "3.3. Quy trình Khiếu nại sau giao hàng & Trung tâm CSKH (`ROLE_SUPPORT`)")
    add_bullet(doc, "**Chủ Shop gửi khiếu nại:** Đối với các đơn hàng đã ở trạng thái hoàn thành (`DELIVERED`), Chủ Shop có nút **Khiếu nại đơn hàng** ngay trên chi tiết đơn với các chủ đề chuẩn hóa: *Tài xế chưa giao hàng nhưng bấm hoàn thành*, *Tài xế thái độ bất lịch sự*, *Tài xế thu thêm tiền sai quy định / Không trả tiền thừa cho khách*, *Hàng hóa hư hỏng* kèm mô tả và ảnh bằng chứng.")
    add_bullet(doc, "**Nhân viên trực tổng đài `ROLE_SUPPORT` xử lý:** Nhân viên CSKH đăng nhập vào trang Quản lý Khiếu nại chuyên biệt, xem đầy đủ danh sách khiếu nại (`PENDING` / `IN_PROGRESS` / `RESOLVED`), đồng thời nhìn thấy trọn vẹn **Thông tin Chủ Shop, Thông tin Khách nhận và Hồ sơ/SĐT Tài xế** phụ trách đơn hàng đó để gọi điện đối chất. Sau khi xử lý xong, nhân viên CSKH nhập biên bản kết quả giải quyết và chuyển trạng thái sang **Đã xử lý (`RESOLVED`)**; kết quả lập tức hiển thị minh bạch trên giao diện của Chủ Shop và thông báo qua WebSocket.")

    add_h2(doc, "3.4. Quy trình Bưu chính Liên tỉnh Hub-and-Spoke (WMS, Master Bag, TMS & 3-Strike)")
    add_bullet(doc, "**Inbound & Đóng bao Master Bag kẹp chì Seal:** Bưu gửi thường/nhanh được bưu tá lấy về bưu cục (`AT_SORTING_HUB`), gom theo kho đích vào bao tải `MasterBag` (khi tạo bao `driver_id = NULL, truck_id = NULL`), bấm khóa kẹp chì an ninh `SEAL` và in tem nhiệt khổ A6 tích hợp cả **Barcode Code-128** và **QR Code**.")
    add_bullet(doc, "**Điều vận xe tải đường trục TMS:** Trưởng bưu cục lập lệnh điều vận cho xe tải trực thuộc. Tài xế xe tải đăng nhập cổng di động quét camera từng tem A6 để nạp bao lên xe (`IN_TRANSIT`) và chỉ mở nút `COMPLETED` khi 100% bao tải trên xe đã được kho đích quét tiếp nhận.")
    add_bullet(doc, "**Quy tắc phát thất bại 3 lần & Khóa công nợ COD bưu tá:** Đơn bưu cục giao thất bại dưới 3 lần bắt buộc mang về kho quét nhập lại `AT_SORTING_HUB` để hôm sau phát tiếp (cấm chuyển hoàn sớm). Đầu ca, nếu bưu tá còn nợ tiền mặt COD từ các ca ngày trước chưa nộp quỹ hoặc chưa quét PayOS quyết toán, hệ thống tự động khóa quyền quét xuất kho đơn mới.")

    doc.add_page_break()

    # --------------------------------------------------------------------------
    # CHƯƠNG 4: ĐẶC TẢ YÊU CẦU CHỨC NĂNG CHI TIẾT (12 PHÂN HỆ)
    # --------------------------------------------------------------------------
    add_h1(doc, "CHƯƠNG 4: YÊU CẦU CHỨC NĂNG CHI TIẾT (FUNCTIONAL REQUIREMENTS)")

    add_h2(doc, "4.1. Phân hệ 1: Cổng Chủ Shop, Tạo đơn thông minh & Theo dõi Bản đồ Live GPS")
    add_table(doc,
        ["Mã YC", "Tên Chức Năng", "Mô Tả Chi Tiết & Tiêu Chí Nghiệm Thu"],
        [
            ["FR-01.1", "Tạo đơn Thường / Nhanh / Hỏa tốc", "Hỗ trợ tạo đơn lẻ và nhập lô Excel. Khi chọn gói Hỏa tốc (`INSTANT`), ẩn hoàn toàn ô nhập km thủ công; tự động ghim tọa độ 2 đầu trên bản đồ để tính quãng đường thực tế và báo giá tức thì (tối thiểu 17.000đ)."],
            ["FR-01.2", "Bản đồ Live Tracking tài xế", "Hiển thị trực tuyến vị trí xe máy của tài xế đang di chuyển, lộ trình nối Shop -> Tài xế -> Khách nhận, ảnh đại diện khuôn mặt thật, biển số xe và trạng thái nhảy tức thì qua WebSocket."],
            ["FR-01.3", "Gửi & Theo dõi Khiếu nại", "Cho phép Shop gửi khiếu nại trên đơn đã hoàn thành theo danh mục chủ đề vi phạm và xem phản hồi kết quả xử lý từ bộ phận `ROLE_SUPPORT`."]
        ],
        [0.9, 1.9, 4.0]
    )

    add_h2(doc, "4.2. Phân hệ 2: Ứng dụng Di động Tài xế Hỏa tốc (`mobile-driver`)")
    add_table(doc,
        ["Mã YC", "Tên Chức Năng", "Mô Tả Chi Tiết & Tiêu Chí Nghiệm Thu"],
        [
            ["FR-02.1", "Đăng ký SĐT & eKYC Cloudinary", "Đăng nhập bằng SĐT + mật khẩu (không dùng username), chọn ngày sinh bằng thẻ DatePicker, chụp CCCD/GPLX đẩy lên Cloudinary, màn hình chờ duyệt chống lỗi HTTP 429."],
            ["FR-02.2", "Check-in Liveness 2 bước đầu ca", "Mỗi lần bật nút nhận đơn trên Radar phải vượt qua xác thực khuôn mặt Liveness 2 bước (hỗ trợ bù sáng môi trường thiếu sáng) và giải phóng camera sạch sẽ sau khi đăng xuất."],
            ["FR-02.3", "Bản đồ Radar OpenFreeMap & Đơn chờ", "Nút bật/tắt nhận đơn thu gọn kèm loading để nhường không gian tối đa cho bản đồ đường phố sắc nét (hiển thị icon Xe máy thay cho chữ TX). Phía dưới là dải thẻ đơn chờ vuốt ngang có xác nhận 2 bước khi bấm nhận."],
            ["FR-02.4", "Popup mời đơn 20s & Nhạc chuông ngầm", "Khi có đơn bắn tới, hiển thị chi tiết cước/khoảng cách/khối lượng, phát chuông lặp liên tục suốt 20s kể cả khi tắt màn hình nhờ Foreground Service + `SYNC_CLOCK`."],
            ["FR-02.5", "Giao hàng, Chỉ đường, Gọi 1 chạm & POD", "Tích hợp nút mở Google Maps chỉ đường, nút Gọi điện 1 chạm cho cả Shop và Khách nhận, hướng dẫn thu tiền ứng COD hỏa tốc, bắt buộc chụp ảnh POD + xác nhận trước khi hoàn tất, và nút Hủy đơn có kiểm soát giới hạn 5 lần/ngày."],
            ["FR-02.6", "Lịch sử đơn & Thống kê Thu nhập", "Thống kê trực quan doanh thu ròng, số chuyến hoàn thành, chiết khấu và biểu đồ thu nhập lọc theo **Ngày, Tuần, Tháng, Năm**."]
        ],
        [0.9, 1.9, 4.0]
    )

    add_h2(doc, "4.3. Phân hệ 3: Động cơ Điều phối Hỏa tốc Go Dispatch & Quản trị Giá Admin")
    add_table(doc,
        ["Mã YC", "Tên Chức Năng", "Mô Tả Chi Tiết & Tiêu Chí Nghiệm Thu"],
        [
            ["FR-03.1", "Định vị liên tục & Bán kính 3km", "App tài xế gửi tọa độ GPS định kỳ lên `go-dispatch` lưu vào Redis GEO (tự động lấy GPS thiết bị thực thay vì tọa độ mặc định). Đơn chờ chưa có xế sẽ tự động xuất hiện cho tài xế mới bật app gần Shop."],
            ["FR-03.2", "Khóa bi quan 2 lớp chống trùng đơn", "Kết hợp `Redis SET NX EX 30` tại Go và `PESSIMISTIC_WRITE` tại PostgreSQL đảm bảo an toàn tuyệt đối dưới tải đồng thời cao."],
            ["FR-03.3", "Quản trị Bảng giá & Surge Admin", "Trang Admin cấu hình `minFare = 17.000 VNĐ`, giá mở cửa 2km đầu, đơn giá mỗi km tiếp theo, tỷ lệ chiết khấu ví tài xế (20%) và hệ số nhân phụ thu thời tiết khắc nghiệt/lễ Tết."]
        ],
        [0.9, 1.9, 4.0]
    )

    add_h2(doc, "4.4. Phân hệ 4: Ví Tài xế Tự động PayOS VietQR & Đối soát Quỹ Công ty")
    add_table(doc,
        ["Mã YC", "Tên Chức Năng", "Mô Tả Chi Tiết & Tiêu Chí Nghiệm Thu"],
        [
            ["FR-04.1", "Nạp/Rút/Trừ ví tự động 100%", "Tài xế nạp tiền bằng mã QR động PayOS (tái sử dụng cấu hình khóa PayOS chuẩn trong `application.yml`). Webhook PayOS tự động cộng số dư ví tức thì không cần kế toán duyệt tay."],
            ["FR-04.2", "Chiết khấu tự động vào Quỹ Công ty", "Khi hoàn thành đơn hỏa tốc: Đơn tiền mặt trừ 20% hoa hồng từ ví tài xế cộng thẳng vào Tài khoản số dư Công ty (`CompanyWallet`); Đơn trả qua PayOS cộng 80% vào ví tài xế và 20% vào Quỹ Công ty."],
            ["FR-04.3", "Dashboard Kế toán dữ liệu DB thực", "Trang kế toán truy vấn trực tiếp sổ cái giao dịch `WalletTransaction`, đối soát COD Shop và doanh thu chiết khấu theo thời gian thực."]
        ],
        [0.9, 1.9, 4.0]
    )

    add_h2(doc, "4.5. Phân hệ 5: Quản trị Nhân sự 2 Tab, Chấm công FaceID & Lương 3P")
    add_table(doc,
        ["Mã YC", "Tên Chức Năng", "Mô Tả Chi Tiết & Tiêu Chí Nghiệm Thu"],
        [
            ["FR-05.1", "Quản lý hồ sơ tách biệt 2 Tab", "Tách riêng Tab 1: *Tài khoản Nhân viên Bưu cục* và Tab 2: *Quản lý Tài xế Hỏa tốc*. Trang bị nút **Khóa / Mở khóa tài khoản** tức thì cho mọi tài khoản trừ `ROLE_ADMIN`."],
            ["FR-05.2", "Chấm công FaceID & GPS Bưu cục", "Nhân viên bưu cục chấm công vào/tan ca bằng nhận diện khuôn mặt AI trong bán kính Geofence 150m của bưu cục."],
            ["FR-05.3", "Động cơ Tính lương 3P Tự động", "Tự động tổng hợp ngày công, phụ cấp vị trí, hệ số thâm niên và thưởng KPI kiện hàng giao thành công để xuất phiếu lương hàng tháng."]
        ],
        [0.9, 1.9, 4.0]
    )

    add_h2(doc, "4.6. Phân hệ 6 – 10: WMS Master Bag, TMS Xe tải, Shipper Bưu cục, Vật tư, 6 Luồng AI/RAG & Sao lưu R2")
    add_table(doc,
        ["Phân hệ", "Nhóm Chức Năng Cốt Lõi", "Đặc Tả Kỹ Thuật Đã Hiện Thực Hóa"],
        [
            ["Phân hệ 6: WMS & Master Bag", "Quét Inbound, Routing Code, Bao tải & Chì Seal", "Quét mã < 80ms, gom kiện cùng kho đích vào `MasterBag`, khóa chì `SEAL`, in tem nhiệt A6 kép (Barcode 128 + QR), dỡ bao kiểm đếm tại Hub."],
            ["Phân hệ 7: TMS & Shipper Bưu cục", "Điều vận xe tải đường trục & Giao chặng cuối", "Lệnh điều vận gán đích danh tài xế xe tải quét camera nạp bao; Bưu tá giao chặng cuối ký POD, thu VietQR, quy tắc 3-Strike nhập lại kho `AT_SORTING_HUB`."],
            ["Phân hệ 8: Trung tâm CSKH", "Xử lý Khiếu nại (`ROLE_SUPPORT`)", "Dashboard lọc khiếu nại theo trạng thái, hiển thị đồng thời hồ sơ Shop - Khách - Tài xế, ghi nhận phương án đền bù/nhắc nhở và đóng ticket."],
            ["Phân hệ 9: 6 Luồng AI & RAG", "Spring AI 2.0 + Vector Knowledge Base", "1) Chatbot CSKH RAG tra cứu đơn & chính sách; 2) AI OCR đọc ảnh vận đơn; 3) AI phân loại hàng cấm/nguy hiểm; 4) Dự báo ETA; 5) VRP tối ưu lộ trình; 6) Phát hiện bất thường gian lận COD/Hủy đơn."],
            ["Phân hệ 10: Vật tư, CDN & R2 DR", "Supply Management, Cloudinary & Cloudflare R2", "Quản lý tồn kho bao tải/chì seal/thiết bị; 100% ảnh eKYC, Avatar, POD lưu trên **Cloudinary CDN** (không lưu ổ cứng local); CronJob `pg_dump` nén `.sql.gz` đẩy lên **Cloudflare R2** hàng đêm."]
        ],
        [1.5, 1.8, 3.5]
    )

    doc.add_page_break()

    # --------------------------------------------------------------------------
    # CHƯƠNG 5: THIẾT KẾ CƠ SỞ DỮ LIỆU (56 ENTITIES) & MÁY TRẠNG THÁI KÉP
    # --------------------------------------------------------------------------
    add_h1(doc, "CHƯƠNG 5: THIẾT KẾ CƠ SỞ DỮ LIỆU (56 JPA ENTITIES) & MÁY TRẠNG THÁI")

    add_h2(doc, "5.1. Kiến trúc 56 Thực thể CSDL chia theo 7 Miền Nghiệp vụ (7 Bounded Domains)")
    add_para(doc, "Hệ thống sử dụng mô hình Code-First ORM với PostgreSQL 16 gồm tổng cộng **56 JPA Entities** được tổ chức chặt chẽ thành 7 miền dữ liệu:")
    domain_headers = ["Miền Dữ Liệu (Domain)", "Số bảng", "Các Bảng Thực Thể Tiêu Biểu (JPA Entities)", "Vai Trò Dữ Liệu Trọng Tâm"]
    domain_data = [
        ["1. Định danh, Phân quyền & eKYC", "7", "`User`, `Role`, `DriverProfile`, `DriverCancelDailyStat`, `EmployeeProfile`, `OtpVerification`, `AuditLog`", "Quản lý 13 role, hồ sơ eKYC CCCD/GPLX tài xế hỏa tốc, ảnh mẫu FaceID, bộ đếm hủy đơn 5 lần/ngày và khóa tài khoản tự động."],
        ["2. Đơn hàng, Định giá Hỏa tốc & Khiếu nại", "11", "`Order`, `OrderItem`, `OrderTrackingLog`, `OrderOfferLog`, `OrderCancelHistory`, `OrderComplaint`, `InstantPricingConfig`, `SurgePricingRule`, `PricingTier`, `DeliveryFailLog`, `ElectronicPod`", "Lưu vận đơn Thường & Hỏa tốc, cấu hình min cước 17k & phụ thu Surge, lịch sử bắn đơn 20s, lịch sử hủy đơn (>5 lần tự hủy) và khiếu nại CSKH."],
        ["3. Mạng lưới Kho WMS, Master Bag & Seal", "9", "`Warehouse`, `SortingChute`, `RoutingRule`, `MasterBag`, `MasterBagItem`, `SealLog`, `InboundScanLog`, `OutboundScanLog`, `AdministrativeUnit`", "Quản lý Hub & Spoke, phân luồng tự động, đóng bao tổng, niêm phong chì an ninh và nhật ký quét súng mã vạch."],
        ["4. Vận tải Đường trục TMS & Tuyến phát", "8", "`Truck`, `DispatchOrder`, `DispatchOrderBag`, `LinehaulRoute`, `GateCheckLog`, `ShipperRoute`, `VehicleMaintenance`, `GpsBreadcrumb`", "Quản lý đội xe tải, lệnh điều vận chuyến xe, ràng buộc 100% bao nhập kho đích và lịch sử tọa độ hành trình."],
        ["5. Ví Điện tử PayOS, Quỹ Công ty & COD", "8", "`Wallet`, `WalletTransaction`, `CompanyWallet`, `PayosPaymentOrder`, `CodSettlementBatch`, `CodShipperDebt`, `WithdrawalRequest`, `InvoiceRecord`", "Quản lý ví tài xế/chủ shop, nạp tiền VietQR tự động, khấu trừ hoa hồng 20% vào quỹ công ty và khóa công nợ COD bưu tá."],
        ["6. Nhân sự FaceID, Lương 3P & Vật tư", "7", "`AttendanceRecord`, `ShiftSchedule`, `Payroll3PRecord`, `KpiEvaluation`, `SupplyItem`, `SupplyTransaction`, `EquipmentAssignment`", "Lưu vector/ảnh chấm công FaceID, bảng tính lương 3P hàng tháng và phiếu cấp phát/thu hồi vật tư thiết bị."],
        ["7. Trí tuệ Nhân tạo AI, RAG & Sao lưu R2", "6", "`KnowledgeDocument`, `KnowledgeChunk`, `AiChatSession`, `AiChatMessage`, `BackupHistoryLog`, `SystemSetting`", "Lưu kho tri thức Vector RAG cho Spring AI 2.0, hội thoại trợ lý ảo và lịch sử bản sao lưu CSDL trên Cloudflare R2."]
    ]
    add_table(doc, domain_headers, domain_data, [1.4, 0.65, 2.35, 2.4])

    add_h2(doc, "5.2. Máy trạng thái Kép: Đơn Bưu chính Hub-and-Spoke vs. Đơn Hỏa tốc Nội đô")
    state_headers = ["Luồng Dịch Vụ", "Chuỗi Chuyển Đổi Trạng Thái Chuẩn (State Transitions)", "Các Ràng Buộc Bảo Toàn Trạng Thái"]
    state_data = [
        ["Luồng Bưu chính Hub-and-Spoke (`STANDARD` / `EXPRESS`)",
         "`CREATED` -> `PICKED_UP` -> `AT_SORTING_HUB` -> `IN_TRANSIT` (MasterBag/Truck) -> `AT_SORTING_HUB` (Kho phát) -> `DELIVERING` -> `DELIVERED` (hoặc `DELIVERY_FAILED` <-> `AT_SORTING_HUB` x3 -> `RETURNING` -> `RETURNED`)",
         "Không cho phép chuyển `RETURNING` khi `deliveryAttempts < 3` (trừ khi khách từ chối dứt khoát). Khóa xuất kho `DELIVERING` nếu bưu tá nợ COD ca trước."],
        ["Luồng Giao hàng Hỏa tốc (`INSTANT`)",
         "`CREATED` (Đang tìm tài xế / Đơn chờ Radar) -> `OFFERING` (Đổ chuông 20s) -> `ASSIGNED` (Tài xế đã nhận - Khóa bi quan 2 lớp) -> `PICKED_UP` (Đã lấy hàng & ứng COD tại Shop) -> `DELIVERING` -> `DELIVERED` (Chụp POD Base64 Kafka -> Cloudinary + Quyết toán ví 80/20)",
         "Không gán về bưu cục (`postOffice = NULL`). Nếu tài xế hủy ở `ASSIGNED`, đơn quay về `CREATED` (`cancelCount++`); nếu `cancelCount > 5` đơn tự chuyển `CANCELLED`. Tài xế hủy lần thứ 6/ngày bị khóa tài khoản đến `00:00`."],
        ["Luồng Hồ sơ eKYC Tài xế & Khiếu nại CSKH",
         "eKYC: `PENDING_APPROVAL` -> `APPROVED` (Bất biến) HOẶC `REJECTED` (Bất biến).\nKhiếu nại: `PENDING` -> `IN_PROGRESS` (`ROLE_SUPPORT` tiếp nhận) -> `RESOLVED` (Cập nhật kết quả cho Shop).",
         "Hồ sơ eKYC đã duyệt tuyệt đối không thể bấm Từ chối và ngược lại. Khiếu nại chỉ mở cho đơn hàng đã `DELIVERED`."]
    ]
    add_table(doc, state_headers, state_data, [1.5, 2.8, 2.5])

    doc.add_page_break()

    # --------------------------------------------------------------------------
    # CHƯƠNG 6: YÊU CẦU PHI CHỨC NĂNG, TRIỂN KHAI & PHÊ DUYỆT
    # --------------------------------------------------------------------------
    add_h1(doc, "CHƯƠNG 6: YÊU CẦU PHI CHỨC NĂNG, VẬN HÀNH & PHÊ DUYỆT")

    add_h2(doc, "6.1. Chỉ tiêu Hiệu năng, Đồng thời & Trải nghiệm Thời gian thực (NFR)")
    add_bullet(doc, "**Độ trễ điều phối không gian Redis GEO & WebSocket:** Tìm kiếm tài xế bán kính 3km và đẩy popup mời đơn < **30ms**; đồng bộ trạng thái đơn hàng tức thì lên Web Shop & Mobile App không cần tải lại trang.")
    add_bullet(doc, "**Xử lý bất đồng bộ tốc độ cao qua Apache Kafka 3.8 (KRaft):** Thao tác chụp ảnh POD giao hàng và hủy/chuyển tiếp sự kiện phản hồi cho người dùng trong < **150ms** nhờ ủy thác tiến trình upload Cloudinary cho Kafka Consumer chạy ngầm.")
    add_bullet(doc, "**An toàn đồng thời tuyệt đối (Zero Double-Claim):** Chịu tải hàng nghìn tài xế cùng vuốt và bấm nhận 1 đơn hàng chờ trong cùng mili-giây mà không xảy ra Race Condition nhờ cơ chế Khóa bi quan 2 tầng.")
    add_bullet(doc, "**Hoạt động bền bỉ khi tắt màn hình di động:** Android Foreground Service + kênh thông báo độ ưu tiên cực đại giữ kết nối GPS, WebSocket và nhạc chuông 20s hoạt động ổn định ngay cả khi tài xế bỏ điện thoại trong túi áo.")

    add_h2(doc, "6.2. Chiến lược Lưu trữ Đám mây, Sao lưu R2 & Hai Chế độ Triển khai")
    add_bullet(doc, "**Không phụ thuộc ổ đĩa cục bộ (Stateless Media Storage):** Toàn bộ ảnh CCCD, GPLX, ảnh mẫu FaceID/Avatar và ảnh bằng chứng POD đều được lưu trữ trên **Cloudinary CDN** có chứng chỉ HTTPS toàn cầu.")
    add_bullet(doc, "**Sao lưu & Phục hồi Thảm họa (Cloudflare R2 Disaster Recovery):** Hệ thống tự động chạy `pg_dump` lúc `02:00` sáng hàng ngày, nén `.sql.gz` đẩy lên **Cloudflare R2** (S3-Compatible, miễn phí băng thông khôi phục) với chỉ tiêu **RTO < 30 phút** và **RPO < 24 giờ**.")
    add_bullet(doc, "**Hỗ trợ song song 2 chế độ chạy linh hoạt:** (1) *Chế độ Hybrid Dev* chỉ bật hạ tầng nền (`postgres`, `redis`, `kafka`) trên Docker và chạy trực tiếp `backend`, `go-dispatch`, `frontend`, `mobile-driver` (Expo Go tự nhận IP LAN) để tốc độ sửa/chạy code tức thì; (2) *Chế độ Full Production* đóng gói toàn bộ bằng `docker compose up -d --build` với Multi-stage Layer Caching tối ưu.")

    add_h2(doc, "6.3. Tổng kết Kiểm chứng & Phê duyệt Tài liệu")
    add_para(doc, "Tài liệu Đặc tả Yêu cầu Phần mềm (SRS) phiên bản **4.0.0** này đã được đối chiếu và kiểm chứng thực nghiệm khớp 100% với mã nguồn vận hành thực tế của dự án **Rikkei Post** (toàn bộ bộ kiểm thử tự động Backend Gradle JUnit, Go Dispatch Tests, Frontend TypeScript Production Build và 39 Jest Tests trên Mobile Driver đều đạt trạng thái **PASS 100%**).")

    sig_headers = ["ĐẠI DIỆN ĐƠN VỊ NGHIÊN CỨU & PHÁT TRIỂN", "KIẾN TRÚC SƯ TRƯỞNG & TÁC GIẢ CHÍNH"]
    sig_data = [
        ["\n\n\n\n___________________________________\nBan Giám Đốc R&D — Rikkei Education",
         "\n\n\n\n___________________________________\nNguyễn Công Hưởng\n(Lead Fullstack, Mobile, Cloud & AI Architect)"]
    ]
    add_table(doc, sig_headers, sig_data, [3.4, 3.4])

    root_dir = os.path.dirname(os.path.abspath(__file__))
    root_output = os.path.join(root_dir, "Tai_Lieu_Dac_Ta_SRS.docx")
    docs_dir = os.path.join(root_dir, "documents")
    os.makedirs(docs_dir, exist_ok=True)
    docs_output = os.path.join(docs_dir, "Tai_Lieu_Dac_Ta_SRS.docx")

    doc.save(root_output)
    shutil.copy2(root_output, docs_output)
    print(f"[OK] Generated root SRS DOCX: {root_output} ({os.path.getsize(root_output)} bytes)")
    print(f"[OK] Synced documents SRS DOCX: {docs_output} ({os.path.getsize(docs_output)} bytes)")


if __name__ == "__main__":
    build_srs_document()
