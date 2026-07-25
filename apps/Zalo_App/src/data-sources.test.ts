import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAppDataSources } from './data-sources';
import type { QmsApiClient } from './qms-api';

function createApi(): QmsApiClient {
  return {
    getLocations: vi.fn(async () => [{ locationId: 'loc-1', locationName: 'Đơn vị 1', address: 'Địa chỉ 1' }]),
    getLocation: vi.fn(async () => ({ locationId: 'loc-1', locationName: 'Đơn vị 1', address: 'Địa chỉ 1' })),
    getAreas: vi.fn(async () => [{ areaId: 'area-1', areaName: 'Lĩnh vực 1', locationId: 'loc-1' }]),
    getServices: vi.fn(async () => [{ serviceId: 'svc-1', serviceName: 'Dịch vụ 1', serviceCode: 'A01', areaId: 'area-1', locationId: 'loc-1', description: null, bookingEnabled: true }]),
    getService: vi.fn(async () => ({ serviceId: 'svc-1', serviceName: 'Dịch vụ 1', serviceCode: 'A01', areaId: 'area-1', locationId: 'loc-1', description: null, bookingEnabled: true })),
    getContents: vi.fn(async () => []),
    getContent: vi.fn(async () => {
      throw new Error('not used');
    }),
    getProcedures: vi.fn(async () => []),
    getWorkingTimes: vi.fn(async () => []),
    getServiceCounters: vi.fn(async () => []),
    getDevices: vi.fn(async () => []),
    createBooking: vi.fn(async () => {
      throw new Error('not supported');
    }),
    getBookingStatus: vi.fn(async () => {
      throw new Error('not supported');
    }),
    getCurrentBooking: vi.fn(async () => null),
    listBookingHistory: vi.fn(async () => []),
    listTickets: vi.fn(async () => []),
    getTicket: vi.fn(async () => {
      throw new Error('not supported');
    }),
    cancelTicket: vi.fn(async () => {
      throw new Error('not supported');
    }),
    getQueueStatus: vi.fn(async () => {
      throw new Error('not supported');
    }),
    getNotifications: vi.fn(async () => []),
    callNext: vi.fn(async () => ({ ticket: null })),
    resetDevelopmentData: vi.fn(async () => ({ reset: true as const })),
  };
}

describe('data-sources', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('forwards master data through the injected BFF client', async () => {
    const api = createApi();
    const sources = createAppDataSources({ apiClient: api });

    await sources.masterData.getLocations();
    await sources.masterData.getAreas('loc-1');
    await sources.masterData.getServices('loc-1', 'area-1');
    await sources.masterData.getLocationDocuments('loc-1');
    await sources.masterData.getLocationProcedures('loc-1');

    expect(api.getLocations).toHaveBeenCalledTimes(1);
    expect(api.getAreas).toHaveBeenCalledWith('loc-1', undefined);
    expect(api.getServices).toHaveBeenCalledWith('loc-1', 'area-1', undefined);
    expect(api.getContents).toHaveBeenCalledWith('loc-1', undefined);
    expect(api.getProcedures).toHaveBeenCalledWith('loc-1', undefined);
  });

  it('forwards queue calls through the BFF client', async () => {
    const api = createApi();
    const sources = createAppDataSources({ apiClient: api });

    await sources.queue.getCurrentBooking('loc-1');
    await sources.queue.listBookingHistory('loc-1');
    await sources.queue.getNotifications();

    expect(api.getCurrentBooking).toHaveBeenCalledWith('loc-1', undefined);
    expect(api.listBookingHistory).toHaveBeenCalledWith('loc-1', undefined);
    expect(api.getNotifications).toHaveBeenCalledTimes(1);
  });
});
