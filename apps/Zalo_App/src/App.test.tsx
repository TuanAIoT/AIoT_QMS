// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME, App, BOOKING_POLL_INTERVAL_MS, QUEUE_POLL_INTERVAL_MS } from './App';
import { createQmsApiClient, QmsApiError } from './qms-api';
import type { QmsBookingApiClient, QmsLocationDocumentDto, QmsLocationDto, QmsNotificationDto, QmsQueueStatusDto, QmsServiceDto, QmsTicketDto } from './qms-api';
import * as runtimeModule from './runtime';

const LOCATIONS: readonly QmsLocationDto[] = [
  { locationId: 'loc-001', locationName: 'TRUNG TÂM PHỤC VỤ HÀNH CHÍNH CÔNG XÃ CƯ MTA', address: '01 Đường Mô Phỏng, Xã Cư Mta' },
  { locationId: 'loc-002', locationName: 'AIoT Making Innovation', address: 'Khu thử nghiệm AIoT, Thành phố Hồ Chí Minh' },
  { locationId: 'loc-003', locationName: 'UBND Phường Xuân Phương', address: 'Số 12 Phố Trịnh Văn Bô, Phường Xuân Phương, Hà Nội' },
  { locationId: 'loc-004', locationName: 'Trung tâm Hành chính công Quận Nam Từ Liêm', address: 'Đường Nguyễn Cơ Thạch, Quận Nam Từ Liêm, Hà Nội' },
  { locationId: 'loc-005', locationName: 'Bộ phận Một cửa Xã Ea Ktur', address: 'Thôn 5, Xã Ea Ktur, Huyện Cư Kuin, Đắk Lắk' },
  { locationId: 'loc-006', locationName: 'Trung tâm Phục vụ hành chính công Thành phố Hà Nội', address: '258 Võ Chí Công, Tây Hồ, Hà Nội' },
  { locationId: 'loc-007', locationName: 'UBND Xã Tân Lập', address: 'Khu trung tâm xã Tân Lập, Huyện Đan Phượng, Hà Nội' },
  { locationId: 'loc-008', locationName: 'Phòng Tiếp nhận và Trả kết quả Huyện Đông Anh', address: 'Tổ 3 Thị trấn Đông Anh, Huyện Đông Anh, Hà Nội' },
  { locationId: 'loc-009', locationName: 'Trung tâm Dịch vụ công Tỉnh Đắk Lắk', address: '09 Nguyễn Tất Thành, Thành phố Buôn Ma Thuột, Đắk Lắk' },
  { locationId: 'loc-010', locationName: 'Điểm tiếp nhận hồ sơ Khu công nghệ cao', address: 'Lô E2a, Khu công nghệ cao, Thành phố Thủ Đức, Thành phố Hồ Chí Minh' },
  { locationId: 'loc-011', locationName: 'Trung tâm Hỗ trợ thủ tục hành chính và tiếp nhận hồ sơ liên thông Thành phố Thủ Đức', address: '01 Đường Sáng Tạo, Phường Hiệp Phú, Thành phố Thủ Đức, Thành phố Hồ Chí Minh' },
];

const AREAS = [{ areaId: 'area-justice', areaName: 'Tư pháp, hộ tịch', locationId: 'loc-001' }];

const SERVICES: readonly QmsServiceDto[] = [
  {
    serviceId: 'svc-justice-1',
    serviceCode: 'A01',
    serviceName: 'Khai sinh, khai tử',
    areaId: 'area-justice',
    locationId: 'loc-001',
    description: 'Tiếp nhận hộ tịch',
    bookingEnabled: true,
  },
];

const DOCUMENTS: readonly QmsLocationDocumentDto[] = [
  {
    documentId: 'doc-land-1',
    title: 'Chuẩn bị hồ sơ đăng ký đất đai',
    description: 'Danh sách giấy tờ cần chuẩn bị.',
    documentType: 'LINK',
    url: 'https://dichvucong.gov.vn/',
    content: null,
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    documentId: 'doc-birth-1',
    title: 'Biểu mẫu đăng ký khai sinh',
    description: 'Biểu mẫu tham khảo.',
    documentType: 'TEXT',
    url: null,
    content: 'Chuẩn bị giấy chứng sinh và tờ khai theo mẫu.',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
];

function createTicket(overrides: Partial<QmsTicketDto> = {}): QmsTicketDto {
  return {
    ticketId: 'ticket-demo-001',
    ticketNumber: '0001',
    locationId: 'loc-001',
    locationName: LOCATIONS[0]!.locationName,
    areaId: 'area-justice',
    areaName: 'Tư pháp, hộ tịch',
    serviceId: 'svc-justice-1',
    serviceName: 'Khai sinh, khai tử',
    fullName: 'Nguyễn Văn A',
    bookingDate: '2026-07-01',
    bookingTime: '09:30',
    status: 'WAITING',
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:05:00.000Z',
    checkInExpiresAt: '2026-07-01T01:00:00.000Z',
    qrPayload: JSON.stringify({ ticketId: 'ticket-demo-001', bookingDate: '2026-07-01', bookingTime: '09:30' }),
    canCancel: true,
    mockUserId: 'mock-user-test',
    ...overrides,
  };
}

function createQueueStatus(overrides: Partial<QmsQueueStatusDto> = {}): QmsQueueStatusDto {
  return {
    locationId: 'loc-001',
    locationName: LOCATIONS[0]!.locationName,
    updatedAt: '2026-07-01T00:10:00.000Z',
    counters: [
      {
        counterId: 'counter-01',
        counterName: 'Quầy 01',
        serviceId: 'svc-justice-1',
        serviceName: 'Khai sinh, khai tử',
        status: 'OPEN',
        currentTicket: null,
        nextTicket: { ticketId: 'ticket-demo-001', ticketNumber: '0001', serviceName: 'Khai sinh, khai tử' },
        waitingCount: 1,
        waitingTickets: [{ ticketId: 'ticket-demo-001', ticketNumber: '0001', serviceName: 'Khai sinh, khai tử' }],
        updatedAt: '2026-07-01T00:10:00.000Z',
      },
    ],
    ...overrides,
  };
}

function createNotification(overrides: Partial<QmsNotificationDto> = {}): QmsNotificationDto {
  return {
    notificationId: 'notification-demo-001',
    ticketId: 'ticket-demo-001',
    ticketNumber: '0001',
    locationId: 'loc-001',
    locationName: LOCATIONS[0]!.locationName,
    message: 'Số thứ tự 0001 của bạn sắp đến lượt. Vui lòng chuẩn bị có mặt tại quầy.',
    reason: 'NEAR_TURN_QUEUE',
    status: 'SENT',
    createdAt: '2026-07-01T00:12:00.000Z',
    recipientUserId: 'mock-user-test',
    aheadCount: 2,
    ...overrides,
  };
}

function createApi(overrides: Partial<QmsBookingApiClient> = {}): QmsBookingApiClient {
  return {
    getLocations: vi.fn(async () => LOCATIONS),
    getAreas: vi.fn(async () => AREAS),
    getServices: vi.fn(async () => SERVICES),
    createBooking: vi.fn(async () => createTicket({ ticketId: 'ticket-demo-002', ticketNumber: '0002' })),
    createTicket: vi.fn(async () => createTicket({ ticketId: 'ticket-demo-002', ticketNumber: '0002' })),
    getCurrentBooking: vi.fn(async (locationId: string) => (locationId === 'loc-001' ? createTicket() : null)),
    listBookingHistory: vi.fn(async () => [createTicket({ status: 'COMPLETED', canCancel: false })]),
    listTickets: vi.fn(async () => [createTicket(), createTicket({ status: 'COMPLETED', canCancel: false })]),
    getTicket: vi.fn(async () => createTicket()),
    cancelTicket: vi.fn(async () => createTicket({ status: 'CANCELLED', canCancel: false })),
    getQueueStatus: vi.fn(async () => createQueueStatus()),
    getLocationDocuments: vi.fn(async () => DOCUMENTS),
    getNotifications: vi.fn(async () => []),
    callNext: vi.fn(async () => ({ ticket: createTicket({ status: 'CALLED' }) })),
    resetDevelopmentData: vi.fn(async () => ({ reset: true as const })),
    ...overrides,
  };
}

function formatTimeForTest(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function getRoundedBookingTimeForTest(now = new Date()): string {
  const roundedMinutes = Math.ceil(((now.getHours() * 60) + now.getMinutes()) / 5) * 5;
  const roundedDate = new Date(now);
  roundedDate.setHours(Math.floor(roundedMinutes / 60), roundedMinutes % 60, 0, 0);
  return formatTimeForTest(roundedDate);
}

function getSelectableFutureTimeForTest(now = new Date()): string {
  const roundedText = getRoundedBookingTimeForTest(now);
  const [hourText, minuteText] = roundedText.split(':');
  const future = new Date(now);
  future.setHours(Number.parseInt(hourText ?? '0', 10), Number.parseInt(minuteText ?? '0', 10), 0, 0);
  future.setMinutes(future.getMinutes() + 5, 0, 0);
  return formatTimeForTest(future);
}

function mockCurrentDate(iso: string): void {
  const RealDate = Date;
  const fixedDate = new RealDate(iso);
  class MockDate extends RealDate {
    constructor(...args: [] | ConstructorParameters<typeof RealDate>) {
      super(args.length === 0 ? fixedDate.toISOString() : args[0]);
    }

    static override now(): number {
      return fixedDate.getTime();
    }
  }
  vi.stubGlobal('Date', MockDate as unknown as DateConstructor);
}

function renderApp(api = createApi()) {
  return render(
    <StrictMode>
      <App apiClient={api} initializeRuntime={async () => ({ phase: 'ready', runtime: 'browser-development' })} />
    </StrictMode>,
  );
}

async function openBookingForm(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));
}

async function selectAreaAndService(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(AREAS[0]!.areaName) }));
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(SERVICES[0]!.serviceName) }));
}

async function fillBookingForm(hour?: string, minute?: string): Promise<void> {
  await selectAreaAndService();
  fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
  const [nextHour, nextMinute] = (hour === undefined || minute === undefined ? getSelectableFutureTimeForTest() : `${hour}:${minute}`).split(':');
  fireEvent.change(screen.getByLabelText('Giờ'), { target: { value: nextHour } });
  fireEvent.change(screen.getByLabelText('Phút'), { target: { value: nextMinute } });
}

async function flushAsyncWork(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

async function flushUiWithTimers(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await flushAsyncWork();
}

describe('Zalo App booking flow', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('renders the home screen and contact links', async () => {
    const api = createApi();
    renderApp(api);

    expect(await screen.findByRole('heading', { name: 'AIoT JSC QMS' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Đặt số trực tuyến/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Số đã đặt/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tình hình số thứ tự/ })).toBeTruthy();
    expect(screen.getAllByText('AIoT JSC QMS')).toHaveLength(1);
    expect(screen.getByText('Ứng dụng đặt số và tra cứu online')).toBeTruthy();
    expect(screen.getByText('Chế độ thử nghiệm').className).toContain('experiment-badge');
    expect(screen.getByText('https://aiots.vn')).toBeTruthy();
    expect(screen.getByText('aiot@aiots.vn')).toBeTruthy();
    expect(screen.getByText(/097 186 8316/)).toBeTruthy();
    expect(screen.getByText(/Foresa 1/)).toBeTruthy();
    await waitFor(() => expect(api.getLocations).toHaveBeenCalledTimes(1));
  });

  it('opens aiots.vn and dichvucong.gov.vn via the external link helper', async () => {
    const openExternalUrl = vi.spyOn(runtimeModule, 'openExternalUrl').mockResolvedValue(true);
    renderApp(createApi());

    fireEvent.click(await screen.findByRole('button', { name: 'https://aiots.vn' }));
    fireEvent.click(screen.getByRole('button', { name: /Cổng dịch vụ công quốc gia/ }));

    expect(openExternalUrl).toHaveBeenNthCalledWith(1, 'https://aiots.vn');
    expect(openExternalUrl).toHaveBeenNthCalledWith(2, 'https://dichvucong.gov.vn/');
  });

  it('shows a toast when opening an external link fails', async () => {
    vi.spyOn(runtimeModule, 'openExternalUrl').mockResolvedValue(false);
    renderApp(createApi());

    fireEvent.click(await screen.findByRole('button', { name: 'https://aiots.vn' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Không mở được liên kết. Vui lòng thử lại.');
  });

  it('shows a toast for a new NEAR_TURN_QUEUE notification and auto dismisses it', async () => {
    vi.useFakeTimers();
    const notification = createNotification();
    const getNotifications = vi.fn(async () => [notification] as readonly QmsNotificationDto[]);
    renderApp(createApi({ getNotifications }));

    await flushUiWithTimers();
    expect(screen.getByText(notification.message)).toBeTruthy();
    expect(screen.getByText(notification.message)).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await vi.advanceTimersByTimeAsync(5_000);
    await flushAsyncWork();
    expect(screen.queryByText(notification.message)).toBeNull();
  });

  it('shows a toast for NEAR_TURN_TIME and a modal for CALLED with CALLED prioritized', async () => {
    vi.useFakeTimers();
    const response = [
      createNotification({
        notificationId: 'notification-time',
        reason: 'NEAR_TURN_TIME',
        message: 'Số thứ tự 0001 của bạn còn khoảng 30 phút đến giờ đặt. Vui lòng chuẩn bị đến đơn vị.',
      }),
      createNotification({
        notificationId: 'notification-called',
        reason: 'CALLED',
        message: 'Đã đến lượt số 0001. Vui lòng đến Quầy 01 để được phục vụ.',
      }),
    ] as readonly QmsNotificationDto[];
    const getNotifications = vi.fn(async () => response);
    renderApp(createApi({ getNotifications }));

    await flushUiWithTimers();
    expect(screen.getByText('Đã đến lượt')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(screen.getByRole('heading', { name: 'Đã đến lượt' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));
    await flushUiWithTimers();
    expect(screen.getByText('Số thứ tự 0001 của bạn còn khoảng 30 phút đến giờ đặt. Vui lòng chuẩn bị đến đơn vị.')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('does not show the same notification again after toast auto dismisses it', async () => {
    vi.useFakeTimers();
    const notification = createNotification({ notificationId: 'notification-repeat' });
    const getNotifications = vi.fn(async () => [notification]);
    renderApp(createApi({ getNotifications }));

    await flushUiWithTimers();
    expect(screen.getByText(notification.message)).toBeTruthy();
    await vi.advanceTimersByTimeAsync(5_000);
    await flushUiWithTimers();
    expect(screen.queryByText(notification.message)).toBeNull();
  });

  it('skips dismissed notifications from localStorage and lets browser-development clear them', async () => {
    const notification = createNotification({ notificationId: 'notification-dismissed' });
    window.localStorage.setItem('qms_seen_notification_ids', JSON.stringify([notification.notificationId]));
    const getNotifications = vi.fn(async () => [notification] as readonly QmsNotificationDto[]);
    renderApp(createApi({ getNotifications }));

    expect(await screen.findByText('Chế độ phát triển trình duyệt')).toBeTruthy();
    await waitFor(() => expect(getNotifications).toHaveBeenCalled());
    expect(screen.queryByText(notification.message)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa popup đã xem' }));

    expect(await screen.findByText(notification.message)).toBeTruthy();
  });

  it('ignores notification API errors without crashing the app', async () => {
    const getNotifications = vi.fn(async () => {
      throw new QmsApiError('NETWORK_ERROR', 'boom');
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    renderApp(createApi({ getNotifications }));

    expect(await screen.findByRole('heading', { name: 'AIoT JSC QMS' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('shows a booking success toast for 5 seconds after create booking succeeds', async () => {
    const api = createApi({
      getCurrentBooking: vi.fn(async () => null),
      createBooking: vi.fn(async () => createTicket({ ticketId: 'ticket-demo-002', ticketNumber: '0002', canCancel: true })),
    });
    renderApp(api);

    await openBookingForm();
    await fillBookingForm();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt số' }));
    await flushUiWithTimers();

    expect(screen.getByText('Đặt số thành công')).toBeTruthy();
    expect(screen.getByText(/Bạn đã đặt số 0002 thành công/)).toBeTruthy();
    await vi.advanceTimersByTimeAsync(5_000);
    await flushAsyncWork();
    expect(screen.queryByText('Đặt số thành công')).toBeNull();
  });

  it('defaults bookingTime to the current time rounded to the next 5-minute slot and submits HH:mm', async () => {
    const api = createApi({
      getCurrentBooking: vi.fn(async () => null),
    });
    mockCurrentDate('2026-07-01T09:22:00');
    renderApp(api);

    await openBookingForm();
    await selectAreaAndService();

    const [expectedHour, expectedMinute] = getRoundedBookingTimeForTest().split(':');
    expect((screen.getByLabelText('Giờ') as HTMLSelectElement).value).toBe(expectedHour);
    expect((screen.getByLabelText('Phút') as HTMLSelectElement).value).toBe(expectedMinute);
    expect(screen.getByRole('group', { name: 'Chọn giờ đặt số' })).toBeTruthy();
    expect(screen.getByText(/Đổi kiểu chọn giờ/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    const futureTime = getSelectableFutureTimeForTest();
    const [futureHour, futureMinute] = futureTime.split(':');
    fireEvent.change(screen.getByLabelText('Giờ'), { target: { value: futureHour } });
    fireEvent.change(screen.getByLabelText('Phút'), { target: { value: futureMinute } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt số' }));

    await flushAsyncWork();
    expect(api.createBooking).toHaveBeenCalledWith({
      locationId: 'loc-001',
      areaId: 'area-justice',
      serviceId: 'svc-justice-1',
      fullName: 'Nguyễn Văn A',
      bookingDate: expect.any(String),
      bookingTime: futureTime,
    }, expect.any(AbortSignal));
  });

  it('keeps the same time when the current moment is already on a 5-minute slot', async () => {
    mockCurrentDate('2026-07-01T13:40:00');
    renderApp(createApi({ getCurrentBooking: vi.fn(async () => null) }));

    await openBookingForm();
    await selectAreaAndService();

    expect((screen.getByLabelText('Giờ') as HTMLSelectElement).value).toBe('13');
    expect((screen.getByLabelText('Phút') as HTMLSelectElement).value).toBe('40');
  });

  it('renders the toggle and switches to native time input mode', async () => {
    renderApp(createApi({ getCurrentBooking: vi.fn(async () => null) }));

    await openBookingForm();
    await screen.findByText(/Đổi kiểu chọn giờ/);
    fireEvent.click(screen.getByRole('button', { name: /Đổi kiểu chọn giờ/ }));
    const nativeInput = screen.getByLabelText('Giờ đặt số');
    expect(nativeInput.getAttribute('type')).toBe('time');
    expect(nativeInput.getAttribute('min')).toBeTruthy();
    expect(nativeInput.getAttribute('max')).toBe('20:55');
    expect(nativeInput.getAttribute('step')).toBe('300');
  });

  it('limits quick-pick hours to 06-20 and minutes to 5-minute steps', async () => {
    renderApp(createApi({ getCurrentBooking: vi.fn(async () => null) }));

    await openBookingForm();
    await selectAreaAndService();

    const hourOptions = Array.from((screen.getByLabelText('Giờ') as HTMLSelectElement).options).map((option) => option.value);
    const minuteOptions = Array.from((screen.getByLabelText('Phút') as HTMLSelectElement).options).map((option) => option.value);

    expect(hourOptions).toEqual(['06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20']);
    expect(minuteOptions).toEqual(['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']);
  });

  it('shows a confirmation modal for invalid booking time and applies the suggested slot', async () => {
    const api = createApi({
      getCurrentBooking: vi.fn(async () => null),
    });
    mockCurrentDate('2026-07-01T09:22:00');
    renderApp(api);

    await openBookingForm();
    await selectAreaAndService();
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    fireEvent.click(screen.getByRole('button', { name: /Đổi kiểu chọn giờ/ }));
    const nativeInput = screen.getByLabelText('Giờ đặt số');
    fireEvent.change(nativeInput, { target: { value: '09:20' } });
    fireEvent.keyDown(nativeInput, { key: 'Enter', code: 'Enter' });

    await flushAsyncWork();
    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    expect(screen.getByText(/Thời gian đã chọn không hợp lệ/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dùng giờ đề xuất' }));
    await flushAsyncWork();
    expect((screen.getByLabelText('Giờ đặt số') as HTMLInputElement).value).toBe('09:25');
    expect(api.createBooking).not.toHaveBeenCalled();
  });

  it('blocks booking when current booking exists at the selected location and lets the user cancel it', async () => {
    const cancelTicket = vi.fn(async () => createTicket({ status: 'CANCELLED', canCancel: false }));
    const api = createApi({ cancelTicket });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp(api);

    await openBookingForm();
    await fillBookingForm();

    expect(await screen.findByText(/Bạn đã có số đang hoạt động tại đơn vị này/i)).toBeTruthy();
    expect(screen.getByText('#0001')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xác nhận đặt số' }).hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Hủy số hiện tại' }));

    await waitFor(() => expect(cancelTicket).toHaveBeenCalledWith('ticket-demo-001', expect.any(AbortSignal)));
    expect(screen.queryByText(/Bạn đã có số đang hoạt động tại đơn vị này/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Xác nhận đặt số' }).hasAttribute('disabled')).toBe(false);
  });

  it('shows a friendly ACTIVE_BOOKING_EXISTS error if the API rejects createBooking', async () => {
    const api = createApi({
      getCurrentBooking: vi.fn(async () => null),
      createBooking: vi.fn(async () => {
        throw new QmsApiError('HTTP_ERROR', 'raw message', 409, 'ACTIVE_BOOKING_EXISTS');
      }),
    });
    renderApp(api);

    await openBookingForm();
    await fillBookingForm();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt số' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Bạn đã có số đang hoạt động tại đơn vị này. Vui lòng hủy số cũ trước khi đặt số mới.');
  });

  it('shows current booking and history without exposing fullName', async () => {
    const api = createApi();
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Số đã đặt/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Lịch sử đặt số' })).toBeTruthy();
    expect(screen.getAllByText('2026-07-01 09:30')).toHaveLength(2);
    expect(screen.queryByText('Nguyễn Văn A')).toBeNull();
    expect(screen.getByRole('button', { name: 'Xem chi tiết / QR' })).toBeTruthy();
  });

  it('keeps queue selection UX with one location title and no refresh button', async () => {
    const api = createApi({ getCurrentBooking: vi.fn(async () => null) });
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Chọn đơn vị' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: 'Chọn đơn vị' })).toHaveLength(1);
    expect(screen.queryByText(/BƯỚC 1/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Làm mới/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));
    await waitFor(() => expect(api.getQueueStatus).toHaveBeenCalledTimes(1));
  });

  it('auto-selects the queue location from the active booking and still allows changing location', async () => {
    const getQueueStatus = vi.fn(async (locationId: string) =>
      createQueueStatus({
        locationId,
        locationName: locationId === 'loc-002' ? LOCATIONS[1]!.locationName : LOCATIONS[0]!.locationName,
      }),
    );
    const api = createApi({ getQueueStatus });
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));

    expect(await screen.findByRole('heading', { name: LOCATIONS[0]!.locationName })).toBeTruthy();
    expect(screen.queryByText(/Chọn lại đơn vị/)).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Chọn lại đơn vị' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(LOCATIONS[1]!.locationName) }));
    await waitFor(() => expect(getQueueStatus).toHaveBeenLastCalledWith('loc-002', expect.any(AbortSignal)));
  });

  it('keeps highlighting the user ticket in queue status', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));
    await screen.findByText(/Quầy 01/);
    fireEvent.click(screen.getByRole('button', { name: 'Danh sách chờ' }));
    expect(screen.getAllByText(/Phiếu của bạn/).every((item) => item.className.includes('my-ticket'))).toBe(true);
    expect(document.body.textContent).not.toContain('Nguyễn Văn A');
  });

  it('renders long location lists without break-all hacks', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    const locationCards = (await screen.findAllByRole('button')).filter((button) => button.classList.contains('location-card'));

    expect(locationCards.length).toBeGreaterThanOrEqual(10);
    expect(document.body.textContent).toContain(LOCATIONS[10]!.locationName);
    expect(locationCards.every((button) => !button.className.match(/break-all/i))).toBe(true);
  });

  it('loads location documents and opens link documents through the helper', async () => {
    const api = createApi();
    const openExternalUrl = vi.spyOn(runtimeModule, 'openExternalUrl').mockResolvedValue(true);
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Xem tài liệu của đơn vị/ }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));

    expect(await screen.findByText('Chuẩn bị hồ sơ đăng ký đất đai')).toBeTruthy();
    expect(screen.getByText('Biểu mẫu đăng ký khai sinh')).toBeTruthy();
    expect(screen.getByText(/Chuẩn bị giấy chứng sinh/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mở tài liệu' }));

    await waitFor(() => expect(api.getLocationDocuments).toHaveBeenCalledWith('loc-001', expect.any(AbortSignal)));
    expect(openExternalUrl).toHaveBeenCalledWith('https://dichvucong.gov.vn/');
    expect(screen.queryByText('Đơn vị đang xem')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Chọn lại đơn vị' })[0]!);
    expect(await screen.findByRole('heading', { level: 1, name: 'Chọn đơn vị' })).toBeTruthy();
  });

  it('keeps the selected location hero visible only once on the booking screen', async () => {
    renderApp(createApi({ getCurrentBooking: vi.fn(async () => null) }));
    await openBookingForm();

    expect(await screen.findByRole('heading', { level: 1, name: LOCATIONS[0]!.locationName })).toBeTruthy();
    expect(screen.getAllByText(LOCATIONS[0]!.locationName)).toHaveLength(1);
    expect(screen.getAllByText(LOCATIONS[0]!.address)).toHaveLength(1);
  });

  it('auto refreshes queue status on interval and cleans up when leaving the screen', async () => {
    const getQueueStatus = vi.fn(async () => createQueueStatus());
    const api = createApi({ getQueueStatus });
    renderApp(api);

    const queueButton = await screen.findByRole('button', { name: /Tình hình số thứ tự/ });
    vi.useFakeTimers();
    fireEvent.click(queueButton);
    await flushAsyncWork();
    expect(getQueueStatus).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_INTERVAL_MS);
    await flushAsyncWork();
    expect(getQueueStatus).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_INTERVAL_MS * 2);
    expect(getQueueStatus).toHaveBeenCalledTimes(2);
  });

  it('auto refreshes booking history on interval', async () => {
    const getCurrentBooking = vi.fn(async () => createTicket());
    const listBookingHistory = vi.fn(async () => [createTicket({ status: 'COMPLETED', canCancel: false })]);
    const api = createApi({ getCurrentBooking, listBookingHistory });
    renderApp(api);

    const historyButton = await screen.findByRole('button', { name: /Số đã đặt/ });
    vi.useFakeTimers();
    fireEvent.click(historyButton);
    await flushAsyncWork();
    expect(getCurrentBooking).toHaveBeenCalledTimes(1);
    expect(listBookingHistory).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(BOOKING_POLL_INTERVAL_MS);
    await flushAsyncWork();
    expect(getCurrentBooking).toHaveBeenCalledTimes(2);
    expect(listBookingHistory).toHaveBeenCalledTimes(2);
  });

  it('refreshes queue when the app becomes visible again', async () => {
    const getQueueStatus = vi.fn(async () => createQueueStatus());
    const api = createApi({ getCurrentBooking: vi.fn(async () => null), getQueueStatus });
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));
    await waitFor(() => expect(getQueueStatus).toHaveBeenCalledTimes(1));

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(getQueueStatus).toHaveBeenCalledTimes(2));
  });

  it('prevents duplicate booking submission and supports cancellation from the ticket screen', async () => {
    let resolveBooking: ((ticket: QmsTicketDto) => void) | undefined;
    const createBooking = vi.fn(() => new Promise<QmsTicketDto>((resolve) => {
      resolveBooking = resolve;
    }));
    const api = createApi({
      getCurrentBooking: vi.fn(async () => null),
      createBooking,
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp(api);

    await openBookingForm();
    await fillBookingForm();
    const submit = screen.getByRole('button', { name: 'Xác nhận đặt số' });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(createBooking).toHaveBeenCalledTimes(1);

    resolveBooking?.(createTicket());
    expect(await screen.findByRole('button', { name: 'Hủy lượt' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy lượt' }));
    await waitFor(() => expect(api.cancelTicket).toHaveBeenCalledWith('ticket-demo-001', expect.any(AbortSignal)));
  });

  it('keeps the browser development runtime indicator and supports browser back', async () => {
    const api = createApi();
    renderApp(api);
    expect(await screen.findByText('Chế độ phát triển trình duyệt')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Đặt số trực tuyến/ }));
    window.dispatchEvent(new PopStateEvent('popstate', { state: { qmsScreen: 'home' } }));
    expect(await screen.findByRole('heading', { name: APP_NAME })).toBeTruthy();
  });

  it('parses wrapped location responses from qms-api', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, data: LOCATIONS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = createQmsApiClient('http://127.0.0.1:3003');

    await expect(api.getLocations()).resolves.toEqual(LOCATIONS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
