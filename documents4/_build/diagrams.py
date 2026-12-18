import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
import os

OUT = os.path.dirname(os.path.abspath(__file__))
BLUE, RED, TEAL, DARK = "#1F4E78", "#B91C1C", "#0F766E", "#1E293B"


def box(ax, x, y, w, h, text, fc, tc="white", fs=9):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.12", fc=fc, ec="none"))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", color=tc, fontsize=fs, wrap=True, fontweight="bold")


def arrow(ax, x1, y1, x2, y2, color="#475569"):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>", mutation_scale=14, color=color, lw=1.6))


def canvas(w=11, h=5):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w)
    ax.set_ylim(0, h)
    ax.axis("off")
    return fig, ax


# ---- Hình 1: As-Is ----
fig, ax = canvas(11, 4.6)
ax.text(5.5, 4.3, "Hiện trạng trước Tuần 4 (As-Is)", ha="center", fontsize=13, fontweight="bold", color=BLUE)
items = [
    ("Chỉ có Web\nShipper/Tài xế/Kho\nkhông thao tác tại hiện trường", RED),
    ("Phí COD & cước ship\nchưa tách bạch\nai trả – ai thu – ví nào nhận", RED),
    ("Quét mã bao/đơn\nchưa kiểm tra bưu cục,\ntrạng thái, mã QR dạng URL", RED),
    ("Docker/Kafka\nchỉ 1 listener;\nđơn quá hạn chưa cảnh báo", RED),
]
for i, (t, c) in enumerate(items):
    box(ax, 0.2 + i * 2.7, 2.0, 2.5, 1.7, t, c, fs=8.5)
    arrow(ax, 1.45 + i * 2.7, 2.0, 5.5, 1.1)
box(ax, 3.6, 0.3, 3.8, 0.8, "Rủi ro: sai tiền – sai kho – sai tiến độ", DARK, fs=10)
fig.savefig(os.path.join(OUT, "fig1_asis.png"), dpi=170, bbox_inches="tight")
plt.close(fig)

# ---- Hình 2: To-Be kiến trúc ----
fig, ax = canvas(11, 5.2)
ax.text(5.5, 4.9, "Kiến trúc To-Be Tuần 4: Web + Mobile dùng chung một Backend", ha="center", fontsize=13, fontweight="bold", color=BLUE)
box(ax, 0.2, 3.3, 2.3, 1.0, "Web ReactJS\n(Vite + Ant Design)", BLUE)
box(ax, 0.2, 1.8, 2.3, 1.0, "Mobile Expo\n(43 màn hình, 12 role)", TEAL)
box(ax, 0.2, 0.3, 2.3, 1.0, "Expo Push\nOffline queue", TEAL)
box(ax, 3.6, 1.6, 3.0, 2.8, "Spring Boot 3.3.5 (Java 21)\n\nAuth + Refresh Token\nPricing / COD fee\nShipper cash & ví\nMasterBag validation\nNotification / Media", BLUE, fs=9)
box(ax, 7.8, 3.4, 3.0, 0.9, "PostgreSQL 15 + Redis 7", DARK)
box(ax, 7.8, 2.2, 3.0, 0.9, "Kafka (2 listener: 29092 / 9092)", DARK)
box(ax, 7.8, 1.0, 3.0, 0.9, "R2 + MinIO + Cloudinary", DARK)
for y in (3.8, 2.3, 0.8):
    arrow(ax, 2.5, y, 3.6, 3.0 if y > 2 else 2.0)
for y in (3.85, 2.65, 1.45):
    arrow(ax, 6.6, 3.0, 7.8, y)
fig.savefig(os.path.join(OUT, "fig2_tobe.png"), dpi=170, bbox_inches="tight")
plt.close(fig)

# ---- Hình 3: Luồng tiền COD & kiểm soát ----
fig, ax = canvas(11, 5.0)
ax.text(5.5, 4.7, "Luồng thu tiền COD / cước & kiểm soát bao tải (Tuần 4)", ha="center", fontsize=13, fontweight="bold", color=BLUE)
steps = ["Tạo đơn\ntính cước + COD 1%\n+ ETA", "Lấy hàng\n0 COD & Shop trả ship\n=> xác nhận thu ship", "Đóng bao\nkiểm tra bưu cục,\ntrạng thái, trùng mã", "Giao hàng\nxác nhận đã thu\ntrước DELIVERED", "Đối soát ví\nSENDER: COD - ship\nRECEIVER: nguyên COD"]
cols = [BLUE, TEAL, BLUE, TEAL, DARK]
for i, (t, c) in enumerate(zip(steps, cols)):
    box(ax, 0.1 + i * 2.15, 2.6, 1.95, 1.5, t, c, fs=8)
    if i < 4:
        arrow(ax, 2.05 + i * 2.15, 3.35, 2.25 + i * 2.15, 3.35)
box(ax, 0.6, 0.5, 4.0, 1.2, "Human-in-the-loop:\nShipper xác nhận thu tiền,\nKế toán đối soát bảng kê", RED, fs=9)
box(ax, 5.6, 0.5, 4.8, 1.2, "Cảnh báo đơn quá hạn dự kiến giao\n-> Quản lý bưu cục + Push Notification", RED, fs=9)
fig.savefig(os.path.join(OUT, "fig3_flow.png"), dpi=170, bbox_inches="tight")
plt.close(fig)
print("ok")
