# Zalo App API Source of Truth

Zalo Mini App không gọi trực tiếp backend HTTP. Ứng dụng gọi Zalo BFF qua `VITE_QMS_API_BASE_URL`; BFF đăng nhập backend thật, gắn Bearer token, refresh/re-login khi cần, xử lý CORS và forward response.

## Confirmed production APIs

| Purpose | Backend API | BFF/App API | Notes |
| --- | --- | --- | --- |
| List organizations | `GET /zaloapp/organizations` | `GET /zaloapp/organizations` | Dùng `_id` làm backend organization ID, `idOrg` làm mã public/locationId. |
| List services by organization | `GET /zaloapp/services?organizationId=<organization _id>` | `GET /zaloapp/services?organizationId=<organization _id>` | Không gọi thiếu `organizationId`. |
| Create ticket | `POST /zaloapp/ticket` | `POST /zaloapp/ticket` | Body chính thức: `{ customerName, serviceId, organizationId }`. |
| Check one ticket status | `POST /zaloapp/ticket-status` | `POST /zaloapp/ticket-status` | Chỉ kiểm tra một phiếu, không phải queue realtime. |
| Counter metadata | `GET /service-counters` | `GET /service-counters` | Đây là metadata quầy; `startNumber` không phải số đang gọi/current. BFF bỏ `staff` và `device` khỏi public response. |
| Procedures | `GET /procedures` | `GET /procedures` | App đọc `data.items`, filter theo organization `_id`, dùng `qrContent` thật. |
| Contents | `GET /contents` | `GET /contents` | App đọc `data.items`, filter theo organization `_id`, hiển thị media an toàn khi có URL hợp lệ. |

Không dùng `/sync/*` trong Zalo App production flow. Không dùng mock data cho các endpoint đã xác nhận.

## Phone number policy

- Form đặt số có input `Số điện thoại` để người dùng nhập thủ công.
- Không gọi Zalo `getPhoneNumber`.
- Không gửi số điện thoại vào `POST /zaloapp/ticket` cho đến khi backend có contract chính thức.
- Không lưu `localStorage`, không log số điện thoại.
- Sau khi đặt số thành công, frontend chỉ giữ `submittedPhoneNumber` trong React session và hiển thị ghi chú: “Thông tin số điện thoại chỉ được lưu trong phiên hiện tại.”

## Confirmed ID rules

- Organization public code: `idOrg`, ví dụ `AIoT000`.
- Organization backend ID: `_id`, dùng làm `organizationId` trong service/ticket requests.
- Service backend ID: `_id`, dùng làm `serviceId` trong ticket creation.
- Service public code: `idService`, chỉ để hiển thị/debug.
- Ticket backend ID: `_id`, dùng làm `ticketId` trong ticket-status requests.
- Service counter identity: `_id`; không merge theo `idCounter`, `name`, `service` hoặc `device`.

## Still unsupported in the Zalo App flow

Các chức năng dưới đây vẫn hiển thị empty/pending state cho đến khi backend có API chính thức:

- Current booking by Zalo user.
- Ticket history.
- Cancel ticket.
- Full queue snapshot / realtime queue.
- Notification polling/ack/popup.
- Device registration for Zalo push.
- Survey submit from Zalo App.
- Zalo phone token exchange.

Message khuyến nghị: `Chức năng đang được cập nhật.`
