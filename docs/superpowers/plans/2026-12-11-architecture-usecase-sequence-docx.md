# Project Documentation Suite (3 DOCX Files) Implementation Plan

> **For agentic workers:** Executed cleanly with parallel authoring/subagents if helpful and verified via `verification-before-completion`. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Generate 3 enterprise `.docx` documents in `documents3/`:
1. `Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.docx`
2. `So_Do_Use_Case_Cac_Role_Rikkei_Post.docx` (11 separate Use Case diagrams — 1 per Role)
3. `Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.docx` (18 separate Sequence diagrams — 1 per Feature across all 32 Controllers)

**Architecture:** Extract exact codebase metadata across all 49 Entities, 32 Controllers, and 11 Roles; author 3 canonical Markdown files with clean Mermaid diagrams in `documents3/`; build a parameterized multi-document compiler `scripts/generate_documents3_suite_docx.py` (extending our verified `generate_week3_report_docx.py` layout engine with dynamic Playwright viewport sizing, zero-clipping diagram export, Cover Pages, Executive Cards, TOC summaries, repeat-header tables, and `Trang X / Y` footers); then run Playwright/PIL/python-docx integrity + visual spot-check on rendered PNGs and DOCX files.

**Tech Stack:** Python 3.12, `python-docx`, `Pillow`, `playwright` (`mermaid@11`).

**Spec:** [2026-12-11-architecture-usecase-sequence-docx-design.md](file:///d:/My_Project/Logistics_research_project/docs/superpowers/specs/2026-12-11-architecture-usecase-sequence-docx-design.md)

## Global Constraints
- Author: **Nguyễn Công Hưởng** (`admin_rikkei` / `huongcaoha1994@gmail.com`), Repo: `https://github.com/huongcaoha/Rikkei_Post`, Web: `https://huongcaoha.site`.
- Zero fictional symbols: all entity names (`49`), controller routes (`32`), frontend pages (`38`), and role identifiers (`11` scopes) come directly from the workspace codebase.
- Diagram quality gate: viewport auto-expands to fit full Mermaid bounding box (`width: max-content`, `max-width: none`); check every generated PNG dimension and spot-check rendered PNGs via `read_file`.

---

### Task 1: Build Unified Multi-Document Compiler (`scripts/generate_documents3_suite_docx.py`)
- [ ] Support compiling any `(md_path, docx_path, doc_config)` tuple with custom Cover Banner title/subtitle, 4 KPI highlights, dynamic TOC table from `## ` headings, `<!-- DIAGRAM_CAPTION: ... -->` caption binding (or heading-derived fallback captions), Playwright Chromium + Mermaid v11 dynamic-viewport PNG rendering, repeat-header tables, callouts, and `PAGE`/`NUMPAGES` footers.

### Task 2: Author `Thiet_Ke_Nghiep_Vu_Toan_Bo_Du_An_Rikkei_Post.md`
- [ ] Write all 10 comprehensive Business Design sections covering Network Architecture, RBAC & Multi-Role Overview, OMS/Pricing/OpenAPI, WMS/TMS, Last-Mile/POD/3-Attempt Return, Treasury/COD/Accountant Withdrawals D/M/Y, FaceID/3P Payroll, Supply/Recall/ScrapSale, AI Ecosystem/RAG/Cloudflare R2, and Full 49-Entity Domain Map + State Machines with 5 Mermaid diagrams.

### Task 3: Author `So_Do_Use_Case_Cac_Role_Rikkei_Post.md` (11 Roles = 11 Use Case Diagrams)
- [ ] Write 11 dedicated Role sections (`ROLE_ADMIN`, `ROLE_BRANCH_MANAGER`, `ROLE_POST_OFFICE_MANAGER`, `ROLE_WAREHOUSE_STAFF`, `ROLE_ACCOUNTANT`, `ROLE_INVENTORY_MANAGER`, `ROLE_DISPATCHER`, `ROLE_TRUCK_DRIVER`, `ROLE_SHIPPER`, `ROLE_SECURITY_GUARD`, `ROLE_MERCHANT`), each starting on a new page with Actor Profile, Use Case Matrix Table, and a dedicated UML Use Case Mermaid diagram (`flowchart LR` with oval `(["..."])` nodes + `<<include>>`/`<<extend>>`).

### Task 4: Author `Bieu_Do_Tuan_Tu_Cac_Chuc_Nang_Rikkei_Post.md` (18 Features = 18 Sequence Diagrams)
- [ ] Write 18 dedicated Feature sections spanning all 32 Controllers, each starting on a new page with Trigger, Participants, Endpoints Table, Business Summary, and a dedicated UML `sequenceDiagram`.

### Task 5: Compile All 3 DOCX Files & Run Structural + Visual Quality Audit
- [ ] Run `python scripts/generate_documents3_suite_docx.py`.
- [ ] Verify all 3 `.docx` files via `python-docx` (section completeness, exact image counts = `5 + 11 + 18 = 34` diagrams, zero raw markdown/mermaid leaks), inspect diagram PNG aspect ratios and spot-check key rendered PNGs across Business Design, Use Case, and Sequence sets via `read_file`.
