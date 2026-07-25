// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendClient, createMockZaloQmsServer, type MockZaloQmsServer } from '../src/index.js';

let server: MockZaloQmsServer;
let baseUrl: string;

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function tokenEnvelope(accessToken = 'access-token', refreshToken = 'refresh-token') {
  return {
    message: 'OK',
    error: '',
    statusCode: 200,
    data: { accessToken, refreshToken, user: { username: 'test-user' } },
  };
}

function createBackendClient(fetchMock: typeof fetch): BackendClient {
  return new BackendClient({
    baseUrl: 'http://backend.test:3000',
    username: 'test-user',
    password: 'test-password',
    timeoutMs: 1000,
  }, fetchMock);
}

async function startServer(fetchMock: typeof fetch): Promise<void> {
  server = createMockZaloQmsServer({ backendClient: createBackendClient(fetchMock) });
  const port = await server.listen(0);
  baseUrl = `http://127.0.0.1:${String(port)}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<{ readonly status: number; readonly body: T; readonly response: Response }> {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  return { status: response.status, body: (await response.json()) as T, response };
}

async function rawRequest(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    headers: { Origin: 'https://h5.zdn.vn', ...(init.headers ?? {}) },
    ...init,
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(async () => {
  await server?.close();
  vi.restoreAllMocks();
});

describe('BackendClient', () => {
  it('logs in, parses tokens and attaches bearer to protected requests', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope('access-a', 'refresh-a')))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [] }));
    const client = createBackendClient(fetchMock as unknown as typeof fetch);

    await expect(client.requestBackend('/zaloapp/organizations')).resolves.toEqual([]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('http://backend.test:3000/auth/login');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/organizations');
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('authorization')).toBe('Bearer access-a');
    expect(client.getStatus()).toMatchObject({ authenticated: true, lastLoginStatus: 200, lastRequestStatus: 200 });
  });

  it('refreshes once after 401 and retries the protected request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope('access-a', 'refresh-a')))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Unauthorized', error: 'UnauthorizedException', statusCode: 401, data: null }, 401))
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope('access-b', 'refresh-b')))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ id: 'org-1', name: 'Org 1' }] }));
    const client = createBackendClient(fetchMock as unknown as typeof fetch);

    await expect(client.requestBackend('/zaloapp/organizations')).resolves.toEqual([{ id: 'org-1', name: 'Org 1' }]);

    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://backend.test:3000/auth/refresh-token');
    expect(new Headers(fetchMock.mock.calls[3]?.[1]?.headers).get('authorization')).toBe('Bearer access-b');
  });

  it('logs in again once when refresh fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope('access-a', 'refresh-a')))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Unauthorized', error: 'UnauthorizedException', statusCode: 401, data: null }, 401))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Unauthorized', error: 'UnauthorizedException', statusCode: 401, data: null }, 401))
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope('access-c', 'refresh-c')))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [] }));
    const client = createBackendClient(fetchMock as unknown as typeof fetch);

    await expect(client.requestBackend('/zaloapp/services')).resolves.toEqual([]);

    expect(String(fetchMock.mock.calls[3]?.[0])).toBe('http://backend.test:3000/auth/login');
    expect(new Headers(fetchMock.mock.calls[4]?.[1]?.headers).get('authorization')).toBe('Bearer access-c');
  });

  it('maps 403 without retry loops', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Forbidden', error: 'ForbiddenException', statusCode: 403, data: null }, 403));
    const client = createBackendClient(fetchMock as unknown as typeof fetch);

    await expect(client.requestBackend('/zaloapp/services')).rejects.toMatchObject({ code: 'BACKEND_FORBIDDEN' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps timeout without leaking tokens in status', async () => {
    const fetchMock = vi.fn((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    const client = new BackendClient({ baseUrl: 'http://backend.test:3000', username: 'test-user', password: 'test-password', timeoutMs: 1 }, fetchMock as unknown as typeof fetch);

    await expect(client.requestBackend('/zaloapp/organizations')).rejects.toMatchObject({ code: 'BACKEND_TIMEOUT' });
    expect(JSON.stringify(client.getStatus())).not.toContain('access-token');
    expect(JSON.stringify(client.getStatus())).not.toContain('refresh-token');
  });
});

describe('mock zalo qms BFF server', () => {
  it('supports health without calling backend', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const health = await request<{ readonly ok: true }>('/health');

    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mirrors canonical contents and procedures endpoints with backend envelopes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: { items: [{ _id: 'content-1', name: 'Nội dung' }] } }))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: { items: [{ _id: 'procedure-1', name: 'Thủ tục' }] } }));
    await startServer(fetchMock as unknown as typeof fetch);

    const contents = await request<{ readonly data: { readonly items: readonly { readonly _id: string }[] } }>('/contents?page=1&limit=20');
    const procedures = await request<{ readonly data: { readonly items: readonly { readonly _id: string }[] } }>('/procedures');

    expect(contents.status).toBe(200);
    expect(contents.body.data.items[0]?._id).toBe('content-1');
    expect(procedures.status).toBe(200);
    expect(procedures.body.data.items[0]?._id).toBe('procedure-1');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/contents?page=1&limit=20');
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://backend.test:3000/procedures');
  });

  it('mirrors service-counters but removes staff and device from public response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: {
          items: [{ _id: 'counter-1', idCounter: 'COUNTER_001', staff: { phone: 'hidden' }, device: { token: 'hidden' } }],
          pagination: { total: 1 },
        },
      }));
    await startServer(fetchMock as unknown as typeof fetch);

    const counters = await request<{ readonly data: { readonly items: readonly Record<string, unknown>[] } }>('/service-counters');

    expect(counters.status).toBe(200);
    expect(counters.body.data.items[0]?._id).toBe('counter-1');
    expect(counters.body.data.items[0]).not.toHaveProperty('staff');
    expect(counters.body.data.items[0]).not.toHaveProperty('device');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/service-counters');
  });

  it('keeps backend error status and envelope for canonical read-only endpoints', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Backend error', error: 'InternalServerError', statusCode: 500, data: null }, 500));
    await startServer(fetchMock as unknown as typeof fetch);

    const contents = await request<{ readonly message: string; readonly statusCode: number; readonly data: null }>('/contents');

    expect(contents.status).toBe(500);
    expect(contents.body).toEqual({ message: 'Backend error', error: 'InternalServerError', statusCode: 500, data: null });
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/contents');
  });

  it('mirrors canonical ZaloApp services query exactly', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ _id: 'svc-1', name: 'Raw Service' }] }));
    await startServer(fetchMock as unknown as typeof fetch);

    const services = await request<{ readonly data: readonly { readonly _id: string; readonly name: string }[] }>('/zaloapp/services?organizationId=mongo-org-1');

    expect(services.status).toBe(200);
    expect(services.body.data).toEqual([{ _id: 'svc-1', name: 'Raw Service' }]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/services?organizationId=mongo-org-1');
  });

  it('mirrors canonical ticket body without field renaming', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Created', error: '', statusCode: 201, data: { _id: 'ticket-1' } }, 201));
    await startServer(fetchMock as unknown as typeof fetch);

    const ticket = await request<{ readonly data: { readonly _id: string } }>('/zaloapp/ticket', {
      method: 'POST',
      body: JSON.stringify({ customerName: 'Nguyen Van A', serviceId: 'svc-1', organizationId: 'org-1' }),
    });

    expect(ticket.status).toBe(201);
    expect(ticket.body.data._id).toBe('ticket-1');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/ticket');
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ customerName: 'Nguyen Van A', serviceId: 'svc-1', organizationId: 'org-1' });
  });

  it('proxies locations and maps organizations', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ idOrg: 'AIoT000', name: 'AIoT Root Organization Demo', address: '', originLogo: null, email: null }] }));
    await startServer(fetchMock as unknown as typeof fetch);

    const locations = await request<{ readonly ok: true; readonly data: readonly { readonly locationId: string; readonly locationName: string; readonly address: string }[] }>('/api/zalo/locations');

    expect(locations.status).toBe(200);
    expect(locations.response.headers.get('access-control-allow-origin')).toBe('*');
    expect(locations.body.data).toEqual([{ locationId: 'AIoT000', locationName: 'AIoT Root Organization Demo', address: '', logoUrl: null, hotline: null, email: null, website: null }]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/organizations');
  });

  it('resolves public idOrg to backend organization _id before loading services', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [
          { _id: 'mongo-org-001', idOrg: 'AIoT001', name: 'Other Organization' },
          { _id: 'mongo-org-000', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' },
        ],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [
          { _id: 'svc-1', idService: 'Demo_001', name: 'Tư Pháp - Hộ Tịch', organization: { _id: 'mongo-org-000', idOrg: 'AIoT000' }, status: 1, description: '' },
        ],
      }));
    await startServer(fetchMock as unknown as typeof fetch);

    const services = await request<{ readonly ok: true; readonly data: readonly { readonly serviceId: string; readonly locationId: string }[] }>('/api/zalo/locations/AIoT000/services');

    expect(services.status).toBe(200);
    expect(services.body.data).toEqual([expect.objectContaining({ serviceId: 'Demo_001', locationId: 'AIoT000' })]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/organizations');
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://backend.test:3000/zaloapp/services?organizationId=mongo-org-000');
  });

  it('creates a real backend ticket with resolved MongoDB organization and service IDs', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-org-000', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' }],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-svc-001', idService: 'Demo_001', name: 'Tư Pháp - Hộ Tịch', organization: { _id: 'mongo-org-000', idOrg: 'AIoT000' } }],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'Created',
        error: '',
        statusCode: 201,
        data: {
          _id: 'mongo-ticket-001',
          idTicket: 'TICKET_001',
          ticketNumber: 'A001',
          customerName: 'Nguyen Van A',
          service: { _id: 'mongo-svc-001', idService: 'Demo_001', name: 'Tư Pháp - Hộ Tịch' },
          organization: { _id: 'mongo-org-000', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' },
          status: 'WAITING',
          createdAt: '2026-07-21T01:00:00.000Z',
        },
      }, 201));
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: true; readonly data: { readonly ticketId: string; readonly ticketNumber: string; readonly serviceId: string; readonly fullName: string } }>('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify({
        locationId: 'AIoT000',
        serviceId: 'Demo_001',
        customerName: '  Nguyen Van A  ',
      }),
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(expect.objectContaining({
      ticketId: 'TICKET_001',
      ticketNumber: 'A001',
      serviceId: 'Demo_001',
      fullName: 'Nguyen Van A',
    }));
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/organizations');
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://backend.test:3000/zaloapp/services?organizationId=mongo-org-000');
    expect(String(fetchMock.mock.calls[3]?.[0])).toBe('http://backend.test:3000/zaloapp/ticket');
    expect(JSON.parse(String(fetchMock.mock.calls[3]?.[1]?.body))).toEqual({
      customerName: 'Nguyen Van A',
      serviceId: 'mongo-svc-001',
      organizationId: 'mongo-org-000',
    });
  });

  it('exposes backend _id as public ticketId when ticketId and idTicket are missing', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-org-000', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' }],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-svc-001', idService: 'Demo_001', name: 'Tư Pháp - Hộ Tịch', organization: { _id: 'mongo-org-000', idOrg: 'AIoT000' } }],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'Created',
        error: '',
        statusCode: 201,
        data: {
          _id: 'mongo-ticket-001',
          ticketNumber: 'A001',
          customerName: 'Nguyen Van A',
          status: 'WAITING',
        },
      }, 201));
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: true; readonly data: { readonly ticketId: string; readonly ticketNumber: string } }>('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'AIoT000', serviceId: 'Demo_001', customerName: 'Nguyen Van A' }),
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(expect.objectContaining({
      ticketId: 'mongo-ticket-001',
      ticketNumber: 'A001',
    }));
  });

  it('rejects ticket creation when the public service does not belong to the organization', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-org-000', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' }],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-svc-002', idService: 'Demo_002', name: 'Dịch vụ khác', organization: { _id: 'mongo-org-000', idOrg: 'AIoT000' } }],
      }));
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'AIoT000', serviceId: 'Demo_001', customerName: 'Nguyen Van A' }),
    });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('BACKEND_INVALID_RESPONSE');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('loads real ticket status through the backend POST contract', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 200,
        data: [{ _id: 'mongo-org-000', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' }],
      }))
      .mockResolvedValueOnce(mockJsonResponse({
        message: 'OK',
        error: '',
        statusCode: 201,
        data: {
          ticketId: 'TICKET_001',
          ticketNumber: 'A001',
          status: 'CALLED',
          currentNumber: 'A001',
          waitingCount: 0,
          counter: { name: 'Quầy 1' },
          updatedAt: '2026-07-21T01:05:00.000Z',
        },
      }, 201));
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: true; readonly data: { readonly ticketId: string; readonly status: string; readonly counterName: string; readonly waitingCount: number } }>('/api/zalo/bookings/status', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'AIoT000', ticketId: 'TICKET_001' }),
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(expect.objectContaining({ ticketId: 'TICKET_001', status: 'CALLING', counterName: 'Quầy 1', waitingCount: 0 }));
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://backend.test:3000/zaloapp/ticket-status');
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toEqual({
      ticketId: 'TICKET_001',
      organizationId: 'mongo-org-000',
    });
  });

  it('validates ticket status input before calling backend', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/bookings/status', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'AIoT000', ticketId: '' }),
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('BACKEND_INVALID_RESPONSE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call backend services without a selected organization', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const services = await request<{ readonly ok: false; readonly error: { readonly code: string; readonly message: string } }>('/api/zalo/services');

    expect(services.status).toBe(400);
    expect(services.body.ok).toBe(false);
    expect(services.body.error.message).toContain('Vui l');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns a clear 404 when organization alias is not found for services', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ _id: 'mongo-org-001', idOrg: 'AIoT001', name: 'Other Organization' }] }));
    await startServer(fetchMock as unknown as typeof fetch);

    const services = await request<{ readonly ok: false; readonly error: { readonly code: string; readonly message: string } }>('/api/zalo/locations/AIoT000/services');

    expect(services.status).toBe(404);
    expect(services.body.ok).toBe(false);
    expect(services.body.error.message).toContain('Kh');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/organizations');
  });

  it('maps services and returns BACKEND_NOT_SUPPORTED for legacy read-only routes outside the four APIs', async () => {
    const organizationEnvelope = mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ _id: '64f000000000000000000001', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' }] });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(organizationEnvelope.clone())
      .mockResolvedValueOnce(mockJsonResponse({ message: 'OK', error: '', statusCode: 200, data: [{ idService: 'Demo_002 ', name: '2. Xây Dựng - Đất đai', organization: { _id: '64f000000000000000000001', idOrg: 'AIoT000', name: 'AIoT Root Organization Demo' }, description: '' }] }));
    await startServer(fetchMock as unknown as typeof fetch);

    const services = await request<{ readonly ok: true; readonly data: readonly { readonly serviceId: string; readonly serviceCode: string; readonly locationId: string }[] }>('/api/zalo/locations/AIoT000/services');
    const documents = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/documents');
    const procedures = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/procedures');
    const workingTimes = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/working-times');
    const counters = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/service-counters');

    expect(services.body.data).toEqual([expect.objectContaining({ serviceId: 'Demo_002', serviceCode: 'Demo_002', locationId: 'AIoT000' })]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('http://backend.test:3000/zaloapp/organizations');
    expect(String(fetchMock.mock.calls[2]?.[0])).toBe('http://backend.test:3000/zaloapp/services?organizationId=64f000000000000000000001');
    expect(documents.status).toBe(501);
    expect(procedures.status).toBe(501);
    expect(workingTimes.status).toBe(501);
    expect(counters.status).toBe(501);
    expect(documents.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(procedures.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(workingTimes.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(counters.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('returns BACKEND_NOT_SUPPORTED for procedures without falling back to fake data', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const procedures = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/procedures');

    expect(procedures.status).toBe(501);
    expect(procedures.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not evaluate procedure organization aliases because procedures are outside the official ZaloApp flow', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const procedures = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/procedures');

    expect(procedures.status).toBe(501);
    expect(procedures.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns BACKEND_NOT_SUPPORTED for limit-counters and surveys outside the official ZaloApp flow', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const limitCounters = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/limit-counters');
    const surveys = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/AIoT000/surveys');

    expect(limitCounters.status).toBe(501);
    expect(surveys.status).toBe(501);
    expect(limitCounters.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(surveys.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an empty areas list without falling back to fake area data', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const areas = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/locations/AIoT000/areas');

    expect(areas.status).toBe(200);
    expect(areas.body.data).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns BACKEND_FORBIDDEN when backend denies master-data access', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ message: 'Forbidden', error: 'ForbiddenException', statusCode: 403, data: null }, 403));
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: false; readonly error: { readonly code: string; readonly message: string } }>('/api/zalo/locations');

    expect(response.status).toBe(502);
    expect(response.response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.response.headers.get('content-type')).toContain('application/json');
    expect(response.body.error.code).toBe('BACKEND_FORBIDDEN');
    expect(response.body.error.message).toBe('Backend từ chối quyền truy cập dữ liệu.');
  });

  it('returns BACKEND_INVALID_RESPONSE for invalid backend envelopes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse(tokenEnvelope()))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, items: [] }));
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations');

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('BACKEND_INVALID_RESPONSE');
  });

  it('returns BACKEND_NOT_SUPPORTED for queue and notification public endpoints', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const queue = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/locations/org-1/queue-status');
    const notifications = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/notifications');

    expect(queue.status).toBe(501);
    expect(notifications.status).toBe(501);
    expect(queue.response.headers.get('access-control-allow-origin')).toBe('*');
    expect(notifications.response.headers.get('access-control-allow-origin')).toBe('*');
    expect(queue.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(notifications.body.error.code).toBe('BACKEND_NOT_SUPPORTED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles OPTIONS preflight with wildcard CORS headers', async () => {
    const fetchMock = vi.fn();
    await startServer(fetchMock as unknown as typeof fetch);

    const response = await rawRequest('/api/zalo/locations', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://h5.zdn.vn',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'Content-Type, X-QMS-Mock-User-Id, X-Request-ID',
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('access-control-allow-methods')).toBe('GET, POST, OPTIONS');
    expect(response.headers.get('access-control-allow-headers')).toBe('Content-Type, X-QMS-Mock-User-Id, X-Request-ID');
    expect(response.headers.get('access-control-max-age')).toBe('86400');
    expect(response.headers.get('access-control-allow-credentials')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
