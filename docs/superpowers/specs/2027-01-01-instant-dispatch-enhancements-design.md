# Design Spec: Instant Delivery Multi-Order Limit, Admin/Support Cancellation & Driver Rating Priority

**Date:** 2027-01-01  
**Branch:** `main`  
**Scope:** `backend` (Spring Boot), `go-dispatch` (Go/Gin dispatch engine), `frontend` (React/Vite Web), `mobile` (Expo Customer/Shop/Ops app), `mobile-driver` (Expo Driver app)

## 1. Intent & Context
Three operational gaps currently restrict instant delivery operations (`INSTANT`):
1. **Rigid 1-order cap per driver**: `InternalDispatchServiceImpl.checkDriverEligibility` blocks any driver with >= 1 active instant order (`existsByInstantDriverIdAndInstantDispatchStatusIn`), and `mobile-driver` holds a singular `activeOrder`. During storms, heavy rain, cold weather, or peak surges when few drivers are online, Admins need a live system-wide setting to raise the concurrent active-order limit per driver so available drivers can stack multiple orders.
2. **Missing Admin/Support cancellation for instant orders**: `OrderServiceImpl.getScopedOrdersByUser` omits `ROLE_SUPPORT` (so Support staff see zero orders on `/orders`), `OrderServiceImpl.cancelOrder` only treats `ROLE_ADMIN` as privileged, and `cancelOrderForMerchant` rejects cancellation once an order leaves `CREATED` (`PICKED_UP` / `RETURNING`). Support & Admin need a dedicated way to cancel problematic `INSTANT` orders for customers cleanly across `backend`, `go-dispatch`, `frontend`, and `mobile-driver`.
3. **No post-delivery driver rating or quality-first dispatch priority**: Completed instant orders have no rating capture. Every completed `INSTANT` (`DELIVERED`) order should let the Shop/customer rate the driver `1–5` stars with an optional note, defaulting automatically to `5` stars (`5.0`) when unrated, and `go-dispatch` must offer incoming orders to drivers with the highest average star rating first.

## 2. Approaches Considered

### Feature 1 — System-Wide Max Active Orders per Driver
- **Chosen:** Add `maxActiveInstantOrdersPerDriver` (`Integer`, default `1`, min `1`, max `20`) to `InstantPricingConfig` (`instant_pricing_configs`) alongside existing instant-delivery admin configuration, expose it in `/api/v1/pricing/instant/config` and `DriverEligibilityResponse` / `GET /api/v1/orders/instant-driver/active-list`, enforce it in `InternalDispatchServiceImpl` (with cumulative unpaid `CASH` commission wallet reservation), and upgrade `mobile-driver` from singular `activeOrder` to `activeOrders[]` with an order switcher.
- **Rejected alternative:** Creating a separate `system_settings` table & endpoint. Rejected because `InstantPricingConfig` + `PricingManagementPage` (`PUT /api/v1/pricing/instant/config`) already serves as the Admin operational control center for `INSTANT` delivery; duplicating config stores splits operator workflow and adds unnecessary schema sprawl.

### Feature 2 — Admin/Support Cancellation of Instant Orders
- **Chosen:** Grant `ROLE_SUPPORT` full order visibility alongside `ROLE_ADMIN` in `OrderServiceImpl.getScopedOrdersByUser`, allow `ROLE_ADMIN` & `ROLE_SUPPORT` to cancel non-terminal `INSTANT` orders (`CREATED`, `PICKED_UP`, `RETURNING` -> `CANCELLED`, rejecting only `DELIVERED`/`RETURNED`/`CANCELLED`) via `POST /api/v1/orders/{trackingCode}/cancel` with an optional/audit `reason`, propagate the exact cancel `reason` to `go-dispatch` `/internal/dispatch/orders/{orderId}/cancel` -> WebSocket `ORDER_CANCELLED` -> `mobile-driver` removing only that `orderId` from `activeOrders[]` without penalizing the driver's daily cancel quota.
- **Rejected alternative:** Creating a separate `/support-cancel` endpoint. Reusing `POST /api/v1/orders/{trackingCode}/cancel` with role-aware checks (`isPrivilegedStaff = ROLE_ADMIN || ROLE_SUPPORT`) keeps Shop/Web/Mobile contracts unified while preserving strict Shop restrictions (`CREATED` only).

### Feature 3 — 1–5 Star Driver Rating (Default 5★) & Priority Dispatch
- **Chosen:** Store `driverRating` (`Integer`, `1..5`), `driverRatingComment` (`VARCHAR(1000)`), `driverRatedAt`, `driverRatedByUserId` directly on `Order`. Treat any completed (`DELIVERED`, `serviceType = 'INSTANT'`) order with `driverRating IS NULL` as `5` stars (`COALESCE(o.driverRating, 5)`) via JPQL aggregation so existing and unrated orders default immediately to `5.0` without background cron dependency, while allowing first-time explicit submission (`driverRatedAt == null`) via `POST /api/v1/orders/{trackingCode}/rate-driver`. Expose batch lookup `GET /api/v1/internal/dispatch/drivers/ratings?driverIds=...` to `go-dispatch`, where `matcher.go` sorts candidate drivers in each radius ring & retry round by `AverageRating DESC`, then `DistanceKm ASC`, then `DriverID ASC`.
- **Rejected alternative:** Materializing a separate `driver_ratings` table + scheduled batch job to auto-insert 5★ rows after N hours. Rejected because lazy 5★ aggregation via `COALESCE(driverRating, 5)` guarantees instantaneous 5★ default upon completion (and works retroactively on historical rows) while keeping submission single-source-of-truth on `Order`.

## 3. Core Architecture & Constraints

### Database & DTOs (`backend`)
- `InstantPricingConfig`: add `@Column(name = "max_active_instant_orders_per_driver") private Integer maxActiveInstantOrdersPerDriver = 1;`. Always normalize null/`< 1` to `1`.
- `Order`: add `driverRating` (`Integer`), `driverRatingComment` (`String`, length 1000), `driverRatedAt` (`LocalDateTime`), `driverRatedByUserId` (`Long`).
- `OrderResponse`: add `driverRating`, `driverRatingComment`, `driverRatedAt`, `driverRatingIsDefault` (`Boolean`: `true` when `DELIVERED` `INSTANT` and `driverRatedAt == null`), `instantDriverAverageRating` (`Double`), `instantDriverRatingCount` (`Long`).
- `DriverEligibilityResponse` & `AuthResponse`: add `maxActiveOrders`, `activeOrderCount`, `averageRating` / `driverAverageRating`, `driverRatingCount`.
- New endpoints:
  - `GET /api/v1/orders/instant-driver/active-list` (`ROLE_INSTANT_DRIVER`, `ROLE_ADMIN`) -> `{ orders, activeCount, maxActiveOrders, averageRating, ratingCount }` (keep `/active` intact returning top order for backward compatibility).
  - `POST /api/v1/orders/{trackingCode}/rate-driver` -> `{ rating: 1..5, comment?: string }` (`MERCHANT`/`CUSTOMER` owner or `ROLE_ADMIN`/`ROLE_SUPPORT`; `DELIVERED` `INSTANT` only; rejects re-rating with `409 Conflict`).
  - `GET /api/v1/internal/dispatch/drivers/ratings?driverIds=...` (`X-Internal-Secret`) -> `Map<Long, DriverRatingSummary>`.

### Financial & Concurrency Safety
- In `InternalDispatchServiceImpl.checkDriverEligibility`:
  - Count active orders via `countByInstantDriverIdAndInstantDispatchStatusIn(driverId, ["ASSIGNED", "PICKED_UP", "RETURNING"])`.
  - Compute reserved commission = sum of active `CASH` (non-`ONLINE`/non-`WALLET`) orders' `driverCommissionAmount` (or `shippingFee * commissionRate` if null) + `requiredCommission` for candidate order so wallet cannot go negative when stacking multiple orders.
  - Admin/Support instant order cancellation does NOT touch `driverDailyCancelCount` or lock driver; if `instantDriverId` was set, notify `go-dispatch` after DB commit.

### Dispatch Priority (`go-dispatch`)
- Add `GetDriverRatings(ctx, driverIDs)` to `BackendClient`. If backend fails or omits a driver ID, default gracefully to `5.0` rating so dispatch never stalls.
- Sort candidates per radius (`3km -> 5km -> 10km`) and retry rounds by: `AverageRating DESC` -> `DistanceKm ASC` -> `DriverID ASC`.
- `CancelOrder` & `CancelDispatchOrder` pass optional `Reason` through to `ORDER_CANCELLED` WebSocket payload.

### UI Surfaces
- **Web (`frontend`)**:
  - `PricingManagementPage.tsx`: add **"Giới hạn đơn đồng thời / tài xế (Trời mưa / Cao điểm)"** (`maxActiveInstantOrdersPerDriver`, `1..20`) to `InstantPricingConfig` form; display rating/limit clearly. Also surface quick status/link or control in `DispatchManagementPage.tsx` (`Hỏa tốc` operational awareness).
  - `OrdersListPage.tsx`: enable cancellation for `ROLE_SUPPORT` & `ROLE_ADMIN` on non-terminal `INSTANT` orders with mandatory/editable reason Modal; add **"Đánh giá tài xế"** (`1–5★` + note) action on `DELIVERED` `INSTANT` orders and show submitted/default star rating badge.
  - `TrackOrderPage.tsx`: show driver's average rating on the driver card, display default `5★` or submitted review on `DELIVERED` `INSTANT` orders, and provide inline `1–5★` rating form for owner/Admin when not yet rated.
- **Mobile Customer/Ops (`mobile`)**:
  - `orders/[code].tsx` & `orders.tsx`: display driver's rating & `INSTANT` driver rating form (`1–5★` stars + comment, note explaining default 5★) on `DELIVERED` `INSTANT` orders.
- **Mobile Driver (`mobile-driver`)**:
  - `DriverDispatchContext.tsx` & `tokenStorage.ts` & `driverAppHelpers.ts`: manage `activeOrders[]` (`selectedActiveOrderId`, `maxActiveOrders`), sync via `/orders/instant-driver/active-list`, append on `OFFER_CONFIRMED`, remove only matching `orderId` on `ORDER_CANCELLED`.
  - `radar.tsx`: display active order count vs limit (`Đang nhận X/Y đơn`), list active orders with quick open, allow claiming & receiving offers while `activeOrders.length < maxActiveOrders`.
  - `active-order.tsx`: render order switcher strip when `activeOrders.length > 1`, clear per-order POD form state cleanly on switch, operate independently per `orderId`.
  - `profile.tsx`: show driver's average star rating & rated order count cleanly.
