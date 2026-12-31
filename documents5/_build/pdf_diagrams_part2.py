# -*- coding: utf-8 -*-
"""
Part 2 of academic pastel diagrams matching the PDF research report visual grammar.
Covers Figures 4.1 .. 7.1 cleanly with generous spacing and zero text clipping.
"""
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = os.path.dirname(os.path.abspath(__file__))

P_BLUE_BG, P_BLUE_EC, P_BLUE_TXT = "#EFF6FF", "#60A5FA", "#1E3A8A"
P_TEAL_BG, P_TEAL_EC, P_TEAL_TXT = "#F0FDFA", "#2DD4BF", "#115E59"
P_PURP_BG, P_PURP_EC, P_PURP_TXT = "#F5F3FF", "#A78BFA", "#4C1D95"
P_AMBR_BG, P_AMBR_EC, P_AMBR_TXT = "#FFFBEB", "#FBBF24", "#92400E"
P_ROSE_BG, P_ROSE_EC, P_ROSE_TXT = "#FEF2F2", "#F87171", "#991B1B"
P_GRAY_BG, P_GRAY_EC, P_GRAY_TXT = "#F8FAFC", "#94A3B8", "#334155"
HDR_BLUE, HDR_TEAL = "#1F3864", "#0F766E"


def setup_canvas(w, h):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    fig.patch.set_facecolor("white")
    return fig, ax


def pbox(ax, x, y, w, h, title, body="", fc=P_BLUE_BG, ec=P_BLUE_EC, tc="#0F172A",
         title_col=None, title_fs=8.2, body_fs=7.1, lw=1.2, ls="-", radius=0.12):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle=f"round,pad=0.02,rounding_size={radius}",
        fc=fc, ec=ec, lw=lw, ls=ls, zorder=2
    )
    ax.add_patch(patch)
    tcol = title_col or tc
    if body:
        ax.text(x + w / 2, y + h - 0.13, title, ha="center", va="top",
                color=tcol, fontsize=title_fs, fontweight="bold", zorder=3)
        ax.text(x + w / 2, y + (h - 0.27) / 2, body, ha="center", va="center",
                color=tc, fontsize=body_fs, linespacing=1.26, zorder=3)
    else:
        ax.text(x + w / 2, y + h / 2, title, ha="center", va="center",
                color=tcol, fontsize=title_fs, fontweight="bold", linespacing=1.26, zorder=3)


def arrow(ax, x1, y1, x2, y2, color="#334155", lw=1.4, ls="-", two_way=False, label=None, lx=None, ly=None):
    st = "<|-|>" if two_way else "-|>"
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle=st, mutation_scale=10,
                                 color=color, lw=lw, linestyle=ls, zorder=2.5))
    if label:
        tx = lx if lx is not None else (x1 + x2) / 2
        ty = ly if ly is not None else (y1 + y2) / 2 + 0.11
        ax.text(tx, ty, label, ha="center", va="center", fontsize=6.7, color=color,
                bbox=dict(boxstyle="round,pad=0.10", fc="white", ec="none", alpha=0.90), zorder=4)


def bg_panel(ax, x, y, w, h, fc="#FAFAFA", ec=P_GRAY_EC, ls="-", lw=1.1, radius=0.08):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0.02,rounding_size={radius}",
                                fc=fc, ec=ec, lw=lw, ls=ls, zorder=1))


# ==============================================================================
# HINH 4.1: TRUY VET TU BAT CAP (B) -> MUC TIEU (M) -> GIAI PHAP (G)
# ==============================================================================
fig, ax = setup_canvas(11.6, 7.0)
ax.text(1.9, 6.72, "BẤT CẬP (AS-IS)", ha="center", fontsize=9.0, fontweight="bold", color=P_ROSE_TXT)
ax.text(5.8, 6.72, "MỤC TIÊU (TO-BE)", ha="center", fontsize=9.0, fontweight="bold", color=P_BLUE_TXT)
ax.text(9.7, 6.72, "GIẢI PHÁP KIẾN TRÚC", ha="center", fontsize=9.0, fontweight="bold", color=P_TEAL_TXT)

rows_41 = [
    ("B1/B2: Tạo đơn thủ công, cước cứng", "M1: Nhập đơn nhanh + Cước động chuẩn", "G1: Vision OCR + Debounce 350ms + Surge"),
    ("B3/B4: Chưa có Hỏa tốc & dễ nhận trùng", "M2: Khớp tài xế tức thời, 0 trùng đơn", "G2: Go Dispatch GEO + Khóa 2 lớp NX+DB"),
    ("B5/B6: Gom bao & hoàn 3 lượt thiếu chặt", "M3: Khép kín WMS/TMS & hoàn 3 lượt", "G3: MasterBag Seal + DO WS + 4-Case COD"),
    ("B7/B8: Tiền mặt rời rạc, eKYC thủ công", "M4: Tự động nạp/rút QR & chống chạy hộ", "G4: PayOS Webhook 80/20 + FaceID Liveness"),
    ("B9/B10: Bot từ khóa, CSKH đọc log lâu", "M5: Tư vấn đa ý & xử lý khiếu nại nhanh", "G5: Tool-Calling Guard + Copilot Support"),
    ("B11/B12: Quá tải VPS 4 GB & lỗi Go-Live", "M6: Go-Live an toàn trên 4 GB NVMe", "G6: Giới hạn 2.128MB + harden + Chunk Fix"),
]
for i, (b, m, g) in enumerate(rows_41):
    y = 5.55 - i * 0.96
    pbox(ax, 0.20, y, 3.45, 0.72, b, fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.1)
    pbox(ax, 4.08, y, 3.45, 0.72, m, fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=7.1)
    pbox(ax, 7.95, y, 3.45, 0.72, g, fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=7.1)
    arrow(ax, 3.65, y + 0.36, 4.08, y + 0.36, color=P_BLUE_TXT)
    arrow(ax, 7.53, y + 0.36, 7.95, y + 0.36, color=P_TEAL_TXT)

fig.savefig(os.path.join(OUT, "pdf_fig4_1_traceability.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 4.2: MO HINH GIAI PHAP TONG THE 3 TANG TREN 1 NGUON DU LIEU
# ==============================================================================
fig, ax = setup_canvas(11.4, 6.2)
# Tier 1
bg_panel(ax, 0.25, 4.65, 10.90, 1.30, fc=P_BLUE_BG, ec=P_BLUE_EC, ls="--")
ax.text(0.45, 5.75, "TẦNG 1: KÊNH SỬ DỤNG ĐA NỀN TẢNG (OMNICHANNEL CLIENTS)", fontsize=8.1, fontweight="bold", color=P_BLUE_TXT)
pbox(ax, 0.45, 4.82, 2.45, 0.75, "Web Portal (39 Trang)", "Shop, Kho, TMS, Kế toán,\nCSKH, Admin (React 18)", fc="white", ec=P_BLUE_EC, title_fs=7.7, body_fs=6.8)
pbox(ax, 3.12, 4.82, 2.45, 0.75, "Mobile Đa vai trò (43)", "Shop, Bưu tá, Kho WMS,\nTài xế xe tải (Expo 58)", fc="white", ec=P_BLUE_EC, title_fs=7.7, body_fs=6.8)
pbox(ax, 5.79, 4.82, 2.50, 0.75, "Mobile Driver (11)", "eKYC, Radar, GPS 3s,\nVí PayOS (Expo 58)", fc="white", ec=P_TEAL_EC, title_fs=7.7, body_fs=6.8)
pbox(ax, 8.50, 4.82, 2.45, 0.75, "Cổng Tra cứu & Open API", "Public Track Leaflet,\nWebhook Sàn TMĐT", fc="white", ec=P_BLUE_EC, title_fs=7.7, body_fs=6.8)

# Tier 2
bg_panel(ax, 0.25, 2.05, 10.90, 2.35, fc=P_TEAL_BG, ec=P_TEAL_EC, ls="--")
ax.text(0.45, 4.20, "TẦNG 2: 10 PHÂN HỆ NGHIỆP VỤ HỢP NHẤT (SPRING BOOT 3.3.5 + GO DISPATCH 1.23)", fontsize=8.1, fontweight="bold", color=P_TEAL_TXT)
mods_r1 = [
    ("1. Shop OMS", "Đơn lẻ/Lô + OCR ảnh"),
    ("2. Định giá Động", "6 nấc + Hỏa tốc 17k"),
    ("3. Go Dispatch HT", "GEO 3-5-10km + 20s"),
    ("4. Kho WMS", "Inbound + MasterBag Seal"),
    ("5. Vận tải TMS", "Lệnh DO + Xe 3PL"),
]
mods_r2 = [
    ("6. Bưu tá 3 Lượt", "POD GPS + Hoàn 4-Case"),
    ("7. Ví PayOS & KT", "QR 80/20 + Real DB"),
    ("8. Nhân sự & 3P", "FaceID Liveness + KPI"),
    ("9. CSKH & Vật tư", "ROLE_SUPPORT + Thu hồi"),
    ("10. AI Suite & DR", "6 Module AI + R2 Backup"),
]
for i, (t, b) in enumerate(mods_r1):
    pbox(ax, 0.42 + i * 2.13, 3.22, 1.98, 0.80, t, b, fc="white", ec=P_TEAL_EC, title_fs=7.5, body_fs=6.7)
for i, (t, b) in enumerate(mods_r2):
    pbox(ax, 0.42 + i * 2.13, 2.22, 1.98, 0.80, t, b, fc="white", ec=P_BLUE_EC, title_fs=7.5, body_fs=6.7)

# Tier 3
bg_panel(ax, 0.25, 0.35, 10.90, 1.42, fc=P_GRAY_BG, ec=P_GRAY_EC, ls="-")
ax.text(0.45, 1.57, "TẦNG 3: NỀN TẢNG DỮ LIỆU DÙNG CHUNG & BẢO VỆ HỆ THỐNG", fontsize=8.1, fontweight="bold", color=P_GRAY_TXT)
infra_t3 = [
    ("PostgreSQL 15\n56 Bảng Code-First", P_BLUE_BG, P_BLUE_EC),
    ("Redis 7\nGEO + Lock NX + Cache", P_ROSE_BG, P_ROSE_EC),
    ("Kafka 3.8 KRaft\nMedia + Settlement", P_AMBR_BG, P_AMBR_EC),
    ("Cloud & AI\nGemini · OSRM · R2", P_TEAL_BG, P_TEAL_EC),
]
for i, (txt, bg, ec) in enumerate(infra_t3):
    pbox(ax, 0.45 + i * 2.66, 0.50, 2.46, 0.90, txt, fc=bg, ec=ec, title_fs=7.7)

arrow(ax, 5.7, 4.65, 5.7, 4.40, two_way=True, color=P_BLUE_TXT)
arrow(ax, 5.7, 2.05, 5.7, 1.77, two_way=True, color=P_TEAL_TXT)
fig.savefig(os.path.join(OUT, "pdf_fig4_2_architecture_solution.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 4.3 (LANDSCAPE): QUY TRINH DE XUAT THEO 7 GIAI DOAN KHEP KIN
# ==============================================================================
fig, ax = setup_canvas(13.6, 5.4)
stages = [
    ("GĐ0", "Thiết lập Hệ thống", "Cấu hình Hub/Spoke,\nbảng giá Surge,\n13+ Roles & LLM", P_GRAY_BG, P_GRAY_EC),
    ("GĐ1", "Tạo đơn & Báo giá", "Web / Excel / OCR\nRisk COD 0-100 OTP\nĐịnh giá Standard/HT", P_BLUE_BG, P_BLUE_EC),
    ("GĐ2", "Lấy / Điều phối HT", "Go GEO 3-5-10km,\nOffer 20s, Lock 2 lớp\nhoặc Shipper lấy hàng", P_TEAL_BG, P_TEAL_EC),
    ("GĐ3", "Kho WMS & Xe DO", "Inbound <80ms, đóng\nMasterBag Seal A6,\nDO WebSocket liên Hub", P_BLUE_BG, P_BLUE_EC),
    ("GĐ4", "Giao hàng & Hoàn", "POD GPS + OTP/QR\nThất bại 3 lượt hoàn\nHủy HT quá 5 lần", P_TEAL_BG, P_TEAL_EC),
    ("GĐ5", "PayOS COD & 3P", "Ví PayOS QR 80/20\nĐối soát 4-Case Shop\nKế toán & Lương 3P", P_PURP_BG, P_PURP_EC),
    ("GĐ6", "CSKH & Lưu trữ", "Khiếu nại Support AI\nKho vật tư / Thu hồi\nBackup R2 hàng đêm", P_AMBR_BG, P_AMBR_EC),
]
for i, (code, ttl, bdy, bg, ec) in enumerate(stages):
    x = 0.22 + i * 1.90
    pbox(ax, x, 1.85, 1.72, 2.95, f"{code}\n{ttl}", bdy, fc=bg, ec=ec, title_fs=7.3, body_fs=6.8)
    if i < 6:
        arrow(ax, x + 1.72, 3.32, x + 1.90, 3.32, color=HDR_BLUE)

pbox(ax, 0.22, 0.45, 13.16, 1.00, "NGUỒN CHÂN LÝ DUY NHẤT & GIÁM SÁT XUYÊN SUỐT (STOMP + /ws/driver + Kafka KRaft + OrderTrackingLog)",
     "Mọi thao tác ở cả 7 giai đoạn cập nhật đồng bộ bảng orders & order_tracking_logs; bất kỳ sai lệch nào đều truy ngược tới người thực hiện, GPS, thời gian và chứng từ.",
     fc="#F8FAFC", ec=HDR_BLUE, title_col=HDR_BLUE, title_fs=8.1, body_fs=7.3)
fig.savefig(os.path.join(OUT, "pdf_fig4_3_stages.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 4.4: DUONG ONG KIEM SOAT 6 BUOC & KHOA BI QUAN 2 LOP
# ==============================================================================
fig, ax = setup_canvas(11.2, 6.2)
steps_44 = [
    ("1. Xác thực & Phân quyền", "JWT UTF-8/SHA-256 + @PreAuthorize 13+ Roles", P_BLUE_BG, P_BLUE_EC),
    ("2. Kiểm phạm vi & Kỷ luật", "Phạm vi Bưu cục/Tỉnh; Tài xế eKYC OK & Hủy <= 5/ngày", P_BLUE_BG, P_BLUE_EC),
    ("3. Kiểm quy tắc Nghiệp vụ", "Đủ 3 lượt mới hoàn; 100% bao DO đã nhập đích; Ví Shop", P_TEAL_BG, P_TEAL_EC),
    ("4. Khóa Bi quan 2 Lớp", "Tầng 1: Redis SET NX PX 5000 · Tầng 2: DB FOR UPDATE", P_AMBR_BG, P_AMBR_EC),
    ("5. Ghi nhận Nguyên tử", "Cập nhật DB trong @Transactional + OrderTrackingLog", P_PURP_BG, P_PURP_EC),
    ("6. Bất đồng bộ & Realtime", "Kafka instant-order-completed / media-upload + WS/Push", P_TEAL_BG, P_TEAL_EC),
]
for i, (t, b, bg, ec) in enumerate(steps_44):
    y = 5.18 - i * 0.92
    pbox(ax, 0.45, y, 6.60, 0.72, t, b, fc=bg, ec=ec, title_fs=8.0, body_fs=7.0)
    if i < 5:
        arrow(ax, 3.75, y, 3.75, y - 0.20, color=HDR_BLUE)

pbox(ax, 7.55, 4.26, 3.35, 1.64, "NHÁNH TỪ CHỐI NGAY (FAIL-FAST)", "Sai CORS / Token -> 401/403\nQuá 5 lần huỷ -> DRIVER_LOCKED\nThiếu quyền / sai bước -> 400 Bad Request", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.7, body_fs=6.9)
pbox(ax, 7.55, 2.25, 3.35, 1.70, "VÍ DỤ ĐỒNG THỜI (RACE SAFETY)", "Hai tài xế cùng bấm nhận đơn RKP\ntrên Radar vào cùng 1 mili-giây:\n-> Tài xế A giành khóa Redis -> ASSIGNED\n-> Tài xế B bị chặn tức thì 409 Conflict", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.7, body_fs=6.9)
pbox(ax, 7.55, 0.58, 3.35, 1.38, "CHỐNG TRÙNG QUYẾT TOÁN", "Kafka Settlement kiểm tra bản ghi\nWalletTransaction cũ trước khi trừ/cộng\n80% / 20% vào Ví", fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=7.7, body_fs=6.9)

arrow(ax, 7.05, 5.54, 7.55, 5.20, color=P_ROSE_TXT, ls="--")
arrow(ax, 7.05, 2.78, 7.55, 3.10, color=P_AMBR_TXT, ls="--")
arrow(ax, 7.05, 0.94, 7.55, 1.25, color=P_GRAY_TXT, ls="--")
fig.savefig(os.path.join(OUT, "pdf_fig4_4_guard_pipeline.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 4.5 (SWIMLANE): DIEU PHOI HOA TOC GO DISPATCH + KHOA 2 LOP + HUY 5 LAN
# ==============================================================================
fig, ax = setup_canvas(11.4, 6.6)
lanes_45 = [(0.25, "Shop / Web", P_BLUE_BG, P_BLUE_EC),
            (3.00, "Spring Boot (:8080)", P_PURP_BG, P_PURP_EC),
            (5.75, "Go Dispatch (:8085)", P_TEAL_BG, P_TEAL_EC),
            (8.50, "Mobile Driver App", P_AMBR_BG, P_AMBR_EC)]
for lx, lt, bg, ec in lanes_45:
    bg_panel(ax, lx, 0.30, 2.60, 6.05, fc="#FAFAFA", ec=ec, ls="-", radius=0.08)
    pbox(ax, lx, 5.82, 2.60, 0.53, lt, fc=bg, ec=ec, title_fs=8.0)

pbox(ax, 0.40, 4.90, 2.30, 0.65, "Tạo đơn INSTANT", "OSRM km · Sàn 17k", fc="white", ec=P_BLUE_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 3.15, 4.90, 2.30, 0.65, "Lưu DB & Đẩy Go", "SEARCHING -> Gọi nội bộ", fc="white", ec=P_PURP_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 5.90, 4.90, 2.30, 0.65, "Quét GEO 3->5->10km", "Gửi ORDER_OFFER 20s", fc="white", ec=P_TEAL_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 8.65, 4.90, 2.30, 0.65, "eKYC + Đổ chuông", "Offer 20s / Thanh Radar", fc="white", ec=P_AMBR_EC, title_fs=7.5, body_fs=6.7)

pbox(ax, 8.65, 3.75, 2.30, 0.72, "Tài xế bấm Nhận đơn", "Xác nhận 2 chạm", fc="white", ec=P_AMBR_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 5.90, 3.75, 2.30, 0.72, "Khóa Redis SET NX", "Chặn trùng (409 Conflict)", fc="white", ec=P_TEAL_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 3.15, 3.75, 2.30, 0.72, "Khoá PG FOR UPDATE", "Gán ASSIGNED nguyên tử", fc="white", ec=P_PURP_EC, title_fs=7.5, body_fs=6.7)

pbox(ax, 8.65, 2.45, 2.30, 0.80, "Nhánh Huỷ vừa nhận", "Chọn lý do (đếm X/5)\nLần 6 -> Khoá tới 00:00", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.4, body_fs=6.6)
pbox(ax, 5.90, 2.45, 2.30, 0.80, "Đưa lại Radar", "Quá 5 lần bị huỷ\n-> Tự động CANCELLED", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.4, body_fs=6.6)

pbox(ax, 8.65, 1.15, 2.30, 0.85, "Lấy · Giao & POD", "GPS 3s · Ứng COD · Ảnh\nKafka Upload (<20ms)", fc="#DCFCE7", ec="#22C55E", title_col="#166534", title_fs=7.5, body_fs=6.7)
pbox(ax, 3.15, 1.15, 2.30, 0.85, "Quyết toán Kafka", "DELIVERED: 80% / 20%\nCập nhật Ví Tài xế", fc="#DCFCE7", ec="#22C55E", title_col="#166534", title_fs=7.5, body_fs=6.7)
pbox(ax, 0.40, 1.15, 2.30, 0.85, "Theo dõi & Đánh giá", "Leaflet Live Marker\nXem lý do huỷ / POD", fc="white", ec=P_BLUE_EC, title_fs=7.5, body_fs=6.7)

arrow(ax, 2.70, 5.22, 3.15, 5.22)
arrow(ax, 5.45, 5.22, 5.90, 5.22)
arrow(ax, 8.20, 5.22, 8.65, 5.22)
arrow(ax, 9.80, 4.90, 9.80, 4.47)
arrow(ax, 8.65, 4.11, 8.20, 4.11)
arrow(ax, 5.90, 4.11, 5.45, 4.11)
arrow(ax, 9.80, 3.75, 9.80, 3.25, color=P_ROSE_TXT, ls="--")
arrow(ax, 8.65, 2.85, 8.20, 2.85, color=P_ROSE_TXT, ls="--")
arrow(ax, 9.80, 2.45, 9.80, 2.00)
arrow(ax, 8.65, 1.57, 5.45, 1.57)
arrow(ax, 3.15, 1.57, 2.70, 1.57)
fig.savefig(os.path.join(OUT, "pdf_fig4_5_instant_lock.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 4.6 (SWIMLANE): PHAT HANG 3 LUOT, CHUYEN HOAN & MA TRAN COD 4 TO HOP
# ==============================================================================
fig, ax = setup_canvas(11.4, 6.2)
lanes_46 = [(0.25, "Quản lý Bưu cục", P_BLUE_BG, P_BLUE_EC),
            (3.00, "Bưu tá (Shipper App)", P_TEAL_BG, P_TEAL_EC),
            (5.75, "Hệ thống (Backend)", P_PURP_BG, P_PURP_EC),
            (8.50, "Chủ Shop / Ví", P_AMBR_BG, P_AMBR_EC)]
for lx, lt, bg, ec in lanes_46:
    bg_panel(ax, lx, 0.30, 2.60, 5.65, fc="#FAFAFA", ec=ec, ls="-", radius=0.08)
    pbox(ax, lx, 5.42, 2.60, 0.53, lt, fc=bg, ec=ec, title_fs=8.0)

pbox(ax, 0.40, 4.50, 2.30, 0.65, "Phân tuyến Giao", "Chọn đơn AT_WAREHOUSE", fc="white", ec=P_BLUE_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 3.15, 4.50, 2.30, 0.65, "Phát hàng + POD", "Ảnh GPS + OTP (nếu bật)", fc="white", ec=P_TEAL_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 5.90, 4.50, 2.30, 0.65, "DELIVERED + COD", "Cập nhật thu ca & Ví", fc="#DCFCE7", ec="#22C55E", title_col="#166534", title_fs=7.5, body_fs=6.7)

pbox(ax, 3.15, 3.25, 2.30, 0.78, "Giao thất bại lần 1–2", "Chụp hiện trường + lý do", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.4, body_fs=6.6)
pbox(ax, 0.40, 3.25, 2.30, 0.78, "Phát lại / Kích hoàn", "Đủ 3 lượt -> RETURNING", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.4, body_fs=6.6)

pbox(ax, 3.15, 1.95, 2.30, 0.85, "Tab [Trả Shop]", "Quét mã & giao trả tận tay", fc="white", ec=P_TEAL_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 5.90, 1.95, 2.30, 0.85, "Kiểm tra Ví Shop", "Ví đủ -> Trừ ví tự động\nVí thiếu -> Cảnh báo tiền mặt", fc=P_PURP_BG, ec=P_PURP_EC, title_col=P_PURP_TXT, title_fs=7.4, body_fs=6.6)
pbox(ax, 8.65, 1.95, 2.30, 0.85, "Nhận lại hàng hoàn", "Chụp POD hoàn -> RETURNED\nNếu thiếu ví trả shipper tại chỗ", fc="white", ec=P_AMBR_EC, title_fs=7.4, body_fs=6.6)

pbox(ax, 0.40, 0.58, 10.55, 0.96, "MẠNG LƯỚI ĐỐI SOÁT 4 TỔ HỢP & PAYOS VIETQR",
     "Bao phủ cả 4 trường hợp (Shop trả cước / Khách trả cước × Có / Không COD); mọi chứng từ thu/chi tiền mặt và ví đều đồng bộ 100% lên Ngân quỹ Kế toán Real DB.",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=7.8, body_fs=7.0)

arrow(ax, 2.70, 4.82, 3.15, 4.82)
arrow(ax, 5.45, 4.82, 5.90, 4.82)
arrow(ax, 4.30, 4.50, 4.30, 4.03, color=P_ROSE_TXT)
arrow(ax, 3.15, 3.64, 2.70, 3.64, color=P_AMBR_TXT)
arrow(ax, 1.55, 3.25, 3.15, 2.37, color=P_AMBR_TXT)
arrow(ax, 5.45, 2.37, 5.90, 2.37)
arrow(ax, 8.20, 2.37, 8.65, 2.37)
fig.savefig(os.path.join(OUT, "pdf_fig4_6_cod_return.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 6.1 (LANDSCAPE): HE SINH THAI AI SUITE THUC CHIEN VA NEN TANG DUNG CHUNG
# ==============================================================================
fig, ax = setup_canvas(13.6, 5.8)
bg_panel(ax, 0.25, 4.25, 13.10, 1.32, fc=P_TEAL_BG, ec=P_TEAL_EC, ls="--")
ax.text(0.45, 5.36, "NỀN TẢNG AI DÙNG CHUNG & LỚP PHÒNG THỦ (ĐÃ HIỆN THỰC & KIỂM THỬ)", fontsize=8.3, fontweight="bold", color=P_TEAL_TXT)
shared_ai = [
    ("Multi-LLM Engine", "Gemini / OpenAI / Groq\nFallback theo ưu tiên cấu hình"),
    ("PromptSecurityGuard", "Chặn homoglyph Unicode, Base64,\nthẻ XML & role hijack"),
    ("Cơ chế 0-Token / Debounce", "ETA & Risk chạy SQL/OSRM;\nCreateOrderPage lọc + debounce 350ms"),
    ("Transaction Boundary An toàn", "Ngắt @Transactional trước I/O\nLLM để bảo vệ HikariCP DB Pool"),
]
for i, (t, b) in enumerate(shared_ai):
    pbox(ax, 0.45 + i * 3.22, 4.40, 3.04, 0.84, t, b, fc="white", ec=P_TEAL_EC, title_fs=7.7, body_fs=6.8)

bg_panel(ax, 0.25, 0.35, 13.10, 3.65, fc="#F8FAFC", ec=P_BLUE_EC, ls="--")
ax.text(0.45, 3.80, "SÁU MODULE AI SUITE TUẦN 5 + NĂNG LỰC AI/RAG SẴN CÓ", fontsize=8.3, fontweight="bold", color=P_BLUE_TXT)

ai_mods = [
    ("AI-1: Dự báo ETA Thực tế", "Lịch sử PostgreSQL 3 cấp +\nOSRM + cao điểm + thời tiết\n(0 token · EtaPredictionService)", P_BLUE_BG, P_BLUE_EC),
    ("AI-2: Risk Scoring COD (0-100)", "Lịch sử SĐT 3-Strike + COD\nTự bật OTP & ẩn track công khai\n(OrderRiskScoringServiceImpl)", P_ROSE_BG, P_ROSE_EC),
    ("AI-3: Surge & Hotspot Radar", "Cụm 1km Redis GEO (Go)\nĐề xuất phụ thu; Admin duyệt\n(SurgeAdvisorServiceImpl)", P_AMBR_BG, P_AMBR_EC),
    ("AI-4: Chatbot Tool-Calling", "Hiểu câu đa ý (tính giá 63 tỉnh\n+ tra đơn + RAG chính sách)\n(AiCustomerSupportServiceImpl)", P_BLUE_BG, P_BLUE_EC),
    ("AI-5: Vision OCR Tạo đơn", "Tải / Ctrl+V ảnh hoá đơn/chat\nGemini Vision điền form Shop\n(OrderOcrServiceImpl)", P_TEAL_BG, P_TEAL_EC),
    ("AI-6: Support Copilot CSKH", "Tóm tắt tracking + đối chiếu RAG\nGợi ý phản hồi ROLE_SUPPORT\n(ComplaintCopilotServiceImpl)", P_PURP_BG, P_PURP_EC),
]
for i, (t, b, bg, ec) in enumerate(ai_mods):
    r, c = divmod(i, 3)
    x = 0.45 + c * 4.30
    y = 2.22 - r * 1.48
    pbox(ax, x, y, 4.10, 1.25, t, b, fc=bg, ec=ec, title_fs=7.9, body_fs=6.9)

ax.text(0.45, 0.50, "Bổ sung cùng nền tảng sẵn có: Thuật toán gom tuyến VRP, Kho tri thức RAG (Apache Tika / PDFBox), AI Giải trình Bảng lương 3P & AI Auto-Blog / Social Lead.",
        fontsize=7.6, color=P_GRAY_TXT)
fig.savefig(os.path.join(OUT, "pdf_fig6_1_ai_suite.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 6.2: KIEN TRUC AI CO CON NGUOI KIEM SOAT (HUMAN-IN-THE-LOOP)
# ==============================================================================
fig, ax = setup_canvas(11.2, 6.4)
pbox(ax, 0.35, 5.20, 7.20, 0.90, "1. DỮ LIỆU ĐẦU VÀO & BỐI CẢNH ĐƯỢC LÀM SẠCH",
     "Tin nhắn khách · Ảnh hoá đơn · Hồ sơ khiếu nại · Cụm GEO · Lịch sử đơn hàng\n-> Lọc PromptSecurityGuard & Bọc khung <untrusted_user_message>",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=7.9, body_fs=7.0)

pbox(ax, 0.35, 3.65, 7.20, 1.20, "2. TẦNG XỬ LÝ AI / TOOL-CALLING (KHÔNG TỰ Ý CHỐT NGHIỆP VỤ)",
     "• Chatbot gọi Read-Only Tools (Order, Pricing, ETA) - Cấm tool ghi DB\n• OCR Vision / Surge Advisor / Support Copilot chỉ tạo ĐỀ XUẤT JSON có điểm tin cậy",
     fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=7.9, body_fs=7.0)

pbox(ax, 0.35, 2.15, 7.20, 1.15, "3. NGƯỜI CÓ THẨM QUYỀN XEM XÉT & DUYỆT CUỐI (HITL)",
     "• Shop rà soát form OCR trước khi tạo đơn   • ROLE_ADMIN quyết định bật/tắt Surge\n• ROLE_SUPPORT xác nhận kết quả xử lý khiếu nại RESOLVED",
     fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.9, body_fs=7.0)

pbox(ax, 0.35, 0.55, 7.20, 1.20, "4. THỰC THI QUA QUY TRÌNH LÕI & GHI NHẬT KÝ AN TOÀN",
     "Mọi thay đổi trạng thái/tiền đều đi qua Service @Transactional, RBAC @PreAuthorize,\nkhóa bi quan và quy tắc hoàn toàn nguyên vẹn của Spring Boot Core.",
     fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=7.9, body_fs=7.0)

pbox(ax, 7.95, 0.55, 2.95, 5.55, "6 HÀNG RÀO AN TOÀN AI",
     "1. PromptSecurityGuard\n   chặn homoglyph/Base64/XML\n\n2. 0-Token khi gõ form\n   chỉ lọc & debounce 350ms\n\n3. Không giữ DB Transaction\n   khi đang gọi API LLM ngoài\n\n4. Cấm LLM tự ý chuyển tiền,\n   sửa COD hay chốt bảng lương\n\n5. Multi-LLM Fallback\n   không phụ thuộc 1 API key\n\n6. Ẩn thông tin nhạy cảm\n   Risk score ở Track công khai",
     fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=8.0, body_fs=6.9)

arrow(ax, 3.95, 5.20, 3.95, 4.85)
arrow(ax, 3.95, 3.65, 3.95, 3.30)
arrow(ax, 3.95, 2.15, 3.95, 1.75)
fig.savefig(os.path.join(OUT, "pdf_fig6_2_ai_hitl.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 7.1: KIEN TRUC KY THUAT TRIEN KHAI THUC TE TREN VPS 4 GB
# ==============================================================================
fig, ax = setup_canvas(11.4, 6.6)
bg_panel(ax, 0.25, 5.15, 10.90, 1.25, fc=P_BLUE_BG, ec=P_BLUE_EC, ls="--")
ax.text(0.45, 6.20, "1. KÊNH NGƯỜI DÙNG & CLOUDFLARE SSL (https://rikkei-avatar.online)", fontsize=8.1, fontweight="bold", color=P_BLUE_TXT)
pbox(ax, 0.45, 5.32, 3.20, 0.72, "Web Portal (React 18 / TS)", "39 Trang · Vite 4.945 modules PASS\nlazyWithRetry & RouteErrorBoundary", fc="white", ec=P_BLUE_EC, title_fs=7.6, body_fs=6.8)
pbox(ax, 3.95, 5.32, 3.35, 0.72, "Mobile Apps (Expo SDK 58)", "mobile (43 màn / 59 Jest)\nmobile-driver (11 màn / 40 Jest)", fc="white", ec=P_TEAL_EC, title_fs=7.6, body_fs=6.8)
pbox(ax, 7.60, 5.32, 3.35, 0.72, "Cloudflare Edge SSL & Proxy", "Trỏ domain -> VPS IP (Cổng 80/443)\nGiữ header X-Forwarded-Proto: https", fc="white", ec=P_BLUE_EC, title_fs=7.6, body_fs=6.8)

pbox(ax, 0.25, 3.70, 10.90, 1.15, "2. EDGE GATEWAY: NGINX 1.27 ALPINE (100 MB RAM) + HARDENING UFW",
     "• UFW chỉ mở 22, 80, 443 · Cổng nội bộ bind 127.0.0.1 · Docker Log Rotation 10m × 3 · Rate limit Auth 5r/s\n• location = /index.html no-store · Proxy /api/* & /ws-logistics (:8080) · Proxy /api/v1/driver/ & /ws/driver (:8085)",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=8.0, body_fs=7.1)

pbox(ax, 0.25, 1.75, 5.30, 1.65, "3A. SPRING BOOT CORE (:8080 — 550m RAM)",
     "Java 21 · -Xmx384M -Xms192M -Xss512k -XX:+UseG1GC\n37 Controllers (311 Endpoints) · 56 Entities · 54 Repos\n40 JUnit Suites / 261 Tests PASS (0 fail/skip)\nCORS động + JWT UTF-8/SHA-256 + 6 AI Suite",
     fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=8.0, body_fs=7.0)

pbox(ax, 5.85, 1.75, 5.30, 1.65, "3B. GO DISPATCH ENGINE (:8085 — 96m RAM)",
     "Go 1.23 · Gin + Gorilla WS (/ws/driver)\n17 Go Files · 15 HTTP Routes · 6 Pkgs / 39 Tests PASS\nRedis GEO 3->5->10km · Lock SET NX + Lua Release\nDemand Zones Cluster 1km · OSRM Polyline Router",
     fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.0, body_fs=7.0)

pbox(ax, 0.25, 0.30, 10.90, 1.15, "4. HẠ TẦNG DỮ LIỆU CONTAINER (TRẦN TỔNG 2.128 MB / VPS P4 4 GB) & DỊCH VỤ ĐÁM MÂY",
     "PostgreSQL 15 (384m)  ·  Apache Kafka 3.8 KRaft (550m, HEAP 384m)  ·  Redis 7 (128m)  ·  MinIO S3 (320m)\nTách Dev Profile: kafka-ui (256m) + mailhog (64m)  |  Cloud ngoài: PayOS · Cloudinary CDN · Cloudflare R2 · Gemini/OpenAI",
     fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.9, body_fs=7.0)

arrow(ax, 5.7, 5.15, 5.7, 4.85)
arrow(ax, 3.0, 3.70, 3.0, 3.40)
arrow(ax, 8.4, 3.70, 8.4, 3.40)
arrow(ax, 5.55, 2.55, 5.85, 2.55, two_way=True, label="X-Internal-Secret")
arrow(ax, 3.0, 1.75, 3.0, 1.45, two_way=True)
arrow(ax, 8.4, 1.75, 8.4, 1.45, two_way=True)
fig.savefig(os.path.join(OUT, "pdf_fig7_1_deployed_arch.png"), dpi=180, bbox_inches="tight")
plt.close(fig)

print("Generated Part 2 diagrams (pdf_fig4_1 .. pdf_fig7_1) cleanly.")
