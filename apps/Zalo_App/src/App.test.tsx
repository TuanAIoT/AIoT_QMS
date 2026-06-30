// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME, App, BOOKING_POLL_INTERVAL_MS, QUEUE_POLL_INTERVAL_MS } from './App';
import { createQmsApiClient, QmsApiError } from './qms-api';
import type { QmsBookingApiClient, QmsLocationDto, QmsQueueStatusDto, QmsServiceDto, QmsTicketDto } from './qms-api';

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

const AREAS = [
  { areaId: 'area-justice', areaName: 'Tư pháp, hộ tịch', locationId: 'loc-001' },
];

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
    bookingDate: '2026-06-27',
    status: 'WAITING',
    createdAt: '2026-06-26T00:00:00.000Z',
    updatedAt: '2026-06-26T00:05:00.000Z',
    checkInExpiresAt: '2026-06-26T01:00:00.000Z',
    qrPayload: JSON.stringify({ ticketId: 'ticket-demo-001' }),
    canCancel: true,
    ...overrides,
  };
}

function createQueueStatus(overrides: Partial<QmsQueueStatusDto> = {}): QmsQueueStatusDto {
  return {
    locationId: 'loc-001',
    locationName: LOCATIONS[0]!.locationName,
    updatedAt: '2026-06-26T00:10:00.000Z',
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
        updatedAt: '2026-06-26T00:10:00.000Z',
      },
    ],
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
    getCurrentBooking: vi.fn(async () => createTicket()),
    listBookingHistory: vi.fn(async () => [createTicket({ status: 'COMPLETED' })]),
    listTickets: vi.fn(async () => [createTicket(), createTicket({ status: 'COMPLETED' })]),
    getTicket: vi.fn(async () => createTicket()),
    cancelTicket: vi.fn(async () => createTicket({ status: 'CANCELLED', canCancel: false })),
    getQueueStatus: vi.fn(async () => createQueueStatus()),
    callNext: vi.fn(async () => ({ ticket: createTicket({ status: 'CALLED' }) })),
    resetDevelopmentData: vi.fn(async () => ({ reset: true as const })),
    ...overrides,
  };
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
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(AREAS[0]!.areaName) }));
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(SERVICES[0]!.serviceName) }));
}

async function flushAsyncWork(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('Zalo App booking flow', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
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
    expect(screen.getByRole('link', { name: 'https://aiots.vn' }).getAttribute('href')).toBe('https://aiots.vn');
    expect(screen.getByRole('link', { name: 'aiot@aiots.vn' }).className).toContain('plain-contact-link');
    expect(screen.getByRole('img', { name: 'Logo AIoT' })).toBeTruthy();
    expect(document.querySelectorAll('.menu-card-heading .menu-card-icon')).toHaveLength(3);
    await waitFor(() => expect(api.getLocations).toHaveBeenCalledTimes(1));
  });

  it('parses wrapped location responses from the mock server', async () => {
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

  it('shows schema errors distinctly from connection errors', async () => {
    const api = createApi({
      getLocations: vi.fn(async () => {
        throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu địa điểm không hợp lệ.');
      }),
    });
    renderApp(api);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Dữ liệu từ máy chủ thử nghiệm không đúng định dạng');
  });

  it('lets the user open booking flow and create a ticket', async () => {
    const api = createApi();
    renderApp(api);

    await openBookingForm();
    expect(api.getServices).toHaveBeenCalledWith('loc-001', 'area-justice', expect.any(AbortSignal));
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt số' }));

    await waitFor(() =>
      expect(api.createBooking).toHaveBeenCalledWith({
        locationId: 'loc-001',
        areaId: 'area-justice',
        serviceId: 'svc-justice-1',
        fullName: 'Nguyễn Văn A',
        bookingDate: expect.any(String),
      }, expect.any(AbortSignal)),
    );
    expect(await screen.findByRole('heading', { name: /Phiếu đăng ký/ })).toBeTruthy();
    expect(await screen.findByRole('img', { name: 'Mã QR của phiếu' })).toBeTruthy();
    expect(screen.getByText('#0002')).toBeTruthy();
    expect(screen.queryByText('Nguyễn Văn A')).toBeNull();
    expect(screen.queryByText('Họ và tên')).toBeNull();
  });

  it('shows current booking and history', async () => {
    const api = createApi();
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Số đã đặt/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Lịch sử đặt số' })).toBeTruthy();
    expect(screen.getAllByText('#0001')).toHaveLength(2);
    expect(screen.getAllByText(LOCATIONS[0]!.locationName)).toHaveLength(2);
    expect(screen.getAllByText('2026-06-27')).toHaveLength(2);
    expect(screen.queryByText('Nguyễn Văn A')).toBeNull();
    expect(screen.getByRole('button', { name: 'Xem chi tiết / QR' })).toBeTruthy();
  });

  it('shows queue status and waiting tickets without a refresh button', async () => {
    const api = createApi();
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));
    expect(await screen.findByRole('heading', { level: 1, name: LOCATIONS[0]!.locationName })).toBeTruthy();
    expect(await screen.findByRole('button', { name: /Chọn lại đơn vị/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Làm mới|Đang làm mới/ })).toBeNull();
    expect(document.body.textContent?.toUpperCase()).not.toContain('BƯỚC 1');
    expect(document.body.textContent).not.toContain('Đơn vị đang xem');
    expect(await screen.findByText('Tình hình số thứ tự')).toBeTruthy();
    expect(await screen.findByText(/Quầy 01 - Khai sinh/)).toBeTruthy();
    expect(screen.getByText('Số đang chờ: 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Danh sách chờ' }));
    expect(screen.getAllByText(/Phiếu của bạn/).every((item) => item.className.includes('my-ticket'))).toBe(true);
    expect(document.body.textContent).not.toContain('Nguyễn Văn A');
  });

  it('requires location selection when there is no active booking', async () => {
    const api = createApi({ getCurrentBooking: vi.fn(async () => null) });
    renderApp(api);
    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Chọn đơn vị' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: 'Chọn đơn vị' })).toHaveLength(1);
    expect(screen.getByText('Chọn đơn vị để xem tình hình')).toBeTruthy();
    expect(document.querySelector('.queue-location-section .section-kicker')?.textContent).toBe('Chọn đơn vị');
    expect(document.body.textContent?.toUpperCase()).not.toContain('BƯỚC 1');
    expect(api.getQueueStatus).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));
    await waitFor(() => expect(api.getQueueStatus).toHaveBeenCalledTimes(1));
  });

  it('allows changing queue location after auto-selecting from the active booking', async () => {
    const getQueueStatus = vi.fn(async (locationId: string) =>
      createQueueStatus({
        locationId,
        locationName: locationId === 'loc-002' ? LOCATIONS[1]!.locationName : LOCATIONS[0]!.locationName,
      }),
    );
    const api = createApi({ getQueueStatus });
    renderApp(api);

    fireEvent.click(await screen.findByRole('button', { name: /Tình hình số thứ tự/ }));
    await screen.findByText(/Quầy 01 - Khai sinh/);
    fireEvent.click(screen.getByRole('button', { name: /Chọn lại đơn vị/ }));
    expect(screen.getAllByRole('button', { name: new RegExp(LOCATIONS[1]!.locationName) })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(LOCATIONS[1]!.locationName) }));
    await waitFor(() => expect(getQueueStatus).toHaveBeenLastCalledWith('loc-002', expect.any(AbortSignal)));
  });

  it('renders a long location list without overflow helpers or break-all hacks', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    const locationCards = await screen.findAllByRole('button');
    const selectableLocations = locationCards.filter((button) => button.classList.contains('location-card'));

    expect(selectableLocations.length).toBeGreaterThanOrEqual(10);
    expect(document.body.textContent).toContain(LOCATIONS[10]!.locationName);
    expect(selectableLocations.every((button) => !button.className.match(/break-all/i))).toBe(true);
  });

  it('shows the selected location only once on the booking screen', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));

    expect(await screen.findByRole('heading', { level: 1, name: LOCATIONS[0]!.locationName })).toBeTruthy();
    expect(screen.queryByText('Chọn dịch vụ')).toBeNull();
    expect(document.querySelector('.context-card')).toBeNull();
    expect(screen.getAllByText(LOCATIONS[0]!.locationName)).toHaveLength(1);
    expect(screen.getAllByText(LOCATIONS[0]!.address)).toHaveLength(1);
  });

  it('auto refreshes queue status on interval without showing a refresh button', async () => {
    const getQueueStatus = vi.fn(async () => createQueueStatus());
    const api = createApi({ getQueueStatus });
    renderApp(api);
    const queueButton = await screen.findByRole('button', { name: /Tình hình số thứ tự/ });
    vi.useFakeTimers();
    fireEvent.click(queueButton);
    await flushAsyncWork();
    expect(getQueueStatus).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Làm mới|Đang làm mới/ })).toBeNull();
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_INTERVAL_MS);
    await flushAsyncWork();
    expect(getQueueStatus).toHaveBeenCalledTimes(2);
  });

  it('cleans up queue polling when leaving the screen', async () => {
    const getQueueStatus = vi.fn(async () => createQueueStatus());
    const api = createApi({ getQueueStatus });
    renderApp(api);
    const queueButton = await screen.findByRole('button', { name: /Tình hình số thứ tự/ });
    vi.useFakeTimers();
    fireEvent.click(queueButton);
    await flushAsyncWork();
    expect(getQueueStatus).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    await vi.advanceTimersByTimeAsync(QUEUE_POLL_INTERVAL_MS * 2);
    expect(getQueueStatus).toHaveBeenCalledTimes(1);
  });

  it('auto refreshes current booking and history on interval', async () => {
    const getCurrentBooking = vi.fn(async () => createTicket());
    const listBookingHistory = vi.fn(async () => [createTicket({ status: 'COMPLETED' })]);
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

  it('rejects malformed schema without confusing it with network failure', async () => {
    const api = createApi({
      getLocations: vi.fn(async () => {
        throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu địa điểm không hợp lệ.');
      }),
    });
    renderApp(api);
    expect((await screen.findByRole('alert')).textContent).toContain('Dữ liệu từ máy chủ thử nghiệm không đúng định dạng');
  });

  it('validates the booking name/date and resets downstream selection when location changes', async () => {
    const api = createApi();
    renderApp(api);
    await openBookingForm();

    const dateButtons = screen.getAllByRole('button').filter((button) => button.classList.contains('date-chip'));
    expect(dateButtons).toHaveLength(7);
    expect(dateButtons.every((button) => !button.hasAttribute('disabled'))).toBe(true);
    const today = new Date();
    const todayValue = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    expect(dateButtons[0]?.getAttribute('data-date')).toBe(todayValue);
    expect(dateButtons.every((button) => (button.getAttribute('data-date') ?? '') >= todayValue)).toBe(true);
    const futureDate = dateButtons.find((button) => button.getAttribute('aria-pressed') === 'false');
    expect(futureDate).toBeTruthy();
    fireEvent.click(futureDate!);
    await waitFor(() => expect(futureDate?.getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByRole('button', { name: 'Xác nhận đặt số' }).hasAttribute('disabled')).toBe(true);

    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    expect(screen.getByRole('button', { name: 'Xác nhận đặt số' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[1]!.locationName) }));
    expect(await screen.findByRole('button', { name: 'Xác nhận đặt số' })).toHaveProperty('disabled', true);
    expect(api.getServices).toHaveBeenCalledTimes(1);
  });

  it('prevents duplicate booking submission and supports confirmed cancellation', async () => {
    let resolveBooking: ((ticket: QmsTicketDto) => void) | undefined;
    const createBooking = vi.fn(
      () =>
        new Promise<QmsTicketDto>((resolve) => {
          resolveBooking = resolve;
        }),
    );
    const api = createApi({ createBooking });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp(api);
    await openBookingForm();
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    const submit = screen.getByRole('button', { name: 'Xác nhận đặt số' });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(createBooking).toHaveBeenCalledTimes(1);
    resolveBooking?.(createTicket());
    expect(await screen.findByRole('button', { name: 'Hủy lượt' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy lượt' }));
    await waitFor(() => expect(api.cancelTicket).toHaveBeenCalledWith('ticket-demo-001', expect.any(AbortSignal)));
  });

  it('handles browser back and aborts active API signals on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    const api = createApi({
      getLocations: vi.fn(async (signal?: AbortSignal) => {
        capturedSignal = signal;
        return LOCATIONS;
      }),
    });
    const rendered = renderApp(api);
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    window.dispatchEvent(new PopStateEvent('popstate', { state: { qmsScreen: 'home' } }));
    expect(await screen.findByRole('heading', { name: APP_NAME })).toBeTruthy();
    rendered.unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('uses a full-width location layout without break-all and removes step labels', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    const locationCard = await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) });

    expect(locationCard.classList.contains('location-card')).toBe(true);
    expect(locationCard.className).not.toMatch(/break-all/i);
    expect(locationCard.getAttribute('style')).toBeNull();
    expect(document.body.textContent?.toUpperCase()).not.toContain('BƯỚC');
  });

  it('renders area options as full-card buttons and applies selected state', async () => {
    const api = createApi();
    renderApp(api);
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));
    const areaButton = await screen.findByRole('button', { name: new RegExp(AREAS[0]!.areaName) });
    const areaName = areaButton.querySelector('.area-name');

    expect(areaButton.classList.contains('area-card')).toBe(true);
    expect(areaButton.classList.contains('service-card')).toBe(false);
    expect(areaButton.className).not.toMatch(/grid|break-all/i);
    expect(areaName?.textContent).toBe(AREAS[0]!.areaName);
    fireEvent.click(areaButton);
    await waitFor(() => expect(areaButton.classList.contains('selected')).toBe(true));
    expect(areaButton.getAttribute('aria-pressed')).toBe('true');
    expect(api.getServices).toHaveBeenCalledWith('loc-001', 'area-justice', expect.any(AbortSignal));
  });

  it('selects and clears a service from the whole card', async () => {
    renderApp();
    await openBookingForm();
    const service = screen.getByRole('button', { name: new RegExp(SERVICES[0]!.serviceName) });
    expect(service.getAttribute('aria-pressed')).toBe('true');
    expect(service.textContent).toContain('Bỏ chọn');
    fireEvent.click(service);
    expect(service.getAttribute('aria-pressed')).toBe('false');
    expect(service.textContent).toContain('Chọn');
    expect(screen.getByRole('button', { name: 'Xác nhận đặt số' }).hasAttribute('disabled')).toBe(true);
  });

  it('hides non-blocking runtime banners in a valid Zalo runtime', async () => {
    render(
      <StrictMode>
        <App
          apiClient={createApi()}
          initializeRuntime={async () => ({ phase: 'ready', runtime: 'zalo-mini-app' })}
        />
      </StrictMode>,
    );

    expect(await screen.findByRole('heading', { name: APP_NAME })).toBeTruthy();
    expect(screen.queryByLabelText('Trạng thái runtime')).toBeNull();
    expect(document.body.textContent).not.toContain('Không hỗ trợ runtime hiện tại');
  });

  it('keeps the browser development runtime indicator', async () => {
    renderApp();
    expect(await screen.findByText('Chế độ phát triển trình duyệt')).toBeTruthy();
  });

  it('shows service schema errors in the service section', async () => {
    const api = createApi({
      getServices: vi.fn(async () => {
        throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu dịch vụ không hợp lệ.');
      }),
    });
    renderApp(api);
    fireEvent.click(await screen.findByRole('button', { name: /Đặt số trực tuyến/ }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(LOCATIONS[0]!.locationName) }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(AREAS[0]!.areaName) }));

    const alert = await screen.findByRole('alert');
    expect(alert.closest('.section-block')?.textContent).toContain('Dịch vụ');
    expect(alert.textContent).toContain('Dữ liệu từ máy chủ thử nghiệm không đúng định dạng');
  });

  it('unlocks submit after a server rejection and shows the server error', async () => {
    const api = createApi({
      createBooking: vi.fn(async () => {
        throw new QmsApiError('HTTP_ERROR', 'Dịch vụ không còn nhận đặt số.', 409, 'BOOKING_CLOSED');
      }),
    });
    renderApp(api);
    await openBookingForm();
    fireEvent.change(screen.getByLabelText('Họ và tên'), { target: { value: 'Nguyễn Văn A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt số' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Dịch vụ không còn nhận đặt số.');
    expect(screen.getByRole('button', { name: 'Xác nhận đặt số' }).hasAttribute('disabled')).toBe(false);
  });
});
