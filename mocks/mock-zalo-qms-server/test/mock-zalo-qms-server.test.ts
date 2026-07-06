// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockZaloQmsServer, type MockZaloQmsServer } from '../src/index.js';
import { MockZaloQmsState } from '../src/state.js';

let server: MockZaloQmsServer;
let baseUrl: string;

function getRelativeDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ readonly status: number; readonly body: T; readonly response: Response }> {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  });
  return { status: response.status, body: (await response.json()) as T, response };
}

function bookingBody(overrides: Partial<{
  readonly locationId: string;
  readonly areaId: string;
  readonly serviceId: string;
  readonly fullName: string;
  readonly bookingDate: string;
  readonly bookingTime: string;
}> = {}) {
  return {
    locationId: 'loc-cumta',
    areaId: 'area-justice',
    serviceId: 'svc-justice-1',
    fullName: 'Nguyễn Văn A',
    bookingDate: getRelativeDate(1),
    bookingTime: '09:30',
    ...overrides,
  };
}

beforeEach(async () => {
  server = createMockZaloQmsServer();
  const port = await server.listen(0);
  baseUrl = `http://127.0.0.1:${String(port)}`;
});

afterEach(async () => {
  await server.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('mock zalo qms server', () => {
  it('serves deterministic locations, areas and services', async () => {
    const locations = await request<{ readonly ok: true; readonly data: readonly { readonly locationId: string; readonly locationName: string; readonly address: string }[] }>('/api/zalo/locations');
    const areas = await request<{ readonly ok: true; readonly data: readonly { readonly areaId: string; readonly areaName: string; readonly locationId: string }[] }>('/api/zalo/locations/loc-cumta/areas');
    const services = await request<{ readonly ok: true; readonly data: readonly { readonly serviceId: string; readonly serviceName: string; readonly areaId: string }[] }>('/api/zalo/locations/loc-cumta/services?areaId=area-justice');

    expect(locations.status).toBe(200);
    expect(locations.body.data.length).toBeGreaterThanOrEqual(10);
    expect(areas.body.data[0]?.areaId).toBe('area-justice');
    expect(services.body.data[0]?.serviceId).toBe('svc-justice-1');
  });

  it('creates a booking with bookingTime and exposes it in current booking', async () => {
    const created = await request<{ readonly ok: true; readonly data: { readonly ticketId: string; readonly bookingTime: string; readonly mockUserId: string } }>('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody()),
    });
    const current = await request<{ readonly ok: true; readonly data: { readonly bookingTime: string } | null }>('/api/zalo/locations/loc-cumta/bookings/current', {
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
    });

    expect(created.status).toBe(201);
    expect(created.body.data.bookingTime).toBe(bookingBody().bookingTime);
    expect(created.body.data.mockUserId).toBe('user-a');
    expect(current.body.data?.bookingTime).toBe(bookingBody().bookingTime);
  });

  it('blocks same user from creating a second active booking at the same location', async () => {
    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody()),
    });
    const duplicate = await request<{ readonly ok: false; readonly error: { readonly code: string } }>('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody({ bookingTime: '09:35' })),
    });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ACTIVE_BOOKING_EXISTS');
  });

  it('allows same user at a different location and different users at the same location', async () => {
    const first = await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody()),
    });
    const secondLocation = await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody({
        locationId: 'loc-aiot',
        areaId: 'area-justice',
        serviceId: 'svc-aiot-1',
        bookingTime: '10:00',
      })),
    });
    const differentUser = await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-b' },
      body: JSON.stringify(bookingBody({ bookingTime: '10:05' })),
    });

    expect(first.status).toBe(201);
    expect(secondLocation.status).toBe(201);
    expect(differentUser.status).toBe(201);
  });

  it('allows rebooking after the old ticket is cancelled', async () => {
    const created = await request<{ readonly ok: true; readonly data: { readonly ticketId: string } }>('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody()),
    });
    const cancelled = await request('/api/zalo/bookings/' + created.body.data.ticketId + '/cancel', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
    });
    const rebooked = await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody({ bookingTime: '10:10' })),
    });

    expect(cancelled.status).toBe(200);
    expect(rebooked.status).toBe(201);
  });

  it('filters current booking and history by mock user header', async () => {
    const createdA = await request<{ readonly ok: true; readonly data: { readonly ticketId: string } }>('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody({ fullName: 'Người A' })),
    });
    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-b' },
      body: JSON.stringify(bookingBody({ fullName: 'Người B', bookingTime: '09:35' })),
    });
    await request('/api/zalo/bookings/' + createdA.body.data.ticketId + '/cancel', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
    });

    const historyA = await request<{ readonly ok: true; readonly data: readonly { readonly ticketId: string }[] }>('/api/zalo/locations/loc-cumta/bookings/history', {
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
    });
    const historyB = await request<{ readonly ok: true; readonly data: readonly { readonly ticketId: string }[] }>('/api/zalo/locations/loc-cumta/bookings/history', {
      headers: { 'X-QMS-Mock-User-Id': 'user-b' },
    });
    const currentB = await request<{ readonly ok: true; readonly data: { readonly fullName: string } | null }>('/api/zalo/locations/loc-cumta/bookings/current', {
      headers: { 'X-QMS-Mock-User-Id': 'user-b' },
    });

    expect(historyA.body.data).toHaveLength(1);
    expect(historyB.body.data).toHaveLength(0);
    expect(currentB.body.data?.fullName).toBe('Người B');
  });

  it('keeps queue status global and never exposes fullName', async () => {
    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody({ fullName: 'Người dùng thử' })),
    });
    const queue = await request<{ readonly ok: true; readonly data: { readonly counters: readonly { readonly serviceId: string; readonly waitingCount: number }[] } }>('/api/zalo/locations/loc-cumta/queue-status');

    expect(queue.body.data.counters.find((counter) => counter.serviceId === 'svc-justice-1')?.waitingCount).toBe(1);
    expect(JSON.stringify(queue.body)).not.toContain('Người dùng thử');
    expect(JSON.stringify(queue.body)).not.toContain('fullName');
    expect(JSON.stringify(queue.body)).not.toContain('qrPayload');
  });

  it('returns stable location documents without exposing booking PII', async () => {
    const documents = await request<{ readonly ok: true; readonly data: readonly { readonly documentId: string; readonly title: string; readonly documentType: string; readonly fullName?: string }[] }>('/api/zalo/locations/loc-cumta/documents');

    expect(documents.status).toBe(200);
    expect(documents.body.data.length).toBeGreaterThan(0);
    expect(documents.body.data[0]?.documentId).toBe('doc-land-1');
    expect(JSON.stringify(documents.body)).not.toContain('Nguyễn Văn A');
    expect(JSON.stringify(documents.body)).not.toContain('fullName');
  });

  it('does not mutate queue state when queue-status is fetched repeatedly', async () => {
    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'queue-user' },
      body: JSON.stringify(bookingBody({ bookingDate: getRelativeDate(1), bookingTime: '09:30' })),
    });

    const first = await request<{ readonly ok: true; readonly data: { readonly counters: readonly { readonly waitingCount: number; readonly currentTicket: { readonly ticketNumber: string } | null }[] } }>('/api/zalo/locations/loc-cumta/queue-status');
    const second = await request<{ readonly ok: true; readonly data: { readonly counters: readonly { readonly waitingCount: number; readonly currentTicket: { readonly ticketNumber: string } | null }[] } }>('/api/zalo/locations/loc-cumta/queue-status');

    expect(first.body.data.counters[0]?.waitingCount).toBe(second.body.data.counters[0]?.waitingCount);
    expect(first.body.data.counters[0]?.currentTicket).toEqual(second.body.data.counters[0]?.currentTicket);
    const notifications = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/dev/notifications');
    expect(notifications.body.data).toEqual([]);
  });

  it('validates bookingTime format, 5-minute slots and working-hour window', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-01T09:22:00'));
    const today = '2026-07-01';
    const invalidFormat = await request('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingBody({ bookingTime: '9:3' })),
    });
    const tooSoonToday = await request('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingBody({ bookingDate: today, bookingTime: '09:20' })),
    });
    const exactRoundedTime = await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'rounded-user' },
      body: JSON.stringify(bookingBody({ bookingDate: today, bookingTime: '09:25' })),
    });
    const invalidMinuteStep = await request('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingBody({ bookingDate: today, bookingTime: '09:27' })),
    });
    const outsideWorkingHours = await request('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingBody({ bookingDate: today, bookingTime: '21:00' })),
    });

    expect(invalidFormat.status).toBe(400);
    expect(tooSoonToday.status).toBe(400);
    expect(exactRoundedTime.status).toBe(201);
    expect(invalidMinuteStep.status).toBe(400);
    expect(outsideWorkingHours.status).toBe(400);
  });

  it('supports health, CORS preflight and deterministic reset', async () => {
    expect((await request('/health')).status).toBe(200);
    const preflight = await fetch(`${baseUrl}/api/zalo/locations`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://127.0.0.1:5173' },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('X-QMS-Mock-User-Id');

    await request('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingBody()),
    });
    await request('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });
    await request('/api/zalo/dev/reset', { method: 'POST' });
    const tickets = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/bookings?locationId=loc-cumta');
    const notifications = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/dev/notifications');

    expect(tickets.body.data).toEqual([]);
    expect(notifications.body.data).toEqual([]);
  });

  it('creates CALLED and NEAR_TURN_QUEUE notifications by aheadCount without duplicates', async () => {
    for (let index = 1; index <= 4; index += 1) {
      await request('/api/zalo/bookings', {
        method: 'POST',
        headers: { 'X-QMS-Mock-User-Id': `user-${index}` },
        body: JSON.stringify(bookingBody({ fullName: `Người dùng ${index}`, bookingTime: `09:${String(25 + (index * 5)).padStart(2, '0')}` })),
      });
    }

    const firstCall = await request<{ readonly ok: true; readonly data: { readonly ticket: { readonly ticketNumber: string; readonly status: string } | null } }>('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });
    const notifications = await request<{ readonly ok: true; readonly data: readonly { readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly message: string; readonly recipientUserId: string; readonly aheadCount?: number }[] }>('/api/zalo/dev/notifications');

    expect(firstCall.body.data.ticket?.ticketNumber).toBe('0001');
    expect(firstCall.body.data.ticket?.status).toBe('SERVING');
    expect(notifications.body.data).toHaveLength(3);
    expect(notifications.body.data.find((item) => item.reason === 'CALLED')).toMatchObject({
      ticketNumber: '0001',
      recipientUserId: 'user-1',
      message: 'Đã đến lượt số 0001. Vui lòng đến Quầy 01 để được phục vụ.',
    });
    expect(notifications.body.data.filter((item) => item.reason === 'NEAR_TURN_QUEUE')).toEqual([
      expect.objectContaining({ ticketNumber: '0003', aheadCount: 1 }),
      expect.objectContaining({ ticketNumber: '0004', aheadCount: 2 }),
    ]);

    await request('/api/zalo/dev/evaluate-notifications', { method: 'POST', body: JSON.stringify({ locationId: 'loc-cumta' }) });
    const secondNotifications = await request<{ readonly ok: true; readonly data: readonly { readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly aheadCount?: number }[] }>('/api/zalo/dev/notifications');

    expect(secondNotifications.body.data).toHaveLength(3);
  });

  it('filters public notifications by X-QMS-Mock-User-Id while dev notifications stay global', async () => {
    for (let index = 1; index <= 4; index += 1) {
      await request('/api/zalo/bookings', {
        method: 'POST',
        headers: { 'X-QMS-Mock-User-Id': `user-${index}` },
        body: JSON.stringify(bookingBody({ fullName: `Người dùng ${index}`, bookingTime: `10:${String((index - 1) * 5).padStart(2, '0')}` })),
      });
    }

    await request('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });

    const publicUserA = await request<{ readonly ok: true; readonly data: readonly { readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly locationId: string; readonly recipientUserId: string; readonly aheadCount?: number; readonly fullName?: string }[] }>('/api/zalo/notifications', {
      headers: { 'X-QMS-Mock-User-Id': 'user-1' },
    });
    const publicUserB = await request<{ readonly ok: true; readonly data: readonly { readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly aheadCount?: number }[] }>('/api/zalo/notifications', {
      headers: { 'X-QMS-Mock-User-Id': 'user-4' },
    });
    const devNotifications = await request<{ readonly ok: true; readonly data: readonly { readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly recipientUserId: string; readonly aheadCount?: number }[] }>('/api/zalo/dev/notifications');

    expect(publicUserA.body.data).toHaveLength(1);
    expect(publicUserA.body.data[0]).toMatchObject({
      ticketNumber: '0001',
      reason: 'CALLED',
      locationId: 'loc-cumta',
      recipientUserId: 'user-1',
    });
    expect('fullName' in (publicUserA.body.data[0] ?? {})).toBe(false);
    expect(publicUserB.body.data).toEqual([
      expect.objectContaining({
        ticketNumber: '0004',
        reason: 'NEAR_TURN_QUEUE',
        aheadCount: 2,
      }),
    ]);
    expect(devNotifications.body.data).toHaveLength(3);
    expect(devNotifications.body.data.map((item) => item.recipientUserId)).toEqual(['user-1', 'user-3', 'user-4']);
  });

  it('returns dev bookings with mockUserId for notification debugging', async () => {
    const created = await request<{ readonly ok: true; readonly data: { readonly ticketId: string } }>('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'user-a' },
      body: JSON.stringify(bookingBody()),
    });

    const bookings = await request<{ readonly ok: true; readonly data: readonly {
      readonly ticketId: string;
      readonly ticketNumber: string;
      readonly fullName: string;
      readonly locationId: string;
      readonly serviceId: string;
      readonly status: string;
      readonly mockUserId: string;
      readonly bookingDate: string;
      readonly bookingTime: string;
    }[] }>('/api/zalo/dev/bookings');

    expect(bookings.status).toBe(200);
    expect(bookings.body.data).toEqual([
      expect.objectContaining({
        ticketId: created.body.data.ticketId,
        locationId: 'loc-cumta',
        serviceId: 'svc-justice-1',
        status: 'WAITING',
        mockUserId: 'user-a',
        bookingDate: expect.any(String),
        bookingTime: '09:30',
      }),
    ]);
  });

  it('creates NEAR_TURN_TIME only when evaluate-notifications is called within 30 minutes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-01T09:00:00'));

    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'time-near-user' },
      body: JSON.stringify(bookingBody({ bookingDate: '2026-07-01', bookingTime: '09:30' })),
    });
    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'time-far-user' },
      body: JSON.stringify(bookingBody({ locationId: 'loc-aiot', areaId: 'area-justice', serviceId: 'svc-aiot-1', bookingDate: '2026-07-01', bookingTime: '09:35' })),
    });

    const beforeEvaluate = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/dev/notifications');
    const evaluated = await request<{ readonly ok: true; readonly data: { readonly notifications: readonly { readonly locationId: string; readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly message: string }[] } }>('/api/zalo/dev/evaluate-notifications', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });
    const notifications = await request<{ readonly ok: true; readonly data: readonly { readonly locationId: string; readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly message: string }[] }>('/api/zalo/dev/notifications');

    expect(beforeEvaluate.body.data).toEqual([]);
    expect(evaluated.body.data.notifications.filter((item) => item.reason === 'NEAR_TURN_TIME')).toHaveLength(1);
    expect(evaluated.body.data.notifications.find((item) => item.reason === 'NEAR_TURN_TIME')).toMatchObject({
      locationId: 'loc-cumta',
      ticketNumber: '0001',
      reason: 'NEAR_TURN_TIME',
      message: 'Số thứ tự 0001 của bạn còn khoảng 30 phút đến giờ đặt. Vui lòng chuẩn bị đến đơn vị.',
    });
    expect(notifications.body.data.some((item) => item.locationId === 'loc-aiot' && item.reason === 'NEAR_TURN_TIME')).toBe(false);
  });

  it('creates a new NEAR_TURN_QUEUE notification when aheadCount drops from 2 to 1', async () => {
    for (let index = 1; index <= 4; index += 1) {
      await request('/api/zalo/bookings', {
        method: 'POST',
        headers: { 'X-QMS-Mock-User-Id': `queue-user-${index}` },
        body: JSON.stringify(bookingBody({ fullName: `Queue ${index}`, bookingTime: `11:${String((index - 1) * 5).padStart(2, '0')}` })),
      });
    }

    await request('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });
    await request('/api/zalo/dev/complete-current', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });
    await request('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });

    const notifications = await request<{ readonly ok: true; readonly data: readonly { readonly ticketNumber: string; readonly reason: 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED'; readonly aheadCount?: number }[] }>('/api/zalo/dev/notifications');
    const ticket0004QueueNotifications = notifications.body.data.filter((item) => item.ticketNumber === '0004' && item.reason === 'NEAR_TURN_QUEUE');

    expect(ticket0004QueueNotifications).toEqual([
      expect.objectContaining({ aheadCount: 2 }),
      expect.objectContaining({ aheadCount: 1 }),
    ]);
  });

  it('resets notification logs independently', async () => {
    await request('/api/zalo/bookings', {
      method: 'POST',
      body: JSON.stringify(bookingBody()),
    });
    await request('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });

    const beforeReset = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/dev/notifications');
    await request('/api/zalo/dev/reset-notifications', { method: 'POST' });
    const afterReset = await request<{ readonly ok: true; readonly data: readonly unknown[] }>('/api/zalo/dev/notifications');

    expect(beforeReset.body.data.length).toBeGreaterThan(0);
    expect(afterReset.body.data).toEqual([]);
  });

  it('completes the current ticket only through the manual dev endpoint', async () => {
    await request('/api/zalo/bookings', {
      method: 'POST',
      headers: { 'X-QMS-Mock-User-Id': 'manual-user' },
      body: JSON.stringify(bookingBody()),
    });
    await request('/api/zalo/dev/call-next', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });

    const beforeComplete = await request<{ readonly ok: true; readonly data: { readonly counters: readonly { readonly currentTicket: { readonly ticketNumber: string } | null }[] } }>('/api/zalo/locations/loc-cumta/queue-status');
    const completed = await request<{ readonly ok: true; readonly data: { readonly ticket: { readonly status: string } | null } }>('/api/zalo/dev/complete-current', {
      method: 'POST',
      body: JSON.stringify({ locationId: 'loc-cumta' }),
    });
    const afterComplete = await request<{ readonly ok: true; readonly data: { readonly counters: readonly { readonly currentTicket: { readonly ticketNumber: string } | null }[] } }>('/api/zalo/locations/loc-cumta/queue-status');

    expect(beforeComplete.body.data.counters[0]?.currentTicket?.ticketNumber).toBe('0001');
    expect(completed.body.data.ticket?.status).toBe('COMPLETED');
    expect(afterComplete.body.data.counters[0]?.currentTicket).toBeNull();
  });

  it('keeps queue transitions manual in MockZaloQmsState', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-29T10:00:00.000Z'));
    const state = new MockZaloQmsState();
    const ticket = state.createBooking('user-a', 'loc-cumta', 'area-justice', 'svc-justice-1', 'Người dùng thử', '2026-06-30', '09:30');

    expect(state.getTicket(ticket.ticketId).status).toBe('WAITING');
    state.tickQueueSimulation();
    expect(state.getTicket(ticket.ticketId).status).toBe('WAITING');
    state.callNext('loc-cumta');
    expect(state.getTicket(ticket.ticketId).status).toBe('SERVING');
    state.completeCurrent('loc-cumta');
    expect(state.getTicket(ticket.ticketId).status).toBe('COMPLETED');
    expect(state.getCurrentBooking('user-a', 'loc-cumta')).toBeNull();
    expect(state.listHistory('user-a', 'loc-cumta').some((item) => item.ticketId === ticket.ticketId)).toBe(true);
  });
});
