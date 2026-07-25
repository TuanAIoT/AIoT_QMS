# Mô tả bảng dữ liệu và enum

Tài liệu này tổng hợp các bảng dữ liệu (thực tế là schema/collection MongoDB qua Mongoose) và các enum đang được định nghĩa trong source code.

## Ghi chú chung

- Tất cả schema đều sử dụng `@Schema({ timestamps: true })`, nên mặc định có thêm:
  - `createdAt: Date`
  - `updatedAt: Date`
- Mỗi bản ghi MongoDB đều có trường `_id: ObjectId`.
- Các trường `ref` là liên kết tới collection khác bằng `ObjectId`.
- Trong code không khai báo tên collection riêng, vì vậy Mongoose sẽ tự sinh tên collection từ tên model.

## Danh sách bảng dữ liệu

### 1. ActivityLog

**Mục đích:** Lưu nhật ký thao tác của người dùng.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `ipAction` | `string` | IP thực hiện thao tác, mặc định `''` |
| `nameAction` | `string` | Tên hành động, mặc định `''` |
| `beforeDataAction` | `string` | Dữ liệu trước khi thay đổi, mặc định `''` |
| `afterDataAction` | `string` | Dữ liệu sau khi thay đổi, mặc định `''` |
| `user` | `ObjectId` | Bắt buộc, ref `User` |

### 2. Content

**Mục đích:** Quản lý nội dung/media theo tổ chức.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idContent` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `description` | `string` | Mặc định `''` |
| `mediaContent` | `string` | Bắt buộc, mặc định `''` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 3. Device

**Mục đích:** Quản lý thiết bị.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idDevice` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `type` | `number` | Bắt buộc, mặc định `0` |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `latLocation` | `string` | Vĩ độ, mặc định `''` |
| `longLocation` | `string` | Kinh độ, mặc định `''` |
| `ultraviewId` | `string` | Mặc định `''` |
| `description` | `string` | Mặc định `''` |
| `survey` | `ObjectId` | Bắt buộc, ref `Survey` |
| `status` | `DeviceStatus` | Bắt buộc, mặc định `DeviceStatus.ONLINE` |
| `config` | `Record<string, unknown>` | Cấu hình động, mặc định `{}` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 4. LimitCounter

**Mục đích:** Cấu hình giới hạn cấp phiếu theo dịch vụ.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `service` | `ObjectId` | Bắt buộc, ref `Service` |
| `typeLimit` | `number` | Bắt buộc |
| `dateOfWeek` | `string[]` | Bắt buộc |
| `startTime` | `string` | Bắt buộc |
| `endTime` | `string` | Bắt buộc |
| `issueDate` | `Date` | Không bắt buộc |
| `expiredDate` | `Date` | Không bắt buộc |
| `maxTicket` | `number` | Bắt buộc |
| `description` | `string` | Mặc định `''` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 5. Organization

**Mục đích:** Quản lý đơn vị/tổ chức theo cấu trúc cha - con.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idOrg` | `string` | Bắt buộc, duy nhất |
| `level` | `number` | Bắt buộc |
| `name` | `string` | Bắt buộc |
| `description` | `string` | Mặc định `''` |
| `email` | `string[]` | Mặc định `[]` |
| `originLogo` | `string` | Mặc định `''` |
| `subLogo` | `string[]` | Mặc định `[]` |
| `parentOrg` | `ObjectId` | Không bắt buộc, ref `Organization` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 6. Position

**Mục đích:** Danh mục chức vụ/vị trí công tác.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idPosition` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `description` | `string` | Mặc định `''` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 7. Procedure

**Mục đích:** Quản lý thủ tục.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `description` | `string` | Bắt buộc |
| `name` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `status` | `ProcedureStatus` | Bắt buộc, mặc định `ProcedureStatus.ACTIVE` |
| `qrContent` | `string` | Bắt buộc |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 8. Service

**Mục đích:** Danh mục dịch vụ.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idService` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `level` | `number` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `description` | `string` | Mặc định `''` |
| `status` | `ServiceStatus` | Bắt buộc, mặc định `ServiceStatus.ACTIVE` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 9. ServiceCounter

**Mục đích:** Quản lý quầy/phòng tiếp nhận phục vụ.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idCounter` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `service` | `ObjectId` | Bắt buộc, ref `Service` |
| `staff` | `ObjectId` | Không bắt buộc, ref `Staff` |
| `device` | `ObjectId` | Không bắt buộc, ref `Device` |
| `description` | `string` | Mặc định `''` |
| `startNumber` | `number` | Mặc định `0` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 10. Staff

**Mục đích:** Quản lý nhân sự.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idStaff` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `position` | `ObjectId` | Bắt buộc, ref `Position` |
| `phone` | `string` | Mặc định `''` |
| `email` | `string` | Mặc định `''` |
| `dateOfBirth` | `string` | Mặc định `''` |
| `address` | `string` | Mặc định `''` |
| `avatar` | `string` | Mặc định `''` |
| `status` | `StaffStatus` | Bắt buộc, mặc định `StaffStatus.WORKING` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 11. Survey

**Mục đích:** Quản lý mẫu khảo sát.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `idSurvey` | `string` | Bắt buộc, duy nhất |
| `name` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `status` | `SurveyStatus` | Bắt buộc, mặc định `SurveyStatus.ACTIVE` |
| `description` | `string` | Mặc định `''` |
| `questions` | `unknown[]` | Danh sách câu hỏi, mặc định `[]` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 12. Ticket

**Mục đích:** Quản lý phiếu/số thứ tự.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `ticketNumber` | `number` | Mặc định `0` |
| `serviceCounter` | `ObjectId \| null` | Không bắt buộc, ref `ServiceCounter`, mặc định `null` |
| `customerName` | `string` | Mặc định `''` |
| `customerDob` | `string` | Mặc định `''` |
| `priorityLevel` | `number` | Mặc định `0` |
| `source` | `TicketSource` | Mặc định `TicketSource.KIOSK` |
| `status` | `TicketStatus` | Mặc định `TicketStatus.WAITING` |
| `description` | `string` | Mặc định `''` |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |

### 13. User

**Mục đích:** Tài khoản đăng nhập hệ thống.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `role` | `UserRole` | Bắt buộc, mặc định `UserRole.MANAGEMENT_DEVICE` |
| `password` | `string` | Bắt buộc |
| `username` | `string` | Bắt buộc, duy nhất |
| `fullname` | `string` | Mặc định `''` |
| `organization` | `ObjectId \| null` | Không bắt buộc, ref `Organization`, mặc định `null` |
| `staff` | `ObjectId \| null` | Không bắt buộc, ref `Staff`, mặc định `null` |
| `status` | `UserStatus` | Bắt buộc, mặc định `UserStatus.ACTIVE` |
| `refreshToken` | `string \| null` | Mặc định `null`, `select: false` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

### 14. WorkingTime

**Mục đích:** Cấu hình khung giờ làm việc.

| Trường | Kiểu | Ràng buộc / Mô tả |
|---|---|---|
| `name` | `string` | Bắt buộc |
| `dateOfWeek` | `string[]` | Bắt buộc |
| `startTime` | `string` | Bắt buộc |
| `endTime` | `string` | Bắt buộc |
| `organization` | `ObjectId` | Bắt buộc, ref `Organization` |
| `description` | `string` | Mặc định `''` |
| `deleted` | `boolean` | Soft delete, mặc định `false` |

## Enum hiện có

### UserStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `-1` | `INACTIVE` | Tài khoản không hoạt động |
| `0` | `WAITING_AUTH` | Tài khoản đang chờ xác thực |
| `1` | `ACTIVE` | Tài khoản hoạt động |

### UserRole

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `0` | `MANAGEMENT_DEVICE` | Quản lý thiết bị |
| `1` | `USER` | Người dùng thông thường |
| `2` | `STAFF_COUNTER` | Nhân viên quầy |
| `3` | `MANAGEMENT` | Quản lý |
| `4` | `SUPERVISOR` | Giám sát |
| `5` | `ADMIN` | Quản trị |
| `6` | `ROOT` | Tài khoản quyền cao nhất |

### ServiceStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `-1` | `INACTIVE` | Dịch vụ ngừng hoạt động |
| `1` | `ACTIVE` | Dịch vụ đang hoạt động |

### StaffStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `-1` | `RETIRED` | Nhân sự đã nghỉ |
| `1` | `WORKING` | Nhân sự đang làm việc |

### ProcedureStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `-1` | `INACTIVE` | Thủ tục ngừng hoạt động |
| `1` | `ACTIVE` | Thủ tục đang hoạt động |

### SurveyStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `-1` | `INACTIVE` | Khảo sát không hoạt động |
| `0` | `DRAFT` | Khảo sát bản nháp |
| `1` | `ACTIVE` | Khảo sát đang hoạt động |

### DeviceStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `-1` | `OFFLINE` | Thiết bị mất kết nối |
| `1` | `ONLINE` | Thiết bị đang kết nối |

### TicketSource

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `0` | `KIOSK` | Phát sinh từ kiosk |
| `1` | `ZALO` | Phát sinh từ Zalo |
| `2` | `STAFF` | Phát sinh bởi nhân viên |

### TicketStatus

| Giá trị | Tên | Ý nghĩa |
|---|---|---|
| `0` | `WAITING` | Đang chờ xử lý |
| `1` | `CALLING` | Đang được gọi |
| `2` | `FINISHED` | Đã hoàn thành |
| `3` | `CANCELLED` | Đã hủy |

## Quan hệ chính giữa các bảng

- `ActivityLog.user` -> `User`
- `Content.organization` -> `Organization`
- `Device.organization` -> `Organization`
- `Device.survey` -> `Survey`
- `LimitCounter.organization` -> `Organization`
- `LimitCounter.service` -> `Service`
- `Organization.parentOrg` -> `Organization`
- `Position.organization` -> `Organization`
- `Procedure.organization` -> `Organization`
- `Service.organization` -> `Organization`
- `ServiceCounter.organization` -> `Organization`
- `ServiceCounter.service` -> `Service`
- `ServiceCounter.staff` -> `Staff`
- `ServiceCounter.device` -> `Device`
- `Staff.organization` -> `Organization`
- `Staff.position` -> `Position`
- `Survey.organization` -> `Organization`
- `Ticket.serviceCounter` -> `ServiceCounter`
- `Ticket.organization` -> `Organization`
- `User.organization` -> `Organization`
- `User.staff` -> `Staff`
- `WorkingTime.organization` -> `Organization`

