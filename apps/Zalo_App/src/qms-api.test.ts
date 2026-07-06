import { afterEach, describe, expect, it, vi } from 'vitest';

import * as mockUserModule from './mock-user';
import { createQmsApiClient } from './qms-api';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

describe('qms-api', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('adds the mock user header for development requests', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        ok: true,
        data: [],
      }),
    );
    vi.spyOn(mockUserModule, 'getMockUserId').mockReturnValue('mock-user-test');
    vi.stubGlobal('fetch', fetchMock);

    const api = createQmsApiClient('http://127.0.0.1:3003');
    await api.getLocations();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestInit = ((fetchMock.mock.calls as unknown) as Array<readonly [string, RequestInit | undefined]>)[0]?.[1];
    expect(requestInit).toMatchObject({
      headers: {
        'X-QMS-Mock-User-Id': 'mock-user-test',
      },
    });
  });

  it('parses the wrapped locations response shape', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        ok: true,
        data: [
          {
            locationId: 'loc-cumta',
            locationName: 'TRUNG TÂM PHỤC VỤ HÀNH CHÍNH CÔNG XÃ CƯ MTA',
            address: '01 Đường Mô Phỏng, Xã Cư Mta, Tỉnh Đắk Lắk',
          },
        ],
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const api = createQmsApiClient('http://127.0.0.1:3003');
    const locations = await api.getLocations();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(locations).toEqual([
      {
        locationId: 'loc-cumta',
        locationName: 'TRUNG TÂM PHỤC VỤ HÀNH CHÍNH CÔNG XÃ CƯ MTA',
        address: '01 Đường Mô Phỏng, Xã Cư Mta, Tỉnh Đắk Lắk',
      },
    ]);
  });

  it('rejects malformed location payloads with schema error', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        ok: true,
        data: [
          {
            id: 'loc-cumta',
            name: 'Sai field name',
            address: '01 Đường Mô Phỏng',
          },
        ],
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const api = createQmsApiClient('http://127.0.0.1:3003');

    await expect(api.getLocations()).rejects.toMatchObject({
      kind: 'INVALID_RESPONSE',
      message: 'Dữ liệu địa điểm không hợp lệ.',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('parses the wrapped areas and filtered services response shapes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: [{ areaId: 'area-justice', areaName: 'Tư pháp, hộ tịch', locationId: 'loc-cumta' }],
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: [{
            serviceId: 'svc-justice-1',
            serviceName: 'Khai sinh, khai tử',
            serviceCode: 'A01',
            areaId: 'area-justice',
            locationId: 'loc-cumta',
            description: 'Tiếp nhận hộ tịch',
            bookingEnabled: true,
          }],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const api = createQmsApiClient('http://127.0.0.1:3003');

    await expect(api.getAreas('loc-cumta')).resolves.toEqual([
      { areaId: 'area-justice', areaName: 'Tư pháp, hộ tịch', locationId: 'loc-cumta' },
    ]);
    await expect(api.getServices('loc-cumta', 'area-justice')).resolves.toMatchObject([
      { serviceId: 'svc-justice-1', areaId: 'area-justice', locationId: 'loc-cumta' },
    ]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('areaId=area-justice');
  });

  it('parses bookingTime and mockUserId from booking responses', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        ok: true,
        data: {
          ticketId: 'ticket-demo-001',
          ticketNumber: '0001',
          locationId: 'loc-cumta',
          locationName: 'TRUNG TÂM PHỤC VỤ HÀNH CHÍNH CÔNG XÃ CƯ MTA',
          areaId: 'area-justice',
          areaName: 'Tư pháp, hộ tịch',
          serviceId: 'svc-justice-1',
          serviceName: 'Khai sinh, khai tử',
          fullName: 'Nguyễn Văn A',
          bookingDate: '2026-06-30',
          bookingTime: '09:30',
          status: 'WAITING',
          createdAt: '2026-06-30T01:00:00.000Z',
          updatedAt: '2026-06-30T01:00:00.000Z',
          checkInExpiresAt: '2026-06-30T01:45:00.000Z',
          qrPayload: '{"ticketId":"ticket-demo-001"}',
          canCancel: true,
          mockUserId: 'mock-user-test',
        },
      }, 201),
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createQmsApiClient('http://127.0.0.1:3003');
    const booking = await api.createBooking({
      locationId: 'loc-cumta',
      areaId: 'area-justice',
      serviceId: 'svc-justice-1',
      fullName: 'Nguyễn Văn A',
      bookingDate: '2026-06-30',
      bookingTime: '09:30',
    });

    expect(booking.bookingTime).toBe('09:30');
    expect(booking.mockUserId).toBe('mock-user-test');
  });

  it('parses location documents and validates required url/content fields', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: [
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
              description: null,
              documentType: 'TEXT',
              url: null,
              content: 'Chuẩn bị giấy chứng sinh và tờ khai theo mẫu.',
              updatedAt: '2026-07-01T00:00:00.000Z',
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          data: [
            {
              documentId: 'doc-invalid',
              title: 'Sai dữ liệu',
              description: null,
              documentType: 'LINK',
              url: '',
              content: null,
              updatedAt: '2026-07-01T00:00:00.000Z',
            },
          ],
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const api = createQmsApiClient('http://127.0.0.1:3003');
    await expect(api.getLocationDocuments('loc-cumta')).resolves.toHaveLength(2);
    await expect(api.getLocationDocuments('loc-cumta')).rejects.toMatchObject({
      kind: 'INVALID_RESPONSE',
      message: 'Tài liệu dạng link/PDF phải có url.',
    });
  });
  it('parses filtered notification responses for the current mock user', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        ok: true,
        data: [
          {
            notificationId: 'notification-001',
            ticketId: 'ticket-demo-001',
            ticketNumber: '0001',
            locationId: 'loc-cumta',
            locationName: 'TRUNG TÂM PHỤC VỤ HÀNH CHÍNH CÔNG XÃ CƯ MTA',
            message: 'Số thứ tự 0001 của bạn sắp đến lượt. Vui lòng chuẩn bị có mặt tại quầy.',
            reason: 'NEAR_TURN_QUEUE',
            status: 'SENT',
            createdAt: '2026-07-01T00:12:00.000Z',
            recipientUserId: 'mock-user-test',
            aheadCount: 2,
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const api = createQmsApiClient('http://127.0.0.1:3003');
    await expect(api.getNotifications()).resolves.toEqual([
      expect.objectContaining({
        notificationId: 'notification-001',
        reason: 'NEAR_TURN_QUEUE',
        status: 'SENT',
        recipientUserId: 'mock-user-test',
        aheadCount: 2,
      }),
    ]);
  });
});
