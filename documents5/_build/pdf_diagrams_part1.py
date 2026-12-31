# -*- coding: utf-8 -*-
"""
Part 1 of academic pastel diagrams matching the PDF research report visual grammar.
Covers Figures 2.1 .. 3.3 cleanly with generous spacing and zero text clipping.
"""
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = os.path.dirname(os.path.abspath(__file__))

# Pastel palette matching reference PDF cleanly
P_BLUE_BG, P_BLUE_EC, P_BLUE_TXT = "#EFF6FF", "#60A5FA", "#1E3A8A"
P_TEAL_BG, P_TEAL_EC, P_TEAL_TXT = "#F0FDFA", "#2DD4BF", "#115E59"
P_PURP_BG, P_PURP_EC, P_PURP_TXT = "#F5F3FF", "#A78BFA", "#4C1D95"
P_AMBR_BG, P_AMBR_EC, P_AMBR_TXT = "#FFFBEB", "#FBBF24", "#92400E"
P_ROSE_BG, P_ROSE_EC, P_ROSE_TXT = "#FEF2F2", "#F87171", "#991B1B"
P_GRAY_BG, P_GRAY_EC, P_GRAY_TXT = "#F8FAFC", "#94A3B8", "#334155"
HDR_BLUE, HDR_TEAL, HDR_PURP, HDR_ROSE = "#1F3864", "#0F766E", "#5B21B6", "#991B1B"


def setup_canvas(w, h):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    fig.patch.set_facecolor("white")
    return fig, ax


def pbox(ax, x, y, w, h, title, body="", fc=P_BLUE_BG, ec=P_BLUE_EC, tc="#0F172A",
         title_col=None, title_fs=8.4, body_fs=7.3, lw=1.2, ls="-", radius=0.12):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle=f"round,pad=0.02,rounding_size={radius}",
        fc=fc, ec=ec, lw=lw, ls=ls, zorder=2
    )
    ax.add_patch(patch)
    tcol = title_col or tc
    if body:
        ax.text(x + w / 2, y + h - 0.14, title, ha="center", va="top",
                color=tcol, fontsize=title_fs, fontweight="bold", zorder=3)
        ax.text(x + w / 2, y + (h - 0.28) / 2, body, ha="center", va="center",
                color=tc, fontsize=body_fs, linespacing=1.28, zorder=3)
    else:
        ax.text(x + w / 2, y + h / 2, title, ha="center", va="center",
                color=tcol, fontsize=title_fs, fontweight="bold", linespacing=1.28, zorder=3)


def solid_hdr(ax, x, y, w, h, text, fc=HDR_BLUE, fs=8.5):
    pbox(ax, x, y, w, h, text, fc=fc, ec=fc, title_col="white", title_fs=fs, lw=0.8, radius=0.08)


def arrow(ax, x1, y1, x2, y2, color="#334155", lw=1.35, ls="-", two_way=False, label=None, lx=None, ly=None):
    st = "<|-|>" if two_way else "-|>"
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle=st, mutation_scale=10,
                                 color=color, lw=lw, linestyle=ls, zorder=2.5))
    if label:
        tx = lx if lx is not None else (x1 + x2) / 2
        ty = ly if ly is not None else (y1 + y2) / 2 + 0.12
        ax.text(tx, ty, label, ha="center", va="center", fontsize=6.9, color=color,
                bbox=dict(boxstyle="round,pad=0.12", fc="white", ec="none", alpha=0.90), zorder=4)


def lane_band(ax, x, y, w, h, lane_label, fc, ec, tc):
    patch = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.14",
                           fc=fc, ec=ec, lw=1.1, ls="-", zorder=1)
    ax.add_patch(patch)
    ax.text(x + 0.22, y + h / 2, lane_label, ha="center", va="center", rotation=90,
            color=tc, fontsize=8.5, fontweight="bold", zorder=3)


def bg_panel(ax, x, y, w, h, fc="#F8FAFC", ec=P_GRAY_EC, ls="--", lw=1.1, radius=0.12):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0.02,rounding_size={radius}",
                                fc=fc, ec=ec, lw=lw, ls=ls, zorder=1))


# ==============================================================================
# HINH 2.1 (LANDSCAPE): CHUOI GIA TRI CHUYEN PHAT — 3 DONG CHAY SONG SONG
# ==============================================================================
fig, ax = setup_canvas(13.6, 5.8)
lane_band(ax, 0.2, 4.00, 13.2, 1.58, "DÒNG HÀNG", P_BLUE_BG, P_BLUE_EC, P_BLUE_TXT)
lane_band(ax, 0.2, 2.22, 13.2, 1.58, "DÒNG THÔNG TIN", P_TEAL_BG, P_TEAL_EC, P_TEAL_TXT)
lane_band(ax, 0.2, 0.44, 13.2, 1.58, "DÒNG TIỀN", P_PURP_BG, P_PURP_EC, P_PURP_TXT)

# Hàng hóa
pbox(ax, 0.72, 4.28, 1.55, 0.76, "Shop / Người gửi", "Tạo đơn / OCR ảnh", fc="white", ec=P_BLUE_EC)
pbox(ax, 2.55, 4.28, 1.55, 0.76, "Lấy hàng (M1)", "Shipper / Tài xế HT", fc="white", ec=P_BLUE_EC)
pbox(ax, 4.38, 4.28, 1.65, 0.76, "Bưu cục gửi (WMS)", "Cân đo, Đóng Bao Seal", fc="white", ec=P_BLUE_EC)
pbox(ax, 6.32, 4.28, 1.68, 0.76, "Trung chuyển DO", "Xe tải / 3PL liên Hub", fc="white", ec=P_BLUE_EC)
pbox(ax, 8.28, 4.28, 1.65, 0.76, "Bưu cục phát (WMS)", "Mở bao, Chia Chute", fc="white", ec=P_BLUE_EC)
pbox(ax, 10.22, 4.28, 1.55, 0.76, "Giao hàng (POD)", "Ảnh GPS + OTP / QR", fc="white", ec=P_BLUE_EC)
pbox(ax, 12.02, 4.28, 1.22, 0.76, "Người nhận", "Ký nhận đơn", fc="#DCFCE7", ec="#22C55E", title_col="#166534")
pbox(ax, 9.75, 5.15, 2.25, 0.34, "Giao thất bại (3 lượt / HT)", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.5)
arrow(ax, 11.0, 5.04, 11.0, 5.15, color=P_ROSE_TXT, ls="--")
arrow(ax, 9.75, 5.32, 1.5, 5.04, color=P_ROSE_TXT, ls="--", label="Hoàn hàng về Shop (tự trừ ví / thu tiền mặt)", lx=5.5, ly=5.34)
for x1, x2 in [(2.27, 2.55), (4.10, 4.38), (6.03, 6.32), (8.00, 8.28), (9.93, 10.22), (11.77, 12.02)]:
    arrow(ax, x1, 4.66, x2, 4.66, color=P_BLUE_TXT)

# Thông tin
pbox(ax, 0.72, 2.58, 1.55, 0.86, "Mã RKP & Routing", "Sinh QR A6 + Risk COD", fc="white", ec=P_TEAL_EC)
pbox(ax, 2.55, 2.58, 2.40, 0.86, "Radar Go GEO & Lệnh DO", "Offer 20s + Khóa bi quan 2 lớp", fc="white", ec=P_TEAL_EC)
pbox(ax, 5.25, 2.58, 2.65, 0.86, "Phiếu Đóng Bao / Seal / DO", "Quét <80ms • STOMP WebSocket", fc="white", ec=P_TEAL_EC)
pbox(ax, 8.25, 2.58, 2.50, 0.86, "POD Cloudinary (Kafka)", "Trạng thái, GPS, OTP, Lý do", fc="white", ec=P_TEAL_EC)
pbox(ax, 11.05, 2.58, 2.19, 0.86, "Tracking & CSKH AI", "Leaflet Real-time / Copilot", fc="white", ec=P_TEAL_EC)
for x1, x2 in [(2.27, 2.55), (4.95, 5.25), (7.90, 8.25), (10.75, 11.05)]:
    arrow(ax, x1, 3.01, x2, 3.01, color=P_TEAL_TXT)

# Tiền tệ
pbox(ax, 0.72, 0.72, 2.25, 0.90, "Ví Shop & Đối soát COD", "Chốt kỳ, cấn trừ cước & hoàn", fc="white", ec=P_PURP_EC)
pbox(ax, 3.45, 0.72, 2.55, 0.90, "Cước & Phí (Sàn 17k + Surge)", "Ví PayOS QR Tài xế (80/20)", fc="white", ec=P_PURP_EC)
pbox(ax, 6.45, 0.72, 2.75, 0.90, "Quỹ Bưu cục & Kế toán Real DB", "Phiếu Thu/Chi · Lương 3P AI", fc="white", ec=P_PURP_EC)
pbox(ax, 9.70, 0.72, 3.54, 0.90, "Thu COD & Cước Tận nơi", "Tiền mặt / VietQR PayOS · Nộp ca", fc="white", ec=P_PURP_EC)
arrow(ax, 9.70, 1.17, 9.20, 1.17, color=P_PURP_TXT, label="Nộp quỹ")
arrow(ax, 6.45, 1.17, 6.00, 1.17, color=P_PURP_TXT, two_way=True)
arrow(ax, 3.45, 1.17, 2.97, 1.17, color=P_PURP_TXT, label="Giải ngân")

# Vertical dashed correspondence
for vx in (1.5, 3.3, 5.8, 9.1, 12.2):
    ax.plot([vx, vx], [1.62, 4.28], color="#94A3B8", ls=":", lw=1.0, zorder=1)

ax.text(0.4, 0.14, "Quy ước:  ───> Chiều di chuyển nghiệp vụ    ······ Đồng bộ 3 dòng trên PostgreSQL & Kafka    [Đỏ] Ngoại lệ giao thất bại & hoàn hàng",
        fontsize=7.6, color=P_GRAY_TXT)
fig.savefig(os.path.join(OUT, "pdf_fig2_1_value_chain.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2.2: CAC BEN LIEN QUAN TRONG HE SINH THAI RIKKEI_POST
# ==============================================================================
fig, ax = setup_canvas(11.2, 6.8)
pbox(ax, 3.55, 5.82, 4.10, 0.78, "Quản trị Hệ thống (ROLE_ADMIN)", "Cấu hình mạng lưới, bảng giá Surge, duyệt 2 tab, LLM/RAG, R2", fc=P_GRAY_BG, ec=P_GRAY_EC)
pbox(ax, 3.55, 4.65, 4.10, 0.85, "Quản lý Chi nhánh & Bưu cục", "BRANCH / POST_OFFICE_MANAGER\nĐiều hành Hub/Spoke, duyệt phiếu kho & lương 3P", fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT)

# Container nội bộ
bg_panel(ax, 2.95, 0.42, 5.3, 3.95, fc="#F8FAFC", ec=P_BLUE_EC, ls="--", lw=1.2)
ax.text(5.6, 0.65, "ĐỘI NGŨ TÁC NGHIỆP TRỰC TIẾP (13+ VAI TRÒ)", ha="center", va="center", fontsize=7.6, fontweight="bold", color=P_BLUE_TXT)

pbox(ax, 3.25, 3.45, 2.25, 0.78, "Nhân viên Kho (WMS)", "Quét Inbound <80ms, bao Seal", fc="white", ec=P_BLUE_EC, title_fs=7.9, body_fs=7.0)
pbox(ax, 5.70, 3.45, 2.25, 0.78, "Điều vận TMS & Tài xế DO", "Lập DO, nạp/hạ bao liên Hub", fc="white", ec=P_BLUE_EC, title_fs=7.9, body_fs=7.0)
pbox(ax, 3.25, 2.45, 2.25, 0.78, "Bưu tá & Tài xế Hỏa tốc", "Shipper 4 tab; Driver eKYC + GPS", fc="white", ec=P_TEAL_EC, title_fs=7.9, body_fs=7.0)
pbox(ax, 5.70, 2.45, 2.25, 0.78, "Tổng đài CSKH (SUPPORT)", "Xử lý khiếu nại + AI Copilot", fc="white", ec=P_TEAL_EC, title_fs=7.9, body_fs=7.0)
pbox(ax, 3.25, 1.42, 2.25, 0.78, "Kế toán (ACCOUNTANT)", "Ngân quỹ thật, PayOS, Phiếu chi", fc="white", ec=P_PURP_EC, title_fs=7.9, body_fs=7.0)
pbox(ax, 5.70, 1.42, 2.25, 0.78, "Kho Vật tư & Bảo vệ", "Cấp vật tư, thu hồi đồ hỏng, FaceID", fc="white", ec=P_PURP_EC, title_fs=7.9, body_fs=7.0)

# External left/right
pbox(ax, 0.20, 4.65, 2.45, 0.85, "Chủ Shop (MERCHANT)", "Đặt đơn Web/OCR/Excel, theo dõi COD", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.0, body_fs=7.1)
pbox(ax, 0.20, 2.95, 2.45, 0.85, "Sàn TMĐT / Open API", "Đồng bộ đơn qua Token & Webhook", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.0, body_fs=7.1)
pbox(ax, 0.20, 1.25, 2.45, 0.85, "Người nhận hàng", "Nhận hàng POD/OTP, quét VietQR", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.0, body_fs=7.1)

pbox(ax, 8.55, 4.65, 2.45, 0.85, "Nhà xe Đối tác (3PL)", "Chuyến xe thuê ngoài & đối soát SLA", fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.0, body_fs=7.1)
pbox(ax, 8.55, 2.95, 2.45, 0.85, "PayOS & Ngân hàng", "Nạp ví tài xế VietQR Webhook 24/7", fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.0, body_fs=7.1)
pbox(ax, 8.55, 1.25, 2.45, 0.85, "Dịch vụ Cloud & AI", "OSRM, Cloudinary, Cloudflare R2, LLM", fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.0, body_fs=7.1)

arrow(ax, 5.6, 5.80, 5.6, 5.45)
arrow(ax, 5.6, 4.65, 5.6, 4.37)
arrow(ax, 2.65, 5.07, 3.60, 5.05, label="Gửi đơn")
arrow(ax, 2.65, 3.37, 3.25, 3.70, label="API")
arrow(ax, 2.65, 1.67, 3.25, 2.75, label="POD/COD")
arrow(ax, 7.95, 3.84, 8.55, 4.85, label="Lệnh 3PL")
arrow(ax, 7.95, 1.81, 8.55, 3.37, label="NAPAS 247")
arrow(ax, 7.95, 2.75, 8.55, 1.67, label="API/CDN")
fig.savefig(os.path.join(OUT, "pdf_fig2_2_stakeholders.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2.3 (LANDSCAPE): MANG LUOI HUB-SPOKE & VONG QUET HOA TOC 3-5-10 KM
# ==============================================================================
fig, ax = setup_canvas(13.6, 6.0)
bg_panel(ax, 0.25, 3.10, 6.45, 2.65, fc="#F8FAFC", ec=P_GRAY_EC, ls="--")
ax.text(0.45, 5.55, "CHUỖI BƯU CHÍNH HUB-AND-SPOKE LIÊN TỈNH (TMS / WMS)", fontsize=8.2, fontweight="bold", color=P_BLUE_TXT)
pbox(ax, 0.42, 4.18, 1.72, 1.05, "Bưu cục Gửi\n(SPOKE_HN_CG)", "Gom hàng · Master Bag\nIn tem nhiệt A6", fc="white", ec=P_BLUE_EC, title_fs=7.6, body_fs=6.8)
pbox(ax, 2.55, 4.18, 1.85, 1.05, "Hub Điều phối Miền\n(REGIONAL_HUB)", "Chia chọn Chute · Kẹp chì Seal\nLập Lệnh DO Xe tải", fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=7.6, body_fs=6.8)
pbox(ax, 4.82, 4.18, 1.68, 1.05, "Hub Đích & Spoke\n(HUB_SGN / SPOKE)", "Quét nhận bao WebSocket\nPhân Bưu tá Last-Mile", fc="white", ec=P_BLUE_EC, title_fs=7.6, body_fs=6.8)
arrow(ax, 2.14, 4.70, 2.55, 4.70, color=P_BLUE_TXT)
arrow(ax, 4.40, 4.70, 4.82, 4.70, color=P_BLUE_TXT)
pbox(ax, 0.42, 3.25, 6.08, 0.68, "Tuyến Địa giới 3 Cấp (Province · Ward)", "Nội tỉnh | Nội miền | Cận miền | Liên miền -> Khớp PricingMatrix & Cửa xuất Chute", fc="white", ec=P_GRAY_EC, title_fs=7.5, body_fs=6.9)

# Bên phải: Giao hàng Hỏa tốc Go Dispatch Radar
bg_panel(ax, 7.05, 1.05, 6.30, 4.70, fc=P_TEAL_BG, ec=P_TEAL_EC, ls="--")
ax.text(10.2, 5.52, "ĐIỀU PHỐI HỎA TỐC THỜI GIAN THỰC (GO DISPATCH + REDIS GEO)", ha="center", fontsize=8.0, fontweight="bold", color=P_TEAL_TXT)

# Concentric circles shifted cleanly right of driver box
cx, cy = 11.28, 3.66
for r, lbl, col in [(1.54, "10 km (Vòng 3)", "#64748B"), (1.10, "5 km (Vòng 2)", "#0D9488"), (0.68, "3 km (Vòng 1)", "#0F766E")]:
    circ = plt.Circle((cx, cy), r, fc="none", ec=col, lw=1.4, ls="--", zorder=2)
    ax.add_patch(circ)
    ax.text(cx, cy + r + 0.04, lbl, ha="center", va="bottom", fontsize=6.7, fontweight="bold",
            color=col, bbox=dict(boxstyle="round,pad=0.08", fc=P_TEAL_BG, ec="none"), zorder=4)

pbox(ax, 10.68, 3.44, 1.20, 0.44, "Đơn Hỏa tốc\n(>= 17.000đ)", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=6.8)
pbox(ax, 7.22, 3.85, 2.25, 1.05, "Tài xế Hỏa tốc Trực tuyến", "GPS Ping 3s · Offer 20s\neKYC FaceID trước ca", fc="white", ec=P_TEAL_EC, title_fs=7.4, body_fs=6.8)
pbox(ax, 7.22, 1.22, 2.85, 0.90, "Hàng chờ Radar (Ghim cam)", "Quá 3km chưa nhận -> Đẩy lên thanh vuốt\nKhóa bi quan Redis SET NX + DB Lock", fc="white", ec=P_AMBR_EC, title_fs=7.4, body_fs=6.7)
pbox(ax, 10.28, 1.22, 2.88, 0.90, "Hotspot Radar (Cụm 1km)", "Phân tích tỷ lệ chờ / tài xế\nGợi ý Surge cho ROLE_ADMIN", fc="white", ec=P_ROSE_EC, title_fs=7.4, body_fs=6.7)

# Bottom explanation box left
pbox(ax, 0.25, 1.05, 6.45, 1.85, "NGUYÊN TẮC PHÂN VÙNG & KHOẢNG CÁCH ĐỊNH TUYẾN",
     "• Standard / Express: Địa giới 3 cấp + Thể tích (D×R×C/6000) tra PricingMatrix 6 nấc.\n• Hỏa tốc (Instant): Định tuyến đường bộ qua OSRM (fallback Haversine × 1.3), không qua kho.\n• Phụ thu Surge (WEATHER / PEAK_HOUR / HOLIDAY): MULTIPLIER hoặc FIXED_ADD.",
     fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.9, body_fs=7.0)

ax.text(0.25, 0.35, "Lưu ý vận hành: Đơn Hỏa tốc bỏ qua toàn bộ chặng gom bao/kho bưu cục để đạt tốc độ giao nội đô tức thời; tài xế nhận đơn đồng thời trên WebSocket /ws/driver.",
        fontsize=7.7, color=P_GRAY_TXT)
fig.savefig(os.path.join(OUT, "pdf_fig2_3_network.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2.4 & 2.5: MO HINH DU LIEU KHAI NIEM PHAN 1 & PHAN 2 (56 ENTITIES)
# ==============================================================================
# Phần 1: Mạng lưới, Định danh, Đơn hàng, Kho WMS & Vận tải TMS
fig, ax = setup_canvas(11.2, 6.4)
pbox(ax, 0.25, 5.45, 10.7, 0.72, "KHỐI ĐỊNH DANH, RBAC & ĐỊA GIỚI (7 ENTITIES)",
     "User  ·  Role (N-N user_role)  ·  RefreshToken  ·  UserDeviceToken  ·  MerchantAddress  ·  Province  ·  Ward",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=8.4, body_fs=7.6)

pbox(ax, 0.25, 2.95, 3.30, 2.15, "MẠNG LƯỚI & ĐỘI XE TMS (5)",
     "• Warehouse (Hub / Spoke)\n• DeliveryRoute (Tuyến trục)\n• Truck (Xe tải bưu chính)\n• CarrierPartner (Nhà xe 3PL)\n• CarrierTrip (Chuyến 3PL)",
     fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=8.2, body_fs=7.3)

pbox(ax, 3.90, 2.60, 3.40, 2.50, "ĐƠN HÀNG TRUNG TÂM OMS (5)",
     "• Order (RKP · COD · Hỏa tốc)\n• OrderTrackingLog (Timeline)\n• OrderComplaint (CSKH Support)\n• EcommerceChannel (Open API)\n• Notification (WebSocket/Push)",
     fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.4, body_fs=7.4, lw=1.6)

pbox(ax, 7.65, 2.95, 3.30, 2.15, "KHO BÃI & ĐIỀU VẬN (5)",
     "• MasterBag (Bao tổng & Seal)\n• BagItem (Chi tiết kiện trong bao)\n• DispatchOrder (Lệnh DO)\n• DispatchOrderItem (Chi tiết DO)\n• ShipmentManifest (Bảng kê)",
     fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=8.2, body_fs=7.3)

pbox(ax, 1.40, 0.45, 8.40, 1.75, "ĐỘNG CƠ ĐỊNH GIÁ ĐA DỊCH VỤ & PHỤ THU SURGE (4)",
     "• PricingMatrix (Ma trận 6 nấc theo miền)       • PricingPolicy (Chính sách cước & quy đổi)\n• InstantPricingConfig (Giá sàn Hỏa tốc 17.000đ)   • PricingSurgeRule (Phụ thu thời tiết / cao điểm / lễ)",
     fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.2, body_fs=7.4)

arrow(ax, 5.60, 5.45, 5.60, 5.10, label="tạo / phân quyền")
arrow(ax, 3.55, 3.95, 3.90, 3.95, label="gắn tuyến 1-N")
arrow(ax, 7.30, 3.95, 7.65, 3.95, label="gom bao / DO N-N")
arrow(ax, 5.60, 2.60, 5.60, 2.20, label="tính cước N-1")
fig.savefig(os.path.join(OUT, "pdf_fig2_4_erd_p1.png"), dpi=180, bbox_inches="tight")
plt.close(fig)

# Phần 2: Giao nhận, Tài chính PayOS, Nhân sự 3P, Vật tư & AI/RAG
fig, ax = setup_canvas(11.2, 6.4)
pbox(ax, 0.25, 4.35, 5.20, 1.80, "GIAO NHẬN LAST-MILE & ĐỐI SOÁT VÍ (8 ENTITIES)",
     "• ShipperAssignment (Giao/Lấy/Trả) · ShipperCashSubmission\n• MerchantWallet · DriverWalletTopup (PayOS VietQR)\n• WalletTransaction (Biến động 80/20 & Rút) · PaymentVoucher\n• ReconciliationSheet & ReconciliationItem (Bảng kê Shop)",
     fc=P_PURP_BG, ec=P_PURP_EC, title_col=P_PURP_TXT, title_fs=8.2, body_fs=7.2)

pbox(ax, 5.75, 4.35, 5.20, 1.80, "NHÂN SỰ, FACEID eKYC & LƯƠNG 3P (5 ENTITIES)",
     "• EmployeeProfile (Hồ sơ nhân sự / Tài xế duyệt 1 chiều)\n• EmployeeFaceProfile (Ảnh chuẩn nhận diện FaceID)\n• AttendanceRecord (Chấm công Geofence + Liveness)\n• PayrollRecord & PayrollAdjustmentItem (P1 + P2 + P3)",
     fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=8.2, body_fs=7.2)

pbox(ax, 0.25, 1.85, 5.20, 2.05, "KHO VẬT TƯ, THU HỒI THIẾT BỊ & PHẾ LIỆU (10 ENTITIES)",
     "• SupplyWarehouse · SupplyItem (Bao, Seal, Giấy nhiệt)\n• SupplyInventory · PostOfficeSupplyInventory (Tồn 2 cấp)\n• SupplyTicket & SupplyTicketItem (Xuất kho xác nhận 2 chiều)\n• EquipmentRecallTicket & EquipmentRecallItem (Thu hồi hỏng)\n• ScrapSale & ScrapSaleItem (Thanh lý ghi nhận quỹ)",
     fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.2, body_fs=7.1)

pbox(ax, 5.75, 1.85, 5.20, 2.05, "AI / RAG, NỘI DUNG CMS & SAO LƯU DR (7 ENTITIES)",
     "• LlmConfiguration (Cấu hình Multi-LLM Gemini/OpenAI/Groq)\n• KnowledgeDocument & KnowledgeChunk (Kho tri thức RAG)\n• Post (Tin tức / Cẩm nang CMS trang chủ)\n• AiAutoBlogLog & AiSocialLead (Marketing & Săn Lead)\n• BackupHistory (Nhật ký pg_dump SHA-256 -> Cloudflare R2)",
     fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.2, body_fs=7.1)

pbox(ax, 0.25, 0.38, 10.7, 1.10, "QUY TẮC TOÀN VẸN DỮ LIỆU TRÊN 56 BẢNG POSTGRESQL 15",
     "1) Toàn bộ tiền tệ COD / Ví / Lương 3P dùng kiểu BigDecimal bên trong @Transactional.\n2) Nhận đơn Hỏa tốc dùng @Lock(PESSIMISTIC_WRITE) + Redis SET NX PX 5000 (0 gán trùng).\n3) Quyết toán Kafka instant-order-completed có kiểm tra idempotency; upload ảnh dùng Kafka async.",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=8.1, body_fs=7.3)

arrow(ax, 5.45, 5.25, 5.75, 5.25, two_way=True)
arrow(ax, 2.85, 4.35, 2.85, 3.90, two_way=True)
arrow(ax, 8.35, 4.35, 8.35, 3.90, two_way=True)
fig.savefig(os.path.join(OUT, "pdf_fig2_5_erd_p2.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2.6: VONG DOI VAN DON HOP NHAT (HUB-SPOKE & HOA TOC)
# ==============================================================================
fig, ax = setup_canvas(11.2, 7.0)
bg_panel(ax, 0.25, 0.55, 5.25, 6.20, fc="#F8FAFC", ec=P_BLUE_EC, ls="--")
ax.text(2.87, 6.52, "NHÁNH 1: VẬN ĐƠN BƯU CỤC HUB-AND-SPOKE", ha="center", fontsize=8.3, fontweight="bold", color=P_BLUE_TXT)

pbox(ax, 0.55, 5.65, 2.15, 0.58, "PENDING / PICKUP_PENDING", "Chờ lấy / Gửi quầy", fc="white", ec=P_BLUE_EC, title_fs=6.7, body_fs=6.7)
pbox(ax, 3.10, 5.65, 2.10, 0.58, "PICKED_UP", "Bưu tá đã lấy hàng", fc="white", ec=P_BLUE_EC, title_fs=7.5, body_fs=6.8)
pbox(ax, 0.55, 4.65, 4.65, 0.62, "AT_WAREHOUSE / AT_SORTING_HUB", "Quét Inbound (<80ms) · Đóng Master Bag · Seal chì", fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=7.5, body_fs=6.8)
pbox(ax, 0.55, 3.65, 4.65, 0.62, "IN_TRANSIT", "Trung chuyển xe tải theo Lệnh DO / Nhà xe 3PL", fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=7.5, body_fs=6.8)
pbox(ax, 0.55, 2.65, 2.00, 0.62, "DELIVERING", "Bưu tá phát POD/OTP", fc="white", ec=P_BLUE_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 3.20, 2.65, 2.00, 0.62, "DELIVERY_FAILED", "Giao thất bại (lần 1 & 2)", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.4, body_fs=6.7)
pbox(ax, 0.55, 1.55, 2.05, 0.62, "DELIVERED (Kết thúc)", "Hoàn tất + Đối soát COD", fc="#DCFCE7", ec="#22C55E", title_col="#166534", title_fs=7.4, body_fs=6.7)
pbox(ax, 3.15, 1.55, 2.05, 0.62, "RETURNING -> RETURNED", "Lần 3 hoàn · Trừ ví/Mặt", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.2, body_fs=6.7)
pbox(ax, 1.65, 0.72, 2.40, 0.50, "CANCELLED (Kết thúc)", "Huỷ có lý do trước trung chuyển", fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=7.4, body_fs=6.7)

arrow(ax, 2.70, 5.94, 3.10, 5.94)
arrow(ax, 4.15, 5.65, 4.15, 5.27)
arrow(ax, 1.62, 5.65, 1.62, 5.27)
arrow(ax, 2.87, 4.65, 2.87, 4.27)
arrow(ax, 1.55, 3.65, 1.55, 3.27)
arrow(ax, 2.55, 2.96, 3.20, 2.96, label="thất bại")
arrow(ax, 4.20, 2.65, 4.20, 2.17, label="lần 3")
arrow(ax, 1.55, 2.65, 1.55, 2.17)

# Nhánh 2: Hỏa tốc Go Dispatch
bg_panel(ax, 5.75, 0.55, 5.20, 6.20, fc=P_TEAL_BG, ec=P_TEAL_EC, ls="--")
ax.text(8.35, 6.52, "NHÁNH 2: GIAO HÀNG HỎA TỐC (INSTANT + GO DISPATCH)", ha="center", fontsize=8.2, fontweight="bold", color=P_TEAL_TXT)

pbox(ax, 6.05, 5.55, 2.15, 0.68, "SEARCHING", "Quét Redis GEO\n3 -> 5 -> 10km (Offer 20s)", fc="white", ec=P_TEAL_EC, title_fs=7.5, body_fs=6.7)
pbox(ax, 8.55, 5.55, 2.15, 0.68, "WAITING_DRIVER", "Đưa lên bản đồ Radar\nthanh vuốt chờ nhận", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.4, body_fs=6.7)
pbox(ax, 6.05, 4.20, 4.65, 0.84, "ASSIGNED (Khóa bi quan 2 lớp: Redis + PostgreSQL)", "Hiển thị đếm huỷ X/5 · Tài xế huỷ về hàng chờ\n(Quá 5 lần bị tài xế huỷ -> Tự động NO_DRIVER / CANCELLED)", fc="white", ec=P_TEAL_EC, title_fs=7.3, body_fs=6.7)
pbox(ax, 6.15, 3.15, 2.05, 0.65, "PICKED_UP", "Ứng COD · Nhận hàng", fc="white", ec=P_TEAL_EC, title_fs=7.6, body_fs=6.8)
pbox(ax, 8.55, 3.15, 2.05, 0.65, "DELIVERING", "GPS 3s trên Web/Shop", fc="white", ec=P_TEAL_EC, title_fs=7.6, body_fs=6.8)
pbox(ax, 6.15, 1.85, 2.05, 0.72, "DELIVERED (Kết thúc)", "Ảnh POD + Kafka 80/20", fc="#DCFCE7", ec="#22C55E", title_col="#166534", title_fs=7.5, body_fs=6.8)
pbox(ax, 8.55, 1.85, 2.05, 0.72, "RETURNING -> RETURNED", "Thỏa thuận phí quay đầu", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=7.4, body_fs=6.8)
pbox(ax, 6.95, 0.72, 2.85, 0.56, "CANCELLED / NO_DRIVER", "Quá 5 lần tài xế huỷ hoặc hết phiên", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=7.5, body_fs=6.8)

arrow(ax, 8.15, 5.89, 8.55, 5.89)
arrow(ax, 7.15, 5.55, 7.15, 4.97)
arrow(ax, 9.57, 5.55, 9.57, 4.97)
arrow(ax, 7.15, 4.25, 7.15, 3.80)
arrow(ax, 8.20, 3.47, 8.55, 3.47)
arrow(ax, 9.57, 3.15, 9.57, 2.57, label="bom hàng")
arrow(ax, 8.55, 3.25, 7.35, 2.57)
fig.savefig(os.path.join(OUT, "pdf_fig2_6_lifecycle.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2.7 (LANDSCAPE): CAU THANH CUOC DA DICH VU & SURGE
# ==============================================================================
fig, ax = setup_canvas(13.6, 5.6)
pbox(ax, 0.25, 2.95, 6.35, 2.45, "LUỒNG 1: BƯU CHÍNH TIÊU CHUẨN / NHANH (STANDARD & EXPRESS)",
     "1) Trọng lượng quy đổi = (Dài × Rộng × Cao) / 6.000 (lấy MAX với khối lượng thực)\n2) Xác định vùng theo Địa giới 3 cấp: Nội tỉnh · Nội miền · Cận miền · Liên miền\n3) Tra Ma trận cước 6 nấc (PricingMatrix): Cước cơ bản + nấc vượt 0.5kg/1kg\n4) Cộng Phí thu hộ COD & Phí bảo hiểm khai giá theo PricingPolicy\n5) Phí hoàn: áp dụng cước hoàn qua ví Shop (hoặc shipper thu tiền mặt nếu ví thiếu)",
     fc=P_BLUE_BG, ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=8.3, body_fs=7.1)

pbox(ax, 6.95, 2.95, 6.40, 2.45, "LUỒNG 2: GIAO HÀNG HỎA TỐC & PHỤ THU ĐỘNG (INSTANT + SURGE)",
     "1) Đo quãng đường bộ thực tế bằng OSRM Polyline (fallback Haversine × 1.3)\n2) Cước chuẩn = MAX(Giá sàn 17.000 VNĐ, Giá mở cửa + km × 5.000đ/km)\n3) Áp dụng Phụ thu Động (PricingSurgeRule): WEATHER / PEAK_HOUR / HOLIDAY\n   theo kiểu nhân hệ số (MULTIPLIER, vd ×1.2) hoặc cộng cố định (FIXED_ADD, +5.000đ)\n4) Phân bổ doanh thu qua Kafka: 80% Tài xế Hỏa tốc  |  20% Chiết khấu Công ty",
     fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.3, body_fs=7.1)

pbox(ax, 0.25, 0.45, 6.35, 2.15, "VÍ DỤ KIỂM CHỨNG — ĐƠN STANDARD LIÊN MIỀN (2,4 KG)",
     "Tuyến: Hà Nội -> TP. HCM | Khối lượng thực: 2,4 kg (Thể tích = 1,0 kg -> Tính 2,5 kg)\nTra PricingMatrix 6 nấc + Bảo hiểm -> Tổng cước hiển thị tức thì trước khi gửi\nGiữ nguyên toàn vẹn bảng giá 6 nấc chuẩn đồng bộ bởi DataInitializer.java",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=8.0, body_fs=7.0)

pbox(ax, 6.95, 0.45, 6.40, 2.15, "VÍ DỤ KIỂM CHỨNG — ĐƠN HỎA TỐC GIỜ CAO ĐIỂM (5,2 KM)",
     "Quãng đường OSRM: 5,2 km | Giá sàn: 17.000đ | Surge Peak Hour (×1.2)\nTạm tính trước thu nhập: Tài xế hưởng 80% cước (hiển thị ngay trên Radar & Offer 20s)\nDebounce 350ms ở CreateOrderPage chỉ lọc trường thay đổi giá -> Không gọi LLM (0 token)",
     fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.0, body_fs=7.0)

fig.savefig(os.path.join(OUT, "pdf_fig2_7_pricing.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2.8: DONG TIEN COD, VI PAYOS 80/20, HOAN HANG & KE TOAN REAL DB
# ==============================================================================
fig, ax = setup_canvas(11.2, 6.2)
pbox(ax, 3.85, 5.15, 3.50, 0.80, "Người nhận hàng", "Thanh toán COD + Cước (Tiền mặt / VietQR)", fc="white", ec=P_BLUE_EC, title_fs=8.4)
pbox(ax, 0.40, 3.25, 3.50, 1.15, "Shipper Bưu cục / Tài xế HT", "Giữ tiền thu hộ + ứng COD cho Shop\nNộp ca / Trừ 20% hoa hồng từ Ví", fc=P_TEAL_BG, ec=P_TEAL_EC, title_col=P_TEAL_TXT, title_fs=8.2, body_fs=7.2)
pbox(ax, 7.30, 3.25, 3.50, 1.15, "Chủ Shop (MerchantWallet)", "Nhận giải ngân COD qua Bảng kê đối soát\nBị trừ cước hoàn nếu giao thất bại 3 lần", fc=P_AMBR_BG, ec=P_AMBR_EC, title_col=P_AMBR_TXT, title_fs=8.2, body_fs=7.2)
pbox(ax, 3.60, 1.55, 4.00, 1.20, "Quỹ Công ty & Kế toán Real DB", "Tách bạch Quỹ COD thu hộ vs. Doanh thu Cước thực\nDuyệt PaymentVoucher · Tính Lương 3P\n(InstantSettlementKafkaConsumer: 80% / 20%)", fc=P_PURP_BG, ec=P_PURP_EC, title_col=P_PURP_TXT, title_fs=8.2, body_fs=7.1)
pbox(ax, 0.40, 0.35, 4.65, 0.85, "PayOS NAPAS 247 Webhook", "Nạp ví tài xế 24/7 tự động cộng số dư & rút tiền không cần duyệt tay", fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=8.0, body_fs=7.1)
pbox(ax, 6.15, 0.35, 4.65, 0.85, "Ma trận 4 Tổ hợp COD & Hoàn hàng", "Ví Shop đủ -> Trừ tự động | Ví Shop thiếu -> Nhắc thu tiền mặt POD hoàn", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=8.0, body_fs=7.1)

arrow(ax, 4.30, 5.15, 2.30, 4.40, color=P_TEAL_TXT, label="Thu COD + Cước")
arrow(ax, 2.15, 3.25, 4.10, 2.75, color=P_PURP_TXT, label="Nộp tiền ca / 20%")
arrow(ax, 7.10, 2.75, 9.05, 3.25, color=P_AMBR_TXT, label="Giải ngân COD")
arrow(ax, 2.15, 1.20, 2.15, 3.25, color=P_BLUE_TXT, two_way=True, label="Topup QR")
arrow(ax, 8.80, 1.20, 9.05, 3.25, color=P_ROSE_TXT, ls="--")
fig.savefig(os.path.join(OUT, "pdf_fig2_8_moneyflow.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 3.1 & 3.2 & 3.3: PHAN TICH HIEN TRANG (AS-IS) & BIEU DO XUONG CA
# ==============================================================================
fig, ax = setup_canvas(11.2, 5.4)
ax.text(5.6, 5.10, "Mô hình Hiện trạng Trước khi Hoàn thiện Hệ sinh thái Hợp nhất (As-Is)", ha="center", fontsize=10.5, fontweight="bold", color=P_ROSE_TXT)
asis_steps = [
    ("1. Tạo đơn rời rạc\nNhập tay từng đơn / Excel\nKhông OCR ảnh hóa đơn\nTính cước cứng", P_GRAY_BG),
    ("2. Thiếu Hỏa tốc & Radar\nChưa có Go + Redis GEO\nChưa có App Tài xế\nDễ nhận trùng đơn", P_ROSE_BG),
    ("3. Đối soát & Khiếu nại\nKiểm chứng rời rạc\nAI chỉ bắt keyword cứng\nThiếu Copilot CSKH", P_AMBR_BG),
    ("4. Hạ tầng Tunnel & Lỗi\nCloudflare Tunnel máy cá nhân\nChưa giới hạn RAM 4 GB\nLỗi CORS/JWT/PG Go-Live", P_ROSE_BG),
]
for i, (t, bg) in enumerate(asis_steps):
    x = 0.25 + i * 2.72
    pbox(ax, x, 2.35, 2.48, 2.20, t, fc=bg, ec=P_ROSE_EC if bg==P_ROSE_BG else P_GRAY_EC, title_fs=8.0)
    if i < 3:
        arrow(ax, x + 2.48, 3.45, x + 2.72, 3.45, color=P_ROSE_TXT)
pbox(ax, 1.0, 0.45, 9.2, 1.25, "Hệ quả thực tế trước nâng cấp Tuần 5 (B1 – B13)",
     "Chưa đáp ứng giao hàng Hỏa tốc tức thời; tốn công nhập đơn thủ công; thiếu phòng vệ Prompt Injection & Risk COD;\nvận hành VPS 4 GB dễ quá tải RAM hoặc lỗi đăng nhập HTTPS/JWT khi deploy Production.",
     fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=8.6, body_fs=7.6)
fig.savefig(os.path.join(OUT, "pdf_fig3_1_asis_ops.png"), dpi=180, bbox_inches="tight")
plt.close(fig)

fig, ax = setup_canvas(11.2, 4.6)
ax.text(5.6, 4.28, "Điểm nghẽn Dòng tiền & Cấu hình Hạ tầng trước Bản vá Go-Live", ha="center", fontsize=10.2, fontweight="bold", color=P_ROSE_TXT)
boxes_32 = [
    ("Thiếu Ví PayOS & Settlement\nKhông tự cộng ví QR 24/7\nThiếu tự động tách 80% / 20%", P_ROSE_BG, P_ROSE_EC),
    ("Chưa đồng bộ .env & JWT\nPG volume lệch password\nJwtTokenProvider kén '_'", P_AMBR_BG, P_AMBR_EC),
    ("Proxy SSL & Chunk Cache\nNginx đè HTTP gây 403 CORS\nTrình duyệt cache index.html cũ", P_ROSE_BG, P_ROSE_EC),
]
for i, (txt, bg, ec) in enumerate(boxes_32):
    pbox(ax, 0.35 + i * 3.60, 1.75, 3.30, 1.95, txt, fc=bg, ec=ec, title_fs=8.2)
pbox(ax, 0.35, 0.35, 10.50, 0.95, "Tác động tài chính & trải nghiệm người dùng",
     "Tắc đăng nhập người dùng thực trên Internet -> Màn hình trắng sau login -> Chậm đối soát tài xế -> Tốn token thừa nếu gõ form gọi API.",
     fc=P_GRAY_BG, ec=P_GRAY_EC, title_fs=8.2, body_fs=7.5)
fig.savefig(os.path.join(OUT, "pdf_fig3_2_asis_money.png"), dpi=180, bbox_inches="tight")
plt.close(fig)

# Biểu đồ Xương cá Ishikawa (Landscape)
fig, ax = setup_canvas(13.6, 5.8)
ax.plot([0.5, 9.3], [2.9, 2.9], color=HDR_BLUE, lw=3.0, zorder=2)
pbox(ax, 9.35, 2.05, 3.95, 1.70, "CÁC ĐIỂM NGHẼN\nVẬN HÀNH & HỆ THỐNG\n(AS-IS B1 – B13)", fc=P_ROSE_BG, ec=P_ROSE_EC, title_col=P_ROSE_TXT, title_fs=9.3, lw=2.0)

bones = [
    (2.15, 4.20, 3.00, 2.9, "CON NGƯỜI & THÓI QUEN", "• Shop gõ tay hóa đơn từ tin nhắn chat\n• Nhân sự cũ thao tác Zalo / Excel rời rạc\n• CSKH mất nhiều phút đọc log thủ công"),
    (6.45, 4.20, 7.30, 2.9, "QUY TRÌNH & ĐỒNG THỜI", "• Thiếu điều phối Radar 3→5→10km Hỏa tốc\n• Nguy cơ 2 tài xế bấm trùng đơn cùng ms\n• Rủi ro bom hàng COD chưa chấm điểm OTP"),
    (2.15, 1.60, 3.00, 2.9, "CÔNG CỤ & TRÍ TUỆ NHÂN TẠO", "• ETA switch/case tĩnh không theo OSRM\n• Bot CSKH bắt keyword cứng dễ sai tuyến\n• Thiếu lớp chắn chống Prompt Injection"),
    (6.45, 1.60, 7.30, 2.9, "HẠ TẦNG VPS & BẢO MẬT", "• Lệch pass PG / Nginx mất HTTPS header\n• Kafka + JVM -Xss2M ngốn RAM VPS 4 GB\n• Trình duyệt cache index.html lỗi lazy chunk"),
]
for cx, y_edge, x_spine, y_spine, hdr, bdy in bones:
    ax.plot([cx, x_spine], [y_edge, y_spine], color=P_BLUE_TXT, lw=1.8, zorder=2)
    by = 4.20 if y_edge > 3 else 0.30
    pbox(ax, cx - 1.90, by, 3.80, 1.30, hdr, bdy, fc="white", ec=P_BLUE_EC, title_col=P_BLUE_TXT, title_fs=7.9, body_fs=6.9)

fig.savefig(os.path.join(OUT, "pdf_fig3_3_ishikawa.png"), dpi=180, bbox_inches="tight")
plt.close(fig)

print("Generated Part 1 diagrams (pdf_fig2_1 .. pdf_fig3_3) cleanly.")
