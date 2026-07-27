// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const zaloUserMock = vi.hoisted(() => ({
  getZaloUserPrefill: vi.fn(
    async () => ({
      userId: 'zalo-user-123',
      displayName: '',
    }),
  ),
}));

vi.mock('./zalo-user', () => ({
  getZaloUserPrefill:
    zaloUserMock.getZaloUserPrefill,
}));

import { APP_NAME, App } from './App';
import { createAppDataSources } from './data-sources';
import type {
  QmsApiClient,
  QmsAreaDto,
  QmsLocationDocumentDto,
  QmsLocationDto,
  QmsProcedureDto,
  QmsServiceDto,
  QmsServiceCounterDto,
  QmsTicketDto,
  QmsWorkingTimeDto,
} from './qms-api';
import { QmsApiError } from './qms-api';
import * as runtimeModule from './runtime';

const LOCATIONS: readonly QmsLocationDto[] = [
  { locationId: 'AIoT000', locationName: 'AIoT Root Organization Demo', address: '' },
];

const AREAS: readonly QmsAreaDto[] = [];

const SERVICES: readonly QmsServiceDto[] = [
  {
    serviceId: 'Demo_002',
    serviceCode: 'Demo_002',
    serviceName: '2. Xây Dựng - Đất đai',
    areaId: '',
    locationId: 'AIoT000',
    description: null,
    bookingEnabled: true,
  },
];

const MANY_SERVICES: readonly QmsServiceDto[] = Array.from({ length: 9 }, (_, index) => ({
  serviceId: `SVC_${String(index + 1).padStart(3, '0')}`,
  serviceCode: `SVC_${String(index + 1).padStart(3, '0')}`,
  serviceName: `Dịch vụ ${String(index + 1)}`,
  areaId: '',
  locationId: '',
  description: index % 2 === 0 ? `Mô tả dịch vụ ${String(index + 1)}` : null,
  bookingEnabled: true,
}));

const DOCUMENTS: readonly QmsLocationDocumentDto[] = [
  {
    documentId: 'CONTENT_001',
    title: 'Intro Video',
    description: 'Welcome media asset',
    documentType: 'TEXT',
    url: null,
    content: null,
    updatedAt: '',
  },
];

const PROCEDURES: readonly QmsProcedureDto[] = [
  {
    procedureId: 'PROC_001',
    procedureName: 'Thủ tục đăng ký hồ sơ',
    description: 'Chuẩn bị giấy tờ trước khi đến đơn vị.',
    locationId: 'AIoT000',
    status: 'ACTIVE',
    qrContent: 'https://example.test/procedures/PROC_001',
    updatedAt: '',
  },
];

const WORKING_TIMES: readonly QmsWorkingTimeDto[] = [
  {
    workingTimeId: 'wt-1',
    locationId: 'AIoT000',
    locationName: '',
    dayOfWeek: '',
    openTime: '07:30',
    closeTime: '17:30',
    isClosed: false,
  },
];

const SERVICE_COUNTERS: readonly QmsServiceCounterDto[] = [
  {
    serviceCounterId: 'COUNTER_003',
    counterObjectId: 'mongo-counter-003',
    counterId: 'COUNTER_003',
    counterName: 'Quầy 3',
    locationId: 'AIoT000',
    locationName: '',
    serviceId: null,
    serviceName: null,
    startNumber: 0,
    status: 'OPEN',
  },
];

function unsupported(): Promise<never> {
  return Promise.reject(new QmsApiError('CONFIGURATION_ERROR', 'Chức năng đang được cập nhật.', 501, 'BACKEND_NOT_SUPPORTED'));
}

function createTicket(
  overrides: Partial<QmsTicketDto> = {},
): QmsTicketDto {
  return {
    ticketId: 'TICKET_001',
    ticketNumber: 'A001',
    locationId: 'AIoT000',
    locationName: 'AIoT Root Organization Demo',
    areaId: '',
    areaName: '',
    serviceId: SERVICES[0]!.serviceId,
    serviceName: SERVICES[0]!.serviceName,
    fullName: 'Nguyen Van A',
    bookingDate: '',
    bookingTime: '',
    status: 'WAITING',
    createdAt: '2026-07-21T01:00:00.000Z',
    updatedAt: '',
    checkInExpiresAt: '',
    qrPayload: '',
    canCancel: false,

    // Field bắt buộc mới của QmsTicketDto.
    previousWaitingTickets: [],

    ...overrides,
  };
}

function createApi(overrides: Partial<QmsApiClient> = {}): QmsApiClient {
  return {
    getLocations: vi.fn(async () => LOCATIONS),
    getLocation: vi.fn(async (locationId: string) => LOCATIONS.find((location) => location.locationId === locationId) ?? LOCATIONS[0]!),
    getAreas: vi.fn(async () => AREAS),
    getServices: vi.fn(async () => SERVICES),
    getService: vi.fn(async () => SERVICES[0]!),
    getContents: vi.fn(async () => DOCUMENTS),
    getContent: vi.fn(async () => DOCUMENTS[0]!),
    getProcedures: vi.fn(async () => PROCEDURES),
    getWorkingTimes: vi.fn(async () => WORKING_TIMES),
    getServiceCounters: vi.fn(async () => SERVICE_COUNTERS),
    getDevices: vi.fn(async () => []),
    createBooking: vi.fn(async () => createTicket()),
    getBookingStatus: vi.fn(async () => createTicket({ status: 'CALLED', updatedAt: '2026-07-21T01:05:00.000Z' })),
    getCurrentBooking: vi.fn(unsupported),
    listBookingHistory: vi.fn(unsupported),
    listTickets: vi.fn(unsupported),
    getTicket: vi.fn(unsupported),
    cancelTicket: vi.fn(unsupported),
    getQueueStatus: vi.fn(unsupported),
    getNotifications: vi.fn(async () => []),
    callNext: vi.fn(unsupported),
    resetDevelopmentData: vi.fn(async () => ({ reset: true as const })),
    ...overrides,
  };
}

function renderApp(api = createApi()) {
  return render(
    <StrictMode>
      <App
        dataSources={createAppDataSources({ apiClient: api })}
        initializeRuntime={async () => ({ phase: 'ready', runtime: 'browser-development' })}
      />
    </StrictMode>,
  );
}

function clickHomeMenu(index: number): void {
  const button = document.querySelectorAll<HTMLButtonElement>('.menu-card').item(index);
  if (button === null) {
    throw new Error(`Menu card ${String(index)} not found.`);
  }
  fireEvent.click(button);
}

function expectImageSource(selector: string, expectedPath: string): void {
  const image = document.querySelector<HTMLImageElement>(selector);
  expect(image).toBeTruthy();
  expect(image?.getAttribute('src')).toBe(expectedPath);
}

async function openBookingMenu(): Promise<void> {
  await screen.findByRole('heading', { name: APP_NAME });
  clickHomeMenu(0);
}

describe('Zalo App BFF master-data integration', () => {
  beforeEach(() => {
    zaloUserMock.getZaloUserPrefill.mockResolvedValue({
    userId: 'zalo-user-123',
    displayName: 'Tên Zalo',
  });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    zaloUserMock.getZaloUserPrefill.mockReset();
    window.localStorage.clear();
  });

  it('renders the home screen and opens external links through the helper', async () => {
    const openExternalUrl = vi.spyOn(runtimeModule, 'openExternalUrl').mockResolvedValue(true);
    renderApp();

    expect(await screen.findByRole('heading', { name: APP_NAME })).toBeTruthy();
    expect(screen.getAllByText(APP_NAME).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Ứng dụng đặt số và tra cứu trực tuyến')).toBeTruthy();
    expect(screen.queryByText('Tuan QMS')).toBeNull();
    expect(screen.queryByText('Tuấn QMS')).toBeNull();
    expect(document.querySelector('.app-kicker')).toBeNull();
    expect(screen.getByText('Đặt số trực tuyến')).toBeTruthy();
    expect(screen.getByText('Chọn đơn vị và dịch vụ')).toBeTruthy();
    expect(screen.getByText('Số đã đặt')).toBeTruthy();
    expect(screen.getByText('Tình hình số thứ tự')).toBeTruthy();
    expect(screen.getByText('Xem tài liệu của đơn vị')).toBeTruthy();
    expect(screen.getByText('Cổng dịch vụ công quốc gia')).toBeTruthy();
    expectImageSource('.hero-logo', '/branding/aiot-logo.png');
    expectImageSource('.company-logo', '/branding/aiot-logo.png');
    expectImageSource('.menu-card:nth-child(1) .home-action-icon img', '/icons/booking.svg');
    expectImageSource('.menu-card:nth-child(2) .home-action-icon img', '/icons/booked-ticket.svg');
    expectImageSource('.menu-card:nth-child(3) .home-action-icon img', '/icons/queue-status.svg');
    expectImageSource('.menu-card:nth-child(4) .home-action-icon img', '/icons/documents.svg');
    expectImageSource('.menu-card:nth-child(5) .home-action-icon img', '/icons/public-service.svg');
    expect(screen.getByRole('button', { name: 'https://aiots.vn' })).toBeTruthy();
    expect(screen.queryByText('Debug Network')).toBeNull();
    expect(screen.queryByText('Copy log')).toBeNull();
    expect(screen.queryByText('API Base URL')).toBeNull();
    expect(screen.queryByText('Current URL')).toBeNull();
    expect(screen.queryByText('UserAgent')).toBeNull();
    expect(screen.queryByText('CORS blocked')).toBeNull();
    expect(screen.queryByText('Last Exception')).toBeNull();
    expect(screen.queryByText('Chế độ thử nghiệm')).toBeNull();
    expect(screen.queryByText('Xóa popup đã xem')).toBeNull();
    const imageSources = Array.from(document.querySelectorAll<HTMLImageElement>('img')).map((image) => image.getAttribute('src') ?? '');
    expect(imageSources.every((source) => source.length > 0)).toBe(true);
    expect(imageSources.some((source) => source.includes('src/assets'))).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'https://aiots.vn' }));
    clickHomeMenu(4);

    expect(openExternalUrl).toHaveBeenNthCalledWith(1, 'https://aiots.vn');
    expect(openExternalUrl).toHaveBeenNthCalledWith(2, 'https://dichvucong.gov.vn/');
  });

  it('loads 9 location services without rendering areas or schedule fields', async () => {
    const api = createApi({ getServices: vi.fn(async () => MANY_SERVICES) });
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));

    expect(await screen.findByRole('heading', { name: 'AIoT Root Organization Demo' })).toBeTruthy();
    expect(await screen.findByText('Dịch vụ 1')).toBeTruthy();
    expect(screen.getByText('Dịch vụ 9')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Lĩnh vực' })).toBeNull();
    expect(screen.queryByText('Chưa có lĩnh vực khả dụng.')).toBeNull();
    expect(screen.queryByText('Ngày đặt số')).toBeNull();
    expect(screen.queryByText('Giờ đặt số')).toBeNull();
    expect(screen.queryByText('Đổi kiểu chọn giờ')).toBeNull();
    expect(screen.getByLabelText('Số điện thoại')).toBeTruthy();
    expect(screen.queryByLabelText('Ngày sinh')).toBeNull();
    expect(screen.queryByText('Chưa có dịch vụ khả dụng.')).toBeNull();
    expect(screen.queryByText('Demo_002')).toBeNull();
    expectImageSource('.service-card .service-icon img', '/icons/service.svg');
    expect(document.querySelectorAll('.service-card')).toHaveLength(9);
    const serviceButton = screen.getByRole('button', { name: /Dịch vụ 1/ });
    fireEvent.click(serviceButton);
    expect(screen.getByText('Bỏ chọn')).toBeTruthy();
    fireEvent.click(serviceButton);
    expect(screen.getAllByText('Chọn')).toHaveLength(9);
    expect(api.getAreas).not.toHaveBeenCalled();
    expect(vi.mocked(api.getServices).mock.calls[0]?.[0]).toBe('AIoT000');
  });

  it('submits through BFF with the real ticket contract and does not send future fields', async () => {
    const api = createApi();
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2. Xây Dựng - Đất đai/ }));
    fireEvent.change(document.querySelector<HTMLInputElement>('#full-name')!, { target: { value: 'Người dùng thử' } });
    fireEvent.click(document.querySelector<HTMLButtonElement>('.primary-button')!);

    expect(await screen.findByText('Phiếu đăng ký')).toBeTruthy();
    expect(screen.getByText('A001')).toBeTruthy();
    expect(
      screen.getByText(
        '2. Xây Dựng - Đất đai',
      ),
    ).toBeTruthy();
    expect(
      api.createBooking,
    ).toHaveBeenCalledWith(
      {
        locationId: 'AIoT000',
        serviceId: 'Demo_002',
        customerName: 'Người dùng thử',
        userId: 'zalo-user-123',
      },
      expect.any(AbortSignal),
    );
    expect(JSON.stringify(vi.mocked(api.createBooking).mock.calls[0]?.[0])).not.toContain('phone');
    expect(JSON.stringify(vi.mocked(api.createBooking).mock.calls[0]?.[0])).not.toContain('dateOfBirth');
    expect(JSON.stringify(vi.mocked(api.createBooking).mock.calls[0]?.[0])).not.toContain('bookingDate');
    expect(JSON.stringify(vi.mocked(api.createBooking).mock.calls[0]?.[0])).not.toContain('bookingTime');
  });

  it('keeps the booking form after create error and allows retry', async () => {
    const api = createApi({
      createBooking: vi.fn(async () => {
        throw new QmsApiError('HTTP_ERROR', 'Không tạo được phiếu.', 502, 'BACKEND_HTTP_ERROR');
      }),
    });
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2. Xây Dựng - Đất đai/ }));
    fireEvent.change(document.querySelector<HTMLInputElement>('#full-name')!, { target: { value: 'Người dùng thử' } });
    fireEvent.click(document.querySelector<HTMLButtonElement>('.primary-button')!);

    expect(await screen.findByText('Không tạo được phiếu.')).toBeTruthy();
    expect((screen.getByLabelText('Họ và tên') as HTMLInputElement).value).toBe('Người dùng thử');
    expect(screen.getByText('Bỏ chọn')).toBeTruthy();
    expect(api.createBooking).toHaveBeenCalledTimes(1);
  });

  it('does not render the manual status refresh button on the current ticket screen', async () => {
    const api = createApi({
      getBookingStatus: vi.fn(async () => createTicket({
        status: 'CALLED',
        serviceId: '',
        serviceName: '',
        fullName: '',
        currentNumber: 'A001',
        waitingCount: 0,
        counterName: 'Quầy 1',
        updatedAt: '2026-07-21T01:05:00.000Z',
      })),
    });
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2. Xây Dựng - Đất đai/ }));
    fireEvent.change(document.querySelector<HTMLInputElement>('#full-name')!, { target: { value: 'Nguyen Van A' } });
    fireEvent.click(document.querySelector<HTMLButtonElement>('.primary-button')!);

    expect(await screen.findByText('Phiếu đăng ký')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cập nhật trạng thái' })).toBeNull();
    expect(
      api.getBookingStatus,
    ).toHaveBeenCalledWith(
      {
        locationId: 'AIoT000',
        ticketId: 'TICKET_001',
      },
      undefined,
    );
    expect(screen.getByText('2. Xây Dựng - Đất đai')).toBeTruthy();
    expect(screen.getByText('Nguyen Van A')).toBeTruthy();
    expect(screen.queryByText('Số đang phục vụ')).toBeNull();
    expect(screen.queryByText('Số đang chờ')).toBeNull();
  });

  it('shows the session ticket from Số đã đặt after returning home', async () => {
    const api = createApi();
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2. Xây Dựng - Đất đai/ }));
    fireEvent.change(document.querySelector<HTMLInputElement>('#full-name')!, { target: { value: 'Nguyen Van A' } });
    fireEvent.click(document.querySelector<HTMLButtonElement>('.primary-button')!);

    expect(await screen.findByText('Phiếu đăng ký')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Về trang chủ' }));
    vi.mocked(api.getCurrentBooking).mockClear();
    vi.mocked(api.listBookingHistory).mockClear();
    clickHomeMenu(1);

    expect(await screen.findByText('Phiếu đăng ký')).toBeTruthy();
    expect(screen.getByText('TICKET_001')).toBeTruthy();
    expect(screen.getByText('Nguyen Van A')).toBeTruthy();
    expect(api.getCurrentBooking).not.toHaveBeenCalled();
    expect(api.listBookingHistory).not.toHaveBeenCalled();
  });

  it('shows an in-session empty state when no ticket was created yet', async () => {
    const api = createApi();
    renderApp(api);

    await screen.findByRole('heading', { name: APP_NAME });
    clickHomeMenu(1);

    expect(await screen.findByText('Chưa có số đã đặt trong phiên này.')).toBeTruthy();
    expect(screen.getAllByText('Sau khi đặt số thành công, phiếu sẽ xuất hiện tại đây.').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Chức năng đang được cập nhật.')).toBeNull();
    expect(api.getCurrentBooking).not.toHaveBeenCalled();
    expect(api.listBookingHistory).not.toHaveBeenCalled();
  });

  it('keeps the existing ticket without exposing a status refresh action', async () => {
    const api = createApi({
      getBookingStatus: vi.fn(async () => {
        throw new QmsApiError('HTTP_ERROR', 'Không cập nhật được trạng thái.', 502, 'BACKEND_HTTP_ERROR');
      }),
    });
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2. Xây Dựng - Đất đai/ }));
    fireEvent.change(document.querySelector<HTMLInputElement>('#full-name')!, { target: { value: 'Nguyen Van A' } });
    fireEvent.click(document.querySelector<HTMLButtonElement>('.primary-button')!);
    expect(await screen.findByText('Phiếu đăng ký')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cập nhật trạng thái' })).toBeNull();
    expect(screen.getByText('TICKET_001')).toBeTruthy();
    expect(screen.getByText('Nguyen Van A')).toBeTruthy();
    await waitFor(() => {
    expect(
      api.getBookingStatus,
    ).toHaveBeenCalledWith(
      {
        locationId: 'AIoT000',
        ticketId: 'TICKET_001',
      },
      undefined,
      );
    });
  });

  it('prefills the Zalo user identity without overwriting manual input', async () => {
    let resolvePrefill!: (
      value: {
        userId: string;
        displayName: string;
      },
    ) => void;
    zaloUserMock.getZaloUserPrefill.mockReturnValue(new Promise((resolve) => {
      resolvePrefill = resolve;
    }));
    const api = createApi({ getServices: vi.fn(async () => MANY_SERVICES) });
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));
    const fullNameInput = await screen.findByLabelText('Họ và tên') as HTMLInputElement;
    fireEvent.change(fullNameInput, { target: { value: 'Tên nhập tay' } });

    resolvePrefill({
      userId: 'zalo-user-123',
      displayName: 'Tên Zalo thật',
    });
    await waitFor(() => expect(zaloUserMock.getZaloUserPrefill).toHaveBeenCalledTimes(1));

    expect(fullNameInput.value).toBe('Tên nhập tay');
    expect(screen.queryByLabelText('Ngày sinh')).toBeNull();
  });

  it('prefills the full Zalo name and can request permission from a user action', async () => {
    zaloUserMock.getZaloUserPrefill
      .mockResolvedValueOnce({
        userId: 'zalo-user-123',
        displayName: '',
      })
      .mockResolvedValueOnce({
        userId: 'zalo-user-123',
        displayName: 'Tuan Nguyen Dinh',
      });
    renderApp();

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));
    const fullNameInput = await screen.findByLabelText('Họ và tên') as HTMLInputElement;
    expect(fullNameInput.getAttribute('maxLength')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Lấy họ tên từ Zalo' }));

    await waitFor(() => expect(fullNameInput.value).toBe('Tuan Nguyen Dinh'));
    expect(fullNameInput.value).not.toBe('T');
    expect(zaloUserMock.getZaloUserPrefill).toHaveBeenLastCalledWith(true);
  });

  it('does not overwrite a manually typed full name after explicit Zalo permission succeeds', async () => {
    zaloUserMock.getZaloUserPrefill
      .mockResolvedValueOnce({
        userId: 'zalo-user-123',
        displayName: '',
      })
      .mockResolvedValueOnce({
        userId: 'zalo-user-123',
        displayName: 'Tuan Nguyen Dinh',
      });
    renderApp();

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));
    const fullNameInput = await screen.findByLabelText('Họ và tên') as HTMLInputElement;
    fireEvent.change(fullNameInput, { target: { value: 'Tên nhập tay' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lấy họ tên từ Zalo' }));

    await waitFor(() => expect(zaloUserMock.getZaloUserPrefill).toHaveBeenLastCalledWith(true));
    expect(fullNameInput.value).toBe('Tên nhập tay');
  });

  it('keeps manual full-name input available when explicit Zalo user permission is denied', async () => {
    zaloUserMock.getZaloUserPrefill
      .mockResolvedValueOnce({
        userId: 'zalo-user-123',
        displayName: '',
      })
      .mockRejectedValueOnce(new Error('permission denied'));
    renderApp();

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));
    const fullNameInput = await screen.findByLabelText('Họ và tên') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Lấy họ tên từ Zalo' }));

    expect(await screen.findByText('Chưa thể lấy thông tin từ Zalo. Vui lòng nhập thủ công.')).toBeTruthy();
    fireEvent.change(fullNameInput, { target: { value: 'Người dùng nhập tay' } });
    expect(fullNameInput.value).toBe('Người dùng nhập tay');
  });

  it('keeps services usable when Zalo user info fails', async () => {
    zaloUserMock.getZaloUserPrefill.mockRejectedValue(new Error('permission denied'));
    const api = createApi({ getServices: vi.fn(async () => MANY_SERVICES) });
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));

    expect(await screen.findByText('Dịch vụ 9')).toBeTruthy();
    const fullNameInput = screen.getByLabelText('Họ và tên') as HTMLInputElement;
    fireEvent.change(fullNameInput, { target: { value: 'Nhập thủ công' } });
    expect(fullNameInput.value).toBe('Nhập thủ công');
  });

  it('renders manual phone input but keeps it session-only and out of the ticket request', async () => {
    // zaloUserMock.requestZaloPhoneNumber.mockResolvedValue({ phoneNumber: '', requiresServerExchange: true });
    const api = createApi();
    renderApp(api);

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2. Xây Dựng - Đất đai/ }));
    fireEvent.change(await screen.findByLabelText('Họ và tên'), { target: { value: 'Nguyen Van A' } });
    const phoneInput = await screen.findByLabelText('Số điện thoại') as HTMLInputElement;
    fireEvent.change(phoneInput, { target: { value: '+84 971 868 316 ext' } });
    expect(phoneInput.value).toBe('+84 971 868 316 ');
    fireEvent.click(document.querySelector<HTMLButtonElement>('.primary-button')!);

    expect(await screen.findByText('Số điện thoại')).toBeTruthy();
    expect(screen.getByText('+84 971 868 316')).toBeTruthy();
    expect(screen.getByText('Thông tin số điện thoại chỉ được lưu trong phiên hiện tại.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lấy từ Zalo' })).toBeNull();
    // expect(zaloUserMock.requestZaloPhoneNumber).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(api.createBooking).mock.calls[0]?.[0])).not.toContain('phone');
    const storageDump = Array.from({ length: window.localStorage.length }, (_, index) => {
      const key = window.localStorage.key(index) ?? '';
      return `${key}:${window.localStorage.getItem(key) ?? ''}`;
    }).join('\n');
    expect(storageDump).not.toContain('+84 971 868 316');
  });

  it('keeps date of birth hidden because the official ticket API does not accept it', async () => {
    renderApp();

    await openBookingMenu();
    fireEvent.click(screen.getByRole('button', { name: /AIoT Root Organization Demo/ }));
    await screen.findByLabelText('Họ và tên');

    expect(screen.queryByLabelText('Ngày sinh')).toBeNull();
  });

  it('loads contents and procedures from the real read-only APIs', async () => {
    const openExternalUrl = vi.spyOn(runtimeModule, 'openExternalUrl').mockResolvedValue(true);
    const api = createApi();
    renderApp(api);

    await screen.findByRole('heading', { name: APP_NAME });
    clickHomeMenu(3);
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));

    await waitFor(() => expect(api.getContents).toHaveBeenCalledWith('AIoT000', expect.any(AbortSignal)));
    expect(api.getProcedures).toHaveBeenCalledWith('AIoT000', expect.any(AbortSignal));
    expect(await screen.findByRole('tab', { name: 'Tài liệu' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Thủ tục' })).toBeTruthy();
    expect(await screen.findByText('Intro Video')).toBeTruthy();
    expect(document.querySelector('.document-open-button')).toBeNull();
    expect(openExternalUrl).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Thủ tục' }));

    expect(await screen.findByText('Thủ tục đăng ký hồ sơ')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mở liên kết thủ tục' })).toBeTruthy();
    expect(screen.queryByText('Mock QR')).toBeNull();
  });

  it('renders a QR for non-url procedure content without an invalid open-link button', async () => {
    const api = createApi({
      getProcedures: vi.fn(async () => [{
        ...PROCEDURES[0]!,
        qrContent: 'Mã hồ sơ nội bộ',
      }]),
    });
    renderApp(api);

    await screen.findByRole('heading', { name: APP_NAME });
    clickHomeMenu(3);
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Thủ tục' }));

    expect(await screen.findByText('Mã hồ sơ nội bộ')).toBeTruthy();
    expect(api.getProcedures).toHaveBeenCalled();
    expect(await screen.findByAltText(/Mã QR thủ tục/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mở liên kết thủ tục' })).toBeNull();
    expect(screen.queryByText('Mock QR')).toBeNull();
  });

  it('shows an empty procedure state without rendering an empty QR frame', async () => {
    const api = createApi({ getProcedures: vi.fn(async () => []) });
    renderApp(api);

    await screen.findByRole('heading', { name: APP_NAME });
    clickHomeMenu(3);
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Thủ tục' }));

    expect(await screen.findByText('Chưa có thủ tục')).toBeTruthy();
    expect(api.getProcedures).toHaveBeenCalled();
    expect(screen.queryByAltText(/Mã QR thủ tục/)).toBeNull();
  });

  it('does not render an empty QR frame when qrContent is empty', async () => {
    const api = createApi({
      getProcedures: vi.fn(async () => [{
        ...PROCEDURES[0]!,
        qrContent: null,
      }]),
    });
    renderApp(api);

    await screen.findByRole('heading', { name: APP_NAME });
    clickHomeMenu(3);
    fireEvent.click(await screen.findByRole('button', { name: /AIoT Root Organization Demo/ }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Thủ tục' }));

    expect(await screen.findByText('Chưa có mã QR.')).toBeTruthy();
    expect(api.getProcedures).toHaveBeenCalled();
    expect(screen.queryByAltText(/Mã QR thủ tục/)).toBeNull();
  });

  it('loads service counters but shows a ticket-required queue state', async () => {
  const api = createApi();

  renderApp(api);

  await screen.findByRole('heading', {
    name: APP_NAME,
  });

  clickHomeMenu(2);

  fireEvent.click(
    await screen.findByRole('button', {
      name: /AIoT Root Organization Demo/,
    }),
  );

  expect(
    await screen.findByRole('heading', {
      name: 'Danh sách số thứ tự',
    }),
  ).toBeTruthy();

  expect(
    screen.getByText(
      'Hãy đặt số để xem tình hình tại quầy của bạn.',
    ),
  ).toBeTruthy();

  expect(api.getServiceCounters).toHaveBeenCalledWith(
    'AIoT000',
    expect.any(AbortSignal),
  );

  expect(api.getQueueStatus).not.toHaveBeenCalled();

  expect(
    screen.queryByText('Dữ liệu từ /service-counters'),
  ).toBeNull();

  expect(screen.queryByText('Mã quầy')).toBeNull();
  expect(screen.queryByText('Số bắt đầu')).toBeNull();
  expect(screen.queryByText('COUNTER_003')).toBeNull();
  expect(screen.queryByText('Nguyen Van A')).toBeNull();
});

  it('shows only the service counter assigned to the current ticket', async () => {
  const queueTicket = createTicket({
    status: 'WAITING',
    counterId: 'COUNTER_001',
    counterObjectId: 'mongo-counter-a',
    counterName: 'Quầy 1',
    previousWaitingTickets: [
      {
        ticketId: 'ticket-29',
        ticketNumber: '29',
        status: 'WAITING',
        counterId: 'COUNTER_001',
        counterObjectId: 'mongo-counter-a',
        counterName: 'Quầy 1',
      },
      {
        ticketId: 'ticket-30',
        ticketNumber: '30',
        status: 'WAITING',
        counterId: 'COUNTER_001',
        counterObjectId: 'mongo-counter-a',
        counterName: 'Quầy 1',
      },
    ],
  });

  const api = createApi({
    getServiceCounters: vi.fn(async () => [
      {
        ...SERVICE_COUNTERS[0]!,
        serviceCounterId: 'COUNTER_001',
        counterObjectId: 'mongo-counter-a',
        counterId: 'COUNTER_001',
        counterName: 'Quầy 1',
        serviceId: 'Demo_001',
        serviceName: 'Tư Pháp - Hộ Tịch',
      },
      {
        ...SERVICE_COUNTERS[0]!,
        serviceCounterId: 'COUNTER_002',
        counterObjectId: 'mongo-counter-b',
        counterId: 'COUNTER_002',
        counterName: 'Quầy 2',
        serviceId: 'Demo_002',
        serviceName: 'Thông Tin',
      },
    ]),
    createBooking: vi.fn(async () => queueTicket),
    getBookingStatus: vi.fn(async () => queueTicket),
  });



  renderApp(api);

  await openBookingMenu();

  fireEvent.click(
    await screen.findByRole('button', {
      name: /AIoT Root Organization Demo/,
    }),
  );

  fireEvent.click(
    await screen.findByRole('button', {
      name: /2. Xây Dựng - Đất đai/,
    }),
  );

  fireEvent.change(
    document.querySelector<HTMLInputElement>(
      '#full-name',
    )!,
    {
      target: {
        value: 'Nguyen Van A',
      },
    },
  );

  fireEvent.click(
    document.querySelector<HTMLButtonElement>(
      '.primary-button',
    )!,
  );

  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Về trang chủ',
    }),
  );

  clickHomeMenu(2);

  expect(
    await screen.findByRole('heading', {
      name: 'Danh sách số thứ tự',
    }),
  ).toBeTruthy();
  const userTicketPanel =
    document.querySelector<HTMLElement>(
      '.queue-user-ticket-panel',
    );

  expect(userTicketPanel).not.toBeNull();

  expect(
    userTicketPanel?.textContent,
  ).toContain('Quầy 1');

  expect(
    userTicketPanel?.textContent,
  ).toContain(
    '2. Xây Dựng - Đất đai',
  );
  expect(
  screen.getAllByText('Quầy 1').length,
).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('Tư Pháp - Hộ Tịch')).toBeTruthy();

  expect(screen.queryByText('Quầy 2')).toBeNull();
  expect(screen.queryByText('Thông Tin')).toBeNull();

  expect(screen.getByText('029')).toBeTruthy();
  expect(screen.getByText('030')).toBeTruthy();
  expect(screen.getByText('A001')).toBeTruthy();

  expect(api.getServiceCounters).toHaveBeenCalled();
  expect(
  await screen.findByRole('heading', {
    name: 'Danh sách số thứ tự',
  }),
).toBeTruthy();

expect(userTicketPanel).not.toBeNull();

expect(
  userTicketPanel?.textContent,
).toContain('Quầy 1');

expect(
  userTicketPanel?.textContent,
).toContain(
  '2. Xây Dựng - Đất đai',
);

expect(
  screen.getAllByText('Quầy 1').length,
).toBeGreaterThanOrEqual(1);

expect(
  screen.getByText(
    'Tư Pháp - Hộ Tịch',
  ),
).toBeTruthy();

expect(
  screen.queryByText('Quầy 2'),
).toBeNull();

expect(
  screen.queryByText('Thông Tin'),
).toBeNull();

expect(screen.getByText('029')).toBeTruthy();
expect(screen.getByText('030')).toBeTruthy();
expect(screen.getByText('A001')).toBeTruthy();

expect(
  api.getServiceCounters,
).toHaveBeenCalled();
});

  it('shows the current ticket and its status above the queue numbers', async () => {
  const api = createApi({
    createBooking: vi.fn(async () =>
      createTicket({
        ticketNumber: '31',
        status: 'CALLING',
        counterId: 'COUNTER_003',
        counterObjectId: 'mongo-counter-3',
        counterName: 'Quầy 3',
        previousWaitingTickets: [
          {
            ticketId: 'ticket-29',
            ticketNumber: '29',
            status: 'WAITING',
            counterId: 'COUNTER_003',
            counterObjectId: 'mongo-counter-3',
            counterName: 'Quầy 3',
          },
          {
            ticketId: 'ticket-30',
            ticketNumber: '30',
            status: 'WAITING',
            counterId: 'COUNTER_003',
            counterObjectId: 'mongo-counter-3',
            counterName: 'Quầy 3',
          },
        ],
      }),
    ),

    getBookingStatus: vi.fn(async () =>
      createTicket({
        ticketNumber: '31',
        status: 'CALLING',
        counterId: 'COUNTER_003',
        counterObjectId: 'mongo-counter-3',
        counterName: 'Quầy 3',
        previousWaitingTickets: [
          {
            ticketId: 'ticket-29',
            ticketNumber: '29',
            status: 'WAITING',
            counterId: 'COUNTER_003',
            counterObjectId: 'mongo-counter-3',
            counterName: 'Quầy 3',
          },
          {
            ticketId: 'ticket-30',
            ticketNumber: '30',
            status: 'WAITING',
            counterId: 'COUNTER_003',
            counterObjectId: 'mongo-counter-3',
            counterName: 'Quầy 3',
          },
        ],
      }),
    ),
  });

  renderApp(api);

  await openBookingMenu();

  fireEvent.click(
    await screen.findByRole('button', {
      name: /AIoT Root Organization Demo/,
    }),
  );

  fireEvent.click(
    await screen.findByRole('button', {
      name: /2. Xây Dựng - Đất đai/,
    }),
  );

  fireEvent.change(
    document.querySelector<HTMLInputElement>(
      '#full-name',
    )!,
    {
      target: {
        value: 'Nguyen Van A',
      },
    },
  );

  fireEvent.click(
    document.querySelector<HTMLButtonElement>(
      '.primary-button',
    )!,
  );

  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Về trang chủ',
    }),
  );

  clickHomeMenu(2);

  expect(
    (
      await screen.findAllByText('Phiếu của bạn')
    ).length,
  ).toBeGreaterThanOrEqual(1);

  expect(
    screen.getByRole('heading', {
      name: 'Danh sách số thứ tự',
    }),
  ).toBeTruthy();

    expect(
      screen.getByText('Số 031'),
    ).toBeTruthy();
  expect(screen.getByText('Đang gọi')).toBeTruthy();
  expect(screen.getAllByText('Quầy 3').length).toBeGreaterThan(0);



  expect(
    screen.getByText('029'),
  ).toBeTruthy();

  expect(
    screen.getByText('030'),
  ).toBeTruthy();

  expect(
    screen.getByText('031'),
  ).toBeTruthy();

  expect(
    screen.queryByText('Dữ liệu từ /service-counters'),
  ).toBeNull();

  expect(screen.queryByText('Mã quầy')).toBeNull();
  expect(screen.queryByText('Số bắt đầu')).toBeNull();
  
});
});
