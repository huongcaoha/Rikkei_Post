# TÀI LIỆU THIẾT KẾ CƠ SỞ DỮ LIỆU CODE-FIRST & ORM SPECIFICATION (v4.0)
## ĐẶC TẢ ĐẦY ĐỦ 56 THỰC THỂ JPA — HỆ THỐNG RIKKEI_POST (POSTGRESQL 15)

---

| **Thuộc tính** | **Nội dung** |
| :--- | :--- |
| **Dự án** | **Rikkei_Post** — Unified Hub-and-Spoke & Instant Delivery Platform |
| **Phương pháp thiết kế** | **Code-First ORM** (`vn.rikkei.post.entity.*` → Hibernate 6 sinh & cập nhật Schema) |
| **Hệ quản trị CSDL** | **PostgreSQL 15+** (Cổng Host `:5433`, DB `rkp_logistics`) |
| **Tổng số Thực thể JPA** | **56 Entities** & **54 Spring Data Repositories** |
| **Cơ chế Khóa Đồng thời** | `@Lock(LockModeType.PESSIMISTIC_WRITE)` trên `Order`, `MerchantWallet` |
| **Ngày cập nhật** | **27/12/2026** |

---

## 1. SƠ ĐỒ QUAN HỆ THỰC THỂ TỔNG THỂ (MERMAID ERD)

```mermaid
erDiagram
    users ||--o{ user_role : "phan_quyen"
    roles ||--o{ user_role : "vai_tro"
    users ||--o| employee_profiles : "ho_so_nhan_su_xe"
    users ||--o| employee_face_profiles : "mau_faceid"
    users ||--o{ attendance_records : "cham_cong_ekyc"
    users ||--o{ refresh_tokens : "phien_di_dong"
    users ||--o| merchant_wallets : "so_huu_vi"
    users ||--o{ driver_wallet_topups : "nap_payos"

    merchant_wallets ||--o{ wallet_transactions : "lich_su_giao_dich"

    users ||--o{ orders : "merchant_hoac_instant_driver"
    orders ||--o{ order_tracking_logs : "hanh_trinh"
    orders ||--o{ order_complaints : "khieu_nai_shop"
    orders ||--o{ shipper_assignments : "phan_cong_buu_ta"
    orders ||--o{ bag_items : "dong_bao"
    orders ||--o{ reconciliation_items : "doi_soat_cod"

    instant_pricing_configs ||--o{ pricing_surge_rules : "phu_thu_dong"

    warehouses ||--o{ master_bags : "kho_xuat_dich"
    master_bags ||--o{ bag_items : "kien_trong_bao"
    dispatch_orders ||--o{ dispatch_order_items : "bao_tren_xe"
    trucks ||--o{ dispatch_orders : "phuong_tien"

    supply_warehouses ||--o{ supply_inventories : "ton_kho_tong"
    supply_tickets ||--o{ supply_ticket_items : "chi_tiet_cap_phat"
    equipment_recall_tickets ||--o{ equipment_recall_items : "thu_hoi_hong"
    scrap_sales ||--o{ scrap_sale_items : "thanh_ly_phe_lieu"
```

---

## 2. DANH MỤC ĐẦY ĐỦ 56 THỰC THỂ JPA THEO PHÂN HỆ

### Nhóm 1: Người dùng, Bảo mật, Hồ sơ Tài xế & Chấm công eKYC (8 Entities)
1. **`User` (`users`)**: Tài khoản người dùng đa vai trò; quản lý `approvalStatus` (`PENDING_APPROVAL`, `APPROVED`, `REJECTED`), tọa độ `currentLat`/`currentLng`, và bộ kiểm soát giới hạn hủy đơn ngày của tài xế Hỏa tốc (`driverDailyCancelCount`, `driverCancelDate`, `driverCancelLockedUntil`).
2. **`Role` (`roles`)**: Danh mục 13+ vai trò hệ thống (bao gồm `ROLE_INSTANT_DRIVER`, `ROLE_SUPPORT`...).
3. **`RefreshToken` (`refresh_tokens`)**: Lưu token làm mới phiên đăng nhập xoay vòng an toàn cho App Mobile.
4. **`UserDeviceToken` (`user_device_tokens`)**: Thiết bị nhận thông báo đẩy của người dùng.
5. **`EmployeeProfile` (`employee_profiles`)**: Sơ yếu lý lịch nhân viên & hồ sơ pháp lý tài xế Hỏa tốc (CCCD, ngày sinh, GPLX, hạng bằng, biển số xe `vehiclePlate`, hãng xe `vehicleBrand`, ảnh giấy tờ Cloudinary).
6. **`EmployeeFaceProfile` (`employee_face_profiles`)**: Ảnh khuôn mặt gốc chuẩn do Admin đăng ký và chữ ký đặc trưng sinh trắc học dùng cho đối chiếu FaceID và ảnh đại diện tài xế.
7. **`AttendanceRecord` (`attendance_records`)**: Bản ghi chấm công vào/ra ca của nhân viên bưu cục và phiên check-in eKYC 2 bước của tài xế Hỏa tốc (`faceMatchConfidence`, GPS, ảnh đối chiếu).
8. **`Notification` (`notifications`)**: Thông báo nội bộ thời gian thực cho người dùng trên hệ thống.

### Nhóm 2: Vận đơn OMS, Giao hàng Hỏa tốc & Khiếu nại CSKH (6 Entities)
9. **`Order` (`orders`)**: Thực thể vận đơn trung tâm cho cả bưu cục lẫn Hỏa tốc (`serviceType = INSTANT`), lưu cước phí, phụ thu `surgeAmount`, chiết khấu `driverCommissionAmount`, tài xế `instantDriverId`, trạng thái điều phối `instantDispatchStatus`, bằng chứng giao `podPhotoUrl`, phí hoàn hàng thỏa thuận `returnFeeAmount`, cùng bộ đếm & lịch sử lý do tài xế hủy đơn (`driverCancelCount`, `driverCancelReasons`).
10. **`OrderTrackingLog` (`order_tracking_logs`)**: Nhật ký sự kiện hành trình đơn hàng theo thời gian thực (bao gồm cả sự kiện điều phối Hỏa tốc và nhật ký gửi/giải quyết khiếu nại CSKH).
11. **`OrderComplaint` (`order_complaints`)**: Đơn khiếu nại của Chủ Shop đối với đơn đã hoàn thành (`NOT_DELIVERED`, `RUDE_BEHAVIOR`, `OVERCHARGED`, `DAMAGED_GOODS`, `WRONG_COD`, `OTHER`), lưu thông tin Shop, Tài xế, trạng thái (`OPEN`, `INVESTIGATING`, `RESOLVED`, `REJECTED`), kết quả xử lý `resolutionNote` và nhân viên `ROLE_SUPPORT` giải quyết.
12. **`MerchantAddress` (`merchant_addresses`)**: Sổ địa chỉ lấy hàng mặc định của Chủ Shop kèm tọa độ GPS.
13. **`ShipperAssignment` (`shipper_assignments`)**: Lịch sử phân công bưu tá bưu cục lấy/phát đơn hàng.
14. **`EcommerceChannel` (`ecommerce_channels`)**: Kênh kết nối & API Key tích hợp đơn hàng tự động từ các sàn TMĐT.

### Nhóm 3: Định giá Bưu chính & Định giá Động Hỏa tốc (4 Entities)
15. **`PricingMatrix` (`pricing_matrices`)**: Ma trận giá cước lũy tiến theo nấc khối lượng và vùng địa lý cho dịch vụ tiêu chuẩn/nhanh.
16. **`PricingPolicy` (`pricing_policies`)**: Chính sách phí lấy tận nơi, hàng cồng kềnh, bảo hiểm hàng giá trị cao và phí thu hộ COD.
17. **`InstantPricingConfig` (`instant_pricing_configs`)**: Cấu hình giá Hỏa tốc toàn hệ thống (`baseFare = 10000`, `baseDistanceKm = 2.0`, `pricePerKm = 5000`, **`minFare = 17000`**, `driverCommissionRate = 0.2000`).
18. **`PricingSurgeRule` (`pricing_surge_rules`)**: Quy tắc phụ thu động theo thời tiết mưa bão (`WEATHER`), nghỉ lễ Tết (`HOLIDAY`), giờ cao điểm (`PEAK_HOUR`) theo hệ số nhân hoặc cộng tiền cố định.

### Nhóm 4: Mạng lưới Địa lý, Kho `WMS` & Vận tải `TMS` (11 Entities)
19. **`Province` (`provinces`)**: Danh mục Tỉnh/Thành phố phân theo 3 miền Bắc – Trung – Nam.
20. **`Ward` (`wards`)**: Danh mục Phường/Xã chuẩn hóa phục vụ định tuyến bưu chính.
21. **`Warehouse` (`warehouses`)**: Danh mục Bưu cục (`SPOKE_POST_OFFICE`) và Trung tâm Khai thác (`REGIONAL_HUB`, `MEGA_HUB`) kèm tọa độ Geofencing.
22. **`DeliveryRoute` (`delivery_routes`)**: Tuyến giao hàng xe máy bưu cục và tuyến xe tải trung chuyển.
23. **`MasterBag` (`master_bags`)**: Bao tải gom kiện niêm phong kẹp chì an ninh (`sealCode`) vận chuyển liên kho.
24. **`BagItem` (`bag_items`)**: Chi tiết từng kiện vận đơn được đóng trong bao tải `MasterBag`.
25. **`Truck` (`trucks`)**: Đội xe tải vận chuyển đường trục của doanh nghiệp.
26. **`DispatchOrder` (`dispatch_orders`)**: Lệnh điều vận chuyến xe tải liên bưu cục/Hub (DO).
27. **`DispatchOrderItem` (`dispatch_order_items`)**: Danh sách bao tải nạp lên chuyến xe điều vận.
28. **`ShipmentManifest` (`shipment_manifests`)**: Bảng kê vận chuyển tổng hợp đi kèm phương tiện.
29. **`CarrierPartner` (`carrier_partners`)** & 30. **`CarrierTrip` (`carrier_trips`)**: Đối tác nhà xe vận tải ngoài và chuyến xe thuê ngoài.

### Nhóm 5: Tài chính Ví PayOS, Kế toán Đối soát & Lương 3P (9 Entities)
31. **`MerchantWallet` (`merchant_wallets`)**: Ví điện tử dùng chung cấu trúc cho cả Chủ Shop, Nhân viên và Tài xế Hỏa tốc (`availableBalance`, `holdingCodBalance`).
32. **`WalletTransaction` (`wallet_transactions`)**: Sổ cái biến động số dư ví (nạp PayOS, rút tiền, trừ 20% hoa hồng Hỏa tốc, cộng 80% cước online, trả COD, nhận lương 3P).
33. **`DriverWalletTopup` (`driver_wallet_topups`)**: Giao dịch nạp ví trực tuyến qua cổng **PayOS VietQR** (`orderCode`, `qrCode`, `checkoutUrl`, trạng thái đối soát Webhook).
34. **`ReconciliationSheet` (`reconciliation_sheets`)** & 35. **`ReconciliationItem` (`reconciliation_items`)**: Phiên và chi tiết đối soát thanh toán tiền thu hộ COD cho Chủ Shop.
36. **`ShipperCashSubmission` (`shipper_cash_submissions`)**: Phiếu nộp tiền mặt COD cuối ca của bưu tá bưu cục.
37. **`PaymentVoucher` (`payment_vouchers`)**: Phiếu thu – phiếu chi ngân quỹ kế toán nội bộ.
38. **`PayrollRecord` (`payroll_records`)** & 39. **`PayrollAdjustmentItem` (`payroll_adjustment_items`)**: Bảng lương 3P hàng tháng và các khoản thưởng/phạt điều chỉnh kèm giải trình AI.

### Nhóm 6: Quản trị Kho Vật tư, Thu hồi Thiết bị & Phế liệu (10 Entities)
40. **`SupplyWarehouse` (`supply_warehouses`)**: Kho vật tư tổng.
41. **`SupplyItem` (`supply_items`)**: Danh mục vật tư (bao tải, dây chì seal, giấy in tem nhiệt, đồng phục, túi giữ nhiệt...).
42. **`SupplyInventory` (`supply_inventories`)**: Tồn kho vật tư tại kho tổng.
43. **`PostOfficeSupplyInventory` (`post_office_supply_inventories`)**: Tồn kho vật tư tại từng bưu cục.
44. **`SupplyTicket` (`supply_tickets`)** & 45. **`SupplyTicketItem` (`supply_ticket_items`)**: Phiếu đề xuất & xuất kho cấp phát vật tư về bưu cục.
46. **`EquipmentRecallTicket` (`equipment_recall_tickets`)** & 47. **`EquipmentRecallItem` (`equipment_recall_items`)**: Phiếu thu hồi công cụ/thiết bị hỏng từ bưu cục về kho vật tư.
48. **`ScrapSale` (`scrap_sales`)** & 49. **`ScrapSaleItem` (`scrap_sale_items`)**: Hồ sơ duyệt bán thanh lý phế liệu và ghi nhận thu ngân quỹ.

### Nhóm 7: Trí tuệ Nhân tạo `AI/RAG`, Nội dung `CMS` & Sao lưu Hệ thống (7 Entities)
50. **`LlmConfiguration` (`llm_configurations`)**: Cấu hình khóa API & thứ tự ưu tiên Multi-LLM Fallback (Gemini, OpenAI, Groq...).
51. **`KnowledgeDocument` (`knowledge_documents`)** & 52. **`KnowledgeChunk` (`knowledge_chunks`)**: Tài liệu nghiệp vụ và các phân đoạn tri thức phục vụ truy xuất RAG cho Chatbot CSKH.
53. **`Post` (`posts`)**: Bài viết tin tức, cẩm nang giao nhận và thông báo trên trang chủ CMS công khai.
54. **`AiAutoBlogLog` (`ai_auto_blog_logs`)**: Nhật ký AI tự động biên tập bài viết truyền thông SEO.
55. **`AiSocialLead` (`ai_social_leads`)**: Khách hàng tiềm năng (Shop cần gửi hàng) do AI phân tích và chấm điểm.
56. **`BackupHistory` (`backup_histories`)**: Nhật ký các bản sao lưu CSDL tự động và đẩy lên Cloudflare R2.
