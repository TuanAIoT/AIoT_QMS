# Zalo App Backend API Status

## Confirmed and integrated

| API | Purpose | Notes |
| --- | --- | --- |
| `GET /zaloapp/organizations` | List organizations for selecting a location | Uses `_id` as backend organization ID and `idOrg` as public code. |
| `GET /zaloapp/services?organizationId=<organization _id>` | List services for one organization | `organizationId` is required and must be MongoDB `_id`. |
| `POST /zaloapp/ticket` | Create one ticket | Body is exactly `{ customerName, serviceId, organizationId }`. No phone/date/time fields yet. |
| `POST /zaloapp/ticket-status` | Read one ticket status | Body is exactly `{ ticketId, organizationId }`. Not a full queue endpoint. |
| `GET /service-counters` | Read counter metadata | Returns `data.items`; app shows counter cards with `idCounter`, service name, and `startNumber`. |
| `GET /procedures` | Read procedures | Returns `data.items`; app filters by organization and uses real `qrContent`. |
| `GET /contents` | Read content/media metadata | Returns `data.items`; app filters by organization and renders safe media/link states. |

## Backend confirmation still required

These features are intentionally disabled/pending in the Zalo App until backend provides confirmed APIs:

| Feature | Required API idea | Business notes |
| --- | --- | --- |
| Current booking by Zalo user | `GET /zaloapp/current-ticket` or equivalent | Must identify Zalo user server-side; no frontend fake history. |
| Ticket history | `GET /zaloapp/tickets/history` or equivalent | Must not expose other users' tickets. |
| Cancel ticket | `POST /zaloapp/ticket/cancel` or equivalent | Must validate ticket ownership and allowed statuses. |
| Queue realtime/full queue | `GET /zaloapp/queue-status` or equivalent | Must return current/next/waiting counts. `/service-counters` is only metadata. |
| Notifications | `GET /zaloapp/notifications`, `POST /zaloapp/ack-notification` | No mock notification polling in production. |
| Working-time booking | Backend-supported ticket schedule fields | Current ticket API does not accept booking date/time. |
| Device registration | `POST /zaloapp/register-device` or equivalent | Needed only if backend supports push/device tracking. |
| Survey submit from Zalo App | `POST /zaloapp/survey` or equivalent | Keep disabled until Zalo-safe contract is confirmed. |
| Zalo phone token exchange | `POST /zaloapp/phone-token/exchange` or equivalent | Phone is session-only in frontend now; not sent to ticket API. |

## Known backend issue to confirm

`POST /zaloapp/ticket` currently accepts `customerName`, but live response may return `customerName: ""`. The frontend sends the submitted name and keeps it only in the current in-session ticket UI when the backend returns blank. Backend should confirm whether `customerName` should be persisted and returned.
