export interface QmsLocationDto {
  readonly locationId: string;
  readonly organizationId?: string;
  readonly organizationCode?: string;
  readonly locationName: string;
  readonly address: string;
  readonly logoUrl?: string | null;
  readonly hotline?: string | null;
  readonly email?: string | null;
  readonly website?: string | null;
}

export interface QmsAreaDto {
  readonly areaId: string;
  readonly areaName: string;
  readonly locationId: string;
}

export interface QmsServiceDto {
  readonly serviceId: string;
  readonly backendServiceId?: string;
  readonly serviceName: string;
  readonly serviceCode: string;
  readonly areaId: string;
  readonly areaName?: string | null;
  readonly locationId: string;
  readonly description: string | null;
  readonly bookingEnabled: boolean;
}

export type QmsDocumentType = 'LINK' | 'PDF' | 'TEXT';

export interface QmsLocationDocumentDto {
  readonly documentId: string;
  readonly documentCode?: string;
  readonly title: string;
  readonly description: string | null;
  readonly documentType: QmsDocumentType;
  readonly url: string | null;
  readonly content: string | null;
  readonly mediaContent?: string | null;
  readonly updatedAt: string;
  readonly organizationId?: string;
  readonly organizationCode?: string;
  readonly organizationName?: string;
}

export type QmsProcedureStatus = 'ACTIVE' | 'INACTIVE';

export interface QmsProcedureDto {
  readonly procedureId: string;
  readonly procedureName: string;
  readonly description: string | null;
  readonly locationId: string;
  readonly organizationId?: string;
  readonly organizationCode?: string;
  readonly organizationName?: string;
  readonly status: QmsProcedureStatus;
  readonly qrContent: string | null;
  readonly updatedAt: string;
}

export interface QmsWorkingTimeDto {
  readonly workingTimeId: string;
  readonly locationId: string;
  readonly locationName: string;
  readonly dayOfWeek: string;
  readonly openTime: string | null;
  readonly closeTime: string | null;
  readonly isClosed: boolean;
}

export interface QmsServiceCounterDto {
  readonly serviceCounterId: string;
  readonly counterObjectId?: string;
  readonly counterId: string;
  readonly counterName: string;
  readonly locationId: string;
  readonly organizationId?: string;
  readonly organizationCode?: string;
  readonly locationName: string;
  readonly serviceId: string | null;
  readonly serviceCode?: string | null;
  readonly serviceName: string | null;
  readonly startNumber: number | null;
  readonly description?: string | null;
  readonly status: 'OPEN' | 'CLOSED';
}

export interface QmsDeviceDto {
  readonly deviceId: string;
  readonly deviceName: string;
  readonly locationId: string | null;
  readonly locationName: string | null;
  readonly status: string | null;
}

export type QmsTicketStatus =
  | 'WAITING'
  | 'CALLING'
  | 'CALLED'
  | 'SERVING'
  | 'FINISHED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'UNKNOWN';

export interface QmsPreviousWaitingTicketDto {
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly status: QmsTicketStatus;

  readonly counterId?: string;
  readonly counterObjectId?: string;
  readonly counterName?: string;

  readonly priorityLevel?: number;
  readonly createdAt?: string;
}

export interface QmsTicketDto {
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

  readonly status: QmsTicketStatus;

  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checkInExpiresAt: string;

  readonly qrPayload: string;
  readonly canCancel: boolean;

  readonly counterId?: string;
  readonly counterObjectId?: string;
  readonly counterName?: string;

  readonly currentNumber?: string | number;
  readonly waitingCount?: number;
  readonly priorityLevel?: number;

  readonly mockUserId?: string;
  readonly userId?: string;

  /**
   * Số điện thoại chỉ được lưu trong React session.
   * Backend hiện chưa nhận field này trong POST /zaloapp/ticket.
   */
  readonly submittedPhoneNumber?: string;

  /**
   * Các phiếu đang chờ trước phiếu hiện tại.
   * DTO này không chứa customerName, customerDob hoặc description.
   */
  readonly previousWaitingTickets: readonly QmsPreviousWaitingTicketDto[];
}

export interface QmsQueueTicketDto {
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly serviceName: string;
}

export interface QmsCounterDto {
  readonly counterId: string;
  readonly counterName: string;
  readonly serviceId: string;
  readonly serviceName: string;
  readonly status: 'OPEN' | 'CLOSED';
  readonly currentTicket: QmsQueueTicketDto | null;
  readonly nextTicket: QmsQueueTicketDto | null;
  readonly waitingCount: number;
  readonly waitingTickets: readonly QmsQueueTicketDto[];
  readonly updatedAt: string;
}

export interface QmsQueueStatusDto {
  readonly locationId: string;
  readonly locationName: string;
  readonly updatedAt: string;
  readonly counters: readonly QmsCounterDto[];
}

export type QmsNotificationReason = 'NEAR_TURN_QUEUE' | 'NEAR_TURN_TIME' | 'CALLED';
export type QmsNotificationStatus = 'SENT';

export interface QmsNotificationDto {
  readonly notificationId: string;
  readonly ticketId: string;
  readonly ticketNumber: string;
  readonly locationId: string;
  readonly locationName: string;
  readonly recipientUserId: string;
  readonly aheadCount?: number;
  readonly message: string;
  readonly reason: QmsNotificationReason;
  readonly status: QmsNotificationStatus;
  readonly createdAt: string;
}

export interface QmsMasterDataApiClient {
  getLocations(signal?: AbortSignal): Promise<readonly QmsLocationDto[]>;
  getLocation(locationId: string, signal?: AbortSignal): Promise<QmsLocationDto>;
  getAreas(locationId: string, signal?: AbortSignal): Promise<readonly QmsAreaDto[]>;
  getServices(locationId: string, areaIdOrSignal?: string | AbortSignal, signal?: AbortSignal): Promise<readonly QmsServiceDto[]>;
  getService(locationId: string, serviceId: string, signal?: AbortSignal): Promise<QmsServiceDto>;
  getContents(locationId?: string, signal?: AbortSignal): Promise<readonly QmsLocationDocumentDto[]>;
  getContent(contentId: string, signal?: AbortSignal): Promise<QmsLocationDocumentDto>;
  getProcedures(locationId: string, signal?: AbortSignal): Promise<readonly QmsProcedureDto[]>;
  getWorkingTimes(locationId?: string, signal?: AbortSignal): Promise<readonly QmsWorkingTimeDto[]>;
  getServiceCounters(locationId?: string, signal?: AbortSignal): Promise<readonly QmsServiceCounterDto[]>;
  getDevices(locationId?: string, signal?: AbortSignal): Promise<readonly QmsDeviceDto[]>;
}

export interface QmsApiClient extends QmsMasterDataApiClient {
  createBooking(
  request: {
    readonly locationId: string;
    readonly serviceId: string;
    readonly customerName: string;
    readonly userId: string;
  },
  signal?: AbortSignal,
): Promise<QmsTicketDto>;
  getBookingStatus(request: { readonly locationId: string; readonly ticketId: string }, signal?: AbortSignal): Promise<QmsTicketDto>;
  getCurrentBooking(locationId: string, signal?: AbortSignal): Promise<QmsTicketDto | null>;
  listBookingHistory(locationId: string, signal?: AbortSignal): Promise<readonly QmsTicketDto[]>;
  listTickets(request?: { readonly locationId?: string; readonly status?: QmsTicketStatus }, signal?: AbortSignal): Promise<readonly QmsTicketDto[]>;
  getTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto>;
  cancelTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto>;
  getQueueStatus(locationId: string, signal?: AbortSignal): Promise<QmsQueueStatusDto>;
  getNotifications(signal?: AbortSignal): Promise<readonly QmsNotificationDto[]>;
  callNext(locationId?: string, signal?: AbortSignal): Promise<{ readonly ticket: QmsTicketDto | null }>;
  resetDevelopmentData(signal?: AbortSignal): Promise<{ readonly reset: true }>;
}

export class QmsApiError extends Error {
  constructor(
    readonly kind: 'CONFIGURATION_ERROR' | 'REQUEST_ABORTED' | 'NETWORK_ERROR' | 'HTTP_ERROR' | 'INVALID_RESPONSE',
    message: string,
    readonly status?: number,
    readonly serverCode?: string,
  ) {
    super(message);
    this.name = 'QmsApiError';
  }
}

interface RequestOptions {
  readonly method?: 'GET' | 'POST';
  readonly signal?: AbortSignal | undefined;
  readonly query?: Readonly<Record<string, string | undefined>> | undefined;
  readonly body?: unknown;
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function trimText(value: string): string {
  return value.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function extractItems(value: unknown): readonly unknown[] {
  if (isRecord(value) && Array.isArray(value.items)) {
    return value.items;
  }
  throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu danh mục không hợp lệ.');
}

function normalizeList(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (isRecord(value) && Array.isArray(value.items)) {
    return value.items;
  }
  throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu danh mục không hợp lệ.');
}

function isDeletedRecord(value: unknown): boolean {
  return isRecord(value) && value.deleted === true;
}

function isActiveServiceRecord(value: unknown): boolean {
  if (!isRecord(value) || !('status' in value)) {
    return true;
  }
  return value.status === 1 || value.status === '1' || value.status === true || value.status === 'ACTIVE';
}

function isActiveRecord(value: unknown): boolean {
  if (!isRecord(value) || !('status' in value)) {
    return true;
  }
  return value.status === 1 || value.status === '1' || value.status === true || value.status === 'ACTIVE';
}

function getRelationRecord(value: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const relation = value[key];
  return isRecord(relation) ? relation : null;
}

function getOrganizationId(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return readRelationText(value, ['organizationId', 'organization'], 'organization', ['_id', 'id', 'organizationId', 'idOrg']);
}

function matchesOrganization(value: unknown, organizationId: string | undefined): boolean {
  if (!hasText(organizationId)) {
    return true;
  }
  return getOrganizationId(value) === organizationId.trim();
}

function hasActiveNestedService(value: unknown): boolean {
  if (!isRecord(value)) {
    return true;
  }
  const service = getRelationRecord(value, 'service');
  return service === null ? true : isActiveServiceRecord(service);
}

function isAbsoluteHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveBackendAssetUrl(value: string | undefined): string | null {
  if (!hasText(value)) {
    return null;
  }
  if (isAbsoluteHttpUrl(value)) {
    return value;
  }
  if (value.startsWith('/')) {
    return joinUrl(getQmsApiBaseUrl(), value);
  }
  return null;
}

function dedupeServices(services: readonly QmsServiceDto[]): readonly QmsServiceDto[] {
  const seen = new Set<string>();
  const result: QmsServiceDto[] = [];
  for (const service of services) {
    const key = `${service.serviceCode.trim() || service.serviceId.trim()}::${service.serviceName.trim()}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(service);
  }
  return result;
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim().length === 0) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new QmsApiError('INVALID_RESPONSE', 'BFF trả về JSON không hợp lệ.', response.status);
  }
}

function parseEnvelope(value: unknown): unknown {
  if (!isRecord(value)) {
    throw new QmsApiError('INVALID_RESPONSE', 'BFF trả về dữ liệu không hợp lệ.');
  }
  if (typeof value.ok === 'boolean') {
    if (value.ok === true) {
      return value.data;
    }
    const error = isRecord(value.error) ? value.error : {};
    const code = hasText(error.code) ? error.code : 'BFF_ERROR';
    const message = hasText(error.message) ? error.message : 'Không tải được dữ liệu.';
    const kind = code === 'BACKEND_NOT_SUPPORTED' || code === 'BACKEND_FORBIDDEN' ? 'CONFIGURATION_ERROR' : 'HTTP_ERROR';
    throw new QmsApiError(kind, message, undefined, code);
  }
  if ('data' in value) {
    return value.data;
  }
  throw new QmsApiError('INVALID_RESPONSE', 'BFF trả về envelope thiếu data.');
}

function requireRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new QmsApiError('INVALID_RESPONSE', message);
  }
  return value;
}

function readText(value: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const candidate = value[key];
    if (hasText(candidate)) {
      return trimText(candidate);
    }
  }
  return undefined;
}

function readRelationText(value: Record<string, unknown>, scalarKeys: readonly string[], relationKey: string, relationKeys: readonly string[]): string | undefined {
  const scalar = readText(value, scalarKeys);
  if (scalar !== undefined) {
    return scalar;
  }
  const relation = value[relationKey];
  if (isRecord(relation)) {
    return readText(relation, relationKeys);
  }
  return hasText(relation) ? trimText(relation) : undefined;
}

function parseLocation(value: unknown): QmsLocationDto {
  const item = requireRecord(value, 'Dữ liệu đơn vị không hợp lệ.');
  const organizationId = readText(item, ['organizationId', '_id', 'id']);
  const organizationCode = readText(item, ['organizationCode', 'idOrg', 'locationId']);
  const locationId = organizationCode ?? organizationId;
  const locationName = readText(item, ['locationName', 'name', 'title']);
  if (!hasText(locationId) || !hasText(locationName)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu đơn vị không hợp lệ.');
  }
  return {
    locationId,
    ...(organizationId === undefined ? {} : { organizationId }),
    ...(organizationCode === undefined ? {} : { organizationCode }),
    locationName,
    address: readText(item, ['address', 'organizationAddress', 'locationAddress', 'fullAddress']) ?? '',
    logoUrl: readText(item, ['logoUrl', 'logo', 'imageUrl']) ?? null,
    hotline: readText(item, ['hotline', 'phone', 'telephone']) ?? null,
    email: readText(item, ['email']) ?? null,
    website: readText(item, ['website', 'url']) ?? null,
  };
}

function parseService(value: unknown): QmsServiceDto {
  const item = requireRecord(value, 'Dữ liệu dịch vụ không hợp lệ.');
  const backendServiceId = readText(item, ['_id', 'id', 'serviceId']);
  const serviceCode = readText(item, ['idService', 'serviceCode', 'code', 'serviceNo']);
  const serviceId = backendServiceId;
  const serviceName = readText(item, ['serviceName', 'name', 'title']);
  if (!hasText(serviceId) || !hasText(serviceName)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu dịch vụ không hợp lệ.');
  }
  return {
    serviceId,
    ...(backendServiceId === undefined ? {} : { backendServiceId }),
    serviceName,
    serviceCode: serviceCode ?? serviceId,
    areaId: readText(item, ['areaId', 'serviceGroupId', 'serviceTypeId', 'categoryId']) ?? '',
    areaName: readText(item, ['areaName', 'serviceGroupName', 'serviceTypeName', 'categoryName']) ?? null,
    locationId: readRelationText(item, ['locationId', 'organizationId', 'idOrg'], 'organization', ['idOrg', 'organizationId', 'locationId', '_id', 'id']) ?? '',
    description: readText(item, ['description', 'summary', 'note']) ?? null,
    bookingEnabled: typeof item.bookingEnabled === 'boolean' ? item.bookingEnabled : true,
  };
}

function parseDocument(value: unknown): QmsLocationDocumentDto {
  const item = requireRecord(value, 'Dữ liệu tài liệu không hợp lệ.');
  const documentId = readText(item, ['documentId', 'contentId', 'idContent', '_id', 'id']);
  const documentCode = readText(item, ['contentCode', 'idContent', 'code']);
  const title = readText(item, ['title', 'name', 'contentName']);
  if (!hasText(documentId) || !hasText(title)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu tài liệu không hợp lệ.');
  }
  const mediaContent = readText(item, ['mediaContent', 'url']);
  const organization = getRelationRecord(item, 'organization');
  const resolvedUrl = resolveBackendAssetUrl(mediaContent) ?? resolveBackendAssetUrl(readText(item, ['url']) ?? '');
  const type = item.documentType === 'LINK' || item.documentType === 'PDF' || item.documentType === 'TEXT' ? item.documentType : 'TEXT';
  return {
    documentId,
    ...(documentCode === undefined ? {} : { documentCode }),
    title,
    description: readText(item, ['description', 'summary', 'note']) ?? null,
    documentType: type,
    url: resolvedUrl,
    content: hasText(item.content) ? trimText(item.content) : null,
    mediaContent: mediaContent ?? null,
    updatedAt: hasText(item.updatedAt) ? trimText(item.updatedAt) : '',
    ...(organization === null ? {} : {
      organizationId: readText(organization, ['_id', 'id', 'organizationId']) ?? '',
      organizationCode: readText(organization, ['idOrg', 'organizationCode']) ?? '',
      organizationName: readText(organization, ['name', 'organizationName']) ?? '',
    }),
  };
}

function parseProcedure(value: unknown): QmsProcedureDto {
  const item = requireRecord(value, 'Dữ liệu thủ tục không hợp lệ.');
  const procedureId = readText(item, ['procedureId', 'idProcedure', '_id', 'id']);
  const procedureName = readText(item, ['procedureName', 'name', 'title']);
  if (!hasText(procedureId) || !hasText(procedureName)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu thủ tục không hợp lệ.');
  }
  const organization = getRelationRecord(item, 'organization');
  return {
    procedureId,
    procedureName,
    description: readText(item, ['description', 'summary', 'note']) ?? null,
    locationId: readRelationText(item, ['locationId', 'organizationId', 'idOrg'], 'organization', ['_id', 'id', 'organizationId', 'idOrg', 'locationId']) ?? '',
    ...(organization === null ? {} : {
      organizationId: readText(organization, ['_id', 'id', 'organizationId']) ?? '',
      organizationCode: readText(organization, ['idOrg', 'organizationCode']) ?? '',
      organizationName: readText(organization, ['name', 'organizationName']) ?? '',
    }),
    status: item.status === 'ACTIVE' || item.status === 1 || item.status === '1' ? 'ACTIVE' : 'INACTIVE',
    qrContent: hasText(item.qrContent) ? trimText(item.qrContent) : null,
    updatedAt: hasText(item.updatedAt) ? trimText(item.updatedAt) : '',
  };
}

function parseWorkingTime(value: unknown): QmsWorkingTimeDto {
  const item = requireRecord(value, 'Dữ liệu giờ làm việc không hợp lệ.');
  const workingTimeId = readText(item, ['workingTimeId', 'idWorkingTime', '_id', 'id']);
  if (!hasText(workingTimeId)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu giờ làm việc không hợp lệ.');
  }
  return {
    workingTimeId,
    locationId: readRelationText(item, ['locationId', 'organizationId', 'idOrg'], 'organization', ['idOrg', 'organizationId', 'locationId', '_id', 'id']) ?? '',
    locationName: hasText(item.locationName) ? trimText(item.locationName) : '',
    dayOfWeek: hasText(item.dayOfWeek) ? trimText(item.dayOfWeek) : '',
    openTime: hasText(item.openTime) ? trimText(item.openTime) : null,
    closeTime: hasText(item.closeTime) ? trimText(item.closeTime) : null,
    isClosed: typeof item.isClosed === 'boolean' ? item.isClosed : false,
  };
}

function parseServiceCounter(value: unknown): QmsServiceCounterDto {
  const item = requireRecord(value, 'Dữ liệu quầy không hợp lệ.');
  const counterObjectId = readText(item, ['_id', 'id', 'counterObjectId']);
  const counterId = readText(item, ['idCounter', 'counterId', 'serviceCounterId']);
  const serviceCounterId = counterObjectId ?? counterId;
  const counterName = readText(item, ['counterName', 'name', 'title']);
  if (!hasText(serviceCounterId) || !hasText(counterName)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu quầy không hợp lệ.');
  }
  const organization = getRelationRecord(item, 'organization');
  const service = getRelationRecord(item, 'service');
  const serviceId = service === null ? readText(item, ['serviceId']) : readText(service, ['_id', 'id', 'serviceId']);
  const serviceCode = service === null ? readText(item, ['idService', 'serviceCode']) : readText(service, ['idService', 'serviceCode', 'code']);
  const startNumber = typeof item.startNumber === 'number' && Number.isFinite(item.startNumber) ? item.startNumber : null;
  return {
    serviceCounterId,
    ...(counterObjectId === undefined ? {} : { counterObjectId }),
    counterId: counterId ?? serviceCounterId,
    counterName,
    locationId: organization === null ? readText(item, ['locationId', 'organizationId']) ?? '' : readText(organization, ['_id', 'id', 'organizationId']) ?? '',
    ...(organization === null ? {} : {
      organizationId: readText(organization, ['_id', 'id', 'organizationId']) ?? '',
      organizationCode: readText(organization, ['idOrg', 'organizationCode']) ?? '',
    }),
    locationName: organization === null ? hasText(item.locationName) ? trimText(item.locationName) : '' : readText(organization, ['name', 'organizationName']) ?? '',
    serviceId: serviceId ?? null,
    serviceCode: serviceCode ?? null,
    serviceName: readRelationText(item, ['serviceName'], 'service', ['serviceName', 'name', 'title']) ?? null,
    startNumber,
    description: readText(item, ['description']) ?? null,
    status: item.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
  };
}

function parseDevice(value: unknown): QmsDeviceDto {
  const item = requireRecord(value, 'Dữ liệu thiết bị không hợp lệ.');
  if (!hasText(item.deviceId) || !hasText(item.deviceName)) {
    throw new QmsApiError('INVALID_RESPONSE', 'Dữ liệu thiết bị không hợp lệ.');
  }
  return {
    deviceId: item.deviceId,
    deviceName: item.deviceName,
    locationId: hasText(item.locationId) ? item.locationId : null,
    locationName: hasText(item.locationName) ? item.locationName : null,
    status: hasText(item.status) ? item.status : null,
  };
}
function parseTicketStatus(value: unknown): QmsTicketStatus {
  if (value === 0 || value === '0') {
    return 'WAITING';
  }

  if (value === 1 || value === '1') {
    return 'CALLING';
  }

  if (value === 2 || value === '2') {
    return 'FINISHED';
  }

  if (value === 3 || value === '3') {
    return 'CANCELLED';
  }

  if (!hasText(value)) {
    return 'UNKNOWN';
  }

  const normalized = value.trim().toUpperCase();

  if (normalized === 'WAITING') {
    return 'WAITING';
  }

  if (
    normalized === 'CALLING' ||
    normalized === 'CALLED' ||
    normalized === 'SERVING'
  ) {
    return 'CALLING';
  }

  if (
    normalized === 'FINISHED' ||
    normalized === 'COMPLETED'
  ) {
    return 'FINISHED';
  }

  if (
    normalized === 'CANCELLED' ||
    normalized === 'CANCELED' ||
    normalized === 'EXPIRED'
  ) {
    return 'CANCELLED';
  }

  return 'UNKNOWN';
}
function parsePreviousWaitingTicket(
  value: unknown,
): QmsPreviousWaitingTicketDto | null {
  if (!isRecord(value)) {
    return null;
  }

  const ticketId = readText(value, [
    'ticketId',
    'idTicket',
    '_id',
    'id',
  ]);

  const ticketNumber =
    typeof value.ticketNumber === 'number' &&
    Number.isFinite(value.ticketNumber)
      ? String(value.ticketNumber)
      : readText(value, ['ticketNumber']);

  if (!hasText(ticketId) || !hasText(ticketNumber)) {
    return null;
  }

  const counter = isRecord(value.serviceCounter)
    ? value.serviceCounter
    : isRecord(value.counter)
      ? value.counter
      : null;

  const counterObjectId =
    counter === null
      ? undefined
      : readText(counter, ['_id', 'id', 'counterObjectId']);

  const counterId =
    counter === null
      ? readText(value, [
          'counterId',
          'serviceCounterId',
        ])
      : readText(counter, [
          'idCounter',
          'counterId',
          'serviceCounterId',
        ]);

  const counterName =
    counter === null
      ? readText(value, ['counterName'])
      : readText(counter, ['name', 'counterName']);

  const priorityLevel =
    typeof value.priorityLevel === 'number' &&
    Number.isFinite(value.priorityLevel)
      ? value.priorityLevel
      : undefined;

  const createdAt = hasText(value.createdAt)
    ? value.createdAt.trim()
    : undefined;

  return {
    ticketId,
    ticketNumber,
    status: parseTicketStatus(value.status),

    ...(counterObjectId === undefined
      ? {}
      : { counterObjectId }),

    ...(counterId === undefined
      ? {}
      : { counterId }),

    ...(counterName === undefined
      ? {}
      : { counterName }),

    ...(priorityLevel === undefined
      ? {}
      : { priorityLevel }),

    ...(createdAt === undefined
      ? {}
      : { createdAt }),
  };
}

function parseTicket(value: unknown): QmsTicketDto {
  const item = requireRecord(
    value,
    'Dữ liệu phiếu không hợp lệ.',
  );

  const ticketId = readText(item, [
    'ticketId',
    'idTicket',
    '_id',
    'id',
  ]);

  if (!hasText(ticketId)) {
    throw new QmsApiError(
      'INVALID_RESPONSE',
      'Dữ liệu phiếu không hợp lệ.',
    );
  }

  const ticketNumber =
    typeof item.ticketNumber === 'number' &&
    Number.isFinite(item.ticketNumber)
      ? String(item.ticketNumber)
      : hasText(item.ticketNumber)
        ? trimText(item.ticketNumber)
        : '';

  const currentNumber =
    typeof item.currentNumber === 'number' ||
    hasText(item.currentNumber)
      ? item.currentNumber
      : undefined;

  const waitingCount =
    typeof item.waitingCount === 'number' &&
    Number.isFinite(item.waitingCount)
      ? item.waitingCount
      : undefined;

  const counter = isRecord(item.serviceCounter)
    ? item.serviceCounter
    : isRecord(item.counter)
      ? item.counter
      : null;

  const organization = isRecord(item.organization)
    ? item.organization
    : null;

  const service = isRecord(item.service)
    ? item.service
    : null;

  const counterObjectId =
    counter === null
      ? undefined
      : readText(counter, [
          '_id',
          'id',
          'counterObjectId',
        ]);

  const counterId = hasText(item.counterId)
    ? trimText(item.counterId)
    : counter === null
      ? undefined
      : readText(counter, [
          'idCounter',
          'counterId',
          'serviceCounterId',
        ]);

  const counterName = hasText(item.counterName)
    ? trimText(item.counterName)
    : counter === null
      ? undefined
      : readText(counter, [
          'name',
          'counterName',
        ]);

  const priorityLevel =
    typeof item.priorityLevel === 'number' &&
    Number.isFinite(item.priorityLevel)
      ? item.priorityLevel
      : undefined;

  const previousWaitingTickets = Array.isArray(
    item.previousWaitingTickets,
  )
    ? item.previousWaitingTickets
        .map(parsePreviousWaitingTicket)
        .filter(
          (
            ticket,
          ): ticket is QmsPreviousWaitingTicketDto =>
            ticket !== null,
        )
        .sort((left, right) => {
          const leftNumber = Number(left.ticketNumber);
          const rightNumber = Number(right.ticketNumber);

          if (
            Number.isFinite(leftNumber) &&
            Number.isFinite(rightNumber) &&
            leftNumber !== rightNumber
          ) {
            return leftNumber - rightNumber;
          }

          if (
            left.priorityLevel !== undefined ||
            right.priorityLevel !== undefined
          ) {
            const priorityDelta =
              (right.priorityLevel ?? 0) -
              (left.priorityLevel ?? 0);

            if (priorityDelta !== 0) {
              return priorityDelta;
            }
          }

          return left.ticketNumber.localeCompare(
            right.ticketNumber,
            'vi-VN',
            {
              numeric: true,
              sensitivity: 'base',
            },
          );
        })
    : [];

  return {
    ticketId,
    ticketNumber,

    locationId: hasText(item.locationId)
      ? trimText(item.locationId)
      : organization === null
        ? ''
        : readText(organization, [
            '_id',
            'id',
            'organizationId',
          ]) ?? '',

    locationName: hasText(item.locationName)
      ? trimText(item.locationName)
      : organization === null
        ? ''
        : readText(organization, [
            'name',
            'locationName',
            'organizationName',
          ]) ?? '',

    areaId: hasText(item.areaId)
      ? trimText(item.areaId)
      : '',

    areaName: hasText(item.areaName)
      ? trimText(item.areaName)
      : '',

    serviceId: hasText(item.serviceId)
      ? trimText(item.serviceId)
      : service === null
        ? ''
        : readText(service, [
            '_id',
            'id',
            'serviceId',
          ]) ?? '',

    serviceName: hasText(item.serviceName)
      ? trimText(item.serviceName)
      : service === null
        ? ''
        : readText(service, [
            'name',
            'serviceName',
          ]) ?? '',

    fullName: hasText(item.fullName)
      ? trimText(item.fullName)
      : hasText(item.customerName)
        ? trimText(item.customerName)
        : '',

    bookingDate: hasText(item.bookingDate)
      ? trimText(item.bookingDate)
      : '',

    bookingTime: hasText(item.bookingTime)
      ? trimText(item.bookingTime)
      : '',

    status: parseTicketStatus(item.status),

    createdAt: hasText(item.createdAt)
      ? trimText(item.createdAt)
      : '',

    updatedAt: hasText(item.updatedAt)
      ? trimText(item.updatedAt)
      : '',

    checkInExpiresAt: hasText(item.checkInExpiresAt)
      ? trimText(item.checkInExpiresAt)
      : '',

    qrPayload: hasText(item.qrPayload)
      ? trimText(item.qrPayload)
      : '',

    canCancel:
      typeof item.canCancel === 'boolean'
        ? item.canCancel
        : false,

    previousWaitingTickets,

    ...(counterObjectId === undefined
      ? {}
      : { counterObjectId }),

    ...(counterId === undefined
      ? {}
      : { counterId }),

    ...(counterName === undefined
      ? {}
      : { counterName }),

    ...(currentNumber === undefined
      ? {}
      : { currentNumber }),

    ...(waitingCount === undefined
      ? {}
      : { waitingCount }),

    ...(priorityLevel === undefined
      ? {}
      : { priorityLevel }),
  };
}

function backendNotSupported(): never {
  throw new QmsApiError('CONFIGURATION_ERROR', 'Chức năng đang được cập nhật.', 501, 'BACKEND_NOT_SUPPORTED');
}

void [parseWorkingTime, parseDevice];

class BffQmsApiClient implements QmsApiClient {
  private readonly timeoutMs = 10_000;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly baseUrl: string, fetchImplementation: typeof fetch = globalThis.fetch.bind(globalThis)) {
    this.fetchImpl = fetchImplementation;
  }

  async getLocations(signal?: AbortSignal): Promise<readonly QmsLocationDto[]> {
    return this.requestCollection('/zaloapp/organizations', parseLocation, signal);
  }

  async getLocation(locationId: string, signal?: AbortSignal): Promise<QmsLocationDto> {
    const locations = await this.getLocations(signal);
    const location = locations.find((item) => item.locationId === locationId || item.organizationId === locationId || item.organizationCode === locationId);
    if (location === undefined) {
      throw new QmsApiError('HTTP_ERROR', 'Không tìm thấy đơn vị.', 404, 'LOCATION_NOT_FOUND');
    }
    return location;
  }

  async getAreas(locationId: string, signal?: AbortSignal): Promise<readonly QmsAreaDto[]> {
    void locationId;
    void signal;
    return [];
  }

  async getServices(locationId: string, areaIdOrSignal?: string | AbortSignal, signal?: AbortSignal): Promise<readonly QmsServiceDto[]> {
    const areaId = typeof areaIdOrSignal === 'string' ? areaIdOrSignal : undefined;
    const requestSignal = typeof areaIdOrSignal === 'string' ? signal : areaIdOrSignal;
    const raw = normalizeList(await this.requestJson('/zaloapp/services', { signal: requestSignal, query: { organizationId: locationId, areaId } }));
    return dedupeServices(raw.filter((item) => !isDeletedRecord(item) && isActiveServiceRecord(item)).map(parseService));
  }

  async getService(locationId: string, serviceId: string, signal?: AbortSignal): Promise<QmsServiceDto> {
    const services = await this.getServices(locationId, signal);
    const service = services.find((item) => item.serviceId === serviceId);
    if (service === undefined) {
      throw new QmsApiError('HTTP_ERROR', 'Không tìm thấy dịch vụ.', 404, 'SERVICE_NOT_FOUND');
    }
    return service;
  }

  async getContents(locationId?: string, signal?: AbortSignal): Promise<readonly QmsLocationDocumentDto[]> {
    return this.requestPaginatedCollection('/contents', parseDocument, signal, undefined, locationId);
  }

  async getContent(contentId: string, signal?: AbortSignal): Promise<QmsLocationDocumentDto> {
    const contents = await this.getContents(undefined, signal);
    const content = contents.find((item) => item.documentId === contentId);
    if (content === undefined) {
      throw new QmsApiError('HTTP_ERROR', 'Không tìm thấy tài liệu.', 404, 'CONTENT_NOT_FOUND');
    }
    return content;
  }

  async getProcedures(locationId: string, signal?: AbortSignal): Promise<readonly QmsProcedureDto[]> {
    return this.requestPaginatedCollection('/procedures', parseProcedure, signal, undefined, locationId);
  }

  async getWorkingTimes(locationId?: string, signal?: AbortSignal): Promise<readonly QmsWorkingTimeDto[]> {
    void locationId;
    void signal;
    return backendNotSupported();
  }

  async getServiceCounters(locationId?: string, signal?: AbortSignal): Promise<readonly QmsServiceCounterDto[]> {
    const collator = new Intl.Collator('vi-VN', { numeric: true, sensitivity: 'base' });
    return [...await this.requestPaginatedCollection('/service-counters', parseServiceCounter, signal, undefined, locationId, hasActiveNestedService)]
      .sort((left, right) => collator.compare(left.counterName, right.counterName) || left.serviceCounterId.localeCompare(right.serviceCounterId));
  }

  async getDevices(locationId?: string, signal?: AbortSignal): Promise<readonly QmsDeviceDto[]> {
    void locationId;
    void signal;
    return backendNotSupported();
  }

  async createBooking(
    request: {
      readonly locationId: string;
      readonly serviceId: string;
      readonly customerName: string;
      readonly userId: string;
    },
    signal?: AbortSignal,
  ): Promise<QmsTicketDto> {
    const rawTicket = parseTicket(
      await this.requestJson(
        '/zaloapp/ticket',
        {
          method: 'POST',
          body: {
            customerName:
              request.customerName,
            serviceId:
              request.serviceId,
            organizationId:
              request.locationId,
            // Tạm thời chưa gửi vì backend
            // chưa hỗ trợ trường userId.
            // userId: request.userId,
          },
          signal,
        },
      ),
    );

    console.debug(
      '[QMS] TICKET CUSTOMER_NAME',
      {
        submittedLength:
          request.customerName.trim().length,
        returnedLength:
          rawTicket.fullName.trim().length,
      },
    );

    return hasText(rawTicket.fullName)
      ? rawTicket
      : {
          ...rawTicket,
          fullName:
            request.customerName.trim(),
        };
  }

  async getBookingStatus(request: { readonly locationId: string; readonly ticketId: string }, signal?: AbortSignal): Promise<QmsTicketDto> {
    return parseTicket(await this.requestJson('/zaloapp/ticket-status', { method: 'POST', body: { ticketId: request.ticketId, organizationId: request.locationId }, signal }));
  }

  async getCurrentBooking(locationId: string, signal?: AbortSignal): Promise<QmsTicketDto | null> {
    void locationId;
    void signal;
    return backendNotSupported();
  }

  async listBookingHistory(locationId: string, signal?: AbortSignal): Promise<readonly QmsTicketDto[]> {
    void locationId;
    void signal;
    return backendNotSupported();
  }

  async listTickets(request: { readonly locationId?: string; readonly status?: QmsTicketStatus } = {}, signal?: AbortSignal): Promise<readonly QmsTicketDto[]> {
    void request;
    void signal;
    return backendNotSupported();
  }

  async getTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto> {
    void ticketId;
    void signal;
    return backendNotSupported();
  }

  async cancelTicket(ticketId: string, signal?: AbortSignal): Promise<QmsTicketDto> {
    void ticketId;
    void signal;
    return backendNotSupported();
  }

  async getQueueStatus(locationId: string, signal?: AbortSignal): Promise<QmsQueueStatusDto> {
    void locationId;
    void signal;
    return backendNotSupported();
  }

  async getNotifications(signal?: AbortSignal): Promise<readonly QmsNotificationDto[]> {
    void signal;
    return backendNotSupported();
  }

  async callNext(locationId?: string, signal?: AbortSignal): Promise<{ readonly ticket: QmsTicketDto | null }> {
    void locationId;
    void signal;
    return backendNotSupported();
  }

  async resetDevelopmentData(signal?: AbortSignal): Promise<{ readonly reset: true }> {
    void signal;
    return backendNotSupported();
  }

  private async requestCollection<T>(path: string, parser: (value: unknown) => T, signal?: AbortSignal, query?: Readonly<Record<string, string | undefined>>): Promise<readonly T[]> {
    return normalizeList(await this.requestJson(path, { signal, query })).filter((item) => !isDeletedRecord(item)).map(parser);
  }

  private async requestPaginatedCollection<T>(
    path: string,
    parser: (value: unknown) => T,
    signal?: AbortSignal,
    query?: Readonly<Record<string, string | undefined>>,
    organizationId?: string,
    extraFilter: (value: unknown) => boolean = () => true,
  ): Promise<readonly T[]> {
    return extractItems(await this.requestJson(path, { signal, query }))
      .filter((item) => !isDeletedRecord(item) && isActiveRecord(item) && matchesOrganization(item, organizationId) && extraFilter(item))
      .map(parser);
  }

  private async requestJson(path: string, options: RequestOptions = {}): Promise<unknown> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    const abort = (): void => controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    try {
      const url = new URL(joinUrl(this.baseUrl, path));
      for (const [key, value] of Object.entries(options.query ?? {})) {
        if (hasText(value)) {
          url.searchParams.set(key, value);
        }
      }
      console.debug('[QMS] REQUEST', options.method ?? 'GET', url.pathname + url.search, 'via BFF');
      const init: RequestInit = {
        method: options.method ?? 'GET',
        headers: { Accept: 'application/json', ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        signal: controller.signal,
      };
      if (options.body !== undefined) {
        init.body = JSON.stringify(options.body);
      }
      const response = await this.fetchImpl(url.toString(), init);
      const parsed = await readJsonResponse(response);
      if (!response.ok) {
        try {
          parseEnvelope(parsed);
        } catch (error) {
          if (error instanceof QmsApiError) {
            throw new QmsApiError(error.kind, error.message, response.status, error.serverCode);
          }
        }
        throw new QmsApiError('HTTP_ERROR', 'Không tải được dữ liệu.', response.status);
      }
      return parseEnvelope(parsed);
    } catch (error) {
      if (error instanceof QmsApiError) {
        throw error;
      }
      if (controller.signal.aborted || options.signal?.aborted === true) {
        throw new QmsApiError('REQUEST_ABORTED', 'Yêu cầu đã bị hủy.');
      }
      throw new QmsApiError('NETWORK_ERROR', error instanceof Error ? error.message : 'Không tải được dữ liệu.');
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', abort);
    }
  }
}

export function getQmsApiBaseUrl(): string {
  return import.meta.env.VITE_QMS_API_BASE_URL ?? 'http://127.0.0.1:3003';
}

export function createQmsApiClient(baseUrl = getQmsApiBaseUrl(), fetchImplementation?: typeof fetch): QmsApiClient {
  return new BffQmsApiClient(baseUrl, fetchImplementation);
}
