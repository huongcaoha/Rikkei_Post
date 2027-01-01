# Instant Order Chat & Radar Red-Dot Implementation Plan

> **For agentic workers:** Follow strict TDD, edit each module with focused unit tests, and run full verification across all 5 modules before committing.

**Goal:** Add per-order real-time chat between Shop and Instant Driver (automatically locked & ended upon order completion/cancellation) and render all unassigned/waiting instant orders on the Driver Radar map as small red dots instead of orange box pills.

**Architecture Diagram:**
```mermaid
graph LR
    Shop["Shop Web / Mobile"] <-->|"REST + STOMP /topic/orders/{code}/chat"| BE["Spring Boot Backend"]
    BE <-->|"PG: instant_order_chat_messages"| DB[(PostgreSQL)]
    BE -->|"POST /internal/dispatch/orders/{id}/chat-event"| GO["go-dispatch (:8085)"]
    GO -->|"WS /ws/driver: ORDER_CHAT_MESSAGE / ORDER_CHAT_CLOSED / WAITING_ORDERS_UPDATED"| DRV["mobile-driver"]
    DRV -->|"GET / POST /orders/{code}/chat"| BE
```

**Tech Stack:** Java 21 / Spring Boot 3 / STOMP WebSocket, Go 1.23 / Gin / Gorilla WS, React / TypeScript / Ant Design, React Native / Expo / Leaflet WebView.

**Spec:** `docs/superpowers/specs/2027-01-01-instant-chat-and-radar-dot-design.md`

---

### Task 1: Backend Instant Order Chat & Auto-Close Enforcement
- Create entity `InstantOrderChatMessage`, repository `InstantOrderChatMessageRepository`, DTOs (`OrderChatMessageResponse`, `OrderChatSessionResponse`, `SendOrderChatMessageRequest`), service (`OrderChatService`, `OrderChatServiceImpl`), controller (`OrderChatController`).
- Wire `notifyChatClosed` in `InternalDispatchServiceImpl` (`DELIVERED`, `RETURNED`, auto-cancel) and `OrderServiceImpl` (`cancelOrder` on `INSTANT`).
- Write TDD tests in `InstantOrderChatTest.java` covering participant auth, active message exchange, `409 Conflict` when unassigned or completed/returned/cancelled, and automatic closure notification.

### Task 2: Go Dispatch Immediate Waiting Exposure & Internal Chat Push
- Update `go-dispatch/internal/dispatch/matcher.go` to surface newly created `SEARCHING` orders into Redis waiting GEO on `DispatchOrder` entry and clean up on assign / 409 conflict / cancel.
- Add `POST /api/v1/internal/dispatch/orders/:orderId/chat-event` on `go-dispatch/internal/handler/http.go` forwarding WS `ORDER_CHAT_MESSAGE` / `ORDER_CHAT_CLOSED` to `Hub.SendToDriver`.
- Add unit tests in `matcher_test.go` and `http_test.go`.

### Task 3: Mobile Driver Radar Small Red Dots & Shop Chat Modal
- Replace `.pin-waiting` orange `📦 ...km` pill in `driverAppHelpers.ts` with `.pin-waiting-dot` small red circle dot (`12px`, `#dc2626`, white border), update Radar caption in `radar.tsx`.
- Add chat types (`OrderChatSession`, `OrderChatMessage`), REST calls (`api.ts`), WS message types (`wsClient.ts`), pure chat helpers (`driverAppHelpers.ts`), and interactive Chat Modal with locked-session state on `active-order.tsx`.
- Add TDD unit tests in `driverAppHelpers.test.ts` and verify `typecheck` + `jest`.

### Task 4: Frontend Web Order Chat Modal
- Add chat types (`frontend/src/types/index.ts`) and REST API methods (`frontend/src/api/order.ts`).
- Build reusable `frontend/src/components/OrderChatModal.tsx` with STOMP `/topic/orders/{code}/chat` subscription and ended-chat lock UI.
- Wire **"Nhắn tài xế"** button into `OrdersListPage.tsx` and `TrackOrderPage.tsx`.
- Verify `npm run build`.

### Task 5: Mobile Shop Order Chat UI
- Add chat types (`mobile/src/types/index.ts`), REST methods (`mobile/src/api/endpoints.ts`), pure helpers (`mobile/src/utils/instantChat.ts`), and TDD test `mobile/src/__tests__/instantChat.test.ts`.
- Wire interactive chat Modal + ended-session notice into `mobile/src/app/orders/[code].tsx` (using `mobileWebSocketService` STOMP) and quick chat button in `mobile/src/app/(tabs)/orders.tsx`.
- Verify `npm run typecheck && npm test -- --watchAll=false`.

### Task 6: Cross-Repo Verification & Clean Commit
- Run all 5 verification commands after final edits and commit cleanly on `main`.
