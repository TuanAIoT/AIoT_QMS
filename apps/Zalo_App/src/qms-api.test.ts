import { afterEach, describe, expect, it, vi } from 'vitest';

import { createQmsApiClient, getQmsApiBaseUrl, QmsApiError } from './qms-api';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getHeaderValue(headers: HeadersInit | undefined, name: string): string | null {
  if (headers === undefined) {
    return null;
  }
  return new Headers(headers).get(name);
}

describe('qms-api BFF client', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('defaults the API base URL to the local Zalo BFF', () => {
    expect(getQmsApiBaseUrl()).toBe('http://127.0.0.1:3003');
  });

  it('uses VITE_QMS_API_BASE_URL for production builds', () => {
    vi.stubEnv('VITE_QMS_API_BASE_URL', 'https://sponsorship-niagara-align-desktop.trycloudflare.com');

    expect(getQmsApiBaseUrl()).toBe('https://sponsorship-niagara-align-desktop.trycloudflare.com');
  });

  it('calls canonical Zalo/BFF production endpoints without backend auth or /sync paths', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ _id: 'mongo-org-1', idOrg: 'loc-1', name: 'Đơn vị 1', address: '' }] }))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ _id: 'svc-1', idService: 'SVC_1', name: 'Dịch vụ 1', organization: 'mongo-org-1', description: null }] }))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: { items: [{ _id: 'content-1', name: 'Nội dung 1', organization: { _id: 'mongo-org-1' } }] } }))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: { items: [{ _id: 'procedure-1', name: 'Thủ tục 1', organization: { _id: 'mongo-org-1' }, status: 1, qrContent: 'https://example.test/qr' }] } }))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: { items: [{ _id: 'counter-1', idCounter: 'COUNTER_001', name: 'Quầy 1', organization: { _id: 'mongo-org-1' }, service: { _id: 'svc-1', idService: 'SVC_1', name: 'Dịch vụ 1', status: 1 }, startNumber: 0 }] } }));

    const api = createQmsApiClient('http://bff.test', fetchMock);

    await expect(api.getLocations()).resolves.toHaveLength(1);
    await expect(api.getAreas('loc-1')).resolves.toEqual([]);
    await expect(api.getServices('mongo-org-1', 'area-1')).resolves.toHaveLength(1);
    await expect(api.getContents('mongo-org-1')).resolves.toHaveLength(1);
    await expect(api.getProcedures('mongo-org-1')).resolves.toHaveLength(1);
    await expect(api.getWorkingTimes('loc-1')).rejects.toMatchObject({ serverCode: 'BACKEND_NOT_SUPPORTED' });
    await expect(api.getServiceCounters('mongo-org-1')).resolves.toEqual([
      expect.objectContaining({ serviceCounterId: 'counter-1', counterId: 'COUNTER_001', counterName: 'Quầy 1', startNumber: 0, serviceName: 'Dịch vụ 1' }),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('http://bff.test/zaloapp/organizations');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/zaloapp/services?');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('organizationId=mongo-org-1');
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://bff.test/contents');
    expect(String(fetchMock.mock.calls[3]?.[0])).toBe('http://bff.test/procedures');
    expect(String(fetchMock.mock.calls[4]?.[0])).toBe('http://bff.test/service-counters');
    for (const call of fetchMock.mock.calls) {
      const headers = call[1]?.headers as HeadersInit | undefined;
      expect(getHeaderValue(headers, 'authorization')).toBeNull();
      expect(String(call[0])).not.toContain('/sync/');
      expect(String(call[0])).not.toContain('/api/zalo/');
      expect(String(call[0])).not.toContain('/auth/');
    }
  });

  it('maps BACKEND_NOT_SUPPORTED and BACKEND_FORBIDDEN from the BFF envelope', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ ok: false, error: { code: 'BACKEND_FORBIDDEN', message: 'Backend từ chối quyền truy cập dữ liệu.' } }, 502));

    const api = createQmsApiClient('http://bff.test', fetchMock);

    await expect(api.getQueueStatus('loc-1')).rejects.toMatchObject({
      kind: 'CONFIGURATION_ERROR',
      serverCode: 'BACKEND_NOT_SUPPORTED',
    } satisfies Partial<QmsApiError>);
    await expect(api.getLocations()).rejects.toMatchObject({
      kind: 'CONFIGURATION_ERROR',
      serverCode: 'BACKEND_FORBIDDEN',
    } satisfies Partial<QmsApiError>);
  });

  it('maps real organization/service identifiers and trims display fields safely', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, data: [{ _id: 'mongo-org-000 ', idOrg: ' AIoT000 ', name: ' Đơn vị AIoT ', deleted: false }] }))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, data: [
        { _id: 'svc-mongo-1 ', idService: ' Demo_002 ', name: ' 2. Xây Dựng - Đất đai ', organization: { _id: 'mongo-org-000', idOrg: 'AIoT000' }, description: '', bookingEnabled: true, status: 1 },
        { _id: 'svc-deleted', idService: 'DELETED', name: 'Đã xóa', deleted: true },
      ] }));
    const api = createQmsApiClient('https://bff.test', fetchMock);

    await expect(api.getLocations()).resolves.toEqual([
      expect.objectContaining({ locationId: 'AIoT000', organizationId: 'mongo-org-000', organizationCode: 'AIoT000', locationName: 'Đơn vị AIoT' }),
    ]);
    await expect(api.getServices('AIoT000')).resolves.toEqual([
      expect.objectContaining({ serviceId: 'svc-mongo-1', backendServiceId: 'svc-mongo-1', serviceCode: 'Demo_002', serviceName: '2. Xây Dựng - Đất đai', areaId: '' }),
    ]);
  });

  it('parses read-only paginated data.items without falling back to arrays or inactive rows', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, data: { items: [
        { _id: 'counter-10', idCounter: ' q10 ', name: ' Quầy 10 ', organization: { _id: 'org-1', idOrg: 'AIoT000' }, service: { _id: 'svc-1', idService: ' SVC_1 ', name: ' Dịch vụ 1 ', status: 1 }, startNumber: 0, deleted: false },
        { _id: 'counter-2', idCounter: ' q2 ', name: ' Quầy 2 ', organization: { _id: 'org-1', idOrg: 'AIoT000' }, service: { _id: 'svc-2', idService: 'SVC_2', name: 'Dịch vụ 2', status: 1 }, startNumber: 5, deleted: false },
        { _id: 'counter-inactive', idCounter: 'q3', name: 'Quầy 3', organization: { _id: 'org-1' }, service: { _id: 'svc-3', name: 'Ẩn', status: 0 }, startNumber: 1 },
        { _id: 'counter-deleted', idCounter: 'q4', name: 'Quầy 4', organization: { _id: 'org-1' }, service: { _id: 'svc-4', name: 'Xóa', status: 1 }, startNumber: 1, deleted: true },
      ] } }))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, data: [] }));
    const api = createQmsApiClient('https://bff.test', fetchMock);

    await expect(api.getServiceCounters('org-1')).resolves.toEqual([
      expect.objectContaining({ serviceCounterId: 'counter-2', counterId: 'q2', counterName: 'Quầy 2', serviceCode: 'SVC_2', serviceName: 'Dịch vụ 2', startNumber: 5 }),
      expect.objectContaining({ serviceCounterId: 'counter-10', counterId: 'q10', counterName: 'Quầy 10', serviceCode: 'SVC_1', serviceName: 'Dịch vụ 1', startNumber: 0 }),
    ]);
    await expect(api.getProcedures('org-1')).rejects.toMatchObject({ kind: 'INVALID_RESPONSE' } satisfies Partial<QmsApiError>);
  });

  it('creates real tickets and maps previous waiting tickets from ticket status', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      mockJsonResponse(
        {
          ok: true,
          data: {
            _id: ' ticket-mongo-1 ',
            ticketNumber: 31,
            customerName: '',
            serviceCounter: {
              _id: 'counter-mongo-1',
              idCounter: ' COUNTER_001 ',
              name: ' Quầy 1 ',
            },
            organization: {
              _id: 'org-mongo-1',
              idOrg: 'AIoT000',
              name: 'Đơn vị 1',
            },
            status: 0,
            createdAt: '2026-07-22T08:46:05.314Z',
          },
        },
        200,
      ),
    )
    .mockResolvedValueOnce(
      mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        requestId: 'request-test-1',
        data: {
          _id: 'ticket-mongo-1',
          ticketNumber: 31,
          organization: {
            _id: 'org-mongo-1',
            idOrg: 'AIoT000',
            name: 'Đơn vị 1',
          },
          serviceCounter: {
            _id: 'counter-mongo-1',
            idCounter: 'COUNTER_001',
            name: 'Quầy 1',
          },
          customerName: '',
          status: 0,
          updatedAt: '2026-07-22T08:46:10.314Z',

          // Cố ý để 30 trước 29 nhằm kiểm tra parser sort numeric.
          previousWaitingTickets: [
            {
              _id: 'ticket-mongo-30',
              ticketNumber: 30,
              serviceCounter: {
                _id: 'counter-mongo-1',
                idCounter: 'COUNTER_001',
                name: 'Quầy 1',
              },
              customerName: 'Không được đưa vào DTO',
              customerDob: '2003-07-07',
              description: 'Dữ liệu riêng tư',
              priorityLevel: 0,
              status: 0,
              createdAt: '2026-07-22T08:42:13.461Z',
            },
            {
              _id: 'ticket-mongo-29',
              ticketNumber: 29,
              serviceCounter: {
                _id: 'counter-mongo-1',
                idCounter: ' COUNTER_001 ',
                name: ' Quầy 1 ',
              },
              customerName: 'Không được public',
              customerDob: '2026-07-22T08:40:28.738Z',
              description: 'Không hiển thị',
              priorityLevel: 0,
              status: 0,
              createdAt: '2026-07-22T08:40:28.717Z',
            },
          ],
        },
      }),
    );

  const api = createQmsApiClient(
    'https://bff.test',
    fetchMock,
  );

  await expect(
    api.createBooking({
      locationId: 'org-mongo-1',
      serviceId: 'svc-mongo-1',
      customerName: 'Nguyen Van A',
      userId: 'zalo-user-123',
    }),
  ).resolves.toEqual(
    expect.objectContaining({
      ticketId: 'ticket-mongo-1',
      ticketNumber: '31',
      locationId: 'org-mongo-1',
      locationName: 'Đơn vị 1',
      fullName: 'Nguyen Van A',
      counterObjectId: 'counter-mongo-1',
      counterId: 'COUNTER_001',
      counterName: 'Quầy 1',
      status: 'WAITING',
      previousWaitingTickets: [],
    }),
  );

  const statusResult = await api.getBookingStatus({
    locationId: 'org-mongo-1',
    ticketId: 'ticket-mongo-1',
  });

  expect(statusResult).toEqual(
    expect.objectContaining({
      ticketId: 'ticket-mongo-1',
      ticketNumber: '31',
      locationId: 'org-mongo-1',
      status: 'WAITING',
      counterObjectId: 'counter-mongo-1',
      counterId: 'COUNTER_001',
      counterName: 'Quầy 1',
    }),
  );

  expect(statusResult.previousWaitingTickets).toEqual([
    {
      ticketId: 'ticket-mongo-29',
      ticketNumber: '29',
      status: 'WAITING',
      counterObjectId: 'counter-mongo-1',
      counterId: 'COUNTER_001',
      counterName: 'Quầy 1',
      priorityLevel: 0,
      createdAt: '2026-07-22T08:40:28.717Z',
    },
    {
      ticketId: 'ticket-mongo-30',
      ticketNumber: '30',
      status: 'WAITING',
      counterObjectId: 'counter-mongo-1',
      counterId: 'COUNTER_001',
      counterName: 'Quầy 1',
      priorityLevel: 0,
      createdAt: '2026-07-22T08:42:13.461Z',
    },
  ]);

  const serializedWaitingTickets = JSON.stringify(
    statusResult.previousWaitingTickets,
  );

  expect(serializedWaitingTickets).not.toContain(
    'customerName',
  );
  expect(serializedWaitingTickets).not.toContain(
    'customerDob',
  );
  expect(serializedWaitingTickets).not.toContain(
    'description',
  );
  expect(serializedWaitingTickets).not.toContain(
    'Không được đưa vào DTO',
  );

  expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
    'https://bff.test/zaloapp/ticket',
  );

  expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
    'https://bff.test/zaloapp/ticket-status',
  );

  expect(
    JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body),
    ),
  ).toEqual({
    organizationId: 'org-mongo-1',
    serviceId: 'svc-mongo-1',
    customerName: 'Nguyen Van A',
    userId: 'zalo-user-123',
  });

  expect(
    JSON.parse(
      String(fetchMock.mock.calls[1]?.[1]?.body),
    ),
  ).toEqual({
    organizationId: 'org-mongo-1',
    ticketId: 'ticket-mongo-1',
  });
});
it('uses an empty previous waiting list when ticket-status omits the field', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(
    mockJsonResponse({
      message: 'OK',
      error: '',
      statusCode: 200,
      data: {
        _id: 'ticket-1',
        ticketNumber: 1,
        status: 0,
        organization: {
          _id: 'org-1',
          idOrg: 'AIoT000',
          name: 'Đơn vị 1',
        },
        serviceCounter: {
          _id: 'counter-1',
          idCounter: 'COUNTER_001',
          name: 'Quầy 1',
        },
      },
    }),
  );

  const api = createQmsApiClient(
    'https://bff.test',
    fetchMock,
  );

  const result = await api.getBookingStatus({
    locationId: 'org-1',
    ticketId: 'ticket-1',
  });

  expect(result.previousWaitingTickets).toEqual([]);
  expect(result.status).toBe('WAITING');
  expect(result.counterObjectId).toBe('counter-1');
  expect(result.counterId).toBe('COUNTER_001');
  expect(result.counterName).toBe('Quầy 1');
});
it('normalizes statuses inside previous waiting tickets', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(
    mockJsonResponse({
      ok: true,
      data: {
        _id: 'ticket-current',
        ticketNumber: 10,
        status: 1,
        organization: {
          _id: 'org-1',
          name: 'Đơn vị 1',
        },
        serviceCounter: {
          _id: 'counter-1',
          idCounter: 'COUNTER_001',
          name: 'Quầy 1',
        },
        previousWaitingTickets: [
          {
            _id: 'ticket-7',
            ticketNumber: 7,
            status: 0,
          },
          {
            _id: 'ticket-8',
            ticketNumber: 8,
            status: 1,
          },
          {
            _id: 'ticket-9',
            ticketNumber: 9,
            status: 3,
          },
        ],
      },
    }),
  );

  const api = createQmsApiClient(
    'https://bff.test',
    fetchMock,
  );

  const result = await api.getBookingStatus({
    locationId: 'org-1',
    ticketId: 'ticket-current',
  });

  expect(result.status).toBe('CALLING');

  expect(
    result.previousWaitingTickets.map(
      (ticket) => ticket.status,
    ),
  ).toEqual([
    'WAITING',
    'CALLING',
    'CANCELLED',
  ]);
});

  it('treats HTTP 200 ok=false and invalid JSON as API errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ ok: false, error: { code: 'BACKEND_AUTH_FAILED', message: 'Auth failed' } }))
      .mockResolvedValueOnce(new Response('{bad json', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    const api = createQmsApiClient('http://bff.test', fetchMock);

    await expect(api.getLocations()).rejects.toMatchObject({ kind: 'HTTP_ERROR', serverCode: 'BACKEND_AUTH_FAILED' } satisfies Partial<QmsApiError>);
    await expect(api.getLocations()).rejects.toMatchObject({ kind: 'INVALID_RESPONSE' } satisfies Partial<QmsApiError>);
  });
});
