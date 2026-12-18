# -*- coding: utf-8 -*-
exec(open(r"d:\My_Project\Logistics_research_project\documents4\_build\build_part1.py", encoding="utf-8").read())

# ===================== MỤC LỤC =====================
H3("CẤU TRÚC 9 NỘI DUNG BÁO CÁO NGHIÊN CỨU TUẦN 4")
table([1300, 8348], [
    ["Mục", "Nội dung trọng tâm Tuần 4"],
    ["Phần 01", "01. THÔNG TIN NGHIÊN CỨU"],
    ["Phần 02", "02. NGHIÊN CỨU CHUYÊN SÂU NGHIỆP VỤ"],
    ["Phần 03", "03. PHÂN TÍCH QUY TRÌNH HIỆN TẠI (AS-IS TRƯỚC TUẦN 4)"],
    ["Phần 04", "04. ĐỀ XUẤT QUY TRÌNH MỚI (TO-BE TRIỂN KHAI TUẦN 4)"],
    ["Phần 05", "05. PHÂN TÍCH LỢI THẾ QUY TRÌNH ĐỀ XUẤT"],
    ["Phần 06", "06. PHƯƠNG ÁN ỨNG DỤNG AI & TỰ ĐỘNG HÓA KỸ THUẬT"],
    ["Phần 07", "07. KẾT QUẢ THỰC NGHIỆM (XÁC MINH NGÀY 18/12/2026)"],
    ["Phần 08", "08. KẾ HOẠCH TIẾP THEO (HOÀN THIỆN & GO-LIVE)"],
    ["Phần 09", "09. TỰ ĐÁNH GIÁ"],
])

# ===================== 01 =====================
H1("01. THÔNG TIN NGHIÊN CỨU")
H2("1. Họ tên & Vai trò")
B("**Người thực hiện nghiên cứu & phát triển:** Nguyễn Công Hưởng")
B("**Vai trò trong dự án:** Solo Fullstack Lead, Microservices & AI Architect (nghiên cứu nghiệp vụ, thiết kế, lập trình Backend/Frontend/Mobile, viết test và kiểm chứng thực nghiệm).")
B("**Tài khoản quản trị & liên hệ:** admin_rikkei / huongcaoha1994@gmail.com")
B("**Kho mã nguồn & Hệ thống:** https://github.com/huongcaoha/Rikkei_Post | https://huongcaoha.site")
H2("2. Nghiệp vụ / lĩnh vực nghiên cứu trọng tâm Tuần 4")
P("Tiếp nối Tuần 3 (RBAC Dashboard, kế toán rút tiền, SonarQube), Tuần 4 đưa Rikkei_Post ra **hiện trường**: nhân viên bưu cục, bưu tá, tài xế dùng điện thoại để quét mã, thu tiền và giao hàng. Nghiên cứu tập trung vào 4 bài toán (tham chiếu Viettel Post — VTP):")
B("**1. Ứng dụng Mobile đa vai trò (Expo / React Native):** thiết kế app dùng chung Backend với Web, phân quyền màn hình theo 12 role, quét QR bằng camera, chụp ảnh POD/chữ ký, chấm công GPS, hàng đợi offline và thông báo đẩy.")
B("**2. Luồng tiền COD – cước ship – ví Shop:** làm rõ ai trả cước (SENDER/RECEIVER), khi nào shipper thu tiền, phí thu hộ COD 1%, bảng giá theo bậc khối lượng và thời gian giao dự kiến (ETA) để cảnh báo đơn quá hạn.")
B("**3. Kiểm soát đóng bao & quét mã (WMS/TMS):** chuẩn hóa mã quét từ QR URL, chặn đơn sai bưu cục/sai trạng thái/trùng bao, phạm vi quyền theo tỉnh và bưu cục; rà soát đối kháng (adversarial) để tìm lỗi nghiệp vụ.")
B("**4. Xác thực di động & hạ tầng:** Refresh Token xoay vòng, đăng ký Expo Push Token, upload media (POD/chữ ký) an toàn; chỉnh Docker Compose/Kafka để backend trong container và máy phát triển cùng kết nối được.")
H2("3. Tuần báo cáo & Giai đoạn nghiên cứu")
B("**Kỳ báo cáo:** Tuần 4 (12/12/2026 – 18/12/2026).")
B("**Tiến độ trên lộ trình 4 tuần:**")
table([1500, 4000, 1800, 2348], [
    ["Tuần", "Trọng tâm", "Thời gian", "Trạng thái 18/12/2026"],
    ["Tuần 1", "Khảo sát mô hình Viettel Post, 6 trụ cột bưu chính", "Đến 27/11", "Hoàn thành"],
    ["Tuần 1–2", "SRS, ERD, 7 phân hệ, RAG/AI Marketing, Backup R2", "25/11 – 02/12", "Hoàn thành"],
    ["Tuần 3", "Dashboard đa vai trò, kế toán rút tiền D/M/Y, SonarQube", "03/12 – 11/12", "Hoàn thành"],
    ["Tuần 4 (Kỳ này)", "Mobile Expo, COD/cước/ví, kiểm soát bao tải, Refresh Token & Push, Docker/Kafka", "12/12 – 18/12", "Hoàn thành phần lõi; các hạng mục hạ tầng nâng cao chuyển tiếp (Mục 08)"],
])

# ===================== 02 =====================
H1("02. NGHIÊN CỨU CHUYÊN SÂU NGHIỆP VỤ")
H2("1. Nội dung nghiệp vụ đã nghiên cứu trong Tuần 4")
B("**1. Ai trả cước, ai thu tiền, tiền về ví nào.** Một đơn có thể rơi vào 4 tổ hợp: (COD > 0 hoặc COD = 0) × (SENDER trả cước hoặc RECEIVER trả cước). Mỗi tổ hợp quyết định số tiền shipper thu ở tay khách, số tiền cộng vào ví Shop và số tiền kế toán đối soát. Nếu không chuẩn hóa, shipper nộp thiếu/thừa và ví Shop sai.")
B("**2. Phí thu hộ COD và bảng giá bậc khối lượng.** Phí COD tính theo tỷ lệ cấu hình (`codFeePercentRate` mặc định 1%) và lưu vào đơn (`codFee`). Bảng giá bổ sung các bậc ≤250g, ≤1000g, ≤1500g, ≤2000g và thời gian giao tối thiểu (`estimatedDeliveryMinHours`) để sinh ETA cho từng đơn.")
B("**3. Mã quét thực tế rất “bẩn”.** Camera điện thoại thường đọc ra URL hoặc JSON thay vì mã thuần. Cần một chuẩn hóa chung (`TrackingCodeUtil`) cho tiền tố RKP/BAG/DSP/MNF, đồng thời chặn mã trống, mã trùng trong cùng lô và chữ hoa/thường.")
B("**4. Quyền theo địa bàn.** Quản lý chi nhánh chỉ thao tác trong tỉnh; điều phối/nhân viên kho chỉ thao tác trong bưu cục được gán; tài xế chỉ thấy bảng kê của mình. Rà soát cho thấy nhiều nhánh code rơi về quyền mặc định, cần chặn tường minh.")
B("**5. Vận hành di động.** Mạng yếu tại hiện trường ⇒ cần hàng đợi offline; token hết hạn giữa ca ⇒ cần Refresh Token xoay vòng; sự kiện quan trọng (đơn quá hạn, duyệt lương) ⇒ cần Push Notification.")

H2("2. Đối tượng, quy tắc, dữ liệu và các tình huống nghiệp vụ Tuần 4")
H3("2.1. Ma trận thu tiền COD / cước (ShipperServiceImpl)")
table([2300, 2300, 2524, 2524], [
    ["Tình huống", "Shipper thu của khách", "Ví Shop nhận", "Ghi chú kiểm soát"],
    ["COD > 0, SENDER trả cước", "COD", "COD − tiền ship", "Bắt buộc xác nhận đã thu trước khi DELIVERED"],
    ["COD > 0, RECEIVER trả cước", "COD + tiền ship", "Nguyên COD (không bị trừ)", "Cước cộng vào tiền shipper phải nộp"],
    ["COD = 0, SENDER trả cước", "Thu tiền ship tại Shop lúc lấy hàng", "—", "Chưa xác nhận thu ⇒ chặn quét lấy hàng; đã thu ⇒ cộng vào tiền thu trong ngày kể cả sau nhập kho"],
    ["COD = 0, RECEIVER trả cước", "Tiền ship khi giao", "—", "Bảng kê đối soát không trừ cước đơn RECEIVER"],
])
H3("2.2. Dữ liệu mới / mở rộng")
table([2600, 7048], [
    ["Thực thể", "Trường / ý nghĩa"],
    ["`Order`", "`codFee`; `isPickupFeeCollected`, `pickupFeeCollectedByShipperId`, `pickupFeeCollectedAt` (dấu vết thu ship tại Shop); ETA giao dự kiến"],
    ["`PricingPolicy`", "`codFeePercentRate` (mặc định 0.01 = 1%)"],
    ["`PricingMatrix`", "`priceUpTo250g`, `priceUpTo1000g`, `priceUpTo1500g`, `priceUpTo2000g`, `estimatedDeliveryMinHours`"],
    ["`RefreshToken` (mới)", "Refresh Token 30 ngày, xoay vòng, thu hồi/hết hạn bị từ chối"],
    ["`UserDeviceToken` (mới)", "Expo Push Token theo người dùng/thiết bị phục vụ `NotificationService`"],
])
H3("2.3. Quy tắc kiểm soát đóng bao & điều vận (MasterBagServiceImpl, DispatchServiceImpl)")
B("`createBag` / `addItemToBag`: từ chối đơn khác bưu cục xuất phát của bao, đơn chưa có bưu cục (`assignedPostOfficeId` = null), đơn sai trạng thái, đơn đang nằm trong bao khác chưa cắt chì, mã trùng trong cùng lô (kể cả dạng QR URL), danh sách mã toàn khoảng trắng.")
B("`hubScanInbound`: không còn “fallback về kho 1L”; nếu thiếu `hubWarehouseId` thì dùng bưu cục của nhân viên, không có thì từ chối.")
B("`unsealBag`: chỉ cho cắt chì bao SEALED tại điểm đi hoặc ARRIVED_AT_HUB tại điểm đến.")
B("`createDispatchOrder`: BRANCH_MANAGER chỉ tạo lệnh trong tỉnh mình; `driverLoadBag` chuẩn hóa mã bao từ QR URL; giữ nguyên tham chiếu collection để không vi phạm Hibernate `orphanRemoval`.")
B("`completeReturn`: chặn hoàn khi DELIVERY_FAILED < 3 lần hoặc đơn ở CREATED/DELIVERED; chỉ cho RETURNING và AT_SORTING_HUB ≥ 3 lần.")

H2("3. Kiến thức chuyên môn đã làm chủ & Nguồn minh chứng")
B("**Tách bạch dòng tiền theo bên trả cước:** biết thiết kế để cùng một đơn có thể đối soát đúng cho cả shipper (tiền mặt), Shop (ví) và kế toán (bảng kê).")
B("**Rà soát đối kháng (adversarial probing):** viết test cố tình khai thác lỗ hổng nghiệp vụ (BUG-1…BUG-5) trước khi sửa, thay vì chỉ test đường thuận.")
B("**Kiến trúc di động:** Expo Router, SecureStore, NetInfo, camera, location, push; tách logic thuần (`roles.ts`, `cashCalculator.ts`, `warehouseFilter.ts`) để kiểm thử bằng Jest.")
B("**Minh chứng mã nguồn:**")
B("Commit: `5b5e54a` (15/12), `7218317` (16/12), `2678478` (16/12), `a83dc8c` (16/12), `ee62f17` (17/12).")
B("Backend: `ShipperServiceImpl`, `PricingServiceImpl`, `OrderServiceImpl`, `MasterBagServiceImpl`, `DispatchServiceImpl`, `AuthServiceImpl`, `NotificationServiceImpl`, `MediaController`, `TrackingCodeUtil`.")
B("Web: `MasterBagPage.tsx`, `PricingManagementPage.tsx`, `OrdersListPage.tsx`, `ContinuousScannerModal.tsx`, `App.tsx`. Mobile: thư mục `mobile/src/app` (43 màn hình).")

# ===================== 03 =====================
H1("03. PHÂN TÍCH QUY TRÌNH HIỆN TẠI (AS-IS TRƯỚC TUẦN 4)")
H2("1. Mô tả quy trình trước khi nâng cấp Tuần 4")
P("Đến hết Tuần 3 (11/12/2026), hệ thống Web đã đủ luồng tạo đơn, đóng bao, điều vận, lương 3P, dashboard theo vai trò và kế toán. Tuy vậy còn 4 điểm nghẽn:")
B("**1. Chỉ có giao diện Web.** Bưu tá, tài xế và nhân viên kho làm việc ngoài hiện trường nên thao tác quét/thu tiền/chụp POD bất tiện, không có thông báo đẩy, không hoạt động tốt khi mạng yếu.")
B("**2. Luồng tiền COD và cước chưa tách theo bên trả.** Đơn COD = 0 nhưng Shop trả cước chưa có cơ chế thu tại lúc lấy hàng; phí COD chưa được lưu theo đơn; bảng giá chưa có các bậc khối lượng nhỏ; chưa có ETA nên không cảnh báo được đơn quá hạn.")
B("**3. Kiểm tra đầu vào khi đóng bao còn lỏng.** Một số nhánh cho phép đơn sai bưu cục, mã trùng/chuỗi trắng, quét nhập kho không có bưu cục gán (fallback kho mặc định), hoặc quản lý chi nhánh khác tỉnh tạo lệnh điều vận.")
B("**4. Hạ tầng dev/prod chưa đồng nhất.** Kafka chỉ có một listener nên backend trong container và ứng dụng chạy trên máy host không cùng kết nối được; Compose còn mount `init_db.sql` thủ công và truyền biến bí mật lẫn trong file.")
H2("2. Sơ đồ quy trình bất cập trước Tuần 4 (As-Is)")
IMGP(IMG + r"\fig1_asis.png", "Hình 1: Hiện trạng bất cập trước Tuần 4 (chỉ Web, tiền COD/cước chưa tách bạch, kiểm tra bao tải lỏng, hạ tầng chưa đồng nhất)", 6.4)
H2("3. Những bất cập, hạn chế")
table([2200, 3900, 3548], [
    ["Khía cạnh trước Tuần 4", "Bất cập cụ thể", "Rủi ro vận hành"],
    ["Kênh làm việc hiện trường", "Không có app di động; không push; không offline.", "Nhập liệu trễ, quên thao tác, mất dữ liệu khi mất mạng."],
    ["Tiền COD & cước", "Thiếu thu ship lúc lấy hàng; chưa tách SENDER/RECEIVER; chưa có `codFee`.", "Shipper nộp sai tiền; ví Shop cộng/trừ sai; khó đối soát."],
    ["Đóng bao & quét mã", "Không chuẩn hóa QR URL; thiếu kiểm tra bưu cục/trạng thái/trùng.", "Bao sai hàng, hàng thất lạc, bao rỗng bị niêm phong."],
    ["Phân quyền địa bàn", "Một số nhánh rơi về quyền mặc định (`findByMerchantId`, fallback kho 1).", "Nhân viên thao tác ngoài phạm vi, lộ dữ liệu."],
    ["Hạ tầng", "Kafka 1 listener; bí mật cấu hình lẫn trong compose.", "Lỗi kết nối khi chạy hỗn hợp; rủi ro lộ cấu hình."],
])

# ===================== 04 =====================
H1("04. ĐỀ XUẤT QUY TRÌNH MỚI (TO-BE TRIỂN KHAI TUẦN 4)")
H2("1. Mục tiêu cải tiến Tuần 4")
B("**1. Một Backend – hai kênh:** Web và Mobile dùng chung API; Mobile ưu tiên thao tác hiện trường (quét, thu tiền, POD, chấm công, chat AI).")
B("**2. Tiền đúng người – đúng thời điểm:** mọi tổ hợp COD/cước có công thức rõ ràng, kiểm thử tự động và dấu vết thu ship.")
B("**3. Chặn lỗi từ cửa vào:** chuẩn hóa mã quét, kiểm tra bưu cục/trạng thái/trùng/phạm vi quyền trước khi ghi dữ liệu.")
B("**4. Phiên đăng nhập bền & thông báo tức thời:** Refresh Token xoay vòng, Push Notification, cảnh báo đơn quá hạn.")
H2("2. Mô tả quy trình mới (To-Be)")
B("**Bước 1 — Tạo đơn:** tính cước theo bậc khối lượng, cộng phí COD 1%, sinh ETA từ `estimatedDeliveryMinHours` và lưu vào đơn (web `CreateOrderPage`, mobile `orders/create`).")
B("**Bước 2 — Lấy hàng:** bưu tá quét QR; nếu đơn 0 COD và Shop trả cước thì phải xác nhận đã thu ship, hệ thống ghi `isPickupFeeCollected`/người thu/thời điểm; chưa xác nhận ⇒ chặn quét.")
B("**Bước 3 — Đóng bao & nhập kho:** nhân viên quét mã (đã chuẩn hóa qua `TrackingCodeUtil`), hệ thống kiểm tra bưu cục, trạng thái, trùng mã, bao đang mở; tài xế quét tải bao theo lệnh điều vận.")
B("**Bước 4 — Giao hàng & nộp tiền:** shipper xác nhận đã thu tiền hàng/ship trước khi DELIVERED; ví Shop cộng theo ma trận SENDER/RECEIVER; shipper nộp tiền ca qua `cash-submit`.")
B("**Bước 5 — Giám sát:** quản lý bưu cục nhận danh sách đơn quá ETA chưa hoàn tất; sự kiện quan trọng gửi Push tới thiết bị đã đăng ký.")
H2("3. Sơ đồ kiến trúc To-Be Tuần 4")
IMGP(IMG + r"\fig2_tobe.png", "Hình 2: Kiến trúc To-Be Tuần 4 — Web và Mobile dùng chung Backend, Kafka 2 listener", 6.4)
IMGP(IMG + r"\fig3_flow.png", "Hình 3: Luồng thu tiền COD / cước và kiểm soát bao tải", 6.4)
H2("4. Các điểm thay đổi so với trước Tuần 4")
table([2300, 3400, 3948], [
    ["Hạng mục", "Trước Tuần 4", "Sau nâng cấp Tuần 4"],
    ["Kênh làm việc", "Chỉ Web", "Thêm app Mobile Expo: 43 màn hình, phân quyền theo role"],
    ["Đơn hàng", "Chưa có `codFee`, ETA", "Lưu `codFee` 1% và ETA; cảnh báo đơn quá hạn cho quản lý bưu cục"],
    ["Thu tiền ship tại Shop", "Chưa có", "Xác nhận thu khi quét lấy hàng, lưu người thu/thời điểm"],
    ["Bảng giá", "Chưa có bậc khối lượng nhỏ", "Thêm bậc 250g/1000g/1500g/2000g và thời gian giao tối thiểu"],
    ["Quét mã", "Nhận chuỗi thô", "`TrackingCodeUtil` chuẩn hóa từ QR URL/JSON/chuỗi thô"],
    ["Xác thực", "Chỉ Access JWT", "Thêm Refresh Token 30 ngày xoay vòng + Expo Push Token"],
    ["Kafka/Compose", "1 listener, mount init_db.sql", "2 listener (29092 nội bộ / 9092 host), `init: true`, bí mật truyền qua môi trường"],
])

# ===================== 05 =====================
H1("05. PHÂN TÍCH LỢI THẾ QUY TRÌNH ĐỀ XUẤT")
H2("1. Những điểm mạnh nổi bật")
B("**1. Logic tiền nằm ở Backend, Mobile chỉ hiển thị.** Công thức thu/trả chỉ có một nguồn (`ShipperServiceImpl`, có bản kiểm thử), `cashCalculator.ts` trên Mobile dùng để hiển thị và được kiểm thử riêng nên Web/Mobile không lệch số.")
B("**2. Fail-fast ở cửa vào.** Việc chặn đơn sai bưu cục/trạng thái/trùng mã xảy ra trước khi ghi `BagItem`, tránh dữ liệu bẩn phải sửa tay.")
B("**3. Có test chứng minh lỗi và bản vá.** Các probe BUG-1…BUG-5 được viết dưới dạng test, nên mỗi lỗi nghiệp vụ đã sửa đều có hồi quy tự động.")
H2("2. Giá trị cải thiện")
B("**Vận hành:** bưu tá/tài xế/kho thao tác ngay tại hiện trường, nhận thông báo, ít sai sót khi nhập thủ công.")
B("**Tài chính:** đối soát COD – cước minh bạch; có dấu vết ai thu ship, khi nào.")
B("**An toàn dữ liệu:** quyền theo tỉnh/bưu cục được chặn tường minh; phiên đăng nhập có thể thu hồi.")
H2("3. So sánh hiệu quả định lượng Tuần 3 vs. Tuần 4")
NOTE("Nguyên tắc minh bạch: số liệu Tuần 4 được đo trực tiếp ngày 18/12/2026 (Gradle test --rerun-tasks, Jest, đếm file mã nguồn, git diff). Số liệu Tuần 3 lấy từ báo cáo Tuần 3.")
table([3000, 2000, 2200, 2448], [
    ["Tiêu chí đo lường", "Cuối Tuần 3 (11/12)", "Cập nhật Tuần 4 (18/12)", "Ghi chú xác minh"],
    ["Backend JUnit Suites / Tests", "15 / 52", "`%s` / `%s`" % (BE_SUITES, BE_TESTS), "Chạy lại `gradlew test --rerun-tasks`"],
    ["Mobile Jest Suites / Tests", "Chưa có app", "`9` / `59`", "`npx jest`, 100% PASS"],
    ["Màn hình Mobile", "0", "`43`", "Đếm `mobile/src/app/**/*.tsx`"],
    ["REST Controllers (đếm file)", "32", "`33`", "Thêm `MediaController`, `NotificationController`"],
    ["Test class Backend mới", "—", "`5`", "Adversarial, BagValidation, MobileSupport, OverduePricing, ShipperCashFlow"],
    ["Thay đổi mã nguồn (từ `2987a3e`)", "—", "184 files, +56,186 / −3,423", "`git diff --shortstat`, gồm cả lockfile & tài liệu"],
])
H2("4. Rủi ro và hạn chế còn tồn tại")
B("**1.** Hệ thống Web vẫn chạy qua Cloudflare Tunnel từ máy cá nhân; chưa có VPS nên chưa thể nghiệm thu go-live thực địa.")
B("**2.** App Mobile mới được kiểm thử bằng Jest (logic thuần); chưa có kiểm thử giao diện tự động và chưa phát hành bản build qua EAS lên cửa hàng ứng dụng.")
B("**3.** Chưa đo tải (load test), chưa diễn tập khôi phục R2, chưa nâng cấp pgvector HNSW; các mục này là tồn đọng từ kế hoạch Tuần 4 trong báo cáo Tuần 3 và chuyển sang giai đoạn tiếp theo.")
B("**4.** Chưa rà soát lại 27 Security Hotspots trên SonarQube UI sau các thay đổi lớn của Tuần 4 (commit `ee62f17` sửa 77 file).")

# ===================== 06 =====================
H1("06. PHƯƠNG ÁN ỨNG DỤNG AI & TỰ ĐỘNG HÓA KỸ THUẬT")
H2("1. Các công đoạn ứng dụng AI & tự động hóa trong Tuần 4")
table([700, 2400, 3300, 3248], [
    ["STT", "Công đoạn", "Vấn đề giải quyết", "Bằng chứng kỹ thuật"],
    ["1", "AI Chat trên Mobile", "Hiển thị câu trả lời AI dài, markdown lẫn ký tự thừa, tràn layout.", "Commit `a83dc8c`; `ai/chat.tsx`; test `formatAiText.test.ts`"],
    ["2", "Đọc/nghe & UX hiện trường", "Hỗ trợ giọng nói (`expo-speech`), xác thực sinh trắc (`expo-local-authentication`).", "Phụ thuộc trong `mobile/package.json`"],
    ["3", "Rà soát đối kháng bằng AI Agent", "Dùng agent đóng vai “kẻ phá” để sinh probe tìm lỗi phân quyền/đóng bao, sau đó người xác nhận và chuyển thành test.", "`BackendAdversarialProbesTest`, `BagValidationAndRoleAuditAcceptanceTest`"],
    ["4", "Sinh code & test có kiểm duyệt", "Dùng bộ kỹ năng `superpowers` (spec → plan → test → verify); mọi thay đổi phải chạy lại toàn bộ test.", "Backend và Mobile test đều chạy lại ngày 18/12/2026"],
    ["5", "Tự động hóa cảnh báo", "Đơn quá ETA tự động vào danh sách cảnh báo quản lý; thông báo đẩy khi có sự kiện.", "`OrderOverdueAndPricingTest`, `NotificationServiceImpl`"],
])
H2("2. Kiến trúc đảm bảo an toàn khi dùng AI hỗ trợ lập trình")
B("AI chỉ đề xuất; thay đổi chỉ được chấp nhận khi test tự động và build thành công.")
B("Không để AI quyết định số tiền: mọi công thức tiền nằm trong service có unit test.")
H2("3. Cơ chế kiểm soát của con người (Human-in-the-Loop)")
B("**Tiền:** shipper phải xác nhận đã thu tiền trước DELIVERED; kế toán đối soát bảng kê và duyệt rút tiền (không tự chuyển khoản).")
B("**Bao tải/điều vận:** nhân viên quét và niêm phong; hệ thống chỉ chặn sai, không tự sửa dữ liệu.")
B("**Mã nguồn:** các phát hiện từ agent đều được con người đọc, xác nhận trước khi sửa.")

# ===================== 07 =====================
H1("07. KẾT QUẢ THỰC NGHIỆM (XÁC MINH NGÀY 18/12/2026)")
H2("1. Thành phần đã triển khai & cập nhật trong Tuần 4")
B("**Backend** (`Java 21` + `Spring Boot 3.3.5`): thêm `MediaController`, `NotificationController`, `RefreshToken`, `UserDeviceToken`, `TrackingCodeUtil`; mở rộng `ShipperServiceImpl` (~719 dòng thay đổi), `OrderServiceImpl`, `PricingServiceImpl`, `MasterBagServiceImpl`, `DispatchServiceImpl`, `AuthServiceImpl`.")
B("**Frontend Web** (`React 18` + `TypeScript` + `Vite` + `Ant Design`): cập nhật `MasterBagPage`, `PricingManagementPage`, `OrdersListPage`, `ShipperPortalPage`, `HubPayrollApprovalPage`, `ContinuousScannerModal`, `App.tsx`, `AppLayout.tsx`.")
B("**Mobile** (`Expo ~58`, `React Native 0.88.2`, `React 19.3`, `expo-router`): 43 màn hình gồm xác thực/OTP, dashboard, quét kho (`wms/bags`, `wms/sorting-scanner`), shipper (`scanner`, `pod`, `failure`, `cash-submit`, `return-proof`), TMS (`manifests`, `trucks`, `route-optimizer`), kế toán, vật tư, lương, chấm công, AI chat, tra cứu công khai.")
B("**Hạ tầng:** `docker-compose.yml` (Kafka 2 listener, `init: true`, bí mật qua môi trường, image MinIO `pgsty/minio`, `build` context cho backend).")
H2("2. Công đoạn đã chạy thử & Kịch bản kiểm thử")
table([3000, 4200, 2448], [
    ["Hạng mục kiểm chứng", "Phạm vi & phương pháp", "Lệnh / Thời điểm"],
    ["1. Backend unit & integration", "Chạy lại toàn bộ suites, gồm 5 suite mới: ShipperCashFlowAndWalletSettlement, BagValidationAndRoleAuditAcceptance, BackendAdversarialProbes, MobileBackendSupport, OrderOverdueAndPricing.", "`cd backend; .\\gradlew.bat test --rerun-tasks --no-daemon` (18/12/2026)"],
    ["2. Mobile unit test", "9 suite: cashCalculator, bagValidationAndRoles, warehouseFilter, offlineQueue, tokenStorage, formatAiText, safeAreaAndNavigation, phase3BillingAndRoles, phase4Completeness.", "`cd mobile; npx jest` (18/12/2026)"],
    ["3. Rà soát đối kháng", "Probe PASS: createBag chống trùng hoa/thường; addItemToBag chặn khác tỉnh/sai bưu cục; manifest chỉ hiển thị cho tài xế sở hữu. Probe lỗi (BUG-1…5) được sửa và giữ làm hồi quy.", "Commit `ee62f17` (17/12/2026)"],
])
H2("3. Kết quả thực tế ghi nhận")
H3("3.1. Backend (18/12/2026)")
B("Trạng thái: `BUILD SUCCESSFUL`; tổng hợp từ `backend/build/test-results/test/TEST-*.xml`: `%s` suites, `%s` test cases, failures = 0, errors = 0." % (BE_SUITES, BE_TESTS))
B("Bao phủ nghiệp vụ mới: thu ship tại Shop (0 COD + SENDER) có/không xác nhận; giao hàng có COD với SENDER/RECEIVER; bảng kê đối soát tôn trọng bên trả cước; Refresh Token hợp lệ/hết hạn/thu hồi; đăng ký Expo Push; upload POD/chữ ký whitelist thư mục; `TrackingCodeUtil`; tạo đơn lưu ETA & `codFee` 1%; cảnh báo quá hạn cho quản lý bưu cục.")
H3("3.2. Mobile (18/12/2026)")
B("`Test Suites: 9 passed, 9 total`; `Tests: 59 passed, 59 total`; thời gian 193.9 s. Jest cảnh báo một worker không thoát sạch (timer chưa `unref`), chưa ảnh hưởng kết quả — ghi nhận để xử lý.")
H3("3.3. Chuỗi commit Tuần 4")
table([1300, 1500, 6848], [
    ["Commit", "Ngày", "Nội dung"],
    ["`5b5e54a`", "15/12", "Sửa Docker Compose: Kafka 2 listener, bỏ mount init_db.sql, bí mật qua môi trường"],
    ["`7218317`", "16/12", "Logic tạo đơn & thu COD: ETA, codFee, bậc giá, dòng tiền shipper (39 file, +5,081/−300)"],
    ["`2678478`", "16/12", "Đưa ứng dụng Mobile Expo vào repo (85 file mobile)"],
    ["`a83dc8c`", "16/12", "Sửa layout và hiển thị văn bản Chat AI"],
    ["`ee62f17`", "17/12", "Sửa luồng shipper/quét QR đơn, kiểm soát đóng bao, vai trò (77 file, +6,446/−901)"],
])
H2("4. Link sản phẩm")
table([2700, 4400, 2548], [
    ["Thành phần", "Đường dẫn / Liên kết", "Trạng thái"],
    ["Kho mã nguồn GitHub", "https://github.com/huongcaoha/Rikkei_Post", "Backend, Web, Mobile, SQL, tài liệu"],
    ["Web Production", "https://huongcaoha.site", "Chỉ truy cập được khi máy chạy dự án (Cloudflare Tunnel, chưa có VPS)"],
    ["Báo cáo Tuần 4", "documents4/Bao_Cao_Nghien_Cuu_Tuan_4_Rikkei_Post.docx", "Định dạng Word"],
    ["Mobile app", "thư mục `mobile/`", "Chạy bằng `npx expo start`; chưa phát hành store"],
])
H2("5. Những vấn đề cần cải tiến sang giai đoạn tiếp theo")
B("Thuê VPS, đưa Compose lên môi trường thật, bổ sung kiểm thử tự động trong pipeline (hiện `deploy.yml` mới build & push image).")
B("Build bản preview bằng EAS (APK) để thử nghiệm với bưu tá thật; bổ sung test giao diện Mobile.")
B("Hoàn tất các hạng mục tồn đọng: rà soát Security Hotspots, pgvector HNSW, load test, diễn tập khôi phục R2.")

# ===================== 08 =====================
H1("08. KẾ HOẠCH TIẾP THEO (HOÀN THIỆN & GO-LIVE)")
H2("1. Đối chiếu kế hoạch Tuần 4 đã nêu ở báo cáo Tuần 3")
table([3300, 1700, 4648], [
    ["Hạng mục dự kiến (báo cáo Tuần 3)", "Trạng thái", "Ghi chú"],
    ["T4-01 Nghiệm thu Security Hotspots & N+1", "Chưa làm", "Ưu tiên chuyển tiếp; cần chạy lại SonarQube sau thay đổi lớn"],
    ["pgvector HNSW & AI Intent Classifier", "Chưa làm", "RAG vẫn tính tương đồng trong bộ nhớ JVM"],
    ["T4-02..04 CI/CD & hardening VPS", "Một phần", "`deploy.yml` đã có từ 25/11; chưa chặn merge theo test, chưa có VPS"],
    ["T4-05 Diễn tập khôi phục R2", "Một phần", "Có `scripts/restore-db.sh`; chưa chạy diễn tập có đo RTO"],
    ["T4-06 Load test 300–500 VU", "Chưa làm", "Chưa có kịch bản k6/JMeter"],
    ["Hạng mục phát sinh: Mobile, COD/cước, bao tải, Refresh Token, Push", "Hoàn thành", "Thay đổi ưu tiên vì nhu cầu hiện trường (Mục 07)"],
])
H2("2. Hạng mục đề xuất tiếp theo")
table([700, 3000, 4448, 1500], [
    ["STT", "Hạng mục", "Mô tả kỹ thuật", "Ưu tiên"],
    ["1", "Chạy lại SonarQube & Hotspots", "Quét lại sau `ee62f17`, đánh dấu Safe/Fixed trên UI, rà N+1 ở dashboard và bao tải.", "Cao"],
    ["2", "CI chặn merge", "Workflow chạy `gradlew test`, `npm run build`, `npx jest` trước khi build image.", "Cao"],
    ["3", "Build EAS preview & thử nghiệm hiện trường", "APK nội bộ cho shipper/kho; ghi nhận lỗi UX và độ trễ quét.", "Cao"],
    ["4", "Load test & tối ưu truy vấn", "k6 300–500 VU cho dashboard, quét kho, tạo đơn; đo P95.", "Trung bình"],
    ["5", "pgvector HNSW & DR drill", "Chuyển tìm kiếm tri thức sang pgvector; đo RTO khôi phục từ R2.", "Trung bình"],
])
H2("3. Sản phẩm đầu ra cam kết")
B("Báo cáo SonarQube sau Tuần 4 (0 Bugs, 0 Vulnerabilities, Hotspots đã xử lý).")
B("Workflow CI có bước test; bản APK preview; biên bản thử nghiệm hiện trường.")
B("Báo cáo load test và biên bản diễn tập phục hồi dữ liệu.")

# ===================== 09 =====================
H1("09. TỰ ĐÁNH GIÁ")
H2("1. Nội dung đã làm chủ trong Tuần 4")
B("**1.** Thiết kế luồng tiền COD/cước theo bên trả với đầy đủ tổ hợp và test tương ứng.")
B("**2.** Xây dựng và kiểm thử ứng dụng Mobile Expo dùng chung Backend với Web (43 màn hình, 59 test PASS).")
B("**3.** Rà soát đối kháng để tìm và vá lỗ hổng nghiệp vụ đóng bao, quyền theo địa bàn.")
B("**4.** Xác thực di động (Refresh Token xoay vòng), Push Notification, upload media an toàn, chỉnh Docker/Kafka.")
H2("2. Giá trị mới tạo ra")
B("Đưa hệ thống từ công cụ văn phòng thành công cụ dùng được ở hiện trường.")
B("Giảm rủi ro sai tiền và sai bao tải bằng ràng buộc ở Backend có kiểm thử.")
H2("3. Vấn đề chưa giải quyết")
B("Chưa có VPS và chưa có số liệu tải thực tế; chưa chạy diễn tập khôi phục dữ liệu.")
B("Chưa rà soát lại SonarQube sau thay đổi lớn; chưa phát hành bản build Mobile qua EAS.")
B("RAG vẫn dùng so khớp vector trong bộ nhớ JVM.")
H2("4. Hiện trạng chi phí Tuần 4")
P("Các dịch vụ đang dùng (Cloudflare R2/Tunnel, Cloudinary, Gmail SMTP, PayOS sandbox, SonarQube Community cục bộ, Expo Go khi phát triển) vẫn ở mức Free Tier/chạy cục bộ nên chi phí phát sinh thêm trong Tuần 4 là `0 VNĐ` theo cấu hình hiện tại. Khi thuê VPS và chạy pilot, dự toán tham khảo vẫn như Mục 4.2 của báo cáo Tuần 3 (khoảng 0,9 triệu VNĐ/tháng cho load test và 3,3–4,7 triệu VNĐ/tháng cho pilot); đây là ước tính, không phải số đã chi.")

# ===================== Footer & lưu =====================
for sec in d.sections:
    for p in sec.footer.paragraphs:
        for r in p.runs:
            if "Tuần 3" in r.text or "03/12" in r.text:
                r.text = r.text.replace("Tuần 3", "Tuần 4").replace("03/12 – 11/12/2026", "12/12 – 18/12/2026")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
d.save(OUT)
print("saved", OUT)
