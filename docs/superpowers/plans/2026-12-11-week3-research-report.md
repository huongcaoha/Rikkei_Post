# Week 3 Research Report (`.docx`) Implementation Plan

> **For agentic workers:** Executed inline via superpowers:executing-plans and verified via superpowers:verification-before-completion. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Produce one complete, corporate-styled `.docx` research report for Week 3 (`03/12/2026 – 11/12/2026`) at `documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.docx` (from canonical source `documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.md`) grounded in live test/build verification and verified Week 3 artifacts.

**Architecture:** Collect live test and frontend build results from the codebase (`11/12/2026`), author the canonical 9-section Markdown report with 3 Mermaid diagrams in `documents3/`, render Mermaid diagrams to crisp PNGs via Playwright Chromium (`mermaid.js`), compile the `.md` into a corporate Word document with Cover Banner, Document Metadata Card, TOC Summary, Styled Tables, Callouts, and Footer Pagination via `scripts/generate_week3_report_docx.py`, and verify both `.docx` XML structure and visual layout.

**Architecture Diagram:**

```mermaid
graph LR
    VER["Live Verification<br/>(gradlew test & npm build)"] --> MD["documents3/Bao_Cao_..._Tuan_3.md<br/>(9 Sections + 3 Mermaid)"]
    MD --> PY["scripts/generate_week3_report_docx.py"]
    PY --> MM["Playwright + Mermaid.js<br/>High-DPI PNG Diagrams"]
    MM --> DOCX["documents3/Bao_Cao_..._Tuan_3.docx"]
    DOCX --> QA["python-docx Audit + Visual Inspection"]
```

**Tech Stack:** Python 3.12, `python-docx`, `Pillow`, `playwright`, Gradle/JUnit 5, React/Vite.

**Spec:** [2026-12-11-week3-research-report-design.md](file:///d:/My_Project/Logistics_research_project/docs/superpowers/specs/2026-12-11-week3-research-report-design.md)

## Global Constraints
- Author: **Nguyễn Công Hưởng** (`admin_rikkei` / `huongcaoha1994@gmail.com`), repo `https://github.com/huongcaoha/Rikkei_Post`, production `https://huongcaoha.site`.
- Reporting Period: **Tuần 3 (03/12/2026 – 11/12/2026)**.
- Zero fabricated numbers: every code metric (`49` Entities, `32` Controllers, `38` Frontend Pages, `15` Test Suites, `52` Test Cases, SonarQube `28->0 Bugs`, `9->0 Vulnerabilities`, `580->40 Code Smells`) must match observed outputs in this session.
- Output deliverable: single `.docx` inside `documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.docx` (no broken Mermaid source, no leaked Markdown syntax).

---

### Task 1: Run Live Backend Tests & Frontend Build Verification (`11/12/2026`)
- [ ] Run `cd d:\My_Project\Logistics_research_project\backend; .\gradlew test --no-daemon --console=plain` and capture suite/test counts from `build/test-results/test/TEST-*.xml`.
- [ ] Run `cd d:\My_Project\Logistics_research_project\frontend; npm run build` and record transformed modules count & build duration.

### Task 2: Author Canonical Week 3 Markdown Report (`documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.md`)
- [ ] Write all 9 structured sections (`01`..`09`) covering Role-Scoped Overview, Accountant Withdrawal History D/M/Y + Idempotency, SonarQube Remediation & Security Hardening, AI Tooling/Automation Enhancements, and Publication Artifacts (`Bao_Cao_Tong_Hop_Nghien_Cuu_Rikkei_Post.pdf`), embedding 3 crisp Mermaid diagrams (As-Is pre-Week 3, To-Be RBAC + Withdrawal Architecture, SAST/AI Security Pipeline) and the verified Week 3 metrics.

### Task 3: Build `.docx` Compiler & Generate Final `.docx` (`scripts/generate_week3_report_docx.py`)
- [ ] Implement `scripts/generate_week3_report_docx.py` enhancing the corporate report styling (Formal Cover Section on page 1, TOC overview block, section break + page-numbered header/footer, `#1F4E78` / `#B91C1C` headings, shaded tables with repeat header row & `cantSplit`, callout panels, and high-DPI Mermaid PNG embedding).
- [ ] Execute `python scripts/generate_week3_report_docx.py` to produce `documents3/Bao_Cao_Nghien_Cuu_Tuan_3_Rikkei_Post.docx`.

### Task 4: Audit `.docx` Integrity & Visual Presentation
- [ ] Inspect the generated `.docx` using `python-docx` to verify exact paragraph/table/image counts, all 9 major sections present, zero raw Markdown/Mermaid/LaTeX leaks, and convert/render pages visually (via Word COM/PDF or LibreOffice if installed) or inspect XML cleanly before completion.
