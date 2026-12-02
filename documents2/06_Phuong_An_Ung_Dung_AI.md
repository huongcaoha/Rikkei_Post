# 06. PHƯƠNG ÁN ỨNG DỤNG AI
**Kiến trúc Trí tuệ Nhân tạo Đa tác vụ, RAG Đa định dạng & Cơ chế Kiểm soát Con người trong Rikkei_Post**

---

## 1. Các công đoạn ứng dụng AI

Hệ thống **Rikkei_Post** không nhồi nhét AI mang tính hình thức mà đưa AI vào **6 công đoạn tạo giá trị đo lường được** dọc chuỗi vận hành Logistics:

| STT | Công đoạn ứng dụng | Vấn đề nghiệp vụ giải quyết | Service triển khai (`backend/.../service/impl`) |
| :---: | :--- | :--- | :--- |
| **1** | **Trợ lý CSKH Tool Calling** | Tra cứu vận đơn `RKP...`, liệt kê đơn của tôi, báo giá cước tức thì và giải đáp quy chế. | `AiCustomerSupportServiceImpl` + `AiToolsServiceImpl` |
| **2** | **Kho tri thức RAG Đa định dạng** | Bóc tách PDF/DOCX/XLSX/MD/TXT nội bộ, chia chunk và truy vấn ngữ nghĩa phục vụ CSKH & nhân viên. | `KnowledgeBaseServiceImpl` |
| **3** | **Tối ưu tuyến giao Last-Mile (VRP)** | Sắp xếp thứ tự dừng tối ưu cho bưu tá trên bản đồ Leaflet GIS theo tọa độ GPS. | `VrpSolverServiceImpl` |
| **4** | **Giải trình Lương 3P minh bạch** | Diễn giải chi tiết công thức `P1/P2/P3`, số công, đi muộn, thưởng/phạt giúp nhân viên hiểu rõ bảng lương. | `PayrollServiceImpl` (`buildPayrollExplanation`) |
| **5** | **AI Auto-Blogging định kỳ (`06:00`)** | Tự động kiểm tra sự kiện ngày lễ / tin ngành Logistics hằng sáng lúc `06:00` để viết bài SEO lên trang chủ. | `AiAutoBloggingServiceImpl` (`@Scheduled`) |
| **6** | **AI Quét Lead Nguồn Facebook** | Quét bài đăng thực tế **chỉ nguồn Facebook trong ngày**, lọc bài giao nhận và nháp sẵn bình luận tư vấn. | `AiSocialOutreachServiceImpl` |

## 2. Mô hình AI/Agent đề xuất

Thay vì khóa cứng vào một nhà cung cấp duy nhất, dự án xây dựng tầng trừu tượng **`LlmClientServiceImpl`** cấu hình động trong CSDL (`LlmConfiguration` + giao diện `AdminLlmConfigPage`):

1. **Tầng LLM Đa nhà cung cấp (Multi-Provider Orchestration):**
   - Hỗ trợ gọi trực tiếp REST API của **Google Gemini** (`gemini-1.5-flash` / `gemini-2.0-flash` + công cụ `google_search` Grounding), **OpenAI**, **DeepSeek**, và **Anthropic (Claude)**.
   - Lưu cấu hình tập trung gồm `provider`, `modelName`, `apiKey`, `apiEndpoint`, `temperature`, `maxTokens`, trạng thái `isActive` và `isDefault`, cache qua Redis để tăng tốc phản hồi.
2. **Agent CSKH theo mẫu Hybrid Router + Tool Calling + RAG:**
   - Yêu cầu người dùng đi qua lớp rào chắn `PromptSecurityGuard`, phân định ý định ưu tiên gọi **4 Deterministic Backend Tools** (`executeTrackOrderTool`, `executeGetMyOrdersTool`, `executeSearchPolicyAndGuidesTool`, `executeCalculateShippingFeeTool`) đối với câu hỏi tra cứu chính xác, và chuyển qua **RAG + LLM** cho câu hỏi tự do.
3. **Thuật toán VRP Heuristic & Vector Cosine Similarity:**
   - Tuyến phát sử dụng thuật toán **Nearest Neighbor + 2-Opt Heuristic** trên khoảng cách Haversine (`AVERAGE_SPEED_KMH = 25.0`, `STOP_SERVICE_MINUTES = 6`).
   - RAG sử dụng **Apache Tika 2.9.2** + **Apache PDFBox 2.0.31** trích xuất văn bản, sinh vector (`embeddingJson`) và xếp hạng bằng `Cosine Similarity` kết hợp trọng số từ khóa (`+0.08` mỗi từ khóa khớp).
4. **Cơ chế Local Fallback an toàn:** Nếu toàn bộ API key LLM chưa cấu hình hoặc hết quota/lỗi mạng, `LlmClientServiceImpl.generateCompletion` tự động chuyển về `generateLocalFallbackCompletion` để hệ thống không bị gián đoạn dịch vụ.

## 3. Kiến trúc và cách thức vận hành

```mermaid
flowchart TB
    U["Người dùng / Khách hàng / Admin"] --> SEC["PromptSecurityGuard<br/>Chặn Prompt Injection & Jailbreak"]
    SEC --> ROUTER["AiCustomerSupportServiceImpl<br/>Phân loại Intent & Route"]

    ROUTER -- "Mã RKP / Đơn của tôi / Giá cước" --> TOOLS["AiToolsServiceImpl<br/>4 Tools truy vấn PostgreSQL thật"]
    ROUTER -- "Quy định / Chính sách / Bồi thường" --> RAG["KnowledgeBaseServiceImpl<br/>Cosine Similarity + Redis Cache"]
    ROUTER -- "Câu hỏi tổng quát" --> LLM["LlmClientServiceImpl<br/>Gemini / OpenAI / DeepSeek / Claude"]

    DOC["Tải lên PDF/DOCX/XLSX/MD"] --> TIKA["Apache Tika 2.9.2 + PDFBox 2.0.31"] --> RAG
    FB["Serper + Gemini Grounding + Google News RSS<br/>(site:facebook.com when:1d)"] --> FB_FILTER["isFacebookPost() + isRelevantDeliveryPost()"] --> LLM
    LLM -- "Lỗi/Hết Quota" --> FALLBACK["Local Deterministic Fallback"]
```

### Cách thức vận hành chuỗi Quét Lead Facebook (không mô phỏng):
- Khi Admin bấm **Quét Bài Đăng Thực Tế Hôm Nay** (`POST /api/v1/admin/ai-marketing/social-leads/scan`), hệ thống thực hiện quét song song/tuần tự qua `Serper` (`site:facebook.com`), `Gemini Google Search Grounding` (`site:facebook.com`), và `Google News RSS` (`site:facebook.com ... when:1d`), loại bỏ toàn bộ dữ liệu ngoài Facebook bằng `isFacebookPost(source, url, title)`, sinh nháp bình luận tư vấn ở trạng thái `AI_DRAFTED` (hoặc `DISCOVERED` nếu LLM rỗng) và lưu vào bảng `ai_social_leads`. Toàn bộ chức năng mô phỏng thảo luận giả (`INQUIRY_SEEDS`) đã bị loại bỏ hoàn toàn.

## 4. Dữ liệu đầu vào / đầu ra

| Công đoạn AI | Dữ liệu đầu vào (Input) | Dữ liệu đầu ra (Output) |
| :--- | :--- | :--- |
| **Chatbot CSKH** | Câu hỏi tiếng Việt tự nhiên, `userId` đăng nhập, mã vận đơn `RKP...` | JSON `AiChatResponse` (`reply` Markdown đã làm sạch qua `sanitizeAssistantReply`, `detectedIntent`, `structuredData`, danh sách `suggestions`). |
| **RAG Kho tri thức** | Tệp đa định dạng (`.pdf`, `.docx`, `.xlsx`, `.csv`, `.md`, `.txt`), `title`, `documentType`, câu truy vấn `query`, `topK`. | Bản ghi `KnowledgeDocument`, danh sách `KnowledgeChunk` kèm `tokenCount`, `embeddingJson`, `similarityScore` và câu trả lời tổng hợp ngữ cảnh. |
| **VRP Solver** | Danh sách `trackingCodes` hoặc `shipperId` + tọa độ GPS kho/điểm giao. | Thứ tự `stops` tối ưu, `totalDistanceKm`, `originalDistanceKm`, `distanceSavedKm`, `savingsPercent`, `totalEstimatedMinutes`. |
| **AI Giải trình Lương 3P** | Bản ghi `PayrollRecord` (công thực tế, giờ làm, giao/lấy/km/kiện, đơn lỗi, đi muộn, `P1/P2/P3`, danh sách `PayrollAdjustmentItem`). | Văn bản Markdown giải trình chi tiết từng công thức cộng/trừ hiển thị trực quan trên `AiExplanationPreview.tsx`. |
| **AI Auto-Blogging** | Ngày hiện tại, sự kiện ngày lễ Việt Nam hoặc chủ đề tùy chỉnh `customOccasion`. | Bài viết `Post` (tiêu đề, slug, tóm tắt, nội dung HTML) và nhật ký `AiAutoBlogLog`. |
| **AI Social Discovery (Facebook)** | Từ khóa tìm dịch vụ giao hàng + giới hạn thời gian trong ngày (`when:1d`, `site:facebook.com`). | Danh sách `AiSocialLead` có `platform = "FACEBOOK"`, `postTitle`, `postUrl`, `publishedAt`, nháp `aiComment` và trạng thái `AI_DRAFTED` / `DISCOVERED`. |

## 5. Cơ chế kiểm soát của con người (Human-in-the-Loop & Guardrails)

1. **Phê duyệt đa cấp trước khi xuất tiền & đăng bài:**
   - **Lương 3P:** AI chỉ tạo giải trình và hệ thống tự tính số đề xuất; tiền chỉ được trừ khỏi quỹ công ty và cộng vào ví nhân viên khi **Kế toán** kiểm tra và bấm nút duyệt (`accountantApproveAndDisburse`).
   - **Quét Lead Facebook:** AI tuyệt đối **không tự động spam bình luận** trực tiếp lên Facebook. AI chỉ lưu bản nháp `aiComment` (`AI_DRAFTED`); nhân viên Marketing kiểm duyệt nội dung, mở link gốc trên Facebook để đăng thủ công rồi đánh dấu `REPLIED` (`markAsReplied`) hoặc xóa tin không phù hợp (`deleteLead`).
   - **Bài viết Blog:** Admin có toàn quyền xem trước ảnh upload trên CKEditor 5, chỉnh sửa nội dung HTML hoặc xóa bài bất kỳ lúc nào trên trang quản lý.
2. **Bảo vệ an ninh AI (`PromptSecurityGuard`):** Mọi câu hỏi gửi tới Chatbot đều được kiểm tra chặn Prompt Injection / Jailbreak và bọc khung an toàn (`sanitizeAndWrapUserPrompt`) trước khi đưa vào LLM; đầu ra cũng được lọc bỏ ký tự/chỉ thị rò rỉ trước khi trả về UI.
3. **Truy vết & Kiểm soát dữ liệu thật:** Các Tool của Chatbot đọc trực tiếp từ `OrderRepository`, `WarehouseRepository`, `MerchantWalletRepository` và `KnowledgeChunkRepository` giúp AI không bịa số liệu đơn hàng hay giá cước ngoài hệ thống.
