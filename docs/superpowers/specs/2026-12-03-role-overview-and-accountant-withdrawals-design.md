# Design Spec: Role-Scoped Executive Overview & Accountant Withdrawal Management

**Date:** 2026-12-03  
**Author:** Nguyễn Công Hưởng  
**Scope:** Backend (`dashboard`, `billing`) + Frontend (`DashboardPage`, `AccountantDashboardPage`, `AppLayout`, `api/`, `types/`)

---

## 1. Goals & Requirements

1. **Universal Role-Scoped Overview (`Tổng quan` for every role):**
   - Whatever role logs in (`ROLE_ADMIN`, `ROLE_BRANCH_MANAGER`, `ROLE_POST_OFFICE_MANAGER`, `ROLE_WAREHOUSE_STAFF`, `ROLE_ACCOUNTANT`, `ROLE_INVENTORY_MANAGER`, `ROLE_TRUCK_DRIVER`, `ROLE_DISPATCHER`, `ROLE_SHIPPER`, `ROLE_SECURITY_GUARD`, `ROLE_MERCHANT`), the overview presents real PostgreSQL counts & amounts covering **every asset, entity, financial, and operational domain that account manages**:
     - `ROLE_ADMIN`: Internal staff total (plus active & external merchant breakdown), total orders received & delivered/delivering/failed/returning, **actual cash currently held by the company (`allTimeCompanyCash`)** & net equity cash, post offices/hubs count, supply warehouses & supply stock/deployed counts, trucks count, MasterBags/DispatchOrders, Carrier Partners, Posts, RAG Docs, Backups, and total withdrawn.
     - `ROLE_BRANCH_MANAGER`: Province-scoped warehouses/post offices, branch staff, trucks, incoming/outgoing orders (total, delivered, failed, returning, success rate), deployed supplies, and branch dispatch orders.
     - `ROLE_POST_OFFICE_MANAGER` & `ROLE_WAREHOUSE_STAFF`: Post-office scoped received orders, delivered orders, failed/returning orders, success rate, **supplies allocated to the post office** (total qty + item types + detailed breakdown), post-office staff count & today's attendance, post-office trucks count, sealed/in-transit MasterBags, and incoming/outgoing dispatch orders.
     - `ROLE_ACCOUNTANT`: Company actual cash & equity cash, COD collected & COD held for merchants, operational + salary expenses, pending vouchers, pending 3P payrolls, pending COD reconciliations, and **withdrawal totals (day / month / year / all-time)**.
     - `ROLE_INVENTORY_MANAGER`: Supply warehouses, in-stock quantity, deployed supplies at post offices, damaged supplies, low-stock alerts, supply tickets, recall tickets, and scrap sale revenue.
     - `ROLE_TRUCK_DRIVER`: Assigned truck & current warehouse, total/active/completed dispatch orders, bags hauled, completed trip km, valid attendance days, and paid salary/wallet balance.
     - `ROLE_DISPATCHER`: Fleet trucks (available vs in-transit vs maintenance), dispatch orders (waiting / active / completed), `SEALED` bags ready for dispatch, 3PL carriers, and in-transit orders.
     - `ROLE_SHIPPER`: Assigned orders, picking/delivering, delivered, failed/returning, success rate, cash collected / cash submissions, attendance days, wallet balance & paid 3P salary.
     - `ROLE_SECURITY_GUARD` (`ROLE_SECURITY`): Assigned post office, today's staff attendance check-ins at post office, trucks at post office, incoming/outgoing dispatch orders, bags processed.
     - `ROLE_MERCHANT`: Merchant's orders (total, in-transit/delivering, delivered, failed/returning, success rate), **available wallet balance**, **COD holding balance**, **total withdrawn**, reconciliation sheets count, and total shipping fees.
   - Multi-role users (e.g., `admin_rikkei` holding `ROLE_ADMIN, ROLE_WAREHOUSE_STAFF, ROLE_MERCHANT`) resolve by explicit authority priority starting with `ROLE_ADMIN`.
   - Every staff/admin role (including `ROLE_SHIPPER`, `ROLE_TRUCK_DRIVER`, `ROLE_DISPATCHER`, `ROLE_SECURITY_GUARD`) can open `/dashboard` via the sidebar without forced redirect away when explicitly visiting `/dashboard`.

2. **Accountant Withdrawal History & Day/Month/Year Statistics:**
   - Inside `AccountantDashboardPage` (plus APIs in `BillingController`), accountants & admins manage **all wallet withdrawals (`WITHDRAWAL`) across all accounts** (Merchants + Employees):
     - Full searchable, status/date-range filterable table showing transaction code, account owner (`fullName`, `username`, `phoneNumber`, `roles`), bank info, withdrawal amount, balance after, status, timestamp, and accountant review note.
     - Real-time statistics aggregated by **selected Day (`date`)**, **selected Month (`month/year`)**, **selected Year (`year`)**, and **All-Time**, complete with:
       - Per-day breakdown across the selected month (`day 1..N`)
       - Per-month breakdown across the selected year (`month 1..12`)
       - Per-year breakdown across all years
     - CSV export (UTF-8 BOM) and idempotent Accountant verification/review action (`PATCH .../status`) that updates review note/status and safely refunds wallet balance if rejecting a non-rejected transaction.

---

## 2. Architecture & Reuse

- **Backend Overview Endpoint:** New `DashboardController` (`GET /api/v1/dashboard/overview`) + `RoleOverviewServiceImpl` reusing existing `OrderService.getDashboardStats`, `PayrollService.getAccountantDashboard`, and existing Spring Data JPA repositories (`UserRepository`, `WarehouseRepository`, `TruckRepository`, `SupplyWarehouseRepository`, `PostOfficeSupplyInventoryRepository`, `SupplyInventoryRepository`, `MasterBagRepository`, `DispatchOrderRepository`, `WalletTransactionRepository`, etc.). Zero duplicate treasury/order formulas.
- **Backend Withdrawal Management:** Extend `BillingController` & `BillingServiceImpl` & `WalletTransactionRepository` with dedicated accountant withdrawal query, Day/Month/Year statistical aggregation, CSV export, and audit status update.
- **Frontend UI:**
  - Upgrade `DashboardPage.tsx` to render unified `RoleOverviewResponse` KPI cards (clickable navigation to each managed module) + role-specific detail breakdown sections alongside date-range filtering, quick search, and recent operational orders.
  - Upgrade `AppLayout.tsx` so all roles see their Overview item in the sidebar; stop `DashboardPage` from redirecting `ACCOUNTANT`/`INVENTORY_MANAGER` away when they intentionally open `/dashboard`.
  - Add a new tab **"Quản lý Rút tiền & Thống kê (Ngày/Tháng/Năm)"** inside `AccountantDashboardPage.tsx`.
