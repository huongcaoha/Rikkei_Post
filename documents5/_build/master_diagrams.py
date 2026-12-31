# -*- coding: utf-8 -*-
import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = os.path.dirname(os.path.abspath(__file__))

NAVY = "#1B365D"
BLUE = "#1F4E78"
ROYAL = "#2563EB"
TEAL = "#0F766E"
AMBER = "#B45309"
RED = "#B91C1C"
SLATE = "#1E293B"
MUTED = "#475569"
LIGHT_BG = "#F8FAFC"
BORDER = "#CBD5E1"


def box(ax, x, y, w, h, title, body="", fc=BLUE, tc="white", border="none", title_fs=8.8, body_fs=7.5, lw=1.2):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.02,rounding_size=0.14",
        fc=fc, ec=border, lw=lw,
    )
    ax.add_patch(patch)
    if body:
        ax.text(
            x + w / 2, y + h - 0.16, title,
            ha="center", va="top", color=tc, fontsize=title_fs, fontweight="bold",
        )
        ax.text(
            x + w / 2, y + (h - 0.34) / 2, body,
            ha="center", va="center", color=tc, fontsize=body_fs, linespacing=1.32,
        )
    else:
        ax.text(
            x + w / 2, y + h / 2, title,
            ha="center", va="center", color=tc, fontsize=title_fs, fontweight="bold", linespacing=1.32,
        )


def arrow(ax, x1, y1, x2, y2, color=MUTED, two_way=False, lw=1.3):
    style = "<|-|>" if two_way else "-|>"
    ax.add_patch(
        FancyArrowPatch(
            (x1, y1), (x2, y2),
            arrowstyle=style, mutation_scale=11, color=color, lw=lw,
        )
    )


def canvas(w, h):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    fig.patch.set_facecolor("white")
    return fig, ax


# ==============================================================================
# HINH 1: KIEN TRUC TONG THE POLYGLOT MICROSERVICES & HA TANG VPS 4 GB
# ==============================================================================
fig, ax = canvas(12.8, 6.4)
ax.text(
    6.4, 6.12,
    "Kiến trúc Toàn diện Polyglot Microservices & 10 Phân hệ Nghiệp vụ Rikkei_Post",
    ha="center", va="center", fontsize=13.2, fontweight="bold", color=NAVY,
)
ax.text(
    6.4, 5.80,
    "Production VPS 4 GB RAM (https://rikkei-avatar.online) • Giới hạn 7 container: 2.128 MB • HEAD 6346560",
    ha="center", va="center", fontsize=8.8, style="italic", color=MUTED,
)

# Column headers
for hx, label in [(1.45, "1. TẦNG KHÁCH HÀNG ĐA KÊNH"), (4.05, "2. EDGE PROXY"), (7.05, "3. TẦNG VI DỊCH VỤ POLYGLOT"), (10.95, "4. DỮ LIỆU, SỰ KIỆN & ĐÁM MÂY")]:
    ax.text(hx, 5.42, label, ha="center", va="center", fontsize=8.3, fontweight="bold", color=BLUE)

# Column 1: Clients
box(ax, 0.18, 3.88, 2.55, 1.28,
    "Web Portal (React 18 / TS)",
    "39 Trang chuyên biệt • AntD 5 • Leaflet\nVite 5 • STOMP WS • Tailwind CSS\nlazyWithRetry & RouteErrorBoundary",
    fc=BLUE, title_fs=8.0, body_fs=7.1)
box(ax, 0.18, 2.33, 2.55, 1.28,
    "Mobile Đa vai trò (Expo 58)",
    "43 Màn hình • React Native 0.88\nShop • Kho WMS • Shipper • Xe tải TMS\nChấm công FaceID • Audio Singleton",
    fc=TEAL, title_fs=8.0, body_fs=7.1)
box(ax, 0.18, 0.78, 2.55, 1.28,
    "Mobile Driver App (Expo 58)",
    "11 Màn hình chuyên Tài xế Hỏa tốc\neKYC 2 bước • Radar vuốt • Offer 20s\nForeground GPS 3s • Ví PayOS QR",
    fc=TEAL, title_fs=8.0, body_fs=7.1)

# Column 2: Nginx Proxy
box(ax, 3.12, 1.45, 1.86, 3.15,
    "Nginx 1.27 Alpine\n(100 MB RAM)",
    "Cổng 80 / 443\nCloudflare SSL\nGiữ nguyên header\nX-Forwarded-Proto\n\nRate Limit Auth 5r/s\nNo-Store index.html\n\nProxy /api/* (:8080)\nProxy /api/v1/driver/\n& /ws/driver (:8085)",
    fc=SLATE, title_fs=8.4, body_fs=7.2)

# Column 3: Services
box(ax, 5.40, 2.95, 3.30, 2.22,
    "Spring Boot 3.3.5 Core (:8080)",
    "Java 21 LTS • 550m (-Xmx384M -Xss512k)\n37 Controllers • 56 Entities • 54 Repositories\n\nOMS Đa dịch vụ (Hỏa tốc sàn 17k + Surge)\nWMS Master Bag / Seal • TMS Lệnh DO / 3PL\nCOD / PayOS VietQR • Kho Vật tư • Lương 3P\nKhiếu nại ROLE_SUPPORT • 6 Module AI/RAG",
    fc=BLUE, title_fs=8.8, body_fs=7.3)

box(ax, 5.40, 0.72, 3.30, 1.95,
    "Go Dispatch Service (:8085)",
    "Go 1.23 • 96 MB RAM • 17 Go Files\nGin + Gorilla Native WebSocket (/ws/driver)\n\nMatcher 3->5->10km • Popup Offer 20s\nRadar Waiting Pool • Hotspot 1km Clusters\nKhóa bi quan Redis SET NX + Lua Release\nHủy đơn & Khóa ngày tài xế (ngưỡng 5/ngày)",
    fc=TEAL, title_fs=8.8, body_fs=7.3)

# Column 4: Data & Cloud
box(ax, 9.25, 4.08, 3.35, 1.08,
    "PostgreSQL 15 Alpine (384 MB)",
    "56 Bảng Code-First • Index hiệu năng\nLock PESSIMISTIC_WRITE (SELECT FOR UPDATE)\nBind 127.0.0.1 + Firewall UFW (22, 80, 443)",
    fc=SLATE, title_fs=8.0, body_fs=7.0)

box(ax, 9.25, 2.70, 3.35, 1.20,
    "Redis 7 (128M) & Kafka 3.8 (550M)",
    "Redis GEO • Heartbeat TTL • Lock NX • Cache\nKafka Topics: instant-order-completed (80/20)\n& media-upload-tasks (Upload POD < 20ms)",
    fc=SLATE, title_fs=7.9, body_fs=7.0)

box(ax, 9.25, 1.56, 3.35, 0.96,
    "MinIO S3 (320M) & Đám mây",
    "Gemini/OpenAI • OSRM • PayOS NAPAS 247\nCloudinary CDN • Cloudflare R2 (DR hàng đêm)",
    fc=AMBER, title_fs=7.9, body_fs=7.0)

box(ax, 9.25, 0.74, 3.35, 0.66,
    "Dev Profile (Tắt ở Production)",
    "kafka-ui (256 MB) • mailhog (64 MB)\nTách riêng bằng profiles: [\"dev\"]",
    fc=LIGHT_BG, tc=SLATE, border=BORDER, title_fs=7.6, body_fs=6.9)

# Arrows
for y in (4.50, 2.94, 1.38):
    arrow(ax, 2.73, y, 3.12, 3.02)
arrow(ax, 4.98, 3.60, 5.40, 4.05)
arrow(ax, 4.98, 2.40, 5.40, 1.70)
arrow(ax, 7.05, 2.67, 7.05, 2.95, color=BLUE, two_way=True)
arrow(ax, 8.70, 4.55, 9.25, 4.60, two_way=True)
arrow(ax, 8.70, 3.80, 9.25, 3.30, two_way=True)
arrow(ax, 8.70, 3.25, 9.25, 1.98, two_way=True)
arrow(ax, 8.70, 2.00, 9.25, 3.05, two_way=True)
arrow(ax, 8.70, 1.25, 9.25, 1.80)

# Bottom caption bar
box(ax, 0.18, 0.12, 12.42, 0.44,
    "CI/CD GitHub Actions (Build 3 Image Docker Hub -> scripts/vps-harden.sh -> Sync .env DB & Redis) | Docker Log Rotation: 10m x 3 files",
    fc="#EFF6FF", tc=NAVY, border=ROYAL, title_fs=8.0)

fig.savefig(os.path.join(OUT, "master_fig1_ecosystem.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 2: LO TRINH TIEN HOA 5 TUAN & PHAT TRIEN QUY MO DU AN
# ==============================================================================
fig, ax = canvas(12.6, 5.8)
ax.text(
    6.3, 5.52,
    "Tiến trình Tiến hóa Kỹ thuật & Mở rộng Hệ thống qua 5 Tuần (23/11 – 31/12/2026)",
    ha="center", va="center", fontsize=13.0, fontweight="bold", color=NAVY,
)
ax.text(
    6.3, 5.20,
    "Từ khảo sát mô hình Viettel Post đến Polyglot Microservices + AI Suite Go-Live VPS (77 Commits)",
    ha="center", va="center", fontsize=8.8, style="italic", color=MUTED,
)

weeks = [
    ("TUẦN 1\n(Đến 27/11)",
     "Khảo sát Viettel Post\n• Mạng lưới Hub-Spoke\n• Quy chuẩn Barcode A6\n• DWS, COD & Lương 3P\n• 4 Chuyên đề & Kế hoạch",
     BLUE),
    ("TUẦN 1–2\n(25/11 – 02/12)",
     "SRS & Nền tảng Lõi\n• SRS IEEE 830 & ERD\n• 38 -> 56 Entity Code-First\n• 7 Phân hệ OMS/WMS/TMS\n• RAG AI & Backup R2",
     TEAL),
    ("TUẦN 3\n(03/12 – 11/12)",
     "Dashboard & Kiểm toán\n• RBAC 13+ Vai trò động\n• Lương 3P AI & Rút tiền\n• SonarQube Remediation\n• Bộ 3 DOCX Tài liệu",
     ROYAL),
    ("TUẦN 4\n(12/12 – 18/12)",
     "Mobile Đa vai trò\n• Mobile Expo 43 màn\n• Master Bag & Ma trận COD\n• Refresh Token Rotation\n• Audio Singleton & Push",
     AMBER),
    ("TUẦN 5\n(19/12 – 31/12)",
     "Polyglot, AI & VPS\n• Go Dispatch + Driver (11)\n• PayOS, eKYC, CSKH\n• 6 AI Suite + Injection Guard\n• VPS 4 GB rikkei-avatar.online",
     RED),
]

for i, (hdr, bdy, col) in enumerate(weeks):
    x = 0.22 + i * 2.48
    box(ax, x, 3.05, 2.26, 1.88, hdr, bdy, fc=col, title_fs=8.4, body_fs=7.2)
    if i < 4:
        arrow(ax, x + 2.26, 3.99, x + 2.48, 3.99, color=NAVY, lw=1.6)

# Bottom section: 4 verified capability pillars
ax.text(6.3, 2.66, "QUY MÔ ĐÃ KIỂM CHỨNG TẠI THỜI ĐIỂM HIỆN TẠI (HEAD 6346560 — 31/12/2026)",
        ha="center", va="center", fontsize=8.8, fontweight="bold", color=NAVY)

pillars = [
    ("Mã nguồn Backend & Go",
     "• 37 REST Controllers\n• 56 JPA Entities • 54 Repos\n• 44 ServiceImpls (Java 21)\n• 17 Go Files (Go 1.23)",
     "#EFF6FF", BLUE),
    ("Ứng dụng Client Đa kênh",
     "• 39 Trang Web React/TS\n• 43 Màn hình Mobile Expo\n• 11 Màn hình Driver App\n• LazyRetry + ErrorBoundary",
     "#F0FDFA", TEAL),
    ("Phòng thủ Bảo mật & AI",
     "• Khóa bi quan 2 lớp (NX+DB)\n• PromptSecurityGuard (Tools)\n• Preserved X-Forwarded-Proto\n• CORS + JWT + UFW (22,80,443)",
     "#FEF3C7", AMBER),
    ("Kiểm chứng & Chi phí VPS",
     "• 77 Git Commits (39 ngày)\n• Web Vite: 4.945 modules PASS\n• Go + 2 Mobile + Backend PASS\n• VPS P4 4 GB: 181.900đ/tháng",
     "#FEF2F2", RED),
]

for i, (t, b, bg, ec) in enumerate(pillars):
    x = 0.22 + i * 3.08
    box(ax, x, 0.25, 2.90, 2.15, t, b, fc=bg, tc=SLATE, border=ec, title_fs=8.5, body_fs=7.6, lw=1.4)

fig.savefig(os.path.join(OUT, "master_fig2_evolution.png"), dpi=180, bbox_inches="tight")
plt.close(fig)


# ==============================================================================
# HINH 3: BAN DO HE THONG TAI LIEU TOAN DU AN RIKKEI_POST
# ==============================================================================
fig, ax = canvas(12.6, 5.9)
ax.text(
    6.3, 5.62,
    "Bản đồ Hệ thống Tài liệu Đặc tả, Nghiệp vụ, Báo cáo & Thuyết trình Rikkei_Post",
    ha="center", va="center", fontsize=13.0, fontweight="bold", color=NAVY,
)
ax.text(
    6.3, 5.30,
    "Tổng hợp 5 thế hệ thư mục documents* + business_flows + docs/superpowers + presentation + Service READMEs",
    ha="center", va="center", fontsize=8.8, style="italic", color=MUTED,
)

# Top Root Hub
box(ax, 1.1, 4.52, 10.4, 0.58,
    "KHO TRI THỨC & TÀI LIỆU TOÀN DỰ ÁN RIKKEI_POST (github.com/huongcaoha/Rikkei_Post)",
    fc=NAVY, title_fs=8.6)

# Row 1: 3 columns
box(ax, 0.22, 2.26, 3.85, 1.94,
    "1. Đặc tả Kỹ thuật Cốt lõi (documents/)",
    "• SRS_Rikkei_Post.md & Tai_Lieu_Dac_Ta_SRS.docx\n• Architecture_Design_Rikkei_Post.md (v4.0)\n• Data_Model_ERD_Rikkei_Post.md (56 Entities)\n• Data_Backup_And_Disaster_Recovery_Strategy.md\n• init_db.sql • Sprint_Plan_Rikkei_Post.md\n• Kế hoạch 4 Tuần (.md/.xlsx) & 4 Chuyên đề VTP",
    fc="#EFF6FF", tc=SLATE, border=BLUE, title_fs=7.9, body_fs=6.7, lw=1.4)

box(ax, 4.37, 2.26, 3.85, 1.94,
    "2. Quy trình Nghiệp vụ (business_flows/)",
    "• 01 End-to-End Logistics & 02 Master Bag / Seal\n• 03 Điều vận Xe tải TMS & 04 FaceID Anti-Spoof\n• 05 Kho Vật tư / Thu hồi & 06 Tuyến / 13 Roles\n• 07 ERD CSDL & State Machine toàn hệ thống\n• 08 Hỏa tốc, Khóa 2 lớp & CSKH ROLE_SUPPORT\n• 3 Biểu đồ HTML Archify tương tác:\n  rikkei_logistics_system, end_to_end, database_schema",
    fc="#F0FDFA", tc=SLATE, border=TEAL, title_fs=7.9, body_fs=6.7, lw=1.4)

box(ax, 8.52, 2.26, 3.85, 1.94,
    "3. Chuỗi Báo cáo Tuần 2–5 (documents2..5/)",
    "• documents2/: 9 phần (.md + .docx) + PDF Tổng hợp\n• documents3/: Báo cáo Tuần 3 + Thiết kế Nghiệp vụ\n  + Use Case Đa vai trò + Biểu đồ Tuần tự (4 DOCX)\n• documents4/: Báo cáo Tuần 4 (Mobile 43, COD)\n• documents5/: Báo cáo Tuần 5 (Go, 6 AI, VPS) &\n  Tai_Lieu_Tong_Hop_Toan_Bo_Du_An_Rikkei_Post",
    fc="#FEF3C7", tc=SLATE, border=AMBER, title_fs=7.8, body_fs=6.6, lw=1.4)

# Row 2: 2 wide boxes
box(ax, 0.22, 0.22, 5.95, 1.68,
    "4. Thiết kế & Kế hoạch Kỹ thuật (docs/superpowers/)",
    "5 Spec Thiết kế (specs/) & 6 Plan Triển khai (plans/):\n• Báo cáo 9 phần Tuần 2 (02/12)  • Role Overview & Rút tiền (03/12)\n• SonarQube Remediation (04/12)  • Bộ 3 Tài liệu & Báo cáo Tuần 3 (11/12)\n• Kiến trúc Hỏa tốc Go + Redis GEO (23/12)  • Kế hoạch 6 AI Suite (30/12)",
    fc="#F8FAFC", tc=SLATE, border=ROYAL, title_fs=8.0, body_fs=6.9, lw=1.4)

box(ax, 6.43, 0.22, 5.95, 1.68,
    "5. Thuyết trình, README Dịch vụ & Vận hành",
    "• Root: README.md (5 bước VPS), Bao_Cao...html, Kich_Ban_Thuyet_Trinh.md\n• Service READMEs: backend/, go-dispatch/, frontend/, mobile-driver/\n• Infra Scripts: docker-compose.yml • deploy.yml • scripts/vps-harden.sh\n• presentation/: Slide_Gioi_Thieu_San_Pham_Rikkei_Post.html & Ảnh UI",
    fc="#FEF2F2", tc=SLATE, border=RED, title_fs=8.0, body_fs=6.9, lw=1.4)

# Connectors to Row 1
arrow(ax, 3.2, 4.52, 2.15, 4.20, color=BLUE)
arrow(ax, 6.3, 4.52, 6.3, 4.20, color=TEAL)
arrow(ax, 9.4, 4.52, 10.45, 4.20, color=AMBER)
# Clean trunk through side gaps x=4.22 and x=8.37 down to Row 2 (zero text overlap!)
ax.plot([4.22, 4.22], [4.52, 2.08], color=ROYAL, lw=1.3)
ax.plot([4.22, 3.20], [2.08, 2.08], color=ROYAL, lw=1.3)
arrow(ax, 3.20, 2.08, 3.20, 1.90, color=ROYAL)

ax.plot([8.37, 8.37], [4.52, 2.08], color=RED, lw=1.3)
ax.plot([8.37, 9.40], [2.08, 2.08], color=RED, lw=1.3)
arrow(ax, 9.40, 2.08, 9.40, 1.90, color=RED)

fig.savefig(os.path.join(OUT, "master_fig3_docs_map.png"), dpi=180, bbox_inches="tight")
plt.close(fig)

print("Generated master_fig1_ecosystem.png, master_fig2_evolution.png, master_fig3_docs_map.png")
