# Zalo Backend Confirmation Questions

1. `ServiceCounter` định danh quầy vật lý bằng `_id` hay `idCounter`?
2. Backend có cho phép nhiều document cùng `idCounter` cho nhiều service không?
3. Nếu nhiều record cùng `idCounter` nhưng khác `_id`, đó là dữ liệu lỗi, một quầy nhiều service, hay nhiều quầy khác nhau?
4. `q8` và `COUNTER_008` có cùng một quầy vật lý không?
5. Các record có prefix `TEST_`/`TST_` có phải dữ liệu production cần ẩn khỏi Zalo App không?
6. API nào trả danh sách ticket theo organization/counter/service để hiển thị full queue?
7. `/zaloapp/ticket-status` trả trạng thái một ticket của user hay trạng thái queue?
8. API nào exchange Zalo phone token sang số điện thoại thật, và BFF hay backend chịu trách nhiệm gọi Zalo?
9. Các endpoint `GET /contents`, `/procedures`, `/working-times`, `/service-counters`, `/limit-counters`, `/surveys` có hỗ trợ query filter nào: `organizationId`, `page`, `limit`, `search`, `status`, `deleted`?
10. API nào được backend cam kết ổn định cho Zalo production, và API nào chỉ dành cho admin/internal?
11. Khi server thật có HTTPS, cơ chế auth public/Zalo-safe cho Mini App là gì nếu bỏ BFF?
