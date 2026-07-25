# Zalo App Backend Mapping

This document records the current mapping between the real backend schema, the Zalo BFF, and the Zalo Mini App UI.

## Organization → Location

| Backend field | Frontend field | Rule |
| --- | --- | --- |
| `_id` | `backendId` / `organizationId` | MongoDB ID used for backend requests. |
| `idOrg` | `id` / `locationId` / `organizationCode` | Public organization code shown/kept in session. |
| `name` | `name` / `locationName` | Trim before display. |
| `address` | `address` | Optional; default empty string. |
| `logoUrl`, `logo`, `imageUrl` | `logoUrl` | Optional. |
| `phone`, `hotline`, `telephone` | `hotline` | Optional. |
| `email` | `email` | Optional. |
| `website`, `url` | `website` | Optional. |

Do not auto-select `data[0]` as `AIoT000`; match by stored `idOrg` or backend `_id`.

## Service → Service

| Backend field | Frontend field | Rule |
| --- | --- | --- |
| `_id` | `id` / `serviceId` / `backendId` | MongoDB ID used in `POST /zaloapp/ticket`. |
| `idService` | `code` / `serviceCode` | Public code; trim trailing spaces. |
| `name` | `name` / `serviceName` | Trim before display. |
| `description` | `description` | Optional. |
| `organization._id` or `organization` | `locationId` relation | Request is scoped by organization ID; relation is kept for debug/filter only. |
| `status` | active filter | Keep `1`, `"1"`, `true`, or `"ACTIVE"` when present. |
| `deleted` | deleted filter | Drop when `deleted === true`. |

Duplicate services are de-duped after trim by `serviceCode + serviceName`.

## ServiceCounter → Counter metadata

`GET /service-counters` returns an envelope whose list lives in `data.items`.

| Backend field | Frontend field | Rule |
| --- | --- | --- |
| `_id` | `counterObjectId` / `serviceCounterId` | Stable identity; do not merge duplicate names or codes. |
| `idCounter` | `counterId` | Preserve after trim; do not convert/reformat. |
| `name` | `counterName` | Sort naturally by this field with numeric collation. |
| `organization._id` | `organizationId` / `locationId` | Used to filter selected organization. |
| `organization.idOrg` | `organizationCode` | Display/debug only. |
| `organization.name` | `locationName` | Optional display. |
| `service._id` | `serviceId` | Optional relation. |
| `service.idService` | `serviceCode` | Optional display/debug. |
| `service.name` | `serviceName` | Display. |
| `service.status` | active filter | Drop if inactive when status is present. |
| `startNumber` | `startNumber` | Number or `null`; `0` is valid. Label exactly as “Số bắt đầu”. |
| `staff`, `device` | not exposed | BFF strips these fields from public `/service-counters`. |

`/service-counters` is not a realtime queue API. Do not infer current number, next number, waiting count, or queue position from this endpoint.

## Procedure → Procedure

`GET /procedures` returns an envelope whose list lives in `data.items`.

| Backend field | Frontend field | Rule |
| --- | --- | --- |
| `_id` | `procedureId` | Stable identity. |
| `idProcedure` | optional code | Keep only if backend later exposes a dedicated UI field. |
| `name` | `procedureName` | Trim before display. |
| `description` | `description` | Optional. |
| `organization._id` or `organization` | `locationId` / `organizationId` | Filter by selected organization backend `_id`. |
| `organization.idOrg` | `organizationCode` | Optional debug/display. |
| `status` | `ACTIVE` / `INACTIVE` | Active when `1`, `"1"`, `true`, or `"ACTIVE"`. |
| `qrContent` | `qrContent` | Preserve backend value after trim; do not invent placeholders. |
| `deleted` | deleted filter | Drop when `deleted === true`. |

If `qrContent` is an HTTPS URL, the UI can open it. If it is non-URL text, the UI still renders a QR but does not create an invalid external link.

## Content → Document/content card

`GET /contents` returns an envelope whose list lives in `data.items`.

| Backend field | Frontend field | Rule |
| --- | --- | --- |
| `_id`, `idContent`, `contentId` | `documentId` | Stable identity. |
| `contentCode`, `idContent`, `code` | `documentCode` | Optional. |
| `name`, `title`, `contentName` | `title` | Trim before display. |
| `description`, `summary`, `note` | `description` | Optional. |
| `mediaContent`, `url` | `mediaContent` / `url` | Absolute HTTP(S) is used as-is; leading `/uploads/...` resolves against BFF base URL. |
| `content` | `content` | Text fallback. |
| `organization._id` or `organization` | `organizationId` | Filter by selected organization backend `_id`. |
| `deleted` | deleted filter | Drop when `deleted === true`. |

Do not autoplay media. Use image/video controls where applicable; otherwise show a link.

## Ticket response → Session ticket

| Backend field | Frontend field | Rule |
| --- | --- | --- |
| `_id` | `ticketId` | Used in `POST /zaloapp/ticket-status`. |
| `ticketNumber` | `ticketNumber` | Preserve as display text. |
| `organization._id` | `locationId` | Backend organization ID for status refresh. |
| `organization.idOrg` | public location code | Display/debug only when needed. |
| `organization.name` | `locationName` | Trim before display. |
| `service._id` | `serviceId` | Optional; preserve if returned. |
| `service.name` | `serviceName` | If missing after status refresh, keep session service name. |
| `customerName` | returned customer name | If blank, frontend keeps submitted name in the in-session UI only. |
| `serviceCounter._id` | `counterObjectId` | Optional. |
| `serviceCounter.idCounter` | `counterId` | Trim. |
| `serviceCounter.name` | `counterName` | Trim. |
| `status` | ticket status label | `0=WAITING`, `1=CALLING`, `2=FINISHED`, `3=CANCELLED`. |
| `createdAt`, `updatedAt` | timestamps | Display when present. |

Do not invent `currentNumber`, `waitingCount`, `queuePosition`, or estimated waiting time from `ticketNumber`.

## Request bodies

`POST /zaloapp/ticket`

```json
{
  "customerName": "Nguyen Van A",
  "serviceId": "<service MongoDB _id>",
  "organizationId": "<organization MongoDB _id>"
}
```

`POST /zaloapp/ticket-status`

```json
{
  "ticketId": "<ticket MongoDB _id>",
  "organizationId": "<organization MongoDB _id>"
}
```

No phone number, date of birth, booking date, booking time, counter ID, or ticket number is sent in the current official ticket contract.
