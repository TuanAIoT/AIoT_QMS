# Zalo Mock Postman Testing

Status: DRAFT - BACKEND_CONFIRMATION_REQUIRED

Mục tiêu của tài liệu này là giúp kiểm thử luồng Zalo App và `@qms/mock-zalo-qms-server` bằng Postman theo cùng một nguồn dữ liệu mock.

## 1. Base URL

Không hard-code URL tunnel vào source. Trong Postman, đặt biến môi trường:

- `baseUrl=http://localhost:3023`

Khi test qua tunnel hoặc Cloudflare, chỉ đổi giá trị biến `baseUrl`, không đổi path endpoint.

Ví dụ:

- Local: `http://localhost:3023`
- Tunnel: `https://<your-tunnel-host>`

## 2. Response format chung

Mock server đang trả theo 2 dạng:

```json
{
  "ok": true,
  "data": {}
}
```

hoặc:

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "..."
  }
}
```

Riêng `/health` hiện trả:

```json
{
  "ok": true
}
```

## 3. CORS / preflight

Mock server đang hỗ trợ:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, Authorization, X-Request-ID`
- `OPTIONS` trả `204`
- `Cache-Control: no-store`

Điều này phù hợp để Zalo WebView, browser dev mode hoặc tunnel Cloudflare cùng gọi API.

## 4. Endpoint kiểm thử chính

### Health

- `GET {{baseUrl}}/health`

Mục đích:

- xác nhận mock server đang chạy

### Reset toàn bộ dữ liệu mock

- `POST {{baseUrl}}/api/zalo/dev/reset`

Tác dụng hiện tại:

- xóa booking / ticket
- reset queue
- xóa notification logs

### Lấy danh sách đơn vị

- `GET {{baseUrl}}/api/zalo/locations`

### Lấy lĩnh vực theo đơn vị

- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/areas`

Ví dụ:

- `locationId=loc-cumta`

### Lấy dịch vụ theo đơn vị + lĩnh vực

- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/services?areaId={{areaId}}`

Ví dụ:

- `locationId=loc-cumta`
- `areaId=area-justice`

### Tạo booking / ticket

Endpoint chính app đang dùng:

- `POST {{baseUrl}}/api/zalo/bookings`

Body JSON mẫu:

```json
{
  "locationId": "loc-cumta",
  "areaId": "area-justice",
  "serviceId": "svc-justice-1",
  "fullName": "Nguyen Van A",
  "bookingDate": "2026-06-30"
}
```

Ghi chú:

- `fullName` là bắt buộc
- `bookingDate` phải là `YYYY-MM-DD`
- body hiện chỉ được chứa đúng 5 field trên

### Lấy booking hiện tại theo đơn vị

- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/bookings/current`

### Lấy lịch sử booking theo đơn vị

- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/bookings/history`

### Lấy ticket/booking chi tiết

- `GET {{baseUrl}}/api/zalo/bookings/{{ticketId}}`

### Hủy ticket/booking

- `POST {{baseUrl}}/api/zalo/bookings/{{ticketId}}/cancel`

### Xem queue status theo đơn vị

- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/queue-status`

### Gọi số tiếp theo

- `POST {{baseUrl}}/api/zalo/dev/call-next`

Body JSON mẫu:

```json
{
  "locationId": "loc-cumta"
}
```

Có thể gửi body rỗng để mock xử lý toàn bộ location đang có queue:

```json
{}
```

### Xem notification logs

- `GET {{baseUrl}}/api/zalo/dev/notifications`

### Reset riêng notification logs

- `POST {{baseUrl}}/api/zalo/dev/reset-notifications`

## 5. Endpoint tương thích cũ

Mock server vẫn đang giữ alias cũ để hỗ trợ kiểm thử:

- `GET {{baseUrl}}/api/zalo/bookings`
- `GET {{baseUrl}}/api/zalo/tickets`
- `GET {{baseUrl}}/api/zalo/services?locationId={{locationId}}`

Ghi chú:

- Zalo App hiện dùng endpoint `bookings` làm chính
- `tickets` là alias cũ, hữu ích nếu Postman collection cũ còn dùng
- với luồng app hiện tại, nên ưu tiên các endpoint có path theo `locations/...`

## 6. Quy trình test giống thật

### Bước 1: reset dữ liệu

- `POST /api/zalo/dev/reset`

### Bước 2: lấy danh sách đơn vị

- `GET /api/zalo/locations`

Chọn một `locationId`, ví dụ:

- `loc-cumta`

### Bước 3: lấy lĩnh vực

- `GET /api/zalo/locations/loc-cumta/areas`

Kỳ vọng có 4 nhóm chính:

- `Tư pháp, hộ tịch`
- `Văn hóa, xã hội`
- `Doanh nghiệp, pháp luật, công an`
- `Các lĩnh vực khác`

### Bước 4: lấy dịch vụ

- `GET /api/zalo/locations/loc-cumta/services?areaId=area-justice`

Chọn một `serviceId`, ví dụ:

- `svc-justice-1`

### Bước 5: tạo 5 phiếu

Gọi `POST /api/zalo/bookings` 5 lần với cùng `locationId`, `areaId`, `serviceId`, đổi `fullName`.

Kỳ vọng:

- `ticketNumber` tăng dần `0001`, `0002`, `0003`, `0004`, `0005`
- response có:
  - `ticketId`
  - `ticketNumber`
  - `locationId`, `locationName`
  - `areaId`, `areaName`
  - `serviceId`, `serviceName`
  - `fullName`
  - `bookingDate`
  - `status`
  - `qrPayload`
  - `canCancel`

### Bước 6: mở Zalo App

Zalo App cần trỏ tới cùng `baseUrl` mock server.

Kiểm tra:

- chọn đúng đơn vị
- nhìn thấy lịch 7 ngày
- chọn lĩnh vực / dịch vụ được
- nếu refresh hoặc mở lại màn “Số đã đặt” / “Tình hình số thứ tự” thì đọc đúng dữ liệu mock hiện tại

### Bước 7: xem queue status ban đầu

- `GET /api/zalo/locations/loc-cumta/queue-status`

Kỳ vọng:

- có danh sách quầy
- `waitingCount` phản ánh đúng số phiếu đang chờ
- queue payload không lộ `fullName` hay raw `qrPayload`

### Bước 8: gọi số

- `POST /api/zalo/dev/call-next`

Body:

```json
{
  "locationId": "loc-cumta"
}
```

Kỳ vọng:

- ticket đầu tiên chuyển sang `SERVING`
- queue status thay đổi
- notification log được tạo

### Bước 9: xem notifications

- `GET /api/zalo/dev/notifications`

Kỳ vọng:

- có `CALLED` cho phiếu vừa được gọi
- có `NEAR_TURN` cho các phiếu cùng location còn cách `<= 3` số
- không trùng theo `ticketId + reason`

### Bước 10: refresh Zalo App

Tại app:

- màn “Số đã đặt” phải đọc được phiếu hiện tại / lịch sử đúng logic mock
- màn “Tình hình số thứ tự” phải thấy queue thay đổi sau `call-next`

### Bước 11: reset riêng notification nếu cần

- `POST /api/zalo/dev/reset-notifications`

Rồi kiểm tra lại:

- `GET /api/zalo/dev/notifications`

Kỳ vọng:

- trả mảng rỗng

## 7. Contract app đang gọi

`apps/Zalo_App/src/qms-api.ts` hiện gọi các endpoint sau:

- `GET /api/zalo/locations`
- `GET /api/zalo/locations/{locationId}/areas`
- `GET /api/zalo/locations/{locationId}/services?areaId={areaId}`
- `POST /api/zalo/bookings`
- `GET /api/zalo/locations/{locationId}/bookings/current`
- `GET /api/zalo/locations/{locationId}/bookings/history`
- `GET /api/zalo/bookings/{ticketId}`
- `POST /api/zalo/bookings/{ticketId}/cancel`
- `GET /api/zalo/locations/{locationId}/queue-status`
- `POST /api/zalo/dev/call-next`
- `POST /api/zalo/dev/reset`

Mock server hiện đã có đủ các endpoint này.

## 8. Các điểm cần backend thật xác nhận sau này

- có giữ alias cũ `/api/zalo/tickets` hay không
- response của `/health` có cần thống nhất về `{ ok, data }` hay không
- `ticketId` có đồng thời là `bookingId` ở backend thật hay không
- có cần ẩn `fullName` / `qrPayload` ở các endpoint booking history/detail trong production hay không
- chính sách idempotency khi user bấm tạo booking nhanh nhiều lần
- semantics cuối cùng của các trạng thái `WAITING`, `CALLED`, `SERVING`, `COMPLETED`, `CANCELLED`, `EXPIRED`
