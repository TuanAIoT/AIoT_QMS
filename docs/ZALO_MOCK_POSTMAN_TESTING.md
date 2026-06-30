# Zalo Mock Postman Testing

Status: DRAFT - BACKEND_CONFIRMATION_REQUIRED

Mục tiêu của tài liệu này là kiểm thử cùng một luồng giữa Zalo App và `@qms/mock-zalo-qms-server`, bao gồm:

- nhận diện user mock qua header `X-QMS-Mock-User-Id`
- giới hạn 1 active booking trên mỗi `locationId` cho cùng user
- kiểm thử `bookingDate` + `bookingTime`
- kiểm thử queue status và mock notifications

## 1. Base URL

Đặt biến môi trường trong Postman:

- `baseUrl=http://localhost:3023`

Không hard-code tunnel URL vào source.

## 2. Header nhận diện user mock

Mock server hiện dùng header:

```http
X-QMS-Mock-User-Id: user-a
```

Nếu quên header, server fallback:

```http
X-QMS-Mock-User-Id: mock-user-default
```

Điều này giúp Postman không bị lỗi khi test nhanh.

## 3. Response format chung

Success:

```json
{
  "ok": true,
  "data": {}
}
```

Error:

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "..."
  }
}
```

Riêng `/health` trả:

```json
{
  "ok": true
}
```

## 4. CORS / cache

Mock server hiện trả:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, Authorization, X-Request-ID, X-QMS-Mock-User-Id`
- `Cache-Control: no-store`

## 5. Endpoint chính

- `GET {{baseUrl}}/health`
- `POST {{baseUrl}}/api/zalo/dev/reset`
- `GET {{baseUrl}}/api/zalo/locations`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/areas`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/services?areaId={{areaId}}`
- `POST {{baseUrl}}/api/zalo/bookings`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/bookings/current`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/bookings/history`
- `GET {{baseUrl}}/api/zalo/bookings/{{ticketId}}`
- `POST {{baseUrl}}/api/zalo/bookings/{{ticketId}}/cancel`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/queue-status`
- `POST {{baseUrl}}/api/zalo/dev/call-next`
- `GET {{baseUrl}}/api/zalo/dev/notifications`
- `POST {{baseUrl}}/api/zalo/dev/reset-notifications`

## 6. Body tạo phiếu mới

Request:

```json
{
  "locationId": "loc-cumta",
  "areaId": "area-justice",
  "serviceId": "svc-justice-1",
  "bookingDate": "2026-06-30",
  "bookingTime": "09:30",
  "fullName": "Nguyễn Văn A"
}
```

Ghi chú:

- `bookingDate` bắt buộc, định dạng `YYYY-MM-DD`
- `bookingTime` bắt buộc, định dạng `HH:mm`
- nếu `bookingDate` là hôm nay thì không được đặt `bookingTime` trong quá khứ
- mock server dùng `mockUserId + locationId` để chặn active booking trùng

## 7. Các rule nghiệp vụ cần test

Active booking gồm:

- `WAITING`
- `CALLED`
- `SERVING`

Terminal booking gồm:

- `CANCELLED`
- `COMPLETED`
- `EXPIRED`

Rule:

- cùng `mockUserId`, cùng `locationId` chỉ được có 1 active booking
- cùng `mockUserId`, khác `locationId` vẫn được đặt bình thường
- khác `mockUserId`, cùng `locationId` vẫn được đặt bình thường
- sau khi phiếu cũ `CANCELLED` thì được tạo lại phiếu mới tại cùng location

## 8. Kịch bản Postman đề xuất

### 8.1 Reset mock

- `POST {{baseUrl}}/api/zalo/dev/reset`

### 8.2 user-a tạo phiếu thành công tại loc-cumta

Headers:

```http
X-QMS-Mock-User-Id: user-a
```

Body:

```json
{
  "locationId": "loc-cumta",
  "areaId": "area-justice",
  "serviceId": "svc-justice-1",
  "bookingDate": "2026-06-30",
  "bookingTime": "09:30",
  "fullName": "Nguyễn Văn A"
}
```

Kỳ vọng:

- HTTP `201`
- response có `bookingTime`
- response có `mockUserId: "user-a"`

### 8.3 user-a tạo lần 2 tại loc-cumta bị chặn

Headers:

```http
X-QMS-Mock-User-Id: user-a
```

Gọi lại đúng body trên.

Kỳ vọng:

- HTTP `409`
- `error.code = "ACTIVE_BOOKING_EXISTS"`

### 8.4 user-a tạo phiếu ở location khác thành công

Headers:

```http
X-QMS-Mock-User-Id: user-a
```

Body ví dụ:

```json
{
  "locationId": "loc-aiot",
  "areaId": "area-justice",
  "serviceId": "svc-aiot-1",
  "bookingDate": "2026-06-30",
  "bookingTime": "10:00",
  "fullName": "Nguyễn Văn A"
}
```

Kỳ vọng:

- HTTP `201`

### 8.5 user-b tạo phiếu tại loc-cumta thành công

Headers:

```http
X-QMS-Mock-User-Id: user-b
```

Body:

```json
{
  "locationId": "loc-cumta",
  "areaId": "area-justice",
  "serviceId": "svc-justice-1",
  "bookingDate": "2026-06-30",
  "bookingTime": "09:35",
  "fullName": "Trần Thị B"
}
```

Kỳ vọng:

- HTTP `201`

### 8.6 current booking lọc theo user

- `GET {{baseUrl}}/api/zalo/locations/loc-cumta/bookings/current`

Test với:

- `X-QMS-Mock-User-Id: user-a`
- `X-QMS-Mock-User-Id: user-b`

Kỳ vọng:

- mỗi user chỉ thấy phiếu active của chính họ tại `loc-cumta`

### 8.7 user-a hủy phiếu cũ tại loc-cumta

- `POST {{baseUrl}}/api/zalo/bookings/{{ticketId}}/cancel`

Headers:

```http
X-QMS-Mock-User-Id: user-a
```

Kỳ vọng:

- phiếu chuyển `CANCELLED`

### 8.8 user-a tạo lại phiếu tại loc-cumta

Headers:

```http
X-QMS-Mock-User-Id: user-a
```

Body:

```json
{
  "locationId": "loc-cumta",
  "areaId": "area-justice",
  "serviceId": "svc-justice-1",
  "bookingDate": "2026-06-30",
  "bookingTime": "10:30",
  "fullName": "Nguyễn Văn A"
}
```

Kỳ vọng:

- HTTP `201`

### 8.9 gọi call-next và xem queue-status

- `POST {{baseUrl}}/api/zalo/dev/call-next`

Body:

```json
{
  "locationId": "loc-cumta"
}
```

Sau đó gọi:

- `GET {{baseUrl}}/api/zalo/locations/loc-cumta/queue-status`
- `GET {{baseUrl}}/api/zalo/dev/notifications`

Kỳ vọng:

- queue status vẫn là dữ liệu chung theo location
- không lộ `fullName` trong queue status
- notification logs có thể phát sinh `CALLED` hoặc `NEAR_TURN`

## 9. Điểm cần backend thật xác nhận

- `BACKEND_CONFIRMATION_REQUIRED`: backend thật sẽ thay `X-QMS-Mock-User-Id` bằng Zalo `openId` hay định danh nào
- `BACKEND_CONFIRMATION_REQUIRED`: quy tắc active booking theo `user + location` có áp dụng đúng các status `WAITING | CALLED | SERVING`
- `BACKEND_CONFIRMATION_REQUIRED`: contract `bookingTime` có giữ định dạng `HH:mm` hay chuyển sang ISO datetime
