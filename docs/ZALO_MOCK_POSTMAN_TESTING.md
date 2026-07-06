# Zalo Mock Postman Testing

Status: DRAFT - BACKEND_CONFIRMATION_REQUIRED

Mục tiêu của tài liệu này là kiểm thử cùng một luồng giữa Zalo App và `@qms/mock-zalo-qms-server`, bao gồm:

- nhận diện user mock qua header `X-QMS-Mock-User-Id`
- giới hạn 1 active booking trên mỗi `locationId` cho cùng user
- kiểm thử `bookingDate` + `bookingTime`
- kiểm thử queue status và mock notifications

Lưu ý cho bản mock hiện tại:

- mock server không tự động gọi số, hoàn thành số hoặc mutate queue theo thời gian
- mọi thay đổi queue chỉ xảy ra khi gọi API chủ động như `call-next`, `complete-current`, `cancel`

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
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/documents`
- `POST {{baseUrl}}/api/zalo/bookings`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/bookings/current`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/bookings/history`
- `GET {{baseUrl}}/api/zalo/bookings/{{ticketId}}`
- `POST {{baseUrl}}/api/zalo/bookings/{{ticketId}}/cancel`
- `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/queue-status`
- `GET {{baseUrl}}/api/zalo/notifications`
- `POST {{baseUrl}}/api/zalo/dev/call-next`
- `POST {{baseUrl}}/api/zalo/dev/evaluate-notifications`
- `POST {{baseUrl}}/api/zalo/dev/complete-current`
- `GET {{baseUrl}}/api/zalo/dev/bookings`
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
- `bookingTime` chỉ hợp lệ trong khung `06:00` đến `20:55`
- phút phải theo bước `5` phút: `00, 05, 10, ..., 55`
- nếu `bookingDate` là hôm nay thì `bookingTime` phải lớn hơn hoặc bằng thời điểm hiện tại làm tròn lên mốc 5 phút gần nhất
- nếu hiện tại đã đúng mốc 5 phút, ví dụ `13:40`, thì `13:40` vẫn hợp lệ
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
- notification logs có thể phát sinh `CALLED` hoặc `NEAR_TURN_QUEUE`
- `GET /queue-status` không tự làm đổi trạng thái ticket

### 8.10 đánh giá notification theo thời gian đặt

- `POST {{baseUrl}}/api/zalo/dev/evaluate-notifications`

Body:

```json
{
  "locationId": "loc-cumta"
}
```

Sau đó gọi:

- `GET {{baseUrl}}/api/zalo/dev/notifications`

Kỳ vọng:

- endpoint này không gọi số và không đổi trạng thái queue
- chỉ tạo thêm mock log khi ticket đủ điều kiện
- `NEAR_TURN_TIME`: ticket còn khoảng 30 phút tới `bookingDate + bookingTime`
- không tạo trùng theo `ticketId + reason`
- đây chỉ là mock log mô phỏng gửi Zalo OA/ZNS, chưa gửi tin Zalo thật

### 8.11 hoàn thành số hiện tại thủ công

- `POST {{baseUrl}}/api/zalo/dev/complete-current`

Body:

```json
{
  "locationId": "loc-cumta"
}
```

Kỳ vọng:

- ticket đang `SERVING` tại location chuyển sang `COMPLETED`
- quầy về trạng thái trống để lần `call-next` tiếp theo gọi ticket mới

### 8.12 lấy tài liệu của đơn vị

1. `GET {{baseUrl}}/api/zalo/locations`
2. chọn `locationId`
3. `GET {{baseUrl}}/api/zalo/locations/{{locationId}}/documents`

Kỳ vọng:

- response trả danh sách tài liệu ổn định
- tài liệu `LINK` hoặc `PDF` có `url`
- tài liệu `TEXT` có `content`
- không chứa PII của booking

## 9. Điểm cần backend thật xác nhận

- `BACKEND_CONFIRMATION_REQUIRED`: backend thật sẽ thay `X-QMS-Mock-User-Id` bằng Zalo `openId` hay định danh nào
- `BACKEND_CONFIRMATION_REQUIRED`: quy tắc active booking theo `user + location` có áp dụng đúng các status `WAITING | CALLED | SERVING`
- `BACKEND_CONFIRMATION_REQUIRED`: contract `bookingTime` có giữ định dạng `HH:mm` hay chuyển sang ISO datetime

## 10. Notification reasons trong mock hiện tại

- `NEAR_TURN_QUEUE`
  - toast 5 giây trong app
  - có thể lặp lại theo `aheadCount`
  - `aheadCount = 2`
    - message: `Số thứ tự {ticketNumber} của bạn còn 2 số nữa sẽ đến lượt. Vui lòng chuẩn bị có mặt tại quầy.`
  - `aheadCount = 1`
    - message: `Số thứ tự {ticketNumber} của bạn còn 1 số nữa sẽ đến lượt. Vui lòng chuẩn bị có mặt tại quầy.`
- `NEAR_TURN_TIME`
  - toast 5 giây trong app
  - message: `Số thứ tự {ticketNumber} của bạn còn khoảng 30 phút đến giờ đặt. Vui lòng chuẩn bị đến đơn vị.`
- `CALLED`
  - popup quan trọng trong app
  - message: `Đã đến lượt số {ticketNumber}. Vui lòng đến {counterName} để được phục vụ.`

Lưu ý:

- mock notification chỉ được tạo khi gọi API chủ động:
  - `POST /api/zalo/dev/call-next`
  - `POST /api/zalo/dev/evaluate-notifications`
- `GET /api/zalo/locations/:locationId/queue-status` không được tự tạo notification
- `GET /api/zalo/notifications` chỉ trả notification của mock user hiện tại theo header `X-QMS-Mock-User-Id`
- cả `GET /api/zalo/notifications` và `GET /api/zalo/dev/notifications` đều trả `recipientUserId` để tiện debug user nhận popup
- `NEAR_TURN_QUEUE` chống trùng theo `ticketId + reason + aheadCount`
- đây là popup trong app, chưa phải tin nhắn Zalo OA/ZNS thật

## 11. Test popup notification trên Zalo App

Mục tiêu:

- dùng Zalo App để nhận popup mock notification ngay trong app
- chưa gửi tin nhắn Zalo OA/ZNS thật

Các bước đề xuất:

1. reset mock server
   - `POST {{baseUrl}}/api/zalo/dev/reset`

2. mở Zalo App và tạo 1 booking bằng chính app
   - app sẽ tự gửi `X-QMS-Mock-User-Id` của user hiện tại

3. dùng Postman tạo thêm booking tại cùng `locationId` với các user khác
   - ví dụ:
     - `X-QMS-Mock-User-Id: user-b`
     - `X-QMS-Mock-User-Id: user-c`
     - `X-QMS-Mock-User-Id: user-d`

4. kích hoạt notification mock
   - gần lượt theo queue:
     - `POST {{baseUrl}}/api/zalo/dev/call-next`
   - gần giờ hẹn:
     - `POST {{baseUrl}}/api/zalo/dev/evaluate-notifications`
   - để test nhắc lại còn 1 số:
     - `POST {{baseUrl}}/api/zalo/dev/complete-current`
     - `POST {{baseUrl}}/api/zalo/dev/call-next`
   - nếu cần debug ticket nào thuộc user nào:
     - `GET {{baseUrl}}/api/zalo/dev/bookings`
   - nếu cần debug notification vừa tạo thuộc user nào:
     - `GET {{baseUrl}}/api/zalo/dev/notifications`

5. quay lại Zalo App
   - app poll `GET /api/zalo/notifications` mỗi 5 giây
   - khi app/tab visible lại, app fetch notification ngay
   - popup sẽ hiện lần lượt nếu có notification mới
   - nếu trước đó popup đã từng bị dismiss trong trình duyệt dev, bấm nút `Xóa popup đã xem` để clear cache local

Kỳ vọng popup:

- `NEAR_TURN_QUEUE`
  - toast title: `Sắp đến lượt`
- `NEAR_TURN_TIME`
  - toast title: `Sắp đến giờ hẹn`
- `CALLED`
  - popup title: `Đã đến lượt`

Lưu ý:

- popup trong app chỉ hiện cho notification mới chưa từng hiển thị
- toast reminder tự đóng sau 5 giây và cũng được mark dismissed theo `notificationId`
- nếu cùng ticket đi từ `aheadCount=2` xuống `aheadCount=1` thì app vẫn có toast mới vì mock server tạo notificationId mới
- app không đọc toàn bộ `dev/notifications` của mọi user
- `GET /api/zalo/dev/notifications` vẫn dùng cho Postman/debug toàn bộ log
