# Role-Scoped Overview & Accountant Withdrawal Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver complete role-scoped operational/financial/asset overviews for every role on `/dashboard` (Admin, Post Office Manager, Branch Manager, Accountant, Inventory Manager, Shipper, Truck Driver, Dispatcher, Warehouse Staff, Security, Merchant) and full withdrawal history management with Day/Month/Year statistics in `AccountantDashboardPage`.

**Architecture:** Introduce `DashboardController` + `RoleOverviewService` aggregating live PostgreSQL repositories and reusing `PayrollService.getAccountantDashboard` / `OrderService.getDashboardStats`; extend `BillingController` + `BillingServiceImpl` + `WalletTransaction` for all-user withdrawal listing, D/M/Y aggregation, CSV export, and idempotent status review; wire both cleanly into `DashboardPage.tsx`, `AccountantDashboardPage.tsx`, and `AppLayout.tsx`.

```mermaid
graph LR
    UI_D["DashboardPage.tsx"] --> DC["GET /api/v1/dashboard/overview"]
    DC --> ROS["RoleOverviewServiceImpl"]
    ROS --> REPOS["49 JPA Repositories + Payroll/Order Services"]
    UI_A["AccountantDashboardPage.tsx"] --> BC["/api/v1/billing/accountant/withdrawals*"]
    BC --> BS["BillingServiceImpl"]
    BS --> WTR["WalletTransactionRepository"]
```

**Tech Stack:** Java 21, Spring Boot 3.3.5, Spring Data JPA, JUnit 5 + Mockito, React 18.3.1, TypeScript, Ant Design 5.18.0, Tailwind CSS, Playwright.

**Spec:** [2026-12-03-role-overview-and-accountant-withdrawals-design.md](file:///d:/My_Project/Logistics_research_project/docs/superpowers/specs/2026-12-03-role-overview-and-accountant-withdrawals-design.md)

## Global Constraints
- Admin authority must take top priority over co-assigned roles (`ROLE_ADMIN` before `ROLE_WAREHOUSE_STAFF`/`ROLE_MERCHANT`).
- All numeric metrics must come directly from PostgreSQL repositories (zero mock/hardcoded fallback numbers).
- Idempotent wallet refund when an accountant rejects/fails a withdrawal (`REJECTED`/`FAILED` must only refund once and never double-credit).

## Review Focus
- Multi-role admin (`admin_rikkei`) accidentally matching `WAREHOUSE_STAFF` instead of `ADMIN` overview.
- Post Office Manager with `assignedPostOfficeId == null` or empty `PostOfficeSupplyInventory` causing NPE.
- Accountant withdrawal stats when filtering cross-year months or days with zero withdrawals (must return 0 and all 12 months / days of month cleanly).
- Concurrent or repeated rejection of the same withdrawal transaction (must throw error / prevent double refund).
- Frontend role menu access in `AppLayout.tsx` & `DashboardPage.tsx` (Shipper/Driver/Security/Dispatcher seeing overview cleanly without unauthorized API 403 errors).

---

### Task 1: Backend Role Overview DTO, Service, Controller & TDD Tests

**Files:**
- Create: `backend/src/main/java/vn/rikkei/post/dto/dashboard/RoleOverviewResponse.java`
- Create: `backend/src/main/java/vn/rikkei/post/service/RoleOverviewService.java`
- Create: `backend/src/main/java/vn/rikkei/post/service/impl/RoleOverviewServiceImpl.java`
- Create: `backend/src/main/java/vn/rikkei/post/controller/DashboardController.java`
- Test: `backend/src/test/java/vn/rikkei/post/service/RoleOverviewServiceTest.java`

- [ ] **Step 1: Write failing `RoleOverviewServiceTest`** verifying `ADMIN` overview (employees, company cash, warehouses, supply warehouses, trucks, orders), `POST_OFFICE_MANAGER` overview (PO orders delivered/failed, allocated PO supplies, PO staff, PO trucks), `BRANCH_MANAGER`, `SHIPPER`, `TRUCK_DRIVER`, `ACCOUNTANT`, `INVENTORY_MANAGER`, `MERCHANT`, `SECURITY_GUARD`, and multi-role priority.
- [ ] **Step 2: Run `.\gradlew test --tests vn.rikkei.post.service.RoleOverviewServiceTest`** and verify FAIL (classes not defined yet).
- [ ] **Step 3: Implement `RoleOverviewResponse`, `RoleOverviewService`, `RoleOverviewServiceImpl`, and `DashboardController`** cleanly reusing existing repos/services.
- [ ] **Step 4: Run `.\gradlew test --tests vn.rikkei.post.service.RoleOverviewServiceTest`** and verify PASS.

### Task 2: Backend Accountant Withdrawal Management & D/M/Y Stats + TDD Tests

**Files:**
- Modify: `backend/src/main/java/vn/rikkei/post/entity/WalletTransaction.java`
- Create: `backend/src/main/java/vn/rikkei/post/dto/billing/AccountantWithdrawalItemResponse.java`
- Create: `backend/src/main/java/vn/rikkei/post/dto/billing/WithdrawalStatsResponse.java`
- Modify: `backend/src/main/java/vn/rikkei/post/repository/WalletTransactionRepository.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/BillingService.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/impl/BillingServiceImpl.java`
- Modify: `backend/src/main/java/vn/rikkei/post/controller/BillingController.java`
- Test: `backend/src/test/java/vn/rikkei/post/service/AccountantWithdrawalServiceTest.java`

- [ ] **Step 1: Write failing `AccountantWithdrawalServiceTest`** verifying withdrawal history filter (date/month/year/search/status), D/M/Y statistics breakdown (all 12 months + days of month + yearly summary), CSV export, and idempotent reject refund guard.
- [ ] **Step 2: Run `.\gradlew test --tests vn.rikkei.post.service.AccountantWithdrawalServiceTest`** and verify FAIL.
- [ ] **Step 3: Implement DTOs, repo queries, service methods, and `BillingController` endpoints**.
- [ ] **Step 4: Run full `.\gradlew test --no-daemon --console=plain`** and verify 100% PASS.

### Task 3: Frontend API Clients, Types, Role Overview `DashboardPage`, Navigation & `AccountantDashboardPage` Withdrawals

**Files:**
- Modify: `frontend/src/types/index.ts`
- Modify: `frontend/src/api/order.ts` (or create `frontend/src/api/dashboard.ts`)
- Modify: `frontend/src/api/billing.ts`
- Modify: `frontend/src/components/AppLayout.tsx`
- Modify: `frontend/src/pages/DashboardPage.tsx`
- Modify: `frontend/src/pages/AccountantDashboardPage.tsx`

- [ ] **Step 1: Update TypeScript types (`RoleOverviewResponse`, `AccountantWithdrawalItem`, `WithdrawalStatsResponse`) & API clients (`dashboardApi`, `billingApi`)**.
- [ ] **Step 2: Update `AppLayout.tsx` & `DashboardPage.tsx`** to render full role-scoped overview cards (clickable links), role summary breakdown sections, and role access for every account type.
- [ ] **Step 3: Update `AccountantDashboardPage.tsx`** adding tab **"Lịch sử Rút tiền & Thống kê (Ngày/Tháng/Năm)"** with Day/Month/Year filters, 4 summary KPIs, Day/Month/Year breakdown visualizations, CSV export, and full transaction management table.
- [ ] **Step 4: Run `cd frontend; npm run build`** and verify 0 TypeScript / Vite build errors.

### Task 4: Restart Services & Live Playwright E2E Verification Across Roles

- [ ] **Step 1:** Restart backend (`bootRun`) and frontend (`vite preview`).
- [ ] **Step 2:** Run Playwright E2E verifying `admin_rikkei`, `manager_cg` (`ROLE_POST_OFFICE_MANAGER`), `shipper_duytan`, `merchant_demo` on `/dashboard` (confirming all role-scoped metrics, 0 console/page errors, HTTP 200), AND verifying `accountant_rikkei` on `/accountant/dashboard` switching to the Withdrawal tab, verifying D/M/Y statistics & withdrawal table render with real data!
- [ ] **Step 3:** Confirm `https://huongcaoha.site` responds HTTP `200` and run final `.\gradlew test` check.
