# Instant Dispatch Enhancements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or subagent implementation to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver admin-configurable multi-order stacking per driver, Admin/Support instant-order cancellation across all layers, and 1–5 star driver rating (auto-5★ default) with rating-priority dispatch across `backend`, `go-dispatch`, `frontend`, `mobile`, and `mobile-driver`.

**Architecture:** `InstantPricingConfig` stores `maxActiveInstantOrdersPerDriver` (`1..20`, default `1`), enforced centrally by `InternalDispatchServiceImpl` (with cumulative unpaid `CASH` commission balance reservation) and reflected in `mobile-driver`'s `activeOrders[]` state. `OrderServiceImpl` grants `ROLE_SUPPORT` read/cancel visibility on non-terminal `INSTANT` orders and propagates cancel reasons to `go-dispatch` WebSocket `ORDER_CANCELLED` events. Completed `INSTANT` orders (`DELIVERED`) store explicit `driverRating` (`1..5`) + note while dynamically defaulting unrated delivered orders to `5.0`, queried in batch by `go-dispatch` to sort nearby drivers by `AverageRating DESC -> DistanceKm ASC -> DriverID ASC`.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Web Portal (frontend)"
        PM[PricingManagementPage: maxActiveOrders] -->|PUT /pricing/instant/config| BE
        OL[OrdersListPage & TrackOrderPage: Cancel / Rate 1-5] -->|POST /orders/:code/cancel & /rate-driver| BE
    end
    subgraph "Mobile Customer (mobile)"
        MO[orders/code.tsx: Rate Instant Driver] -->|POST /orders/:code/rate-driver| BE
    end
    subgraph "Core Backend (Spring Boot)"
        BE[OrderService & InternalDispatchService & InstantPricingService] -->|X-Internal-Secret cancel w/ reason| GD
        BE --> DB[(PostgreSQL: InstantPricingConfig + Order)]
    end
    subgraph "Realtime Dispatch (go-dispatch)"
        GD[Matcher: sort by Rating DESC then Dist ASC] -->|GET eligibility & /drivers/ratings| BE
        GD -->|WS OFFER / CANCEL / CONFIRMED| MD
    end
    subgraph "Driver App (mobile-driver)"
        MD[DriverDispatchContext: activeOrders & Switcher] -->|GET /orders/instant-driver/active-list| BE
    end
```

**Tech Stack:** Java 21 / Spring Boot 3.3 / JUnit 5 + Mockito, Go 1.23 / Gin / Redis GEO / Gorilla WebSocket, React 18 / TypeScript / Ant Design 5 / Vite, React Native 0.88 / Expo 58 / Jest + `ts-jest`.

**Spec:** [2027-01-01-instant-dispatch-enhancements-design.md](file:///d:/My_Project/Logistics_research_project/docs/superpowers/specs/2027-01-01-instant-dispatch-enhancements-design.md)

## Global Constraints
- Preserve backward compatibility for existing endpoints (`GET /api/v1/orders/instant-driver/active`, `PUT /api/v1/pricing/instant/config`, `POST /api/v1/orders/{trackingCode}/cancel`).
- All null/unset `maxActiveInstantOrdersPerDriver` values default strictly to `1`; values `< 1` clamp or validate cleanly (`1..20`).
- All unrated `DELIVERED` `INSTANT` orders (including historical rows with `driverRating == null`) contribute `5.0` stars toward `averageRating`, and drivers with `0` completed orders start at `5.0`.
- Re-rating an already explicitly rated order (`driverRatedAt != null`) must fail cleanly (`409 Conflict`).
- Admin/Support cancellation of `INSTANT` orders must NEVER increment `driverDailyCancelCount` or trigger `DRIVER_LOCKED`.
- `go-dispatch` must never drop or stall dispatch if `GetDriverRatings` backend call fails (fall back gracefully to `5.0` rating and sort by `DistanceKm ASC`).
- After the final edit in each module, static checks (`typecheck`, compile) and test suites must exit `0` with zero failures.

## Review Focus
- Driver holds `2` active `CASH` orders with `5,000đ` commission each and has `7,000đ` available balance -> eligibility must deny a 3rd `5,000đ`-commission order because reserved pending commission (`5,000đ + 5,000đ = 10,000đ`) already leaves insufficient margin once both `CASH` orders complete.
- Admin/Support cancels an `INSTANT` order mid-delivery (`PICKED_UP` or `RETURNING`) while driver holds `2` orders -> `ORDER_CANCELLED` notifies driver with exact reason, removes ONLY the cancelled `orderId` from `activeOrders[]`, leaves remaining active order untouched, and does not increment daily cancel count.
- Two drivers within the 3km ring: Driver A at `2.4 km` with `5.0★` vs Driver B at `0.5 km` with `4.2★` -> `go-dispatch` offers Driver A first, and falls back to Driver B if A rejects/times out; when Driver C is `1.8 km` with `5.0★`, C precedes A (`5.0★` tie broken by closer distance).
- Driver completes `2` instant orders: Order 1 unrated (auto `5★`), Order 2 rated `3★` with comment `"Giao hơi chậm"` -> average rating computes `(5 + 3) / 2 = 4.0★`, while Driver still sees customer can rate Order 1 explicitly (`1–5★`), updating average immediately on submission.
- Driver on `mobile-driver` switches rapidly between `#ORD-1 (ASSIGNED)` and `#ORD-2 (PICKED_UP)` while typing POD receiver name / photo -> per-order modal/form inputs reset cleanly for the newly selected order without leaking POD photo URL from `#ORD-1` onto `#ORD-2`.

---

## Tasks

### Task 1: Backend Schema, Config, Eligibility, Cancel & Driver Rating APIs
**Files:**
- Modify: `backend/src/main/java/vn/rikkei/post/entity/InstantPricingConfig.java`
- Modify: `backend/src/main/java/vn/rikkei/post/dto/pricing/InstantPricingConfigRequest.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/impl/InstantPricingServiceImpl.java`
- Modify: `backend/src/main/java/vn/rikkei/post/entity/Order.java`
- Modify: `backend/src/main/java/vn/rikkei/post/dto/order/OrderResponse.java`
- Modify: `backend/src/main/java/vn/rikkei/post/dto/dispatch/DriverEligibilityResponse.java`
- Modify: `backend/src/main/java/vn/rikkei/post/dto/auth/AuthResponse.java`
- Create: `backend/src/main/java/vn/rikkei/post/dto/order/RateInstantDriverRequest.java`
- Create: `backend/src/main/java/vn/rikkei/post/dto/dispatch/DriverRatingSummary.java`
- Create: `backend/src/main/java/vn/rikkei/post/dto/dispatch/DriverActiveOrdersResponse.java`
- Modify: `backend/src/main/java/vn/rikkei/post/repository/OrderRepository.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/OrderService.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/InternalDispatchService.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/impl/OrderServiceImpl.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/impl/InternalDispatchServiceImpl.java`
- Modify: `backend/src/main/java/vn/rikkei/post/service/impl/AuthServiceImpl.java`
- Modify: `backend/src/main/java/vn/rikkei/post/controller/OrderController.java`
- Modify: `backend/src/main/java/vn/rikkei/post/controller/InternalDispatchController.java`
- Create: `backend/src/test/java/vn/rikkei/post/service/InstantEnhancementsTest.java`

- [ ] Write failing JUnit tests in `InstantEnhancementsTest.java` covering:
  - `InstantPricingServiceImpl.updateConfig` persisting `maxActiveInstantOrdersPerDriver` and rejecting invalid `< 1`.
  - `InternalDispatchServiceImpl.checkDriverEligibility` permitting multiple concurrent active orders when `maxActiveOrders > 1`, blocking at `activeCount >= maxActiveOrders`, and accounting for cumulative unpaid `CASH` reserved commissions.
  - `OrderServiceImpl`: `ROLE_SUPPORT` visibility in `getOrders`, Admin/Support cancelling `INSTANT` orders in `CREATED`/`PICKED_UP`/`RETURNING` while forwarding cancel reason to `go-dispatch`, `rateInstantDriver` validating `1..5` + `DELIVERED` + `INSTANT` + rejecting re-rating with `409 Conflict`, and defaulting unrated `DELIVERED` `INSTANT` orders to `5.0★` in `getDriverRatings`.
- [ ] Run `.\gradlew.bat test --tests vn.rikkei.post.service.InstantEnhancementsTest` and verify FAIL (RED).
- [ ] Implement entities, DTOs, repository queries, service logic, and controller endpoints.
- [ ] Run full `.\gradlew.bat test --rerun-tasks` and confirm ALL suites PASS (GREEN).

### Task 2: Go Dispatch Priority Sort by Rating, Max-Order Plumbing & Cancel Reason Propagation
**Files:**
- Modify: `go-dispatch/internal/client/backend_client.go`
- Modify: `go-dispatch/internal/dispatch/matcher.go`
- Modify: `go-dispatch/internal/handler/http.go`
- Modify: `go-dispatch/internal/dispatch/matcher_test.go`
- Modify: `go-dispatch/internal/handler/http_test.go`
- Modify: `go-dispatch/internal/ws/hub_test.go` (if any mock implements `BackendClient`)

- [ ] Write failing Go tests in `matcher_test.go` & `http_test.go` verifying:
  - Higher average-rating candidate driver (`5.0` vs `4.2`) is offered first within the same radius ring even when farther away (`2.4km` vs `0.5km`), and equal ratings tie-break by closer `DistanceKm`.
  - Graceful fallback to `5.0` if `GetDriverRatings` errors.
  - `CancelDispatchOrder` passes custom reason string through `CancelOrder` -> `ORDER_CANCELLED` WS payload.
  - `DriverEligibilityResponse` decodes `maxActiveOrders`, `activeOrderCount`, and `averageRating` cleanly.
- [ ] Run `go test -count=1 ./...` and verify RED failure on new tests.
- [ ] Implement `GetDriverRatings`, `sortCandidatesByRatingAndDistance`, and `CancelOrderWithReason` cleanly in `go-dispatch`.
- [ ] Run `go test -count=1 ./...` and verify ALL Go packages PASS.

### Task 3: Frontend Web UI (`PricingManagementPage`, `OrdersListPage`, `TrackOrderPage`, `types`, `api`)
**Files:**
- Modify: `frontend/src/types/index.ts`
- Modify: `frontend/src/api/order.ts`
- Modify: `frontend/src/pages/PricingManagementPage.tsx`
- Modify: `frontend/src/pages/OrdersListPage.tsx`
- Modify: `frontend/src/pages/TrackOrderPage.tsx`

- [ ] Update TypeScript interfaces (`InstantPricingConfig`, `Order`, `RateInstantDriverPayload`) and `orderApi.rateInstantDriver` / `orderApi.cancelOrder(trackingCode, reason)`.
- [ ] Add `maxActiveInstantOrdersPerDriver` (`1..20`) control + weather/peak helper copy to `PricingManagementPage.tsx` Instant Config form.
- [ ] Update `OrdersListPage.tsx`:
  - Allow `ROLE_ADMIN` and `ROLE_SUPPORT` to cancel non-terminal `INSTANT` orders (`CREATED`, `PICKED_UP`, `RETURNING`) with a reason modal.
  - Add Driver Rating modal (`1–5★` `Rate` + comment, defaulting visually to `5★` before explicit submit) and rating badge column/info for `DELIVERED` `INSTANT` orders.
- [ ] Update `TrackOrderPage.tsx` to display `instantDriverAverageRating`, submitted/default star rating + comment, and inline rating modal/form for completed `INSTANT` orders.
- [ ] Run `npm run build` (`tsc && vite build`) in `frontend/` and verify exit `0`.

### Task 4: Mobile Customer/Ops App (`mobile`) Rating & Cancel Reason Alignment
**Files:**
- Modify: `mobile/src/types/index.ts`
- Modify: `mobile/src/api/endpoints.ts`
- Modify: `mobile/src/app/orders/[code].tsx`
- Modify: `mobile/src/app/(tabs)/orders.tsx`
- Create: `mobile/src/__tests__/instantRating.test.ts`

- [ ] Write unit tests in `mobile/src/__tests__/instantRating.test.ts` verifying rating validation (`1..5`), effective rating display fallback (`5★` mặc định when `DELIVERED` `INSTANT` unrated), and Support/Admin cancel eligibility helper.
- [ ] Add `orderApi.rateInstantDriver` & types in `mobile`, plus interactive `1–5★` star rating & comment card on `orders/[code].tsx` and rating indicator in `orders.tsx`.
- [ ] Run `npm run typecheck` and `npm test -- --watchAll=false` in `mobile/` and confirm PASS.

### Task 5: Mobile Driver App (`mobile-driver`) Multi-Order Stacking & Rating Display
**Files:**
- Modify: `mobile-driver/src/types/index.ts`
- Modify: `mobile-driver/src/services/tokenStorage.ts`
- Modify: `mobile-driver/src/services/api.ts`
- Modify: `mobile-driver/src/services/driverAppHelpers.ts`
- Modify: `mobile-driver/src/context/DriverDispatchContext.tsx`
- Modify: `mobile-driver/src/app/(tabs)/radar.tsx`
- Modify: `mobile-driver/src/app/(tabs)/active-order.tsx`
- Modify: `mobile-driver/src/app/(tabs)/profile.tsx`
- Modify: `mobile-driver/src/__tests__/driverAppHelpers.test.ts`

- [ ] Write failing unit tests in `driverAppHelpers.test.ts` for:
  - Upserting multiple active orders (`OFFER_CONFIRMED` appends without clobbering existing held orders).
  - Partial cancellation (`ORDER_CANCELLED` removes only matching `orderId`, preserves remaining active orders).
  - Claim allowance helper (`canClaimAnotherOrder(activeCount, maxActiveOrders)`).
- [ ] Run Jest to observe RED failure, then implement multi-order `activeOrders[]` storage, context switcher (`selectedActiveOrderId`), `radar.tsx` capacity bar + active orders cards, `active-order.tsx` order switcher pills & form reset on switch, and driver rating badge in `profile.tsx`/`radar.tsx`.
- [ ] Run `npm run typecheck` and `npm test -- --watchAll=false` in `mobile-driver/` and confirm ALL PASS.

### Task 6: Cross-Repository Final Verification & Commit
- [ ] Run ALL 5 verification suites sequentially/cleanly after final edits:
  - `backend`: `.\gradlew.bat test --rerun-tasks`
  - `go-dispatch`: `go test -count=1 ./...`
  - `frontend`: `npm run build` (`tsc && vite build`)
  - `mobile`: `npm run typecheck` & `npm test -- --watchAll=false`
  - `mobile-driver`: `npm run typecheck` & `npm test -- --watchAll=false`
- [ ] Verify clean `git diff --stat` and commit cohesive milestone commits cleanly on `main`.
