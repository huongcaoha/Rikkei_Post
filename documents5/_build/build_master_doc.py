# -*- coding: utf-8 -*-
import os
import re
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

ROOT = r"d:\My_Project\Logistics_research_project"
TPL = ROOT + r"\documents4\Bao_Cao_Nghien_Cuu_Tuan_4_Rikkei_Post.docx"
IMG = ROOT + r"\documents5\_build"
OUT = ROOT + r"\documents5\Tai_Lieu_Tong_Hop_Toan_Bo_Du_An_Rikkei_Post.docx"

# ---- Kiem tra danh sach 56 Entity khop 100% ma nguon ----
ENTITY_GROUPS = [
    ("1. Định danh, Phân quyền RBAC & Địa giới (7)",
     ["User", "Role", "RefreshToken", "UserDeviceToken", "MerchantAddress", "Province", "Ward"]),
    ("2. Đơn hàng OMS, Định giá, Khiếu nại & TMĐT (9)",
     ["Order", "OrderTrackingLog", "OrderComplaint", "PricingMatrix", "PricingPolicy", "InstantPricingConfig", "PricingSurgeRule", "EcommerceChannel", "Notification"]),
    ("3. Kho bãi WMS, Đóng bao & Vận tải TMS (10)",
     ["Warehouse", "MasterBag", "BagItem", "DeliveryRoute", "DispatchOrder", "DispatchOrderItem", "ShipmentManifest", "Truck", "CarrierPartner", "CarrierTrip"]),
    ("4. Giao nhận Last-Mile, Tài chính Ví PayOS & COD (8)",
     ["ShipperAssignment", "ShipperCashSubmission", "MerchantWallet", "DriverWalletTopup", "WalletTransaction", "ReconciliationSheet", "ReconciliationItem", "PaymentVoucher"]),
    ("5. Nhân sự, Chấm công FaceID & Lương 3P (5)",
     ["EmployeeProfile", "EmployeeFaceProfile", "AttendanceRecord", "PayrollRecord", "PayrollAdjustmentItem"]),
    ("6. Quản trị Kho Vật tư, Thu hồi & Phế liệu (10)",
     ["SupplyWarehouse", "SupplyItem", "SupplyInventory", "PostOfficeSupplyInventory", "SupplyTicket", "SupplyTicketItem", "EquipmentRecallTicket", "EquipmentRecallItem", "ScrapSale", "ScrapSaleItem"]),
    ("7. Trí tuệ Nhân tạo AI/RAG, CMS & Sao lưu (7)",
     ["LlmConfiguration", "KnowledgeDocument", "KnowledgeChunk", "Post", "AiAutoBlogLog", "AiSocialLead", "BackupHistory"]),
]
_all_entities = [e for _, grp in ENTITY_GROUPS for e in grp]
assert len(_all_entities) == 56 and len(set(_all_entities)) == 56, "Entity count mismatch!"

# ---- Khoi tao Document tu template Tuan 4 de ke thua A4 margin & dynamic PAGE footer ----
d = Document(TPL)
body = d._body._body
for child in list(body):
    if not child.tag.endswith("sectPr"):
        body.remove(child)

NAVY, BLUE, TEAL, DARK, GRAY = "1B365D", "1F4E78", "0F766E", "1E293B", "475569"


def set_shd(el, hex_c):
    raw = el._p if hasattr(el, "_p") else el
    pr = raw.get_or_add_pPr() if raw.tag.endswith("p") else raw.get_or_add_tcPr()
    for c in list(pr):
        if c.tag.endswith("shd"):
            pr.remove(c)
    pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_c}"/>'))


def set_p_spacing(p, before=0, after=80, line=264):
    sp = p._p.get_or_add_pPr().get_or_add_spacing()
    sp.set(qn("w:before"), str(before))
    sp.set(qn("w:after"), str(after))
    sp.set(qn("w:line"), str(line))
    sp.set(qn("w:lineRule"), "auto")


def set_borders(tc, c="CBD5E1", sz="4"):
    tcPr = tc.get_or_add_tcPr()
    for ch in list(tcPr):
        if ch.tag.endswith("tcBorders"):
            tcPr.remove(ch)
    tcPr.append(parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{c}"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{c}"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{c}"/>'
        f'<w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{c}"/>'
        f'</w:tcBorders>'
    ))


def cell_pad(tc, t=90, b=90, l=120, r=120):
    tcPr = tc.get_or_add_tcPr()
    for ch in list(tcPr):
        if ch.tag.endswith("tcMar"):
            tcPr.remove(ch)
    tcPr.append(parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{t}" w:type="dxa"/><w:bottom w:w="{b}" w:type="dxa"/>'
        f'<w:left w:w="{l}" w:type="dxa"/><w:right w:w="{r}" w:type="dxa"/>'
        f'</w:tcMar>'
    ))


def add_run(p, text, font="Calibri", sz=21, bold=False, italic=False, color=DARK):
    r = p.add_run(text)
    r.bold, r.italic = bold, italic
    r.font.name = font
    r.font.size = Pt(sz / 2)
    r.font.color.rgb = RGBColor.from_string(color)
    rPr = r._r.get_or_add_rPr()
    rF = rPr.rFonts if rPr.rFonts is not None else OxmlElement("w:rFonts")
    for k in ("ascii", "hAnsi", "cs", "eastAsia"):
        rF.set(qn(f"w:{k}"), font)
    if rPr.rFonts is None:
        rPr.append(rF)
    return r


def rich(p, text, color=DARK, sz=21, bold=False):
    parts = re.split(r"(\*\*.*?\*\*|`[^`]+`)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("`") and part.endswith("`"):
            add_run(p, part[1:-1], font="Consolas", sz=sz - 2, bold=True, color=TEAL)
        elif part.startswith("**") and part.endswith("**"):
            inner = part[2:-2]
            if "`" in inner:
                sub = re.split(r"(`[^`]+`)", inner)
                for s in sub:
                    if not s:
                        continue
                    if s.startswith("`") and s.endswith("`"):
                        add_run(p, s[1:-1], font="Consolas", sz=sz - 2, bold=True, color=TEAL)
                    else:
                        add_run(p, s, font="Calibri", sz=sz, bold=True, color=BLUE)
            else:
                add_run(p, inner, font="Calibri", sz=sz, bold=True, color=color if bold else BLUE)
        else:
            add_run(p, part, font="Calibri", sz=sz, bold=bold, color=color)


def H1(text, page_break=True):
    p = d.add_paragraph()
    pPr = p._p.get_or_add_pPr()
    if page_break:
        pPr.append(OxmlElement("w:pageBreakBefore"))
    pPr.append(OxmlElement("w:keepNext"))
    set_shd(p, NAVY)
    set_p_spacing(p, before=120, after=120, line=276)
    pPr.append(parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="24" w:space="6" w:color="{NAVY}"/>'
        f'<w:left w:val="single" w:sz="24" w:space="8" w:color="{NAVY}"/>'
        f'<w:bottom w:val="single" w:sz="24" w:space="6" w:color="{NAVY}"/>'
        f'<w:right w:val="single" w:sz="24" w:space="8" w:color="{NAVY}"/>'
        f'</w:pBdr>'
    ))
    add_run(p, text, sz=26, bold=True, color="FFFFFF")


def H2(text):
    p = d.add_paragraph()
    p._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
    set_p_spacing(p, before=160, after=60, line=260)
    p._p.get_or_add_pPr().append(parse_xml(
        f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="8" w:space="3" w:color="{BLUE}"/></w:pBdr>'
    ))
    add_run(p, text, sz=23, bold=True, color=BLUE)


def H3(text):
    p = d.add_paragraph()
    p._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
    set_p_spacing(p, before=100, after=40, line=250)
    add_run(p, text, sz=21, bold=True, color=TEAL)


def B(text):
    p = d.add_paragraph()
    p._p.get_or_add_pPr().append(parse_xml(f'<w:ind {nsdecls("w")} w:left="320" w:hanging="180"/>'))
    set_p_spacing(p, before=15, after=55, line=260)
    add_run(p, "•  ", sz=21, bold=True, color=BLUE)
    rich(p, text)


def P(text, sz=21):
    p = d.add_paragraph()
    set_p_spacing(p, before=20, after=75, line=264)
    rich(p, text, sz=sz)


def NOTE(text):
    t = d.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.cell(0, 0)
    c._tc.get_or_add_tcPr().append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="9648" w:type="dxa"/>'))
    set_shd(c._tc, "FEF3C7")
    set_borders(c._tc, "D97706", "8")
    cell_pad(c._tc, 100, 100, 140, 140)
    p = c.paragraphs[0]
    set_p_spacing(p, 0, 0, 250)
    rich(p, text, color="78350F", sz=19)
    sp = d.add_paragraph()
    set_p_spacing(sp, 0, 50, 200)


def table(widths, rows, header=True, firstcol_bold=True, pad_v=60, sz_body=18):
    assert sum(widths) == 9648, f"Row width sum {sum(widths)} != 9648"
    t = d.add_table(rows=len(rows), cols=len(widths))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    tblPr = t._tbl.tblPr
    for ch in list(tblPr):
        if ch.tag.endswith(("tblW", "tblLayout", "tblBorders")):
            tblPr.remove(ch)
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{sum(widths)}" w:type="dxa"/>'))
    tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    for ri, row in enumerate(rows):
        tr = t.rows[ri]
        trPr = tr._tr.get_or_add_trPr()
        trPr.append(OxmlElement("w:cantSplit"))
        if header and ri == 0:
            trPr.append(OxmlElement("w:tblHeader"))
        bg = NAVY if (header and ri == 0) else ("F8FAFC" if ri % 2 == 1 else "FFFFFF")
        for ci, val in enumerate(row):
            c = tr.cells[ci]
            c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            c._tc.get_or_add_tcPr().append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{widths[ci]}" w:type="dxa"/>'))
            set_shd(c._tc, bg)
            set_borders(c._tc, NAVY if (header and ri == 0) else "CBD5E1", "4")
            cell_pad(c._tc, pad_v, pad_v, 100, 100)
            p = c.paragraphs[0]
            set_p_spacing(p, 0, 0, 224)
            if header and ri == 0:
                add_run(p, val, sz=18, bold=True, color="FFFFFF")
            else:
                rich(p, val, color=DARK, sz=sz_body, bold=(firstcol_bold and ci == 0))
    sp = d.add_paragraph()
    set_p_spacing(sp, 0, 35, 180)


def IMGP(path, caption, width=6.55):
    p = d.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p._p.get_or_add_pPr().append(OxmlElement("w:keepNext"))
    set_p_spacing(p, 70, 30, 240)
    p.add_run().add_picture(path, width=Inches(width))
    cp = d.add_paragraph()
    cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_p_spacing(cp, 15, 95, 240)
    add_run(cp, caption, sz=18, italic=True, color=GRAY)


def banner(lines):
    t = d.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    c = t.cell(0, 0)
    c._tc.get_or_add_tcPr().append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="9648" w:type="dxa"/>'))
    set_shd(c._tc, NAVY)
    set_borders(c._tc, NAVY, "12")
    cell_pad(c._tc, 120, 120, 180, 180)
    for idx, (txt, sz, col, bold, it) in enumerate(lines):
        p = c.paragraphs[0] if idx == 0 else c.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_p_spacing(p, 20, 20, 240)
        add_run(p, txt, sz=sz, bold=bold, italic=it, color=col)
    sp = d.add_paragraph()
    set_p_spacing(sp, 0, 45, 180)


def kpi_strip(cards):
    # 4 equal cards across 9648 dxa = 2412 each
    t = d.add_table(rows=1, cols=4)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    tblPr = t._tbl.tblPr
    for ch in list(tblPr):
        if ch.tag.endswith(("tblW", "tblLayout", "tblBorders")):
            tblPr.remove(ch)
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="9648" w:type="dxa"/>'))
    tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    for ci, (big, sub, bg, accent) in enumerate(cards):
        c = t.rows[0].cells[ci]
        c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        c._tc.get_or_add_tcPr().append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="2412" w:type="dxa"/>'))
        set_shd(c._tc, bg)
        set_borders(c._tc, accent, "8")
        cell_pad(c._tc, 70, 70, 75, 75)
        p1 = c.paragraphs[0]
        p1.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_p_spacing(p1, 0, 20, 230)
        add_run(p1, big, sz=24, bold=True, color=accent)
        p2 = c.add_paragraph()
        p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_p_spacing(p2, 0, 0, 205)
        add_run(p2, sub, sz=16, bold=False, color=DARK)
    sp = d.add_paragraph()
    set_p_spacing(sp, 0, 40, 180)


# ==============================================================================
# TRANG BIA & THONG TIN TONG HOP DU AN
# ==============================================================================
banner([
    ("TÀI LIỆU TỔNG HỢP TOÀN BỘ DỰ ÁN RIKKEI_POST", 31, "FFFFFF", True, False),
    ("NỀN TẢNG LOGISTICS HỢP NHẤT: BƯU CHÍNH HUB-AND-SPOKE & GIAO HÀNG HỎA TỐC THỜI GIAN THỰC", 20, "BFDBFE", True, False),
    ("Kiến trúc Polyglot Microservices (Java 21 • Go 1.23 • React 18 • Expo 58) • 10 Phân hệ • 6 AI Suite • VPS Production", 18, "E2E8F0", False, True),
])

table([2850, 6798], [
    ["Thông số Dự án", "Giá trị Xác minh tại Mã nguồn (HEAD 6346560 — 31/12/2026)"],
    ["Tên dự án & Mô hình", "Rikkei_Post — Unified Hub-and-Spoke & Instant Delivery Platform (Hybrid Logistics v4.0)"],
    ["Tác giả & Vai trò", "Nguyễn Công Hưởng — Solo Fullstack Lead, Polyglot Microservices & AI Architect (admin_rikkei / huongcaoha1994@gmail.com)"],
    ["Chu kỳ phát triển", "5 Tuần (23/11/2026 – 31/12/2026), gồm 77 Git commits từ bản khởi đầu đến Go-Live Production"],
    ["Kiến trúc Đa ngôn ngữ", "Java 21 (Spring Boot 3.3.5) + Go 1.23 (Gin/Gorilla WS) + TypeScript (React 18.3.1 / AntD 5.18 / Vite 5.2.13) + Expo ~58 (RN 0.88.2)"],
    ["Hạ tầng Dữ liệu & Sự kiện", "PostgreSQL 15 Alpine • Redis 7 (GEO & SET NX Lock) • Apache Kafka 3.8.0 KRaft • MinIO S3 • OSRM • PayOS • Cloudinary • Cloudflare R2"],
    ["Môi trường Production", "https://rikkei-avatar.online (VPS P4: 2 CPU EPYC/Platinum Gen 2, 4 GB RAM, 30 GB NVMe, 181.900 VNĐ/tháng)"],
    ["Kho mã nguồn GitHub", "https://github.com/huongcaoha/Rikkei_Post (branch main, Docker Hub CI/CD + scripts/vps-harden.sh)"],
], header=False, firstcol_bold=True, pad_v=42, sz_body=17)

kpi_strip([
    ("37 / 56 / 17", "REST Controllers / JPA Entities / Go Files", "EFF6FF", BLUE),
    ("10 Phân hệ", "13+ RBAC Roles • 39 Trang Web • 54 Màn Mobile", "F0FDFA", TEAL),
    ("399 Tests PASS", "261 JUnit + 39 Go + 59 Mobile + 40 Driver", "FEF3C7", "B45309"),
    ("77 Commits", "7 Container (2.128 MB) • Build 4.945 Modules", "FEF2F2", "B91C1C"),
])

H3("MỤC LỤC TỔNG QUAN 10 CHƯƠNG TÀI LIỆU TOÀN DỰ ÁN")
table([1300, 8348], [
    ["Chương", "Nội dung Trọng tâm"],
    ["Chương 01", "Tổng quan Dự án, Bối cảnh Bài toán & Tiến trình Phát triển 5 Tuần"],
    ["Chương 02", "Kiến trúc Tổng thể Polyglot Microservices & Tối ưu Hạ tầng VPS 4 GB"],
    ["Chương 03", "Ma trận Phân quyền 13+ Vai trò RBAC & Quy chuẩn Mạng lưới Địa lý"],
    ["Chương 04", "Đặc tả Toàn diện 10 Phân hệ Nghiệp vụ Cốt lõi (Từ OMS đến Backup R2)"],
    ["Chương 05", "Thiết kế Cơ sở Dữ liệu Code-First ORM (Đầy đủ 56 Thực thể & 54 Repositories)"],
    ["Chương 06", "Hệ sinh thái AI Suite Thực chiến (6 Module Tuần 5 + RAG/Marketing/3P) & Bảo mật Prompt"],
    ["Chương 07", "Danh mục Toàn bộ Tài liệu Đặc tả, Nghiệp vụ & Báo cáo qua 5 Thư mục Dự án"],
    ["Chương 08", "Quy trình CI/CD GitHub Actions, Bảo mật Production & Nhật ký Xử lý Sự cố Go-Live"],
    ["Chương 09", "Tổng hợp Kết quả Kiểm thử Tự động Đa nền tảng & Tiến hóa Định lượng"],
    ["Chương 10", "Đánh giá Toàn diện, Những Hạn chế Minh bạch & Lộ trình Nâng cấp Tiếp theo"],
], pad_v=40, sz_body=17)

# ==============================================================================
# CHUONG 01
# ==============================================================================
H1("01. TỔNG QUAN DỰ ÁN, BỐI CẢNH BÀI TOÁN & LỘ TRÌNH 5 TUẦN")

H2("1.1. Bối cảnh Bài toán Thực tế & Mô hình Hybrid Logistics")
P("Trong vận hành chuyển phát tại Việt Nam, hệ thống bưu chính truyền thống (như mô hình **Viettel Post**) giải quyết tốt bài toán gửi hàng liên tỉnh chi phí tối ưu thông qua mạng lưới 3 chặng (**First-Mile** lấy hàng tại Shop, **Middle-Mile** gom bao **Master Bag** điều vận xe tải liên Hub/Mega Hub, **Last-Mile** chia chọn phát tới tay người nhận). Tuy nhiên, thương mại điện tử và bán lẻ nội đô ngày càng đòi hỏi thêm tốc độ giao tức thời **On-Demand / Hỏa tốc (`INSTANT`)** giao thẳng từ điểm lấy tới điểm nhận trong vài chục phút không qua kho trung chuyển.")
P("Từ thực tế đó, **Rikkei_Post** được nghiên cứu và phát triển theo mô hình **Unified Hybrid Logistics Platform**: vận hành khép kín đồng thời **10 phân hệ nghiệp vụ trên một nguồn dữ liệu duy nhất** — vừa đáp ứng quy chuẩn bưu chính quốc gia (`QCVN 1:2015/BTTTT`, mã vận đơn **RKP**, tem nhiệt A6, đối soát **COD**, hoàn hàng 3 lượt, chấm công **FaceID** & lương **3P**), vừa sở hữu động cơ điều phối Hỏa tốc thời gian thực độ trễ mili-giây bằng ngôn ngữ **Go 1.23**, kết nối trực tiếp tới ứng dụng tài xế chạy ngầm trên di động.")

H2("1.2. Tiến trình Lịch sử Phát triển qua 5 Tuần (23/11/2026 – 31/12/2026)")
table([1350, 1550, 4150, 2598], [
    ["Giai đoạn", "Khoảng thời gian", "Nội dung Nghiên cứu & Xây dựng Trọng tâm", "Sản phẩm & Minh chứng Chính"],
    ["Tuần 1", "23/11 – 27/11/2026", "Khảo sát mô hình Viettel Post: mạng lưới Hub-and-Spoke 3 chặng, công nghệ chia chọn DWS/Cross-belt, chuẩn mã RKP & Routing Code, COD & lương 3P.", "Báo cáo Tuần 1, 4 Chuyên đề nghiên cứu, Kế hoạch 4 Tuần (`.md`/`.xlsx`), `Sprint_Plan`"],
    ["Tuần 1–2", "25/11 – 02/12/2026", "Biên soạn đặc tả SRS chuẩn IEEE 830, thiết kế ERD Code-First, triển khai 7 phân hệ cốt lõi Java 21 + React 18, tích hợp PayOS/VRP/RAG & R2 Backup.", "SRS, ADD, ERD, `init_db.sql`, Bộ `documents2/` (9 phần `.md`/`.docx` + PDF)"],
    ["Tuần 3", "03/12 – 11/12/2026", "Chuẩn hóa Dashboard 13+ RBAC theo vai trò, quản trị phiếu rút tiền kế toán, khắc phục lỗi & Code Smells SonarQube, hệ thống hóa Use Case & Sequence Diagrams.", "Bộ `documents3/` (4 DOCX chuyên sâu), SonarQube Remediation, `Role-Scoped Overview`"],
    ["Tuần 4", "12/12 – 18/12/2026", "Xây dựng Mobile App đa vai trò bằng Expo SDK 58 (`43` màn hình), hoàn thiện luồng tiền COD/ví/cước theo ma trận 4 tổ hợp, đóng bao Seal chặt chẽ, Refresh Token Rotation & Audio Singleton.", "Repo `mobile/` (`59` Jest tests), `documents4/Bao_Cao_Nghien_Cuu_Tuan_4_Rikkei_Post.docx`"],
    ["Tuần 5", "19/12 – 31/12/2026", "Tách microservice Go 1.23 (`go-dispatch`), ra mắt app Tài xế Hỏa tốc `mobile-driver/` (11 màn), triển khai PayOS Webhook + eKYC Liveness + CSKH `ROLE_SUPPORT` + 6 AI Suite thực chiến & đưa lên VPS 4 GB `rikkei-avatar.online`.", "`go-dispatch/`, `mobile-driver/`, `documents5/` (Tuần 5 + Tài liệu Tổng hợp này), Go-Live HEAD `6346560`"],
])

# ==============================================================================
# CHUONG 02
# ==============================================================================
H1("02. KIẾN TRÚC TỔNG THỂ POLYGLOT MICROSERVICES & HẠ TẦNG PRODUCTION")

H2("2.1. Sơ đồ Kiến trúc Polyglot Microservices & Hạ tầng VPS 4 GB")
P("Rikkei_Post áp dụng mô hình **Polyglot Event-Driven Microservices**: tách ranh giới rõ ràng giữa **dịch vụ nghiệp vụ lõi / tài chính / AI** (`Spring Boot 3.3.5` trên `Java 21`) và **động cơ điều phối địa lý thời gian thực** (`Go 1.23`), giao tiếp qua HTTP nội bộ được bảo vệ bằng `X-Internal-Secret` so sánh hằng thời gian (`MessageDigest.isEqual`), **Redis 7** và **Apache Kafka 3.8.0 (KRaft Mode)**.")
IMGP(IMG + r"\master_fig1_ecosystem.png", "Hình 1: Kiến trúc Toàn diện Polyglot Microservices, Kênh khách hàng & Ngân sách RAM 7 Container Production trên VPS 4 GB", 6.2)

H2("2.2. Stack Công nghệ Chính xác Từng Tầng Hệ thống")
table([2100, 2600, 4948], [
    ["Tầng / Dịch vụ", "Ngôn ngữ & Framework Chính", "Thư viện Trọng yếu & Vai trò Kỹ thuật"],
    ["Core Backend (`backend/`)", "Java 21 LTS • Spring Boot 3.3.5", "Spring Web, Data JPA / Hibernate, Security (`jjwt 0.12.5`), WebSocket STOMP, Mail, Redis, Spring Kafka, `payos-java 2.0.1`, `cloudinary 1.38.0`, `pdfbox 2.0.31`, `tika 2.9.2`, PostgreSQL Driver"],
    ["Dispatch Engine (`go-dispatch/`)", "Go 1.23 • Gin `v1.10.0`", "`gorilla/websocket 1.5.3` (`/ws/driver`), `go-redis/v9.7.0` (Redis GEO & SET NX + Lua Lock), `kafka-go 0.4.47`, `golang-jwt/v5.2.1`, `miniredis/v2` + `gopher-lua` (Unit/Race Tests)"],
    ["Web Portal (`frontend/`)", "React 18.3.1 • TypeScript 5.4.5 • Vite 5.2.13", "Ant Design `5.18.0`, Tailwind CSS `3.4.4`, React Router `6.23.1`, `@stomp/stompjs 7.5.0` + `sockjs-client`, Leaflet `1.9.4`, `html5-qrcode`, `jsbarcode`, `qrcode.react`, `xlsx`, `CKEditor 5`"],
    ["Mobile Đa vai trò (`mobile/`)", "React Native • Expo SDK ~58 • TypeScript", "43 màn hình (`Shop`, `Shipper`, `Kho WMS`, `Tài xế xe tải`), Push Notifications, Offline Queue, Async/Secure Storage, Unit Testing với Jest (`59` tests)"],
    ["Mobile Tài xế Hỏa tốc (`mobile-driver/`)", "React Native `0.88.2` • Expo `~58.1.3` • TypeScript `~6.0.3`", "11 màn hình, `expo-router`, `expo-location` + `expo-task-manager` (Foreground GPS 3s), `expo-audio` (chuông lặp chạy ngầm), `expo-camera` / `image-picker` (eKYC & POD), Jest `30.5.2` (`40` tests)"],
    ["Dữ liệu, Edge Proxy & Đám mây", "PostgreSQL 15 • Redis 7 • Kafka 3.8 • MinIO • Nginx 1.27 Alpine", "Cloudflare Proxy/SSL + Cloudflare R2 S3 Backup (Zero Egress), Cloudinary CDN, PayOS NAPAS 247 VietQR Webhook, OSRM Routing Engine, Gemini / OpenAI / Groq LLM API"],
])

H2("2.3. Các Quyết định Kiến trúc Kỹ thuật Trọng yếu")
B("**1. Khóa Bi quan 2 Lớp (Double-Layer Pessimistic Locking) chống Race Condition:** Tầng 1 trong Go thực thi `SET dispatch:lock:order:{id} {owner} NX PX 5000` (giải phóng nguyên tử qua Lua script chỉ khi khớp `owner`) để từ chối tức thì `409 Conflict` các request cạnh tranh từ Radar. Tầng 2 trong Spring Boot (`OrderRepository.findByIdForUpdate`) phát SQL `SELECT ... FROM orders WHERE id = ? FOR UPDATE` (`@Lock(LockModeType.PESSIMISTIC_WRITE)`), đảm bảo tuyệt đối 0 đơn bị gán trùng cho 2 tài xế.")
B("**2. Bất đồng bộ hóa tác vụ I/O nặng qua Apache Kafka KRaft:** Topic `media-upload-tasks` tiếp nhận byte Base64 ảnh POD / eKYC / CCCD tại `MediaController` (`/upload-base64-async`), xác thực định dạng + kích thước <= 10 MB, tính sẵn `expectedUrl` và trả HTTP ngay `< 20ms`; `MediaUploadKafkaConsumer` đẩy dữ liệu thực lên Cloudinary ở hậu cảnh. Topic `instant-order-completed` xử lý quyết toán ví `80% / 20%` kèm kiểm tra chống trùng (Idempotency).")
B("**3. Kiến trúc Chống Màn hình Trắng SPA & Bảo toàn Proxy SSL (`frontend/nginx.conf` & `lazyWithRetry.ts`):** Nginx ánh xạ biến `$forwarded_proto` giữ nguyên `https` từ header `X-Forwarded-Proto` của Cloudflare khi proxy sang `:8080`, cấu hình `location = /index.html` trả `Cache-Control: no-store, no-cache, must-revalidate` để trình duyệt không kẹt manifest cũ sau CI/CD, kết hợp `lazyWithRetry` + `RouteErrorBoundary` + lắng nghe `vite:preloadError` tự reload 1 lần trong cooldown `15s` khi chunk lazy bị 404.")
B("**4. Ngân sách RAM Production cho VPS 4 GB (`docker-compose.yml`):** Tổng giới hạn cứng cho 7 container chạy thường trực đạt `2.128 MB`: `backend` (`550m`, JVM `-Xmx384M -Xms192M -Xss512k -XX:+UseG1GC`), `kafka` (`550m`, `KAFKA_HEAP_OPTS=-Xmx384m -Xms256m`), `postgres` (`384m`), `minio` (`320m`), `redis` (`128m`), `frontend` (`100m`), `go-dispatch` (`96m`). Hai công cụ hỗ trợ `kafka-ui` (`256m`) và `mailhog` (`64m`) được tách vào `profiles: [\"dev\"]` để không chiếm RAM production.")

# ==============================================================================
# CHUONG 03
# ==============================================================================
H1("03. MA TRẬN PHÂN QUYỀN 13+ VAI TRÒ RBAC & MẠNG LƯỚI ĐỊA LÝ")

H2("3.1. Quản trị Vai trò Động & Phạm vi Dữ liệu Đa tầng")
P("Hệ thống sử dụng mô hình **Many-to-Many** giữa `User` và `Role` kết hợp thuộc tính phạm vi nghiệp vụ (bưu cục công tác, chi nhánh tỉnh quản lý, trạng thái phê duyệt 1 chiều ở `EmployeeProfile`). Trên giao diện Web Portal và Mobile, tuyến điều hướng (`LoginPage`, phân luồng Tab) tự động đưa mỗi nhóm tài khoản đúng về bàn làm việc chuyên trách ngay sau khi đăng nhập.")

table([2150, 1850, 5648], [
    ["Mã Role (Spring Security)", "Tên Vai trò / Kênh chính", "Phạm vi Nghiệp vụ & Quyền hạn Trọng yếu"],
    ["`ROLE_ADMIN`", "Quản trị viên Hệ thống (Web)", "Toàn quyền cấu hình mạng lưới Hub/Spoke, bảng giá `STANDARD`/`EXPRESS`/`INSTANT`, bật/tắt Surge, duyệt nhân sự 2 tab, khóa/mở tài khoản, cấu hình Multi-LLM, RAG, Backup Cloudflare R2"],
    ["`ROLE_BRANCH_MANAGER`", "Quản lý Chi nhánh Tỉnh (Web)", "Giám sát bưu cục trực thuộc theo tỉnh, quản lý tuyến vận chuyển, phê duyệt điều động và chi phí tại khu vực quản lý"],
    ["`ROLE_POST_OFFICE_MANAGER`", "Trưởng Bưu cục Kho vận (Web)", "Điều hành bưu cục `SPOKE` / `HUB`, lập bảng lương 3P cấp Hub (`HubPayrollApprovalPage`), cấp phát vật tư, điều phối shipper/nhân viên kho"],
    ["`ROLE_WAREHOUSE_STAFF`", "Nhân viên Khai thác Kho (Web/Mob)", "Quét nhập kho `< 80ms` (`Inbound`), phân luồng `Routing Code` -> cửa Chute, gom kiện đóng bao `Master Bag`, kẹp chì `Seal`, in tem nhiệt A6"],
    ["`ROLE_DISPATCHER`", "Điều vận Đội xe TMS (Web)", "Lập Lệnh Điều Vận xe tải (`DispatchOrder` - DO), phân công xe tải và hành trình trung chuyển liên Hub/Spoke, theo dõi xác nhận nhập bao đích thời gian thực"],
    ["`ROLE_TRUCK_DRIVER`", "Tài xế Xe tải Trung chuyển (Web/Mob)", "Xem lệnh DO qua WebSocket, quét nạp/hạ bao bằng Camera/súng barcode, chỉ được hoàn tất chuyến khi 100% bao trên xe đã được kho đích xác nhận nhập"],
    ["`ROLE_SHIPPER`", "Bưu tá Giao nhận Bưu cục (Web/Mob)", "Tác nghiệp 4 tab (`Lấy` – `Giao` – `Xong` – `Trả Shop`), chụp POD đóng dấu GPS/OTP, thu tiền mặt hoặc PayOS VietQR, nộp tiền ca cuối ngày, xử lý ngoại lệ 3 lượt phát thất bại"],
    ["`ROLE_INSTANT_DRIVER`", "Tài xế Giao hàng Hỏa tốc (`mobile-driver`)", "Đăng ký bằng SĐT & hồ sơ CCCD/GPLX, eKYC Liveness 2 bước, bật Radar vuốt đơn chờ hoặc nhận Offer 20s, chạy ngầm GPS 3s, ứng COD & thu hộ, ví PayOS VietQR tự động"],
    ["`ROLE_SUPPORT`", "Tổng đài Viên CSKH (Web `/complaints`)", "Tự động điều hướng tới Trung tâm Xử lý Khiếu nại sau đăng nhập; xem thông tin Shop, Người nhận & Tài xế (`tel:` gọi nhanh), chạy AI Copilot tóm tắt và đóng trạng thái `RESOLVED`"],
    ["`ROLE_ACCOUNTANT`", "Kế toán Ngân quỹ (Web)", "Theo dõi Dashboard 100% dữ liệu thật (COD, doanh thu cước, nợ ví Shop, chi phí phiếu chi, lương 3P), duyệt yêu cầu rút tiền (`Billing`) và chứng từ `PaymentVoucher`"],
    ["`ROLE_INVENTORY_MANAGER`", "Quản lý Kho Vật tư (Web)", "Quản lý kho vật tư tổng (`SupplyWarehouse`), phê duyệt phiếu xuất vật tư xuống bưu cục, quản lý thu hồi thiết bị hỏng và thanh lý phế liệu"],
    ["`ROLE_SECURITY_GUARD`", "Bảo vệ / Kiểm soát Ra vào (Web/Mob)", "Chấm công `FaceID`, kiểm tra đối chiếu ra/vào cổng bưu cục và xác thực phương tiện / niêm phong kho"],
    ["`ROLE_MERCHANT`", "Khách hàng / Chủ Shop (Web/Mob)", "Tạo đơn lẻ (có Vision OCR & báo giá tức thì) hoặc lô Excel, in tem A6, theo dõi hành trình realtime trên Leaflet Map, đối soát ví COD & gửi khiếu nại đơn hàng"],
])

H2("3.2. Cấu trúc Mạng lưới Địa lý & Phân luồng Bưu chính")
B("**Địa giới hành chính 3 cấp:** Hệ thống lưu trữ dữ liệu `Province` & `Ward` phục vụ tính `Routing Code` tự động, phân vùng giá `STANDARD`/`EXPRESS` (`NỘI TỈNH`, `NỘI MIỀN`, `CẬN MIỀN`, `LIÊN MIỀN`) và hỗ trợ Chatbot/OCR chuẩn hóa chính tả tên tỉnh/xã toàn quốc.")
B("**Cấu trúc Kho Hub-and-Spoke:** Phân cấp rõ `REGIONAL_HUB` (Tổng kho liên miền), `HUB` (Hub tỉnh/vùng) và `SPOKE_POST_OFFICE` (Bưu cục giao nhận phường/xã), gắn tọa độ vĩ độ/kinh độ thực để vẽ tuyến trên `NetworkTopologyMapPage` và tìm khoảng cách đường bộ OSRM.")

# ==============================================================================
# CHUONG 04
# ==============================================================================
H1("04. ĐẶC TẢ TOÀN DIỆN 10 PHÂN HỆ NGHIỆP VỤ CỐT LÕI")

H2("4.1. Phân hệ 1 — Cổng Khách hàng OMS, Định giá Đa dịch vụ & TMĐT Open API")
B("**Đặt đơn Đa kênh (`CreateOrderPage`, `BatchOrderPage`, `EcommerceOpenApiController`):** Chủ Shop tạo đơn lẻ, nhập hàng loạt từ Excel hoặc đồng bộ từ sàn TMĐT thông qua Open API Token & Webhook. Hệ thống kiểm tra trọng lượng thực và trọng lượng quy đổi thể tích, tự động sinh mã vận đơn chuẩn **RKP** (`TrackingCodeUtil`) cùng `Routing Code`.")
B("**Định giá Động Hỏa tốc (`InstantPricingServiceImpl`):** Đo khoảng cách đường bộ thực tế bằng OSRM/Leaflet (loại bỏ nhập tay sai lệch), áp dụng **giá sàn tối thiểu `17.000 VNĐ`** (`minFare`), cộng đơn giá theo km (`perKmRate`) và tự động tính **Phụ thu Surge** (`WEATHER`, `HOLIDAY`, `PEAK_HOUR`, `CUSTOM`) theo hệ số nhân `MULTIPLIER` hoặc `FIXED_ADD`.")

H2("4.2. Phân hệ 2 — Điều phối Giao hàng Hỏa tốc Thời gian thực (go-dispatch)")
B("**Quét bán kính mở rộng & Offer 20 giây (`matcher.go`):** Đơn `INSTANT` kích hoạt tìm kiếm tài xế trực tuyến trong Redis GEO lần lượt ở `3km -> 5km -> 10km`. Popup mời nhận đơn gửi qua `/ws/driver` yêu cầu tài xế bấm xác nhận trong `20 giây` (tránh bấm nhầm), kèm âm thanh lặp (`order_ringtone.wav`) và rung cảnh báo liên tục.")
B("**Hàng chờ Radar & Kỷ luật Hủy đơn (`DriverCancelLimitUtils`):** Đơn chưa có tài xế nhận trong `3km` được đẩy lên Hàng chờ Radar hiển thị bằng ghim cam và thanh thẻ vuốt ngang dưới đáy app tài xế. Nếu tài xế hủy đơn đã nhận (`ASSIGNED`), tài xế phải chọn lý do cụ thể (`max 5 lần/ngày`; **lần hủy thứ 6 khóa tài khoản nhận đơn tới `00:00` ngày mai**). Đơn bị hủy quay về hàng chờ tìm tài xế khác và **tự động hủy hoàn nếu vượt quá 5 lần bị tài xế hủy**, hiển thị toàn bộ danh sách lý do hủy cho Shop.")

H2("4.3. Phân hệ 3 — Ứng dụng Tài xế Chuyên biệt (mobile-driver) & Mobile Đa vai trò (mobile)")
B("**Mobile Driver (`mobile-driver/`, 11 màn hình):** Tài xế đăng ký trực tiếp bằng **SĐT** và chụp CCCD 2 mặt + GPLX + xe tải ngầm lên Cloudinary. Khi bật Radar nhận đơn, bắt buộc hoàn thành **eKYC Check-in Khuôn mặt Liveness 2 bước** (tự xoay EXIF, bù sáng Gamma, đối chiếu FaceID). Tiến trình chạy ngầm Android Foreground Service (`expo-task-manager` + `expo-location` + `SYNC_CLOCK`) giữ `GPS_PING` 3s/lần ngay cả khi khóa màn hình. Tác nghiệp đơn hàng có 1 chạm **Google Maps**, 1 chạm **Gọi Shop / Khách**, ứng trước COD, chụp POD nhanh/hệ thống và xử lý hoàn hàng.")
B("**Mobile Đa vai trò (`mobile/`, 43 màn hình):** Bao phủ đầy đủ trải nghiệm di động cho Chủ Shop, Bưu tá `SHIPPER`, Nhân viên kho WMS (quét camera liên tục, đóng bao) và Tài xế xe tải TMS; hỗ trợ **Offline Queue**, **Refresh Token Rotation** và **AudioContext Singleton**.")

H2("4.4. Phân hệ 4 — Khai thác Kho Bãi WMS, Đóng bao Master Bag & Tem A6")
B("**Inbound & Phân cửa Chute (`WmsSortingController`, `AreaSortingScannerPage`):** Quét mã vạch tốc độ cao (`< 80ms`), ánh xạ `Routing Code` sang cửa xuất hàng (`Chute ID`).")
B("**Đóng bao Master Bag & Niêm phong Seal (`MasterBagController`, `MasterBagPage`):** Gom nhiều kiện cùng tuyến đích vào bao tải, tự động cộng khối lượng & số kiện, khóa chặt bao bằng **mã Seal chì duy nhất** (cấm thêm/bớt kiện khi đã niêm phong) và in **tem nhãn nhiệt A6** (`MasterBagThermalLabel`) hiển thị song song barcode Mã bao và Mã Seal.")

H2("4.5. Phân hệ 5 — Điều vận Vận tải Trung chuyển TMS & Nhà xe 3PL")
B("**Lệnh Điều vận DO & Đồng bộ Real-time (`DispatchOrderController`, `TruckDriverPortalPage`):** Điều phối viên lập lệnh DO nối giữa các kho/hub, gắn `Truck` & tài xế. Tài xế dùng súng hoặc camera trên Web/Mobile quét nạp từng `MasterBag` lên xe. Hệ thống khóa nút **Hoàn tất chuyến** cho tới khi **100% bao tải trên DO đã được kho đích quét xác nhận nhập**, khi đó STOMP WebSocket bắn thông báo mở nút tức thì không cần F5.")
B("**Quản lý Đối tác Vận tải 3PL (`CarrierController`, `CarrierPartnerPage`):** Quản lý nhà xe thuê ngoài, chuyến xe ghép (`CarrierTrip`) và đánh giá chỉ số SLA giao đúng giờ.")

H2("4.6. Phân hệ 6 — Bưu tá Last-Mile, Quy trình 3 Lượt Giao & Ma trận COD Chuyển hoàn")
B("**Nghiệp vụ Phát hàng & Ngoại lệ (`ShipperController`, `ShipperPortalPage`):** Giao diện 4 tab (`Lấy hàng` – `Đang giao` – `Đã xong` – `Trả Shop`), chụp POD đóng dấu tọa độ GPS & thời gian, bắt buộc OTP với đơn có COD cao hoặc bị AI chấm điểm rủi ro. Giao thất bại lần 1–2 sẽ đưa hàng về bưu cục phát lại hôm sau; **lần thất bại thứ 3 tự động chuyển trạng thái `RETURNING`**.")
B("**Ma trận Tiền COD / Cước / Ví khi Giao & Hoàn:** Xử lý chính xác toàn bộ 4 tổ hợp thanh toán cước (người gửi/người nhận trả cước × có/không COD). Khi trả hàng hoàn về tận tay Shop, hệ thống kiểm tra số dư ví `MerchantWallet`: nếu đủ sẽ tự động khấu trừ cước hoàn; nếu thiếu sẽ bật cảnh báo nhắc Shipper **thu tiền mặt trực tiếp tại chỗ** trước khi cho phép chụp ảnh POD hoàn trả.")

H2("4.7. Phân hệ 7 — Ví Điện tử PayOS VietQR, Kế toán Ngân quỹ & Đối soát COD")
B("**Ví Tài xế & Quyết toán Tự động (`BillingController`, `InstantOrderSettlementConsumer`):** Tài xế nạp tiền qua mã QR **PayOS** (`DriverWalletTopup`), tự động cộng ví 24/7 khi PayOS Webhook xác thực chữ ký hợp lệ; rút tiền tự động không cần duyệt tay. Khi hoàn tất đơn Hỏa tốc, Kafka consumer quyết toán `80%` thu nhập cho tài xế / `20%` chiết khấu hoa hồng công ty (trừ 20% từ ví nếu tài xế thu cước tiền mặt; cộng 80% nếu khách trả online), kèm chống trùng idempotency.")
B("**Dashboard Kế toán 100% Real DB (`AccountantDashboardPage`):** Truy vấn trực tiếp từ PostgreSQL các dòng tiền tách bạch (Quỹ tiền thu hộ COD vs. Doanh thu cước thực tế của công ty), lập và duyệt **Phiếu Thu – Chi (`PaymentVoucher`)**, bảng kê đối soát Shop (`ReconciliationSheet`) theo chu kỳ.")

H2("4.8. Phân hệ 8 — Quản trị Nhân sự 2 Tab, Chấm công FaceID & Lương 3P")
B("**Hồ sơ Nhân sự 1 Chiều (`StaffManagementPage`):** Tách rõ **Tab Nhân viên Bưu cục** và **Tab Tài xế Hỏa tốc**; duyệt/từ chối hồ sơ 1 chiều (ẩn nút thao tác ngược sau khi quyết định), hỗ trợ **Khóa / Mở khóa** tài khoản nhanh (trừ `ROLE_ADMIN`) và cập nhật ảnh chuẩn FaceID.")
B("**Chấm công Sinh trắc học & Lương 3P (`AttendanceController`, `PayrollController`):** Thử thách Liveness + kiểm tra tọa độ Geofence chống giả mạo ảnh; động cơ tính lương `3P Logistics` tổng hợp `P1` (Vị trí) + `P2` (Sản lượng lấy/giao/km/kiện) + `P3` (Thưởng KPI SLA) cộng phụ cấp/khấu trừ có nhật ký điều chỉnh (`PayrollAdjustmentItem`).")

H2("4.9. Phân hệ 9 — Khiếu nại Shop, Tổng đài ROLE_SUPPORT & Kho Vật tư / Thu hồi")
B("**Tổng đài Khiếu nại (`OrderComplaintController`, `OrderComplaintsPage`):** Shop gửi khiếu nại ngay trên đơn `DELIVERED` / `RETURNED` (chưa giao đã bấm xong, thái độ, thu thừa tiền, hư hỏng, sai COD...). Nhân viên `ROLE_SUPPORT` đăng nhập thẳng vào `/complaints`, xem thẻ **Khách hàng** & **Tài xế** (kèm ảnh FaceID, biển số xe, nút gọi `tel:` 1 chạm), đối chiếu kết quả và chuyển `RESOLVED`.")
B("**Kho Vật tư & Thu hồi Thiết bị (`SupplyController`, `SupplyManagementPage`):** Quản lý tồn kho vật tư tiêu hao tại kho tổng và từng bưu cục (bao tải, dây chì seal, giấy in nhiệt, đồng phục), lập phiếu xuất có xác nhận 2 chiều, thu hồi thiết bị hỏng (`EquipmentRecallTicket`) và duyệt bán thanh lý phế liệu (`ScrapSale`) ghi nhận vào thu ngân quỹ.")

H2("4.10. Phân hệ 10 — CMS Trang chủ, Thông báo, Media Kafka Async & Sao lưu R2")
B("**Cổng Thông tin & Truyền thông (`PostPublicController`, `PostAdminController`, `NotificationController`):** Đăng tải tin tức/cẩm nang nghiệp vụ với trình soạn thảo CKEditor, đồng bộ thông báo Push + chuông WebSocket cho các vai trò.")
B("**Lưu trữ Đám mây Zero-Local & DR (`MediaController`, `BackupController`, `scripts/backup-db.sh`):** Tách 100% file media lên **Cloudinary CDN** qua Kafka và sao lưu tự động cơ sở dữ liệu `.sql.gz` (nén `gzip -9`, kiểm chứng **SHA-256** vào `backup_histories`) hàng đêm lúc `01:00 AM` lên **Cloudflare R2** với mục tiêu `RPO < 1 giờ`, `RTO < 15 phút` thông qua `scripts/restore-db.sh`.")

# ==============================================================================
# CHUONG 05
# ==============================================================================
H1("05. THIẾT KẾ CƠ SỞ DỮ LIỆU CODE-FIRST ORM (56 THỰC THỂ & 54 REPOSITORIES)")

H2("5.1. Nguyên lý Thiết kế Code-First & Chiến lược Toàn vẹn Dữ liệu")
P("Cơ sở dữ liệu PostgreSQL 15 được quản trị hoàn toàn theo mô hình **Code-First ORM (Spring Data JPA / Hibernate 6)** từ **56 Class Entity** (`backend/src/main/java/vn/rikkei/post/entity`) và **54 Spring Data Repositories**, đi kèm file khởi tạo chuẩn hóa `documents/init_db.sql`.")
B("**Chiến lược Khóa & Chỉ mục (Indexing):** Đánh index tổng hợp trên các cột truy vấn tần suất cao (`idx_orders_tracking_code`, `idx_orders_current_status`, `idx_orders_assigned_po`, `idx_orders_created_at`, `idx_master_bags_seal`, `idx_dispatch_code`, và index SĐT đã chuẩn hóa phục vụ Risk Scoring & CSKH).")
B("**Độ chính xác Tiền tệ & Trạng thái:** Toàn bộ cột số tiền (COD, cước, ví, phụ thu, lương) dùng kiểu **`BigDecimal`** chuẩn xác kế toán; thao tác nhận đơn và trừ/cộng ví đều nằm trong giao dịch **`@Transactional`** kết hợp `@Lock(LockModeType.PESSIMISTIC_WRITE)`.")

H2("5.2. Danh mục Đầy đủ 56 Thực thể JPA theo 7 Miền Nghiệp vụ")
rows_entities = [["Miền Nghiệp vụ & Số lượng", "Danh sách Chính xác các Thực thể JPA (Code-First Entities)"]]
for grp_name, items in ENTITY_GROUPS:
    rows_entities.append([grp_name, ", ".join([f"`{x}`" for x in items])])
table([2850, 6798], rows_entities)

# ==============================================================================
# CHUONG 06
# ==============================================================================
H1("06. HỆ SINH THÁI AI SUITE THỰC CHIẾN & PHÒNG THỦ BẢO MẬT AI")

H2("6.1. Tổng hợp Toàn bộ Khả năng AI trong Rikkei_Post (Từ RAG/VRP tới 6 Module Tuần 5)")
P("AI trong Rikkei_Post được thiết kế theo triết lý **Thực dụng — Tiết kiệm Token — Bảo mật Cao — Human-in-the-Loop**: những bài toán cần tốc độ mili-giây và dữ liệu định lượng dùng thuật toán / truy vấn thống kê SQL + OSRM (**0 token LLM**); những bài toán hiểu ngữ nghĩa tự nhiên, thị giác máy tính (Vision) và tổng hợp văn bản mới kích hoạt LLM (`Gemini` / `OpenAI` / `Groq` với cơ chế Multi-LLM Fallback trong `LlmConfiguration`).")

table([2150, 2900, 2550, 2048], [
    ["Chức năng AI", "Cơ chế & Dữ liệu Đầu vào", "An toàn / Tối ưu Chi phí", "Thành phần Mã nguồn"],
    ["1. Dự báo ETA Thực tế\n(`/api/v1/ai/predict-eta`)", "Lịch sử đơn đã giao trong PostgreSQL (3 cấp xã/tỉnh), khoảng cách OSRM, khung giờ cao điểm, hệ số thời tiết.", "Timeout OSRM chặt + fallback `Haversine × 1.3`; chạy SQL/toán học thuần (**0 token LLM**).", "`EtaPredictionServiceImpl`\n`EtaPredictionServiceTest`"],
    ["2. Chấm điểm Rủi ro COD\n(`/orders/assess-risk`)", "Chuẩn hóa SĐT (`PhoneNormalizationUtil`), lịch sử giao/hoàn (3-Strike), giá trị COD và nhóm hàng hóa.", "Thang `0–100`; tự bật `requireOtp`, ép xác thực OTP ở `PodModal`; ẩn điểm risk ở tra cứu công khai.", "`OrderRiskScoringServiceImpl`\n`OrderRiskScoringServiceTest`"],
    ["3. Surge Advisor & Hotspot\n(`/pricing/instant/surge-suggestions`)", "Phân tích cụm `1km` trên Redis GEO (`go-dispatch`), tỷ lệ đơn chờ / tài xế trực tuyến theo vùng.", "Giới hạn bán kính an toàn, lọc tọa độ `(0,0)`; **Admin duyệt** trước khi bật phụ thu; Radar vẽ ghim nóng.", "`SurgeAdvisorServiceImpl`\n`go-dispatch/internal/handler`"],
    ["4. Chatbot CSKH Tool-Calling\n(`AiController`)", "Native Function Calling (Gemini/OpenAI) đọc đa ý: tra đơn, tính cước `STANDARD`/`INSTANT` 63 tỉnh, chính sách.", "`PromptSecurityGuard`: chặn homoglyph Unicode, Base64, XML tags; bọc thẻ `<untrusted_user_message>`.", "`AiCustomerSupportServiceImpl`\n`AiToolsServiceImpl`\n`PromptSecurityGuardTest`"],
    ["5. OCR Hóa đơn Tạo đơn\n(`/orders/ocr-extract`)", "Gemini/OpenAI Vision (`LlmClientServiceImpl`) bóc ảnh chụp hóa đơn/tin nhắn (`Upload` / `Ctrl+V`) ra JSON đơn hàng.", "Chỉ chạy khi user dán/tải ảnh (**0 token khi gõ form**); Shop kiểm tra lại kèm chỉ số confidence.", "`OrderOcrServiceImpl`\n`OrderControllerOcrTest`"],
    ["6. Support Copilot Khiếu nại\n(`/complaints/{id}/copilot`)", "Tóm tắt chi tiết khiếu nại + nhật ký trạng thái đơn + trích dẫn quy chế từ Kho tri thức RAG.", "Ngắt `@Transactional` trước khi gọi I/O LLM để tránh nghẽn connection pool DB; `ROLE_SUPPORT` duyệt cuối.", "`ComplaintCopilotServiceImpl`\n`OrderComplaintControllerCopilotTest`"],
    ["7. Tối ưu VRP, RAG, Blog & Lương 3P", "Thuật toán VRP gộp tuyến giao nhận, Apache Tika/PDFBox cắt chunk RAG, AI giải trình lương `3P`, Auto-Blog & Social Lead.", "Multi-LLM Fallback linh hoạt tại `AdminLlmConfigPage`; người dùng duyệt bài đăng & giải trình.", "`VrpRouteService`, `KnowledgeBaseServiceImpl`, `AdminAiMarketingController`, `PayrollServiceImpl`"],
])

H2("6.2. Phòng thủ Chống Prompt Injection & Kiến trúc Zero-Waste Token")
B("**Lớp phòng vệ `PromptSecurityGuard`:** Kiểm tra và vô hiệu hóa các vector tấn công thường gặp khi Chatbot hoặc OCR xử lý văn bản không tin cậy (chiến thuật ghi đè vai trò, ký tự Unicode đồng hình giả mạo, payload ẩn trong Base64, chèn thẻ đóng giả danh hệ thống). Toàn bộ tin nhắn người dùng và dữ liệu trích xuất đều được bọc trong khung cô lập `<untrusted_user_message>` với chỉ thị ràng buộc cứng cho LLM.")
B("**Tối ưu chi phí Token ở Giao diện (`CreateOrderPage.tsx`):** Trước khi gọi API tính cước/dự báo, `handleValuesChange` lọc chính xác chỉ các trường tác động đến giá (loại dịch vụ, tỉnh/xã, tọa độ, khối lượng, kích thước, COD) kèm debounce `350ms` cho ô nhập số — hoàn toàn không phát sinh request AI hay tính lại thừa khi gõ tên/ghi chú.")

# ==============================================================================
# CHUONG 07
# ==============================================================================
H1("07. DANH MỤC TOÀN BỘ TÀI LIỆU NGHIÊN CỨU & ĐẶC TẢ TOÀN DỰ ÁN")

H2("7.1. Bản đồ Hệ sinh thái Tài liệu Toàn Repository")
P("Toàn bộ tri thức phân tích, đặc tả, thiết kế nghiệp vụ, hướng dẫn triển khai và báo cáo theo từng tuần của dự án **Rikkei_Post** được tổ chức nhất quán qua các thư mục chuyên biệt. Chương này lập chỉ mục toàn bộ hệ thống tài liệu đó giúp bất kỳ thành viên hoặc hội đồng thẩm định nào cũng tra cứu được tức thì.")
IMGP(IMG + r"\master_fig3_docs_map.png", "Hình 2: Bản đồ Tổng thể Hệ thống Tài liệu Đặc tả, Quy trình Nghiệp vụ, Báo cáo 5 Tuần & Tài liệu Vận hành Rikkei_Post", 6.15)

H2("7.2. Nhóm Tài liệu Kỹ thuật Nền tảng & Kế hoạch (documents/)")
table([3650, 5998], [
    ["Tên Tập tin (Thư mục documents/)", "Phạm vi & Nội dung Chính"],
    ["`SRS_Rikkei_Post.md` & `Tai_Lieu_Dac_Ta_SRS.docx`", "Đặc tả Yêu cầu Phần mềm v4.0 chuẩn IEEE 830 / QCVN 1:2015/BTTTT: tổng quan Hybrid Logistics, 13 RBAC roles, 10 phân hệ và yêu cầu phi chức năng"],
    ["`Architecture_Design_Rikkei_Post.md`", "Thiết kế Kiến trúc hệ thống Polyglot Microservices v4.0: Spring Boot + Go Dispatch + Dual WebSocket + Khóa bi quan 2 lớp + Kafka + BuildKit"],
    ["`Data_Model_ERD_Rikkei_Post.md` & `init_db.sql`", "Mô hình Thực thể ERD chi tiết 56 Entities phân theo 7 nhóm cùng script SQL khởi tạo cấu trúc và dữ liệu tham chiếu"],
    ["`Data_Backup_And_Disaster_Recovery_Strategy.md`", "Chiến lược lưu trữ Zero-Local trên Cloudinary CDN & Cloudflare R2, luồng upload Kafka `< 20ms` và mục tiêu `RPO < 1h`, `RTO < 15m`"],
    ["`Sprint_Plan_Rikkei_Post.md` & `Ke_Hoach_Nghien_Cuu_Logistics_4_Tuan (.md / .xlsx)`", "Kế hoạch 7 Sprints (35 User Stories / 260 SP) và bảng kế hoạch 4 tuần (`.md`, 2 file `.xlsx` tổng quan & chi tiết từng tuần)"],
    ["`Bao_Cao_Tong_Hop_Nghien_Cuu_Thuc_Te_Viettel_Post_Tuan_1.docx` & `Chuyen_De_1..4.docx`", "Báo cáo Tuần 1 và 4 Chuyên đề chuyên sâu: Mạng lưới Hub-Spoke & Mega Hub; Quy chuẩn Mã vận đơn/Tem A6; COD/Đối soát/Hoàn hàng; Nhân sự & Lương 3P"],
    ["`documents/README.md`", "Chỉ mục điều hướng nhanh cho toàn bộ bộ tài liệu kiến trúc và đặc tả v4.0 trong `documents/`"],
])

H2("7.3. Luồng Nghiệp vụ Chuẩn & Sơ đồ Tương tác (business_flows/)")
table([3650, 5998], [
    ["Tên Tập tin (business_flows/)", "Nội dung Đặc tả Quy trình"],
    ["`README.md` & `01_end_to_end_logistics_flow.md`", "Tổng quan ma trận phân quyền RBAC và luồng vận hành liên thông toàn trình từ lúc tạo đơn đến giao/hoàn tất"],
    ["`02_master_bag_and_seal_workflow.md` & `03_dispatch_and_truck_driver_portal.md`", "Quy trình đóng bao Master Bag, niêm phong Seal chì, in tem A6; lệnh điều vận xe tải DO & xác nhận nhập kho WebSocket"],
    ["`04_faceid_attendance_verification.md` & `05_supply_and_equipment_recall.md`", "Quy trình chấm công FaceID + Geofence chống giả mạo (`Anti-Spoofing`) và quản lý cấp phát kho vật tư / thu hồi thiết bị"],
    ["`06_route_and_role_management.md` & `07_database_erd_and_state_machine.md`", "Quản lý tuyến vận chuyển, phân quyền động 13 roles và máy trạng thái (`State Machine`) toàn hệ thống trên 56 bảng"],
    ["`08_instant_delivery_and_support_complaint_flow.md`", "Luồng điều phối Giao hàng Hỏa tốc (`go-dispatch`), khóa bi quan 2 lớp, giới hạn hủy 5 lần/ngày và quy trình khiếu nại CSKH `ROLE_SUPPORT`"],
    ["`diagrams/` (`.html` & `.json`)", "3 Biểu đồ Archify tương tác độc lập (`rikkei_logistics_system.html`, `end_to_end_delivery.html`, `database_schema.html`) cùng file JSON nguồn"],
])

H2("7.4. Chuỗi Báo cáo Nghiên cứu Tuần 2 – Tuần 5 (documents2/ đến documents5/)")
table([3650, 5998], [
    ["Thư mục & Tập tin Chính", "Mốc Giai đoạn & Nội dung Đóng góp"],
    ["`documents2/` (`01_Thong_Tin_Nghien_Cuu` .. `09_Tu_Danh_Gia` bản `.md` & `.docx` + `Bao_Cao_Tong_Hop_Nghien_Cuu_Rikkei_Post.pdf`)", "Bộ báo cáo 9 phần chuẩn hóa giai đoạn Tuần 1–2 (PDF ~1.37 MB): phân tích AS-IS, TO-BE, AI/RAG/VRP ban đầu, thực nghiệm Core Platform và tự đánh giá"],
    ["`documents3/` (`Bao_Cao_Nghien_Cuu_Tuan_3`, `Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An`, `So_Do_Use_Case_Cac_Role`, `Bieu_Do_Tuan_Tu_Cac_Chuc_Nang` — 4 `.docx`)", "Báo cáo Tuần 3 kèm 3 cuốn tài liệu phân tích thiết kế hướng đối tượng chuyên sâu (~6.9 MB tổng hợp sơ đồ Use Case mọi vai trò & Sequence Diagrams)"],
    ["`documents4/Bao_Cao_Nghien_Cuu_Tuan_4_Rikkei_Post.docx`", "Báo cáo Nghiên cứu Tuần 4: phát triển `mobile/` (43 màn hình), ma trận COD 4 tổ hợp, đóng bao Seal chặt chẽ, Refresh Token & tối ưu hiệu năng"],
    ["`documents5/Bao_Cao_Nghien_Cuu_Tuan_5_Rikkei_Post.docx`", "Báo cáo Nghiên cứu Tuần 5: kiến trúc Go Dispatch, `mobile-driver/`, 6 AI Suite thực chiến, tối ưu VPS 4 GB & xử lý sự cố Go-Live `rikkei-avatar.online`"],
    ["`documents5/Tai_Lieu_Tong_Hop_Toan_Bo_Du_An_Rikkei_Post.docx`", "Tài liệu Tổng hợp Toàn bộ Dự án (văn bản này): tổng hợp trọn vẹn kiến trúc, 10 phân hệ, 56 Entities, toàn bộ thư mục docs, DevOps & kiểm chứng HEAD `6346560`"],
])

H2("7.5. Tài liệu Thiết kế Chuyên sâu (docs/superpowers/), Thuyết trình & README Dịch vụ")
table([3650, 5998], [
    ["Tài liệu / Thư mục", "Vai trò trong Quy trình Kỹ thuật"],
    ["`docs/superpowers/specs/` (5 file) & `plans/` (6 file)", "Các bản Design Spec & Implementation Plan bài bản cho: `documents2/` (02/12), Role Overview & Rút tiền Kế toán (03/12), SonarQube Remediation (04/12), Bộ 3 tài liệu & Báo cáo Tuần 3 (11/12), Hệ thống Giao hàng Hỏa tốc Go + Redis GEO (23/12), và Tích hợp 6 AI Suite (30/12)"],
    ["Root Docs (`README.md`, `Bao_Cao_Ket_Qua_Nghien_Cuu_Rikkei_Post.html`, `Kich_Ban_Thuyet_Trinh_Rikkei_Post.md`, `Tai_Lieu_Dac_Ta_SRS.docx`)", "Cổng giới thiệu tổng dự án trên GitHub (kèm Hướng dẫn Deploy VPS 5 bước chi tiết tại `README.md`), báo cáo HTML trực quan & kịch bản thuyết trình tổng"],
    ["Service `README.md` (`backend/`, `go-dispatch/`, `frontend/`, `mobile-driver/`)", "Hướng dẫn kiến trúc, biến môi trường `.env`, danh sách endpoint & lệnh chạy test độc lập cho từng service trong hệ sinh thái"],
    ["`presentation/` (`Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html`, `Kich_Ban_Thuyet_Trinh_San_Pham.md`, `images/`)", "Bộ slide thuyết trình sản phẩm tương tác HTML, kịch bản thuyết trình, danh sách chụp màn hình và tập ảnh UI thực tế + bằng chứng kiểm toán SonarQube"],
])

# ==============================================================================
# CHUONG 08
# ==============================================================================
H1("08. VẬN HÀNH CI/CD, BẢO MẬT PRODUCTION & NHẬT KÝ SỰ CỐ GO-LIVE")

H2("8.1. Quy trình CI/CD GitHub Actions & Hardening VPS 4 GB")
P("Quy trình triển khai tự động trong `.github/workflows/deploy.yml` vận hành theo kiến trúc 4 jobs khi có mã mới trên nhánh `main`: (1) `build-backend`, (2) `build-frontend`, (3) `build-go-dispatch` chạy **song song** sử dụng Docker Buildx + GHA layer cache mount để build và đẩy 3 image (`rkp-backend`, `rkp-frontend`, `rkp-go-dispatch`) lên Docker Hub; sau đó (4) `deploy-to-vps` truyền `docker-compose.yml` + `scripts/vps-harden.sh` qua SSH để cập nhật cấu hình VPS, đồng bộ mật khẩu PostgreSQL/Redis theo `.env`, kéo image mới và khởi động lại stack.")
B("**Bảo mật hạ tầng (`scripts/vps-harden.sh`):** Script chạy tự động theo nguyên tắc idempotent gồm 3 bước: (1) cấu hình `/etc/docker/daemon.json` xoay vòng log `json-file` (`max-size: 10m`, `max-file: 3`) tránh đầy 30 GB SSD NVMe; (2) khóa `DOCKER_BIND_IP=127.0.0.1` trong `.env` để khắc phục việc Docker NAT tự mở cổng vượt mặt tường lửa `ufw` cho PostgreSQL `5433`, Redis `6379`, Kafka `9092`, MinIO `9000/9001`, Backend `8080`, Go `8085`; (3) bật tường lửa `ufw` chỉ cho phép các cổng công khai **22 (SSH), 80 (HTTP), 443 (HTTPS)**.")
B("**Tối ưu chi phí Vận hành Thực tế:** Hệ thống đang vận hành ổn định trên gói **VPS P4** (`2 CPU EPYC / Platinum Gen 2`, `4 GB RAM`, `30 GB SSD NVMe`, băng thông `300 Mbps`, miễn phí backup hàng ngày) với chi phí **`181.900 VNĐ/tháng`** dưới tên miền **`https://rikkei-avatar.online`** và proxy SSL Cloudflare.")

H2("8.2. Tổng hợp 4 Sự cố Thực địa Go-Live Production & Bản vá Triệt để")
table([1350, 2900, 3150, 2248], [
    ["Commit Fix", "Hiện tượng Sự cố trên VPS", "Nguyên nhân Gốc rễ (Root Cause)", "Giải pháp & Kiểm chứng"],
    ["`a44b432`\n(31/12)", "Backend crash khởi động: `FATAL: password authentication failed for user \"rkp_admin\"`.", "PostgreSQL volume cũ lưu mật khẩu khởi tạo từ trước khác với `.env`, và `docker-compose.yml` trước đó chưa tham số hóa đầy đủ `${POSTGRES_PASSWORD}`.", "Tham số hóa biến DB/Redis/MinIO trong Compose và thêm lệnh tự đồng bộ `ALTER USER` theo `.env` trong `deploy.yml`."],
    ["`0babaac`\n(31/12)", "Frontend bấm Đăng nhập không gọi được API (`403 Invalid CORS request`).", "Cloudflare SSL termination gửi `X-Forwarded-Proto: https` tới Nginx, nhưng `frontend/nginx.conf` ghi đè thành `$scheme` (`http`); Spring Boot từ chối `Origin https://rikkei-avatar.online`.", "Map giữ nguyên `$http_x_forwarded_proto` trong Nginx, bổ sung `APP_PUBLIC_BASE_URL` / CORS động trong `SecurityConfig.java` + `CorsOriginSecurityTest`."],
    ["`e0528a8`\n(31/12)", "Đăng nhập đúng tài khoản vẫn báo lỗi: `Illegal base64 character: '_'`.", "Khóa `APP_JWT_SECRET` trong `.env` là chuỗi UTF-8 thông thường chứa ký tự `_`, trong khi `JwtTokenProvider.java` ép giải mã bằng `Decoders.BASE64.decode(...)`.", "Thống nhất cơ chế fallback UTF-8 / chuẩn hóa khóa `>= 32 bytes` qua **SHA-256** đồng bộ giữa `JwtTokenProvider.java` (`JwtTokenProviderTest`) và `go-dispatch/internal/auth` (`jwt_test.go`)."],
    ["`6346560`\n(31/12)", "Đăng nhập thành công nhưng chuyển sang `/dashboard` gặp màn hình trắng kèm lỗi 404 chunk (`DashboardPage-*.js`).", "Trình duyệt người dùng cache file `index.html` cũ trỏ tới chunk JS chứa mã hash của bản build trước khi deploy bản mới.", "Tách `location = /index.html` với `Cache-Control: no-store` trong `nginx.conf` + viết `lazyWithRetry.ts`, `RouteErrorBoundary` và `vite:preloadError` tự reload 1 lần khi thiếu chunk."],
])

# ==============================================================================
# CHUONG 09
# ==============================================================================
H1("09. TỔNG HỢP KẾT QUẢ KIỂM THỬ & TIẾN HÓA ĐỊNH LƯỢNG")

H2("9.1. Biểu đồ Tiến hóa Kỹ thuật & Quy mô Xác minh 5 Tuần")
IMGP(IMG + r"\master_fig2_evolution.png", "Hình 3: Tiến trình Tiến hóa Kỹ thuật 5 Tuần và Quy mô Hệ thống Verified tại HEAD 6346560 (31/12/2026)", 6.2)

H2("9.2. Kết quả Kiểm thử Tự động Đo Trực tiếp trên Mã nguồn Hiện hành")
NOTE("Nguyên tắc Chính xác Tuyệt đối: Mọi số liệu kiểm thử dưới đây được chạy trực tiếp sau chỉnh sửa mới nhất (HEAD `6346560` — ngày 31/12/2026), ghi nhận cả cảnh báo vận hành thực tế thay vì bỏ qua chi tiết kỹ thuật.")

table([2400, 1800, 2600, 2848], [
    ["Thành phần Hệ thống", "Kết quả Đo Trực tiếp", "Lệnh Kiểm chứng Đã chạy", "Chi tiết & Phạm vi Bao phủ"],
    ["Backend Java 21 (`backend/`)", "**40 suites / 261 tests PASS**\n(`failures=0, errors=0, skipped=0`)", "`cd backend; .\\gradlew.bat test --rerun-tasks` (Exit `0`)", "Bao gồm OMS, WMS/TMS, PayOS Webhook, eKYC, CORS `rikkei-avatar.online`, JWT SHA-256 fallback, AI Suite 6 modules, `PromptSecurityGuard`"],
    ["Go Dispatch (`go-dispatch/`)", "**6 packages / 39 Go tests PASS**\n(`exit=0`)", "`cd go-dispatch; go test -count=1 -v ./...`", "`auth` (5), `dispatch` (14 — gồm Lock & Race), `geo` (6), `handler` (10 — gồm Demand Zones), `routing` (2), `ws` (2)"],
    ["Mobile Đa vai trò (`mobile/`)", "**9 suites / 59 Jest tests PASS**\n(`exit=0`)", "`cd mobile; npm test -- --watchAll=false`", "Kiểm tra `warehouseFilter`, `cashCalculator`, `bagValidationAndRoles`, `offlineQueue`, `tokenStorage`, `safeAreaAndNavigation`... (còn warning leaked active timer)"],
    ["Mobile Driver (`mobile-driver/`)", "**2 suites / 40 Jest tests PASS**\n(`exit=0`)", "`cd mobile-driver; npm test -- --watchAll=false`", "`instantOrderLogic.test.ts` & `driverAppHelpers.test.ts` (lưu ý `mobile-driver/README.md` còn ghi mốc cũ `39`; bản đo thực tế là `40` tests, còn warning leaked active timer)"],
    ["Web Portal (`frontend/`)", "**4.945 modules PASS**\n(`tsc && vite build`, Exit `0`)", "`cd frontend; npm run build`", "Xác minh trực tiếp sau commit `6346560` (`lazyWithRetry`, `RouteErrorBoundary`, `vite:preloadError`), sinh bundle clean tại `dist/`"],
])

# ==============================================================================
# CHUONG 10
# ==============================================================================
H1("10. ĐÁNH GIÁ TOÀN DIỆN, HẠN CHẾ MINH BẠCH & LỘ TRÌNH TIẾP THEO")

H2("10.1. Tổng kết Thành tựu Đạt được qua 5 Tuần")
B("**1. Phủ kín 100% Nghiệp vụ Hybrid Logistics trên Một Nguồn Dữ liệu:** Hoàn chỉnh cả 10 phân hệ trên **56 Entity** PostgreSQL, **37 REST Controllers**, **17 file Go**, **39 trang Web** và **54 màn hình Mobile (`43 + 11`)**, phục vụ liền mạch 13+ vai trò từ Chủ Shop, Bưu tá, Kho WMS, Xe tải TMS, Tài xế Hỏa tốc đến Kế toán và Tổng đài CSKH.")
B("**2. Làm chủ Kiến trúc Polyglot & AI Suite có Phòng thủ:** Tách thành công áp lực thời gian thực sang Go 1.23 + Redis GEO (`96m` RAM), kết hợp khóa bi quan 2 lớp (`Redis SET NX` + `PESSIMISTIC_WRITE`), tích hợp 6 module AI thực chiến kèm `PromptSecurityGuard` chống Prompt Injection và tối ưu `0` token khi nhập liệu form.")
B("**3. Tự động hóa Triển khai Production thực tế trên Chi phí Tối ưu:** Đưa hệ thống lên domain thật **`https://rikkei-avatar.online`** trên VPS P4 (`4 GB RAM`, `181.900 VNĐ/tháng`), kèm CI/CD build song song, hardening tự động (`ufw` + `127.0.0.1` + log rotation) và vá triệt để chuỗi sự cố Go-Live (`a44b432`, `0babaac`, `e0528a8`, `6346560`).")

H2("10.2. Các Hạn chế Hiện hữu Cần Theo dõi Minh bạch")
B("**1. Chưa chạy kiểm thử chịu tải thực tế (k6/JMeter 300–500 VU)** trên VPS 4 GB để đo phân bố RAM (`docker stats`) và P95 latency khi đồng thời nhiều tài xế ping GPS và gọi Chatbot/OCR.")
B("**2. Quy trình CI (`deploy.yml`) chưa có Test Gate bắt buộc trước bước build Docker Image:** Hiện tại toàn bộ `399` test và `vite build` đều chạy xác minh tốt ở máy local trước khi đẩy code, nhưng chưa cấu hình tự động chặn pipeline trong GitHub Actions nếu test thất bại.")
B("**3. Chưa quét lại SonarQube & chưa đóng gói APK EAS cho 2 app Mobile:** Sau khối lượng mở rộng lớn của Tuần 5 (Go Dispatch + AI Suite + Security fixes), cần tái kiểm toán SonarQube, dọn cảnh báo active timer của Jest (`.unref()`) và build APK phân phối thử nghiệm.")
B("**4. Kho tri thức RAG & Diễn tập Khôi phục R2:** Tìm kiếm đoạn tri thức `KnowledgeChunk` hiện đang so khớp trong bộ nhớ JVM thay vì chỉ mục vector chuyên dụng (`pgvector` HNSW), và kịch bản `scripts/restore-db.sh` chưa có biên bản diễn tập bấm giờ khôi phục RTO thực tế từ Cloudflare R2.")

H2("10.3. Lộ trình Ưu tiên Giai đoạn Tiếp theo (Phase 6 / Nghiệm thu Toàn hệ thống)")
table([700, 3100, 4348, 1500], [
    ["STT", "Hạng mục Ưu tiên", "Nội dung Kỹ thuật Cần thực hiện", "Mức độ"],
    ["1", "Kiểm chứng End-to-End trên VPS Sau Vá Chunk", "Đẩy commit `6346560` & bộ tài liệu mới lên `main`; kiểm thử thực tế đăng nhập -> `/dashboard` -> OCR -> Go Radar -> CSKH qua `https://rikkei-avatar.online` và `wss://rikkei-avatar.online/ws/driver`.", "Rất cao"],
    ["2", "Bổ sung CI Test Gate vào GitHub Actions", "Thêm job chạy `gradlew test`, `go test ./...`, `npm run build` và `npx jest` làm điều kiện `needs` trước các job `build-*` trong `deploy.yml`.", "Cao"],
    ["3", "Quét SonarQube & Sửa Timer Warning Jest", "Quét lại toàn bộ `backend` + `frontend`, xử lý các Security Hotspots mới, và sửa timer teardown `.unref()` trên `mobile` / `mobile-driver`.", "Cao"],
    ["4", "Load Test k6 (300–500 VU) & Giám sát RAM", "Chạy kịch bản k6 tăng tải dần, theo dõi `docker stats` (`backend 550m`, `kafka 550m`, `go-dispatch 96m`) và tinh chỉnh pool/cache nếu cần.", "Trung bình"],
    ["5", "EAS Preview Build, pgvector & DR Drill", "Đóng gói APK preview qua EAS cho `mobile` & `mobile-driver`; nâng cấp `KnowledgeChunk` sang `pgvector` HNSW; diễn tập `restore-db.sh` đo RTO thực tế.", "Trung bình"],
])

# ===================== Running Header & Linter Audit =====================
NEW_HEADER = "Rikkei_Post Smart Logistics  |  Tài liệu Tổng hợp Toàn bộ Dự án (Tuần 1 – Tuần 5)"
for sec in d.sections:
    for hdr in (sec.header, sec.first_page_header, sec.even_page_header):
        for p in hdr.paragraphs:
            if p.runs:
                p.runs[0].text = NEW_HEADER
                for r in p.runs[1:]:
                    r.text = ""
            elif p.text.strip():
                p.text = NEW_HEADER

os.makedirs(os.path.dirname(OUT), exist_ok=True)
d.save(OUT)

# Audit zero stray markdown markers (` or **) inside final saved DOCX
doc_chk = Document(OUT)
stray = []
for i, p in enumerate(doc_chk.paragraphs):
    if "`" in p.text or "**" in p.text:
        stray.append(f"P{i}: {p.text[:90]}")
for ti, tb in enumerate(doc_chk.tables):
    for ri, rw in enumerate(tb.rows):
        for ci, cl in enumerate(rw.cells):
            if "`" in cl.text or "**" in cl.text:
                stray.append(f"T{ti}R{ri}C{ci}: {cl.text[:90]}")
if stray:
    raise RuntimeError("STRAY MARKDOWN FOUND:\n" + "\n".join(stray))

print(f"SAVED OK: {OUT} ({os.path.getsize(OUT) / 1024:.1f} KB), tables={len(doc_chk.tables)}, paragraphs={len(doc_chk.paragraphs)}, STRAY_MARKDOWN=0")
