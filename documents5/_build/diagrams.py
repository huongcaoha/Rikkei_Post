import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
import os

OUT = os.path.dirname(os.path.abspath(__file__))
BLUE, RED, TEAL, DARK, AMBER = "#1F4E78", "#B91C1C", "#0F766E", "#1E293B", "#B45309"


def box(ax, x, y, w, h, text, fc, tc="white", fs=8.3):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.12", fc=fc, ec="none"))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", color=tc, fontsize=fs, fontweight="bold", linespacing=1.3)


def arrow(ax, x1, y1, x2, y2, color="#475569", two_way=False):
    style = "<|-|>" if two_way else "-|>"
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle=style, mutation_scale=12, color=color, lw=1.4))


def canvas(w=11.6, h=5.0):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    return fig, ax


# ---- Hinh 1: As-Is sau Tuan 4 ----
fig, ax = canvas(11.6, 4.8)
ax.text(5.8, 4.45, "Hiện trạng & Điểm nghẽn trước Tuần 5 (As-Is sau 18/12/2026)", ha="center", fontsize=13, fontweight="bold", color=BLUE)
items = [
    ("Chưa có điều phối\nHỏa tốc thời gian thực\nThiếu Go + Redis GEO\n& app Tài xế riêng", RED),
    ("AI & dự báo còn tĩnh\nETA switch/case cứng\nBot CSKH bắt keyword\nThiếu OCR / Risk / Copilot", RED),
    ("Chưa chạy VPS thật\nChạy Cloudflare Tunnel\nChưa giới hạn RAM 4 GB\nThiếu log rotation & UFW", RED),
    ("Sự cố Go-Live ban đầu\nLệch pass PG trong .env\n403 CORS HTTPS proxy\nJWT Secret chứa ký tự '_'", RED),
]
for i, (t, c) in enumerate(items):
    x = 0.25 + i * 2.82
    box(ax, x, 2.05, 2.6, 1.9, t, c, fs=8.0)
    arrow(ax, x + 1.3, 2.05, 5.8, 1.25)
box(ax, 1.4, 0.2, 8.8, 0.98, "Rủi ro: Chưa go-live ổn định trên VPS 4 GB,\nchưa tự động hóa Hỏa tốc & AI Suite thực chiến", DARK, fs=9.2)
fig.savefig(os.path.join(OUT, "fig1_asis.png"), dpi=170, bbox_inches="tight")
plt.close(fig)


# ---- Hinh 2: Kien truc Polyglot & VPS Production To-Be ----
fig, ax = canvas(12.2, 5.8)
ax.text(6.1, 5.48, "Kiến trúc To-Be Tuần 5: Polyglot Microservices & AI Suite trên VPS 4 GB (rikkei-avatar.online)", ha="center", fontsize=12.2, fontweight="bold", color=BLUE)

# Tang Client
box(ax, 0.2, 3.8, 2.55, 1.12, "Web Portal React 18\n39 trang • 13+ role\nOCR • Copilot • GIS", BLUE, fs=8.0)
box(ax, 0.2, 2.25, 2.55, 1.12, "Mobile Expo (Đa vai trò)\n43 màn hình (59 Jest)\nShop • Kho • Shipper • TMS", TEAL, fs=7.8)
box(ax, 0.2, 0.7, 2.55, 1.12, "Mobile Driver App (Mới)\n11 màn hình (40 Jest)\neKYC • Radar • GPS 3s", TEAL, fs=7.8)

# Nginx Gateway
box(ax, 3.2, 1.55, 1.75, 2.95, "Nginx Proxy\n(100m RAM)\n\nCổng 80 / 443\nCloudflare SSL\nGiữ nguyên\nX-Forwarded-Proto\n/api/* & /ws*", DARK, fs=7.6)

# Tang Polyglot Services
box(ax, 5.45, 2.85, 3.15, 2.1, "Spring Boot 3.3.5 (Java 21)\n550m | -Xmx384M -Xss512k\n\n37 Ctrl • 56 Entities • OMS/WMS/TMS\n6 AI/RAG Modules • PayOS VietQR\nCORS Flex + JWT UTF-8/SHA-256", BLUE, fs=7.7)
box(ax, 5.45, 0.65, 3.15, 1.85, "Go Dispatch Service (Go 1.23)\n96m RAM | 17 Go files (39 Tests)\n\nRedis GEO 3->5->10km • Lock 2 lớp\nHotspots/Surge • /ws/driver • OSRM", TEAL, fs=7.7)

# Tang Ha tang & Cloud
box(ax, 9.2, 3.9, 2.75, 1.05, "PostgreSQL 15 (384m)\nRedis 7 GEO/Lock (128m)\nBind 127.0.0.1 + UFW", DARK, fs=7.7)
box(ax, 9.2, 2.45, 2.75, 1.05, "Apache Kafka 3.8 (550m)\nMinIO (320m) | Trần 2128m\nLog rotation 10m x 3", DARK, fs=7.7)
box(ax, 9.2, 1.0, 2.75, 1.05, "Dịch vụ Đám mây & AI\nGemini/OpenAI • OSRM\nPayOS • Cloudinary • R2", AMBER, fs=7.7)

for y in (4.36, 2.81, 1.26):
    arrow(ax, 2.75, y, 3.2, 3.0)
arrow(ax, 4.95, 3.45, 5.45, 3.9)
arrow(ax, 4.95, 2.45, 5.45, 1.55)
arrow(ax, 7.02, 2.5, 7.02, 2.85, color=BLUE, two_way=True)
arrow(ax, 8.6, 4.35, 9.2, 4.45, two_way=True)
arrow(ax, 8.6, 3.65, 9.2, 3.1, two_way=True)
arrow(ax, 8.6, 3.15, 9.2, 1.8, two_way=True)
arrow(ax, 8.6, 1.95, 9.2, 4.15, two_way=True)
arrow(ax, 8.6, 1.55, 9.2, 2.8)
arrow(ax, 8.6, 1.15, 9.2, 1.4)

ax.text(6.1, 0.18, "CI/CD GitHub Actions build 3 image -> SSH hardening (scripts/vps-harden.sh) -> Đồng bộ .env DB & Redis", ha="center", fontsize=8.4, style="italic", color="#475569")
fig.savefig(os.path.join(OUT, "fig2_tobe.png"), dpi=170, bbox_inches="tight")
plt.close(fig)


# ---- Hinh 3: He sinh thai AI Suite & Guardrails Go-Live ----
fig, ax = canvas(12.0, 5.3)
ax.text(6.0, 4.98, "Hệ sinh thái AI Suite Thực chiến & Lớp Kiểm soát An toàn (Tuần 5)", ha="center", fontsize=12.8, fontweight="bold", color=BLUE)

ai_cards = [
    ("1. OCR Vision\nẢnh hóa đơn/chat\nCtrl+V điền form\n(0 token khi gõ)", TEAL),
    ("2. Risk 3-Strike\nLịch sử SĐT / COD\nChấm 0-100 điểm\nTự bật OTP giao", BLUE),
    ("3. Dự báo ETA\nLịch sử PG 3 tầng\nOSRM + cao điểm\n+ hệ số thời tiết", TEAL),
    ("4. Surge & Radar\nCụm 1km Redis GEO\nTỷ lệ chờ / tài xế\nĐề xuất phụ thu", BLUE),
    ("5. Bot Tools Call\nGemini/OpenAI Tools\nĐa ý + RAG 63 tỉnh\nChặn Injection", TEAL),
    ("6. Copilot CSKH\nTóm tắt tracking\n+ RAG cho Support\nGợi ý phản hồi", BLUE),
]
for i, (txt, col) in enumerate(ai_cards):
    box(ax, 0.18 + i * 1.96, 2.68, 1.82, 1.75, txt, col, fs=7.5)
    arrow(ax, 1.09 + i * 1.96, 2.68, 1.09 + i * 1.96, 2.02)

box(ax, 0.22, 0.38, 5.6, 1.56, "Human-in-the-Loop & Phòng thủ AI:\n• PromptSecurityGuard lọc homoglyph, Base64, thẻ XML\n• Admin duyệt Surge; Support duyệt Copilot;\n  Shop kiểm tra lại form sau OCR Vision\n• Định giá & ETA không gọi LLM khi đang nhập form", RED, fs=7.7)
box(ax, 6.18, 0.38, 5.6, 1.56, "An toàn Vận hành VPS 4 GB & Go-Live:\n• Cổng nội bộ khóa 127.0.0.1 + UFW mở 22, 80, 443\n• Docker log rotation 10m x 3 bảo vệ 30 GB NVMe\n• Khóa bi quan 2 lớp (Redis SET NX + PG FOR UPDATE)\n• Tự đồng bộ password PG & giữ X-Forwarded-Proto", DARK, fs=7.7)

fig.savefig(os.path.join(OUT, "fig3_flow.png"), dpi=170, bbox_inches="tight")
plt.close(fig)
print("DIAGRAMS_FIXED_OK")
