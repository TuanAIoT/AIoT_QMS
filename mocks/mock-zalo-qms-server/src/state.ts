import { randomUUID } from 'node:crypto';

export const ZALO_QMS_AREAS = [
  { areaId: 'area-justice', areaName: 'Tư pháp, hộ tịch' },
  { areaId: 'area-social', areaName: 'Văn hóa, xã hội' },
  { areaId: 'area-business', areaName: 'Doanh nghiệp, pháp luật, công an' },
  { areaId: 'area-other', areaName: 'Các lĩnh vực khác' },
] as const;

export const ZALO_QMS_LOCATIONS: readonly {
  readonly locationId: string;
  readonly locationName: string;
  readonly address: string;
}[] = [
  { locationId: 'loc-cumta', locationName: 'TRUNG TÂM PHỤC VỤ HÀNH CHÍNH CÔNG XÃ CƯ MTA', address: '01 Đường Mô Phỏng, Xã Cư Mta, Tỉnh Đắk Lắk' },
  { locationId: 'loc-aiot', locationName: 'AIoT Making Innovation', address: 'Khu thử nghiệm AIoT, Thành phố Hồ Chí Minh' },
  { locationId: 'loc-xuanphuong', locationName: 'UBND Phường Xuân Phương', address: 'Số 12 Phố Trịnh Văn Bô, Phường Xuân Phương, Hà Nội' },
  { locationId: 'loc-namtuliem', locationName: 'Trung tâm Hành chính công Quận Nam Từ Liêm', address: 'Đường Nguyễn Cơ Thạch, Quận Nam Từ Liêm, Hà Nội' },
  { locationId: 'loc-eaktur', locationName: 'Bộ phận Một cửa Xã Ea Ktur', address: 'Thôn 5, Xã Ea Ktur, Huyện Cư Kuin, Đắk Lắk' },
  { locationId: 'loc-hanoi-center', locationName: 'Trung tâm Phục vụ hành chính công Thành phố Hà Nội', address: '258 Võ Chí Công, Tây Hồ, Hà Nội' },
  { locationId: 'loc-tanlap', locationName: 'UBND Xã Tân Lập', address: 'Khu trung tâm xã Tân Lập, Huyện Đan Phượng, Hà Nội' },
  { locationId: 'loc-donganh', locationName: 'Phòng Tiếp nhận và Trả kết quả Huyện Đông Anh', address: 'Tổ 3 Thị trấn Đông Anh, Huyện Đông Anh, Hà Nội' },
  { locationId: 'loc-daklak-center', locationName: 'Trung tâm Dịch vụ công Tỉnh Đắk Lắk', address: '09 Nguyễn Tất Thành, Thành phố Buôn Ma Thuột, Đắk Lắk' },
  { locationId: 'loc-hightech', locationName: 'Điểm tiếp nhận hồ sơ Khu công nghệ cao', address: 'Lô E2a, Khu công nghệ cao, Thành phố Thủ Đức, Thành phố Hồ Chí Minh' },
  { locationId: 'loc-thuduc-long', locationName: 'Trung tâm Hỗ trợ thủ tục hành chính và tiếp nhận hồ sơ liên thông Thành phố Thủ Đức', address: '01 Đường Sáng Tạo, Phường Hiệp Phú, Thành phố Thủ Đức, Thành phố Hồ Chí Minh' },
  { locationId: 'loc-baodai', locationName: 'Điểm giao dịch hành chính lưu động Khu dân cư Bắc Đại lộ Thăng Long', address: 'Lô B7 Đại lộ Thăng Long, Hoài Đức, Hà Nội' },
];

export const ZALO_QMS_SERVICES: readonly {
  readonly serviceId: string;
  readonly serviceCode: string;
  readonly serviceName: string;
  readonly areaId: string;
  readonly locationId: string;
  readonly description: string;
  readonly bookingEnabled: true;
}[] = [
  { serviceId: 'svc-justice-1', serviceCode: 'A01', serviceName: 'Khai sinh, khai tử', areaId: 'area-justice', locationId: 'loc-cumta', description: 'Tiếp nhận hộ tịch', bookingEnabled: true },
  { serviceId: 'svc-social-1', serviceCode: 'B01', serviceName: 'Văn hóa, xã hội', areaId: 'area-social', locationId: 'loc-cumta', description: 'Dịch vụ văn hóa', bookingEnabled: true },
  { serviceId: 'svc-business-1', serviceCode: 'C01', serviceName: 'Đăng ký doanh nghiệp', areaId: 'area-business', locationId: 'loc-cumta', description: 'Hỗ trợ pháp lý', bookingEnabled: true },
  { serviceId: 'svc-other-1', serviceCode: 'D01', serviceName: 'Lĩnh vực khác', areaId: 'area-other', locationId: 'loc-cumta', description: 'Dịch vụ khác', bookingEnabled: true },
  { serviceId: 'svc-aiot-1', serviceCode: 'A02', serviceName: 'Tổng hợp AIoT', areaId: 'area-justice', locationId: 'loc-aiot', description: 'Dịch vụ thử nghiệm', bookingEnabled: true },
  { serviceId: 'svc-aiot-2', serviceCode: 'B02', serviceName: 'Hướng dẫn AIoT', areaId: 'area-social', locationId: 'loc-aiot', description: 'Dịch vụ thử nghiệm', bookingEnabled: true },
  { serviceId: 'svc-xuanphuong-1', serviceCode: 'A03', serviceName: 'Chứng thực hồ sơ', areaId: 'area-justice', locationId: 'loc-xuanphuong', description: 'Tiếp nhận hồ sơ chứng thực', bookingEnabled: true },
  { serviceId: 'svc-xuanphuong-2', serviceCode: 'B03', serviceName: 'Hỗ trợ cư trú', areaId: 'area-social', locationId: 'loc-xuanphuong', description: 'Tra cứu và hỗ trợ cư trú', bookingEnabled: true },
  { serviceId: 'svc-namtuliem-1', serviceCode: 'A04', serviceName: 'Đăng ký hộ kinh doanh', areaId: 'area-business', locationId: 'loc-namtuliem', description: 'Tiếp nhận hồ sơ kinh doanh', bookingEnabled: true },
  { serviceId: 'svc-eaktur-1', serviceCode: 'A05', serviceName: 'Xác nhận thông tin hộ tịch', areaId: 'area-justice', locationId: 'loc-eaktur', description: 'Xác nhận và cập nhật hộ tịch', bookingEnabled: true },
  { serviceId: 'svc-hanoi-center-1', serviceCode: 'A06', serviceName: 'Tiếp nhận hồ sơ trực tuyến', areaId: 'area-other', locationId: 'loc-hanoi-center', description: 'Hỗ trợ nộp hồ sơ dịch vụ công', bookingEnabled: true },
  { serviceId: 'svc-tanlap-1', serviceCode: 'A07', serviceName: 'Đăng ký khai sinh', areaId: 'area-justice', locationId: 'loc-tanlap', description: 'Tiếp nhận khai sinh tại xã', bookingEnabled: true },
  { serviceId: 'svc-donganh-1', serviceCode: 'A08', serviceName: 'Trả kết quả hồ sơ', areaId: 'area-social', locationId: 'loc-donganh', description: 'Nhận và trả kết quả hành chính', bookingEnabled: true },
  { serviceId: 'svc-daklak-center-1', serviceCode: 'A09', serviceName: 'Tiếp nhận hồ sơ cấp tỉnh', areaId: 'area-other', locationId: 'loc-daklak-center', description: 'Hướng dẫn thủ tục cấp tỉnh', bookingEnabled: true },
  { serviceId: 'svc-hightech-1', serviceCode: 'A10', serviceName: 'Hỗ trợ doanh nghiệp công nghệ', areaId: 'area-business', locationId: 'loc-hightech', description: 'Tiếp nhận hồ sơ doanh nghiệp công nghệ', bookingEnabled: true },
  { serviceId: 'svc-thuduc-long-1', serviceCode: 'A11', serviceName: 'Tiếp nhận liên thông thủ tục', areaId: 'area-other', locationId: 'loc-thuduc-long', description: 'Hỗ trợ hồ sơ liên thông nhiều cấp', bookingEnabled: true },
  { serviceId: 'svc-baodai-1', serviceCode: 'A12', serviceName: 'Tiếp nhận lưu động', areaId: 'area-social', locationId: 'loc-baodai', description: 'Điểm tiếp nhận hồ sơ lưu động', bookingEnabled: true },
];

export type ZaloQmsArea = (typeof ZALO_QMS_AREAS)[number];
export type ZaloQmsLocationArea = ZaloQmsArea & { readonly locationId: string };
export type ZaloQmsService = (typeof ZALO_QMS_SERVICES)[number];
export type ZaloQmsLocation = (typeof ZALO_QMS_LOCATIONS)[number];
export type ZaloQmsTicketStatus = 'WAITING' | 'CALLED' | 'SERVING' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';
export type ZaloQmsCounterStatus = 'OPEN' | 'CLOSED';
export type ZaloQmsNotificationChannel = 'MOCK_ZALO';
export type ZaloQmsNotificationStatus = 'SENT';
export type ZaloQmsNotificationReason = 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED';
export type ZaloQmsDocumentType = 'LINK' | 'PDF' | 'TEXT';

export interface ZaloQmsTicket {
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly locationId: string;
  readonly locationName: string;
  readonly areaId: string;
  readonly areaName: string;
  readonly serviceId: string;
  readonly serviceName: string;
  readonly fullName: string;
  readonly bookingDate: string;
  readonly bookingTime: string;
  readonly status: ZaloQmsTicketStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checkInExpiresAt: string;
  readonly qrPayload: string;
  readonly canCancel: boolean;
  readonly mockUserId: string;
}

export interface ZaloQmsCounter {
  readonly counterId: string;
  readonly counterName: string;
  readonly serviceId: string;
  readonly serviceName: string;
  readonly status: ZaloQmsCounterStatus;
  readonly currentTicket: ZaloQmsQueueTicket | null;
  readonly nextTicket: ZaloQmsQueueTicket | null;
  readonly waitingCount: number;
  readonly waitingTickets: readonly ZaloQmsQueueTicket[];
  readonly updatedAt: string;
}

export interface ZaloQmsQueueTicket {
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly serviceName: string;
}

export interface ZaloQmsQueueStatus {
  readonly locationId: string;
  readonly locationName: string;
  readonly updatedAt: string;
  readonly counters: readonly ZaloQmsCounter[];
}

export interface ZaloQmsNotificationLog {
  readonly notificationId: string;
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly locationId: string;
  readonly locationName: string;
  readonly recipientUserId: string;
  readonly aheadCount?: number;
  readonly fullName: string;
  readonly message: string;
  readonly channel: ZaloQmsNotificationChannel;
  readonly status: ZaloQmsNotificationStatus;
  readonly createdAt: string;
  readonly reason: ZaloQmsNotificationReason;
}

export interface ZaloQmsAppNotification {
  readonly notificationId: string;
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly locationId: string;
  readonly locationName: string;
  readonly recipientUserId: string;
  readonly aheadCount?: number;
  readonly message: string;
  readonly status: ZaloQmsNotificationStatus;
  readonly createdAt: string;
  readonly reason: ZaloQmsNotificationReason;
}

export interface ZaloQmsLocationDocument {
  readonly documentId: string;
  readonly title: string;
  readonly description: string | null;
  readonly documentType: ZaloQmsDocumentType;
  readonly url: string | null;
  readonly content: string | null;
  readonly updatedAt: string;
}

export class MockZaloQmsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MockZaloQmsError';
  }
}

interface StoredTicket extends ZaloQmsTicket {
  status: ZaloQmsTicketStatus;
  updatedAt: string;
  canCancel: boolean;
}

type StoredNotificationLog = ZaloQmsNotificationLog;

const ZALO_QMS_DOCUMENTS_BY_LOCATION: Readonly<Record<string, readonly ZaloQmsLocationDocument[]>> = {
  'loc-cumta': [
    { documentId: 'doc-land-1', title: 'Chuẩn bị hồ sơ đăng ký đất đai', description: 'Danh sách giấy tờ cần chuẩn bị khi đăng ký đất đai.', documentType: 'LINK', url: 'https://dichvucong.gov.vn/', content: null, updatedAt: '2026-07-01T00:00:00.000Z' },
    { documentId: 'doc-birth-1', title: 'Biểu mẫu đăng ký khai sinh', description: 'Biểu mẫu tham khảo dùng khi đăng ký khai sinh.', documentType: 'TEXT', url: null, content: 'Chuẩn bị giấy chứng sinh, CCCD/định danh hợp lệ của cha mẹ và tờ khai đăng ký khai sinh theo mẫu.', updatedAt: '2026-07-01T00:00:00.000Z' },
  ],
  'loc-aiot': [
    { documentId: 'doc-business-1', title: 'Hướng dẫn đăng ký doanh nghiệp', description: 'Các bước chuẩn bị hồ sơ đăng ký doanh nghiệp.', documentType: 'PDF', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', content: null, updatedAt: '2026-07-01T00:00:00.000Z' },
  ],
};

function toIso(offsetMinutes = 0): string {
  return new Date(Date.now() + offsetMinutes * 60_000).toISOString();
}

function toLocalDateValue(date: Date): string {
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const BOOKING_START_MINUTES = 6 * 60;
const BOOKING_END_MINUTES = (20 * 60) + 55;
const BOOKING_TIME_STEP_MINUTES = 5;
const BOOKING_LEAD_MINUTES = 0;

function parseTimeToMinutes(bookingTime: string): number {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(bookingTime)) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'bookingTime không hợp lệ.');
  }
  const [hourText, minuteText] = bookingTime.split(':');
  return (Number.parseInt(hourText ?? '', 10) * 60) + Number.parseInt(minuteText ?? '', 10);
}

function roundUpToStep(totalMinutes: number, stepMinutes: number): number {
  return Math.ceil(totalMinutes / stepMinutes) * stepMinutes;
}

function isActiveStatus(status: ZaloQmsTicketStatus): boolean {
  return status === 'WAITING' || status === 'CALLED' || status === 'SERVING';
}

function serviceById(serviceId: string): ZaloQmsService {
  const service = ZALO_QMS_SERVICES.find((candidate) => candidate.serviceId === serviceId);
  if (service === undefined) {
    throw new MockZaloQmsError(400, 'UNKNOWN_SERVICE', 'Dịch vụ không hợp lệ.');
  }
  return service;
}

function areaById(areaId: string): ZaloQmsArea {
  const area = ZALO_QMS_AREAS.find((candidate) => candidate.areaId === areaId);
  if (area === undefined) {
    throw new MockZaloQmsError(400, 'UNKNOWN_AREA', 'Lĩnh vực không hợp lệ.');
  }
  return area;
}

function locationById(locationId: string): ZaloQmsLocation {
  const location = ZALO_QMS_LOCATIONS.find((candidate) => candidate.locationId === locationId);
  if (location === undefined) {
    throw new MockZaloQmsError(404, 'LOCATION_NOT_FOUND', 'Không tìm thấy địa điểm.');
  }
  return location;
}

function parseBookingDateTime(bookingDate: string, bookingTime: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate)) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'bookingDate không hợp lệ.');
  }
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(bookingTime)) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'bookingTime không hợp lệ.');
  }
  const [yearText, monthText, dayText] = bookingDate.split('-');
  const year = Number.parseInt(yearText ?? '', 10);
  const month = Number.parseInt(monthText ?? '', 10);
  const day = Number.parseInt(dayText ?? '', 10);
  const parsedMinutes = parseTimeToMinutes(bookingTime);
  const hour = Math.floor(parsedMinutes / 60);
  const minute = parsedMinutes % 60;
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'bookingDate hoặc bookingTime không hợp lệ.');
  }
  return date.getTime();
}

function validateBookingWindow(bookingDate: string, bookingTime: string): void {
  const requestedMinutes = parseTimeToMinutes(bookingTime);
  if (requestedMinutes < BOOKING_START_MINUTES || requestedMinutes > BOOKING_END_MINUTES || requestedMinutes % BOOKING_TIME_STEP_MINUTES !== 0) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'Vui lòng chọn giờ đặt số trong khung 06:00 - 20:55.');
  }
  if (bookingDate === toLocalDateValue(new Date())) {
    const now = new Date();
    const minimumMinutes = roundUpToStep((now.getHours() * 60) + now.getMinutes() + BOOKING_LEAD_MINUTES, BOOKING_TIME_STEP_MINUTES);
    const requestedAt = parseBookingDateTime(bookingDate, bookingTime);
    if (requestedMinutes < minimumMinutes || requestedAt < Date.now()) {
      throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'Vui lòng chọn thời gian sau thời điểm hiện tại ít nhất 5 phút.');
    }
  }
}
void validateBookingWindow;

function validateBookingWindowV2(bookingDate: string, bookingTime: string): void {
  const requestedMinutes = parseTimeToMinutes(bookingTime);
  if (
    requestedMinutes < BOOKING_START_MINUTES ||
    requestedMinutes > BOOKING_END_MINUTES ||
    requestedMinutes % BOOKING_TIME_STEP_MINUTES !== 0
  ) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'Vui lòng chọn giờ đặt số trong khung 06:00 - 20:55.');
  }

  const todayValue = toLocalDateValue(new Date());
  if (bookingDate < todayValue) {
    throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'Vui lòng chọn ngày đặt số từ hôm nay trở đi.');
  }

  if (bookingDate === todayValue) {
    const now = new Date();
    const minimumMinutes = roundUpToStep((now.getHours() * 60) + now.getMinutes() + BOOKING_LEAD_MINUTES, BOOKING_TIME_STEP_MINUTES);
    if (requestedMinutes < minimumMinutes) {
      throw new MockZaloQmsError(400, 'INVALID_REQUEST', 'Vui lòng chọn thời gian từ thời điểm hiện tại trở đi theo mốc 5 phút.');
    }
  }
}

interface StoredCounter {
  counterId: string;
  counterName: string;
  locationId: string;
  serviceId: string;
  serviceName: string;
  status: ZaloQmsCounterStatus;
  currentTicketId: string | null;
  updatedAt: string;
}

function createLocationCounters(locationId: string): StoredCounter[] {
  return ZALO_QMS_SERVICES.filter((service) => service.locationId === locationId).map((service, index) => ({
    counterId: `${locationId}-counter-${String(index + 1).padStart(2, '0')}`,
    counterName: `Quầy ${String(index + 1).padStart(2, '0')}`,
    locationId,
    serviceId: service.serviceId,
    serviceName: service.serviceName,
    status: 'OPEN',
    currentTicketId: null,
    updatedAt: toIso(),
  }));
}

export class MockZaloQmsState {
  private tickets: StoredTicket[] = [];
  private notifications: StoredNotificationLog[] = [];
  private countersByLocation = new Map<string, StoredCounter[]>();
  private counters = new Map<string, number>();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.tickets = [];
    this.notifications = [];
    this.counters = new Map(ZALO_QMS_LOCATIONS.map((location) => [location.locationId, 0]));
    this.countersByLocation = new Map(ZALO_QMS_LOCATIONS.map((location) => [location.locationId, createLocationCounters(location.locationId)]));
  }

  resetNotifications(): void {
    this.notifications = [];
  }

  listLocations(): readonly ZaloQmsLocation[] {
    return ZALO_QMS_LOCATIONS;
  }

  getLocation(locationId: string): ZaloQmsLocation {
    return locationById(locationId);
  }

  listAreas(locationId: string): readonly ZaloQmsLocationArea[] {
    locationById(locationId);
    return ZALO_QMS_AREAS.map((area) => ({ ...area, locationId }));
  }

  listServices(locationId: string, areaId?: string): readonly ZaloQmsService[] {
    locationById(locationId);
    return ZALO_QMS_SERVICES.filter((service) => service.locationId === locationId).filter((service) =>
      areaId === undefined ? true : service.areaId === areaId,
    );
  }

  listDocuments(locationId: string): readonly ZaloQmsLocationDocument[] {
    locationById(locationId);
    return (ZALO_QMS_DOCUMENTS_BY_LOCATION[locationId] ?? []).map((document) => ({ ...document }));
  }

  createBooking(
    mockUserId: string,
    locationId: string,
    areaId: string,
    serviceId: string,
    fullName: string,
    bookingDate: string,
    bookingTime: string,
  ): ZaloQmsTicket {
    const location = locationById(locationId);
    const area = areaById(areaId);
    const service = serviceById(serviceId);
    parseBookingDateTime(bookingDate, bookingTime);
    validateBookingWindowV2(bookingDate, bookingTime);
    if (service.locationId !== location.locationId || service.areaId !== area.areaId) {
      throw new MockZaloQmsError(409, 'SERVICE_MISMATCH', 'Dịch vụ không khớp với lĩnh vực hoặc đơn vị.');
    }
    const activeTicket = this.tickets.find((ticket) =>
      ticket.mockUserId === mockUserId &&
      ticket.locationId === location.locationId &&
      isActiveStatus(ticket.status),
    );
    if (activeTicket !== undefined) {
      throw new MockZaloQmsError(409, 'ACTIVE_BOOKING_EXISTS', 'Bạn đã có số đang hoạt động tại đơn vị này. Vui lòng hủy số cũ trước khi đặt số mới.');
    }
    const next = (this.counters.get(location.locationId) ?? 0) + 1;
    this.counters.set(location.locationId, next);
    const now = toIso();
    const checkInExpiresAt = toIso(45);
    const ticketId = `ticket-${randomUUID()}`;
    const ticket: StoredTicket = {
      ticketId,
      ticketNumber: String(next).padStart(4, '0'),
      locationId: location.locationId,
      locationName: location.locationName,
      areaId: area.areaId,
      areaName: area.areaName,
      serviceId: service.serviceId,
      serviceName: service.serviceName,
      fullName,
      bookingDate,
      bookingTime,
      status: 'WAITING',
      createdAt: now,
      updatedAt: now,
      checkInExpiresAt,
      qrPayload: JSON.stringify({ ticketId, locationId: location.locationId, bookingDate, bookingTime, issuedAt: now, expiresAt: checkInExpiresAt }),
      canCancel: true,
      mockUserId,
    };
    this.tickets.push(ticket);
    return this.toPublicTicket(ticket);
  }

  listTickets(locationId?: string, status?: ZaloQmsTicketStatus): readonly ZaloQmsTicket[] {
    return this.tickets
      .filter((ticket) => (locationId === undefined ? true : ticket.locationId === locationId))
      .filter((ticket) => (status === undefined ? true : ticket.status === status))
      .map((ticket) => this.toPublicTicket(ticket))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  listNotifications(): readonly ZaloQmsNotificationLog[] {
    return this.notifications
      .map((notification) => ({ ...notification }))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  listNotificationsForUser(mockUserId: string): readonly ZaloQmsAppNotification[] {
    return this.notifications
      .filter((notification) => notification.recipientUserId === mockUserId)
      .map((notification) => ({
        notificationId: notification.notificationId,
        ticketId: notification.ticketId,
        ticketNumber: notification.ticketNumber,
        locationId: notification.locationId,
        locationName: notification.locationName,
        recipientUserId: notification.recipientUserId,
        ...(notification.aheadCount === undefined ? {} : { aheadCount: notification.aheadCount }),
        message: notification.message,
        status: notification.status,
        createdAt: notification.createdAt,
        reason: notification.reason,
      }))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  listDevelopmentBookings(): readonly Pick<ZaloQmsTicket, 'ticketId' | 'ticketNumber' | 'fullName' | 'locationId' | 'serviceId' | 'status' | 'mockUserId' | 'bookingDate' | 'bookingTime'>[] {
    return this.tickets
      .map((ticket) => ({
        ticketId: ticket.ticketId,
        ticketNumber: ticket.ticketNumber,
        fullName: ticket.fullName,
        locationId: ticket.locationId,
        serviceId: ticket.serviceId,
        status: ticket.status,
        mockUserId: ticket.mockUserId,
        bookingDate: ticket.bookingDate,
        bookingTime: ticket.bookingTime,
      }))
      .sort((left, right) => left.ticketNumber.localeCompare(right.ticketNumber));
  }

  getCurrentBooking(mockUserId: string, locationId: string): ZaloQmsTicket | null {
    const ticket = this.tickets.find((candidate) => candidate.mockUserId === mockUserId && candidate.locationId === locationId && isActiveStatus(candidate.status));
    return ticket === undefined ? null : this.toPublicTicket(ticket);
  }

  getTicket(ticketId: string): ZaloQmsTicket {
    const ticket = this.tickets.find((candidate) => candidate.ticketId === ticketId);
    if (ticket === undefined) {
      throw new MockZaloQmsError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy vé.');
    }
    return this.toPublicTicket(ticket);
  }

  listHistory(mockUserId: string, locationId: string): readonly ZaloQmsTicket[] {
    locationById(locationId);
    return this.tickets
      .filter((ticket) => ticket.mockUserId === mockUserId && ticket.locationId === locationId && !isActiveStatus(ticket.status))
      .map((ticket) => this.toPublicTicket(ticket))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  cancelTicket(ticketId: string): ZaloQmsTicket {
    const ticket = this.findTicket(ticketId);
    if (ticket.status === 'COMPLETED' || ticket.status === 'CANCELLED' || ticket.status === 'EXPIRED') {
      throw new MockZaloQmsError(409, 'TICKET_TERMINAL', 'Vé đã ở trạng thái cuối.');
    }
    ticket.status = 'CANCELLED';
    ticket.updatedAt = toIso();
    ticket.canCancel = false;
    this.releaseCounter(ticket);
    return this.toPublicTicket(ticket);
  }

  getQueueStatus(locationId: string): ZaloQmsQueueStatus {
    const location = locationById(locationId);
    const counters = this.countersByLocation.get(locationId) ?? [];
    return {
      locationId: location.locationId,
      locationName: location.locationName,
      updatedAt: toIso(),
      counters: counters.map((counter) => {
        const waiting = this.tickets
          .filter((ticket) => ticket.locationId === locationId && ticket.serviceId === counter.serviceId && ticket.status === 'WAITING')
          .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
        const current = counter.currentTicketId === null ? undefined : this.tickets.find((ticket) => ticket.ticketId === counter.currentTicketId);
        return {
          counterId: counter.counterId,
          counterName: counter.counterName,
          serviceId: counter.serviceId,
          serviceName: counter.serviceName,
          status: counter.status,
          currentTicket: current === undefined ? null : this.toQueueTicket(current),
          nextTicket: waiting[0] === undefined ? null : this.toQueueTicket(waiting[0]),
          waitingCount: waiting.length,
          waitingTickets: waiting.slice(0, 20).map((ticket) => this.toQueueTicket(ticket)),
          updatedAt: counter.updatedAt,
        };
      }),
    };
  }

  callNext(locationId?: string): ZaloQmsTicket | null {
    const targetCounters = [...this.countersByLocation.values()]
      .flat()
      .filter((counter) => (locationId === undefined ? true : counter.locationId === locationId))
      .filter((counter) => counter.status === 'OPEN' && counter.currentTicketId === null);
    for (const counter of targetCounters) {
      const next = this.tickets.find((ticket) =>
        ticket.locationId === counter.locationId && ticket.serviceId === counter.serviceId && ticket.status === 'WAITING',
      );
      if (next === undefined) {
        continue;
      }
      next.status = 'SERVING';
      next.canCancel = false;
      next.updatedAt = toIso();
      counter.currentTicketId = next.ticketId;
      counter.updatedAt = toIso();
      this.createNotificationIfNeeded(next, 'CALLED', counter.counterName);
      this.createNearTurnQueueNotifications(counter.locationId, counter.serviceId);
      return this.toPublicTicket(next);
    }
    return null;
  }

  evaluateNotifications(locationId: string): readonly ZaloQmsNotificationLog[] {
    locationById(locationId);
    this.createNearTurnQueueNotificationsForLocation(locationId);
    this.createNearTurnTimeNotifications(locationId);
    return this.listNotifications();
  }

  completeCurrent(locationId: string): ZaloQmsTicket | null {
    locationById(locationId);
    const counters = this.countersByLocation.get(locationId) ?? [];
    for (const counter of counters) {
      if (counter.currentTicketId === null) {
        continue;
      }
      const current = this.tickets.find((ticket) => ticket.ticketId === counter.currentTicketId);
      counter.currentTicketId = null;
      counter.updatedAt = toIso();
      if (current === undefined) {
        continue;
      }
      current.status = 'COMPLETED';
      current.canCancel = false;
      current.updatedAt = toIso();
      this.createNearTurnQueueNotificationsForLocation(locationId);
      return this.toPublicTicket(current);
    }
    return null;
  }

  tickQueueSimulation(): readonly ZaloQmsTicket[] {
    return [];
  }

  private findTicket(ticketId: string): StoredTicket {
    const ticket = this.tickets.find((candidate) => candidate.ticketId === ticketId);
    if (ticket === undefined) {
      throw new MockZaloQmsError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy vé.');
    }
    return ticket;
  }

  private releaseCounter(ticket: StoredTicket): void {
    const counters = this.countersByLocation.get(ticket.locationId);
    if (counters === undefined) {
      return;
    }
    const counter = counters.find((candidate) => candidate.currentTicketId === ticket.ticketId);
    if (counter !== undefined) {
      counter.currentTicketId = null;
      counter.updatedAt = toIso();
    }
  }

  private toQueueTicket(ticket: StoredTicket): ZaloQmsQueueTicket {
    return { ticketId: ticket.ticketId, ticketNumber: ticket.ticketNumber, serviceName: ticket.serviceName };
  }

  private createNearTurnQueueNotificationsForLocation(locationId: string): void {
    const counters = this.countersByLocation.get(locationId) ?? [];
    for (const counter of counters) {
      this.createNearTurnQueueNotifications(counter.locationId, counter.serviceId);
    }
  }

  private createNearTurnQueueNotifications(locationId: string, serviceId: string): void {
    const waitingTickets = this.tickets
      .filter((ticket) => ticket.locationId === locationId && ticket.serviceId === serviceId && ticket.status === 'WAITING')
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    waitingTickets.forEach((ticket, index) => {
      const aheadCount = index;
      if (aheadCount >= 1 && aheadCount <= 2) {
        this.createNotificationIfNeeded(ticket, 'NEAR_TURN_QUEUE', undefined, aheadCount);
      }
    });
  }

  private createNearTurnTimeNotifications(locationId: string): void {
    const thresholdMs = 30 * 60_000;
    const now = Date.now();
    this.tickets
      .filter((ticket) => ticket.locationId === locationId && isActiveStatus(ticket.status))
      .forEach((ticket) => {
        const bookingAt = parseBookingDateTime(ticket.bookingDate, ticket.bookingTime);
        const diffMs = bookingAt - now;
        if (diffMs >= 0 && diffMs <= thresholdMs) {
          this.createNotificationIfNeeded(ticket, 'NEAR_TURN_TIME');
        }
      });
  }

  private createNotificationIfNeeded(ticket: StoredTicket, reason: ZaloQmsNotificationReason, counterName?: string, aheadCount?: number): void {
    const alreadyExists = this.notifications.some((notification) =>
      notification.ticketId === ticket.ticketId &&
      notification.reason === reason &&
      notification.aheadCount === aheadCount,
    );
    if (alreadyExists) {
      return;
    }
    const createdAt = toIso();
    this.notifications.push({
      notificationId: `notification-${randomUUID()}`,
      ticketId: ticket.ticketId,
      ticketNumber: ticket.ticketNumber,
      locationId: ticket.locationId,
      locationName: ticket.locationName,
      recipientUserId: ticket.mockUserId,
      ...(aheadCount === undefined ? {} : { aheadCount }),
      fullName: ticket.fullName,
      message: this.buildNotificationMessage(ticket, reason, counterName, aheadCount),
      channel: 'MOCK_ZALO',
      status: 'SENT',
      createdAt,
      reason,
    });
  }

  private buildNotificationMessage(ticket: StoredTicket, reason: ZaloQmsNotificationReason, counterName?: string, aheadCount?: number): string {
    if (reason === 'CALLED') {
      return `Đã đến lượt số ${ticket.ticketNumber}. Vui lòng đến ${counterName ?? 'quầy phục vụ'} để được phục vụ.`;
    }
    if (reason === 'NEAR_TURN_TIME') {
      return `Số thứ tự ${ticket.ticketNumber} của bạn còn khoảng 30 phút đến giờ đặt. Vui lòng chuẩn bị đến đơn vị.`;
    }
    if (aheadCount === 2) {
      return `Số thứ tự ${ticket.ticketNumber} của bạn còn 2 số nữa sẽ đến lượt. Vui lòng chuẩn bị có mặt tại quầy.`;
    }
    if (aheadCount === 1) {
      return `Số thứ tự ${ticket.ticketNumber} của bạn còn 1 số nữa sẽ đến lượt. Vui lòng chuẩn bị có mặt tại quầy.`;
    }
    return `Số thứ tự ${ticket.ticketNumber} của bạn sắp đến lượt. Vui lòng chuẩn bị có mặt tại quầy.`;
  }

  private toPublicTicket(ticket: StoredTicket): ZaloQmsTicket {
    return {
      ticketId: ticket.ticketId,
      ticketNumber: ticket.ticketNumber,
      locationId: ticket.locationId,
      locationName: ticket.locationName,
      areaId: ticket.areaId,
      areaName: ticket.areaName,
      serviceId: ticket.serviceId,
      serviceName: ticket.serviceName,
      fullName: ticket.fullName,
      bookingDate: ticket.bookingDate,
      bookingTime: ticket.bookingTime,
      status: ticket.status,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      checkInExpiresAt: ticket.checkInExpiresAt,
      qrPayload: ticket.qrPayload,
      canCancel: ticket.canCancel,
      mockUserId: ticket.mockUserId,
    };
  }
}
