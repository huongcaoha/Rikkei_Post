# Rikkei_Post 9-Part Research & Implementation Report Suite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce 9 comprehensive technical & R&D report pairs (`01_...` through `09_...`, each in `.md` + `.docx`) in `d:\My_Project\Logistics_research_project\documents2\`, grounded in `documents/`, `business_flows/`, and the verified `Rikkei_Post` codebase as of 2026-12-02.

**Architecture:** Author the 9 canonical Markdown reports (with Mermaid diagrams) directly from verified repository facts and test evidence, then compile every Markdown file into a corporate-styled Microsoft Word (`.docx`) document using `scripts/generate_documents2_docx.py` (which renders Mermaid code blocks to PNG via headless Chromium/Playwright with a clean Pillow fallback and builds formatted Word styles modeled on `generate_srs_docx.py`).

**Architecture Diagram:**

```mermaid
graph LR
    subgraph "Verified Sources"
        D["documents/ & business_flows/"]
        C["backend/ (49 Entities, 31 Controllers) & frontend/ (38 Pages)"]
        V["Test Evidence (gradlew test, npm build, E2E)"]
    end

    subgraph "Authoring Layer"
        MD["documents2/01..09_*.md (Canonical Reports + Mermaid)"]
    end

    subgraph "DOCX Compilation Pipeline"
        PY["scripts/generate_documents2_docx.py"]
        MR["Playwright Chromium + Mermaid.js -> PNG"]
        DOCX["documents2/01..09_*.docx"]
    end

    D --> MD
    C --> MD
    V --> MD
    MD --> PY
    PY --> MR
    MR --> DOCX
```

**Tech Stack:** Markdown, Mermaid.js, Python 3, `python-docx`, `playwright` (Chromium headless), `Pillow` (fallback diagram rendering), Gradle / JUnit 5 & Vite for test evidence.

**Spec:** [2026-12-02-documents2-report-suite-design.md](file:///d:/My_Project/Logistics_research_project/docs/superpowers/specs/2026-12-02-documents2-report-suite-design.md)

## Global Constraints

- Directory `documents2/` MUST contain strictly the 9 Markdown files (`01_...md`..`09_...md`) and 9 Word files (`01_...docx`..`09_...docx`) — 18 files total, no extra build scripts or temp PNGs inside `documents2/`.
- Every file MUST map 1:1 to all requested sections and every nested bullet point; zero `TBD` or placeholder sections.
- Cite ONLY verified stack versions and counts (`Java 21`, `Spring Boot 3.3.5`, `49` JPA entities, `31` REST controllers, `38` frontend pages, `Apache Tika 2.9.2`, `Apache PDFBox 2.0.31`, `payos-java:2.0.1`, `cloudinary:1.38.0`, `React 18.3.1`, `Ant Design 5.18.0`, `13` backend JUnit test classes).
- Separate observed metrics from estimated/reference operational targets explicitly (especially in Docs 04, 05, 07, and 09).
- All `.docx` files must be valid OOXML archives readable cleanly by `python-docx` with zero raw unparsed Markdown markers (`**`, `` ` ``, `#`) leaking as plain syntax, and embedded diagram PNGs for every Mermaid block.

## Review Focus

- **Unconverted Mermaid blocks in Word**: If Chromium CDN rendering of Mermaid fails or times out, `.docx` files could accidentally show raw Mermaid code or fail; `generate_documents2_docx.py` MUST verify rendered PNG height > 0 and fall back deterministically to a crisp Pillow structural box diagram without crashing.
- **Unparsed Markdown tables or inline formatting in `.docx`**: Complex Markdown cells with `<br>`, `**bold**`, and `` `code` `` inside tables must render cleanly into styled `python-docx` cells rather than breaking table column widths or leaving literal HTML `<br>`.
- **Factual drift from legacy `documents/`**: Legacy files claim `Spring Boot 4.1.x` and `38 Entities`; reports must accurately state that `documents/` v3.0 held those early sprint targets whereas the actual verified implementation uses `Spring Boot 3.3.5` and `49 Entities`.
- **Unverified or fabricated numbers in Docs 05/07/09**: Any unmeasured business KPIs (e.g., SLA percentages, VND pricing estimates in Doc 09) must be explicitly marked as reference targets or illustrative vendor-price scenarios, never presented as measured historical accounting figures.
- **Vietnamese UTF-8 encoding & Windows path safety**: All `.md`, `.py`, and `.docx` generators must force UTF-8 I/O (`encoding="utf-8"`) so Vietnamese diacritics render without mojibake on Windows PowerShell.

---

### Task 1: Author Core Research & Business Process Markdown Reports (`01` to `05`)

**Files:**
- Create: `documents2/01_Thong_Tin_Nghien_Cuu.md`
- Create: `documents2/02_Nghien_Cuu_Chuyen_Sau_Nghiep_Vu.md`
- Create: `documents2/03_Phan_Tich_Quy_Trinh_Hien_Tai.md`
- Create: `documents2/04_De_Xuat_Quy_Trinh_Moi.md`
- Create: `documents2/05_Phan_Tich_Loi_The_Quy_Trinh_De_Xuat.md`

**Interfaces:**
- Consumes: `documents/` (`README.md`, `Ke_Hoach_Nghien_Cuu_Logistics_4_Tuan.md`, `SRS_Rikkei_Post.md`, `Architecture_Design_Rikkei_Post.md`, `Data_Model_ERD_Rikkei_Post.md`, `Sprint_Plan_Rikkei_Post.md`, 5 Week 1 `.docx`), `business_flows/*.md`, verified entity/controller counts.
- Produces: 5 UTF-8 Markdown files containing exact required section headers, Mermaid `flowchart`/`sequenceDiagram` blocks, comparison tables, and verified codebase references.

- [ ] **Step 1: Write `01_Thong_Tin_Nghien_Cuu.md`** — Include researcher metadata (**Nguyễn Công Hưởng**), domain scope (Logistics Express Delivery Hub-and-Spoke 3 chặng, WMS/TMS/Last-Mile/COD/3P Payroll, RAG & AI Marketing, Disaster Recovery Cloudflare R2), report week (Tổng hợp mở rộng Tuần 1–2 / Kỳ báo cáo `25/11/2026 – 02/12/2026`), and research phase.
- [ ] **Step 2: Write `02_Nghien_Cuu_Chuyen_Sau_Nghiep_Vu.md`** — Document the 4 subsections (`Nội dung nghiệp vụ đã nghiên cứu`, `Quy tắc, đối tượng, dữ liệu và các tình huống nghiệp vụ` covering all 49 entities & core formulas, `Kiến thức chuyên môn đã làm chủ`, `Nguồn tài liệu và minh chứng` linking QCVN 1:2015/BTTTT, Vpostcode, Thông tư 22/2017/TT-BTTTT, Viettel Post & `documents/`).
- [ ] **Step 3: Write `03_Phan_Tich_Quy_Trinh_Hien_Tai.md`** — Document traditional SMB express-delivery As-Is operations, include a `mermaid` As-Is `flowchart`, and analyze bottlenecks across ordering, warehouse sorting, COD reconciliation, 3-attempt return handling, payroll calculation, and local backup.
- [ ] **Step 4: Write `04_De_Xuat_Quy_Trinh_Moi.md`** — Document improvement goals, To-Be end-to-end Rikkei_Post process, include a `mermaid` To-Be `flowchart` and `sequenceDiagram`, and present a structured As-Is vs To-Be change matrix.
- [ ] **Step 5: Write `05_Phan_Tich_Loi_The_Quy_Trinh_De_Xuat.md`** — Detail architectural/operational strengths, improvement value, comparison table (separating measured technical indicators from operational reference targets), and remaining risks/limitations.

### Task 2: Author AI, Experimental Results, Next-Week Plan & Self-Assessment Markdown Reports (`06` to `09`)

**Files:**
- Create: `documents2/06_Phuong_An_Ung_Dung_AI.md`
- Create: `documents2/07_Ket_Qua_Thuc_Nghiem.md`
- Create: `documents2/08_Ke_Hoach_Tuan_Tiep_Theo.md`
- Create: `documents2/09_Tu_Danh_Gia.md`

**Interfaces:**
- Consumes: `LlmClientServiceImpl.java`, `KnowledgeBaseServiceImpl.java`, `AiCustomerSupportServiceImpl.java`, `AiToolsServiceImpl.java`, `VrpSolverServiceImpl.java`, `PayrollServiceImpl.java`, `AiAutoBloggingServiceImpl.java`, `AiSocialOutreachServiceImpl.java`, `CloudflareR2Service.java`, test outputs (`gradlew test`, `npm run build`, `verify_ai_and_r2.py`, `https://huongcaoha.site`).
- Produces: 4 UTF-8 Markdown files (`06_`..`09_`) with Mermaid AI architecture/pipeline diagram, test scenario matrix, live URLs, weekly commitments, and transparent budget scenarios.

- [ ] **Step 1: Write `06_Phuong_An_Ung_Dung_AI.md`** — Cover all 6 AI touchpoints (CSKH Tool Calling, Multi-format Tika+PDFBox RAG, VRP Heuristic Solver, Payroll 3P AI Explanation, Scheduled 06:00 Auto-Blogging, Facebook-only Social Lead Discovery), `LlmClientServiceImpl` multi-provider setup + local fallback, `mermaid` AI architecture & data flow, I/O specs per stage, and human-in-the-loop governance (`PromptSecurityGuard`, accountant 2-step payroll approval, manual Facebook comment review).
- [ ] **Step 2: Run verification commands & write `07_Ket_Qua_Thuc_Nghiem.md`** — Record exact deployed stack (`31` controllers, `49` entities, `38` UI pages), executed pilots, test scenarios across `13` JUnit suites + Playwright E2E, actual observed pass outputs, product links (`https://huongcaoha.site`, `http://localhost:3000`, `http://localhost:8080`), and items needing refinement.
- [ ] **Step 3: Write `08_Ke_Hoach_Tuan_Tiep_Theo.md`** — Detail next research topics (`pgvector` native HNSW extension, AI Vision parcel inspection/OCR, Facebook Graph API & real-time e-commerce webhooks), remaining completion tasks (AI social intent classifier filtering non-buyer spam, 500 VU load test, GitHub Actions auto-CD), and committed deliverables with acceptance criteria.
- [ ] **Step 4: Write `09_Tu_Danh_Gia.md`** — Cover mastered domains, new value created, unresolved gaps honestly stated, and transparent funding proposal separating current Free-Tier R&D cost (`0 VNĐ`) from illustrative vendor-price pilot scenarios.

### Task 3: Build `scripts/generate_documents2_docx.py` & Render 9 Styled Word Files (`01`..`09_.docx`)

**Files:**
- Create: `scripts/generate_documents2_docx.py`
- Output: `documents2/01_Thong_Tin_Nghien_Cuu.docx` .. `documents2/09_Tu_Danh_Gia.docx`

**Interfaces:**
- Consumes: `documents2/01_*.md` .. `documents2/09_*.md`, Playwright Chromium for Mermaid-to-PNG rendering (temp images written under `C:/Users/Admin/.gemini/antigravity/brain/4b0b0f98-9895-4406-8094-d0957910cc8a/scratch/doc2_diagrams/`).
- Produces: 9 styled `.docx` files in `documents2/` using corporate blue palette (`#1F4E78` Navy, `#2E75B6` Steel), banner header table, clean Markdown tables, code blocks, callouts, embedded PNG diagrams, and page footers.

- [ ] **Step 1: Write `scripts/generate_documents2_docx.py`** implementing Markdown parser (H1-H4, bullet/numbered lists, pipe tables with inline formatting & `<br>` linebreaks, blockquotes as styled callout boxes, fenced code blocks, and Mermaid block -> PNG rendering via Playwright + Pillow fallback).
- [ ] **Step 2: Run `python scripts/generate_documents2_docx.py`** and verify exit code `0` and all `9` `.docx` files created in `documents2/`.

### Task 4: Verification Before Completion

**Files:**
- Verify: `documents2/` directory (18 files: 9 `.md` + 9 `.docx`)

- [ ] **Step 1: Validate all 18 files programmatically** — Run a Python verification script checking: exact 18 files in `documents2/`, zero `TBD` strings, zero legacy errors (`Spring Boot 4.1`, `38 Entity`), all `.docx` open cleanly via `python-docx`, non-empty paragraphs/tables, and embedded PNG images verified inside `.docx` packages containing Mermaid diagrams.
- [ ] **Step 2: Confirm all required headings & bullets** from the user request exist across `01`..`09`.

---

## Self-Review

1. **Spec coverage**: Every section (`01`..`09`) and sub-bullet from the design spec maps to Tasks 1 and 2; DOCX pipeline maps to Task 3; verification gates map to Task 4.
2. **Step scan**: Each step clearly identifies exact target files, inputs, and checkable criteria.
3. **Consistency**: File names (`01_Thong_Tin_Nghien_Cuu` .. `09_Tu_Danh_Gia`) match identically across Spec Section 4.1, Tasks 1–3, and Verification Task 4.
4. **Review Focus**: All 5 edge cases (Mermaid fallback, Markdown table formatting, legacy vs actual fact alignment, funding scenario transparency, UTF-8 encoding) are explicitly addressed in Tasks 1–4.
