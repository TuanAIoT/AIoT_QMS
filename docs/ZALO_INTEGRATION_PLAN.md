# Zalo App Integration Plan

## Current architecture

```mermaid
flowchart LR
  Zalo["Zalo Mini App HTTPS"] --> BFF["Zalo BFF / mock-zalo-qms-server HTTPS tunnel"]
  BFF --> Backend["Real backend HTTP"]
```

The Zalo Mini App does not call the HTTP backend directly because production Mini App pages run in an HTTPS WebView. The BFF handles backend authentication, refresh, retry, CORS, timeout, sanitized logging, and response forwarding.

## Current confirmed flow

Integrated through the BFF:

1. `GET /zaloapp/organizations`
2. `GET /zaloapp/services?organizationId=<organization _id>`
3. `POST /zaloapp/ticket`
4. `POST /zaloapp/ticket-status`
5. `GET /service-counters`
6. `GET /procedures`
7. `GET /contents`

The frontend uses `VITE_QMS_API_BASE_URL` to call the BFF. Backend credentials and tokens stay server-side only.

## User flow

1. App loads organizations.
2. User selects an organization.
3. App loads services with the selected organization MongoDB `_id`.
4. User enters full name and optional phone number.
5. App creates a ticket with `{ customerName, serviceId, organizationId }`; phone is kept only in React session.
6. App shows the session ticket.
7. “Số đã đặt” shows the current session ticket only; no manual “Cập nhật trạng thái” button.
8. “Tình hình số thứ tự” loads `/service-counters` and shows counter metadata only.
9. “Thủ tục” loads `/procedures` and renders real QR content.
10. “Nội dung/Tài liệu” loads `/contents` and renders safe media/link states.

## Metadata versus queue

`GET /service-counters` is not a queue realtime endpoint. It only describes counters and service relations:

- counter name/code
- service name/code
- organization relation
- `startNumber`

Do not display or infer current number, next number, waiting count, or user position from this endpoint.

## Disabled until backend confirms APIs

- Current booking lookup by Zalo user.
- Ticket history.
- Cancel ticket.
- Full queue/realtime queue.
- Notification polling/ack/popup.
- Working-time driven booking.
- Survey submit.
- Device registration for push.
- Zalo phone token exchange.

These screens should show `Chức năng đang được cập nhật.` or a narrow empty state rather than using mock/fake data.

## Next migration steps

1. Backend confirms contracts for missing APIs.
2. Add BFF proxy routes one by one with tests.
3. Add frontend API client methods only after each BFF contract is stable.
4. Replace pending UI states with real data views.
5. Keep Postman collections synchronized with the official API list.
