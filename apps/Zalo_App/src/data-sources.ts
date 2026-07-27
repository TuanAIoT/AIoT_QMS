import {
  createQmsApiClient,
  type QmsApiClient,
  type QmsAreaDto,
  type QmsLocationDocumentDto,
  type QmsLocationDto,
  type QmsNotificationDto,
  type QmsProcedureDto,
  type QmsQueueStatusDto,
  type QmsServiceDto,
  type QmsServiceCounterDto,
  type QmsTicketDto,
  type QmsTicketStatus,
  type QmsWorkingTimeDto,
} from './qms-api';

export type {
  QmsAreaDto,
  QmsLocationDocumentDto,
  QmsLocationDto,
  QmsNotificationDto,
  QmsProcedureDto,
  QmsQueueStatusDto,
  QmsServiceDto,
  QmsServiceCounterDto,
  QmsTicketDto,
  QmsTicketStatus,
  QmsWorkingTimeDto,
} from './qms-api';
export { QmsApiError } from './qms-api';

export interface MasterDataProvider {
  getLocations(signal?: AbortSignal): Promise<readonly QmsLocationDto[]>;
  getLocation(locationId: string, signal?: AbortSignal): Promise<QmsLocationDto>;
  getAreas(locationId: string, signal?: AbortSignal): Promise<readonly QmsAreaDto[]>;
  getServices(
    locationId: string,
    areaIdOrSignal?: string | AbortSignal,
    signal?: AbortSignal,
  ): Promise<readonly QmsServiceDto[]>;
  getLocationDocuments(locationId?: string, signal?: AbortSignal): Promise<readonly QmsLocationDocumentDto[]>;
  getLocationProcedures(locationId: string, signal?: AbortSignal): Promise<readonly QmsProcedureDto[]>;
  getWorkingTimes(locationId?: string, signal?: AbortSignal): Promise<readonly QmsWorkingTimeDto[]>;
  getServiceCounters(locationId?: string, signal?: AbortSignal): Promise<readonly QmsServiceCounterDto[]>;
}

export interface QueueProvider {
  createBooking(
    request: { readonly locationId: string; readonly serviceId: string; readonly customerName: string; readonly userId: string;},
    signal?: AbortSignal,
  ): Promise<QmsTicketDto>;
  getBookingStatus(request: { readonly locationId: string; readonly ticketId: string }, signal?: AbortSignal): Promise<QmsTicketDto>;
  getCurrentBooking(locationId: string, signal?: AbortSignal): Promise<QmsTicketDto | null>;
  listBookingHistory(locationId: string, signal?: AbortSignal): Promise<readonly QmsTicketDto[]>;
  listTickets(
    request?: { readonly locationId?: string; readonly status?: QmsTicketStatus },
    signal?: AbortSignal,
  ): Promise<readonly QmsTicketDto[]>;
  getTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto>;
  cancelTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto>;
  getQueueStatus(locationId: string, signal?: AbortSignal): Promise<QmsQueueStatusDto>;
  getNotifications(signal?: AbortSignal): Promise<readonly QmsNotificationDto[]>;
  callNext(locationId?: string, signal?: AbortSignal): Promise<{ readonly ticket: QmsTicketDto | null }>;
  resetDevelopmentData(signal?: AbortSignal): Promise<{ readonly reset: true }>;
}

export interface AppDataSources {
  readonly masterData: MasterDataProvider;
  readonly queue: QueueProvider;
}

export interface CreateAppDataSourcesOptions {
  readonly apiClient?: QmsApiClient;
  readonly baseUrl?: string;
  readonly masterDataBaseUrl?: string;
  readonly fetchImplementation?: typeof fetch;
}

class BffMasterDataProvider implements MasterDataProvider {
  constructor(private readonly client: QmsApiClient) {}

  getLocations(signal?: AbortSignal): Promise<readonly QmsLocationDto[]> {
    return this.client.getLocations(signal);
  }

  getLocation(locationId: string, signal?: AbortSignal): Promise<QmsLocationDto> {
    return this.client.getLocation(locationId, signal);
  }

  getAreas(locationId: string, signal?: AbortSignal): Promise<readonly QmsAreaDto[]> {
    return this.client.getAreas(locationId, signal);
  }

  getServices(
    locationId: string,
    areaIdOrSignal?: string | AbortSignal,
    signal?: AbortSignal,
  ): Promise<readonly QmsServiceDto[]> {
    return this.client.getServices(locationId, areaIdOrSignal, signal);
  }

  getLocationDocuments(locationId?: string, signal?: AbortSignal): Promise<readonly QmsLocationDocumentDto[]> {
    return this.client.getContents(locationId, signal);
  }

  getLocationProcedures(locationId: string, signal?: AbortSignal): Promise<readonly QmsProcedureDto[]> {
    return this.client.getProcedures(locationId, signal);
  }

  getWorkingTimes(locationId?: string, signal?: AbortSignal): Promise<readonly QmsWorkingTimeDto[]> {
    return this.client.getWorkingTimes(locationId, signal);
  }

  getServiceCounters(locationId?: string, signal?: AbortSignal): Promise<readonly QmsServiceCounterDto[]> {
    return this.client.getServiceCounters(locationId, signal);
  }
}

class BffQueueProvider implements QueueProvider {
  constructor(private readonly client: QmsApiClient) {}

  createBooking(
    request: { readonly locationId: string; readonly serviceId: string; readonly customerName: string; readonly userId: string; },
    signal?: AbortSignal,
  ): Promise<QmsTicketDto> {
    return this.client.createBooking(request, signal);
  }

  getBookingStatus(request: { readonly locationId: string; readonly ticketId: string }, signal?: AbortSignal): Promise<QmsTicketDto> {
    return this.client.getBookingStatus(request, signal);
  }

  getCurrentBooking(locationId: string, signal?: AbortSignal): Promise<QmsTicketDto | null> {
    return this.client.getCurrentBooking(locationId, signal);
  }

  listBookingHistory(locationId: string, signal?: AbortSignal): Promise<readonly QmsTicketDto[]> {
    return this.client.listBookingHistory(locationId, signal);
  }

  listTickets(
    request?: { readonly locationId?: string; readonly status?: QmsTicketStatus },
    signal?: AbortSignal,
  ): Promise<readonly QmsTicketDto[]> {
    return this.client.listTickets(request, signal);
  }

  getTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto> {
    return this.client.getTicket(ticketId, signal);
  }

  cancelTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto> {
    return this.client.cancelTicket(ticketId, signal);
  }

  getQueueStatus(locationId: string, signal?: AbortSignal): Promise<QmsQueueStatusDto> {
    return this.client.getQueueStatus(locationId, signal);
  }

  getNotifications(signal?: AbortSignal): Promise<readonly QmsNotificationDto[]> {
    return this.client.getNotifications(signal);
  }

  callNext(locationId?: string, signal?: AbortSignal): Promise<{ readonly ticket: QmsTicketDto | null }> {
    return this.client.callNext(locationId, signal);
  }

  resetDevelopmentData(signal?: AbortSignal): Promise<{ readonly reset: true }> {
    return this.client.resetDevelopmentData(signal);
  }
}

export function createAppDataSources(options: CreateAppDataSourcesOptions = {}): AppDataSources {
  const baseUrl = options.masterDataBaseUrl ?? options.baseUrl;
  const client = options.apiClient ?? createQmsApiClient(baseUrl, options.fetchImplementation);
  return {
    masterData: new BffMasterDataProvider(client),
    queue: new BffQueueProvider(client),
  };
}
