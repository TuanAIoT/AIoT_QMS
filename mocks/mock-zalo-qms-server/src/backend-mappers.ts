function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function trimText(value: string): string {
  return value.trim();
}

function getString(value: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const candidate = value[key];
    if (hasText(candidate)) {
      return trimText(candidate);
    }
  }
  return undefined;
}

function getNullableString(value: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const candidate = value[key];
    if (candidate === null) {
      return null;
    }
    if (hasText(candidate)) {
      return trimText(candidate);
    }
  }
  return null;
}

function getNestedRecord(value: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> | undefined {
  for (const key of keys) {
    const candidate = value[key];
    if (isRecord(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function getRelatedString(value: Record<string, unknown>, scalarKeys: readonly string[], relationKeys: readonly string[], relationScalarKeys: readonly string[]): string | undefined {
  const scalar = getString(value, scalarKeys);
  if (scalar !== undefined) {
    return scalar;
  }
  const relation = getNestedRecord(value, relationKeys);
  if (relation !== undefined) {
    return getString(relation, relationScalarKeys);
  }
  for (const key of relationKeys) {
    const candidate = value[key];
    if (hasText(candidate)) {
      return trimText(candidate);
    }
  }
  return undefined;
}

function getBoolean(value: Record<string, unknown>, keys: readonly string[], fallback: boolean): boolean {
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'boolean') {
      return candidate;
    }
  }
  return fallback;
}

function getNumber(value: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      return candidate;
    }
    if (hasText(candidate)) {
      const parsed = Number(candidate);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

function getDateTimeText(value: Record<string, unknown>): string {
  return getString(value, ['updatedAt', 'modifiedAt', 'calledAt', 'servedAt', 'completedAt', 'createdAt']) ?? '';
}

function getStringArray(value: Record<string, unknown>, keys: readonly string[]): readonly string[] {
  for (const key of keys) {
    const candidate = value[key];
    if (Array.isArray(candidate)) {
      return candidate.filter(hasText).map(trimText);
    }
    if (hasText(candidate)) {
      return [trimText(candidate)];
    }
  }
  return [];
}

export function normalizeBackendList(value: unknown): readonly Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.filter(isRecord);
  }
  if (isRecord(value) && Array.isArray(value.items)) {
    return value.items.filter(isRecord);
  }
  if (isRecord(value) && Array.isArray(value.results)) {
    return value.results.filter(isRecord);
  }
  if (isRecord(value) && Array.isArray(value.data)) {
    return value.data.filter(isRecord);
  }
  return [];
}

export function mapOrganizationToLocation(value: Record<string, unknown>) {
  const locationId = getString(value, ['locationId', 'organizationId', 'idOrg', 'id', '_id']);
  const locationName = getString(value, ['locationName', 'organizationName', 'name', 'title']);
  if (!hasText(locationId) || !hasText(locationName)) {
    return null;
  }
  return {
    locationId,
    locationName,
    address: getString(value, ['address', 'organizationAddress', 'locationAddress', 'fullAddress']) ?? '',
    logoUrl: getNullableString(value, ['logoUrl', 'logo', 'imageUrl']),
    hotline: getNullableString(value, ['hotline', 'phone', 'telephone']),
    email: getNullableString(value, ['email']),
    website: getNullableString(value, ['website', 'url']),
  };
}

export function mapService(value: Record<string, unknown>, fallbackLocationId?: string) {
  const serviceId = getString(value, ['serviceId', 'idService', 'id', '_id']);
  const serviceName = getString(value, ['serviceName', 'name', 'title']);
  const locationId = fallbackLocationId ?? getRelatedString(value, ['locationId', 'organizationId', 'idOrg'], ['organization'], ['idOrg', 'organizationId', 'locationId', 'id', '_id']);
  if (!hasText(serviceId) || !hasText(serviceName)) {
    return null;
  }
  return {
    serviceId,
    serviceName,
    serviceCode: getString(value, ['serviceCode', 'code', 'serviceNo']) ?? serviceId,
    areaId: getString(value, ['areaId', 'serviceGroupId', 'serviceTypeId', 'categoryId']) ?? '',
    areaName: getNullableString(value, ['areaName', 'serviceGroupName', 'serviceTypeName', 'categoryName']),
    locationId: locationId ?? '',
    description: getNullableString(value, ['description', 'summary', 'note']),
    bookingEnabled: getBoolean(value, ['bookingEnabled', 'isBookable', 'enabled'], true),
  };
}

export function getServiceAliases(value: Record<string, unknown>): readonly string[] {
  const aliases = [
    getString(value, ['serviceId', 'idService', 'id', '_id']),
    getString(value, ['idService']),
    getString(value, ['_id']),
    getString(value, ['id']),
    getString(value, ['serviceCode', 'code']),
  ].filter((item): item is string => item !== undefined);
  return Array.from(new Set(aliases));
}

export function mapContentToDocument(value: Record<string, unknown>) {
  const documentId = getString(value, ['documentId', 'contentId', 'idContent', 'id', '_id']);
  const title = getString(value, ['title', 'name', 'contentName']);
  if (!hasText(documentId) || !hasText(title)) {
    return null;
  }
  const rawType = getString(value, ['documentType', 'type', 'contentType']);
  const url = getNullableString(value, ['url', 'link', 'documentUrl', 'fileUrl']);
  const type = rawType === 'PDF' || rawType === 'LINK' || rawType === 'TEXT'
    ? rawType
    : url?.toLowerCase().endsWith('.pdf') === true
      ? 'PDF'
      : url !== null
        ? 'LINK'
        : 'TEXT';
  return {
    documentId,
    title,
    description: getNullableString(value, ['description', 'summary', 'note']),
    documentType: type,
    url,
    content: getNullableString(value, ['content', 'body', 'text', 'html']),
    updatedAt: getString(value, ['updatedAt', 'modifiedAt', 'createdAt']) ?? '',
  };
}

export function mapProcedure(value: Record<string, unknown>, fallbackLocationId?: string) {
  const procedureId = getString(value, ['procedureId', 'idProcedure', 'id', '_id']);
  const procedureName = getString(value, ['procedureName', 'name', 'title']);
  const locationId = fallbackLocationId ?? getOrganizationRelation(value);
  if (!hasText(procedureId) || !hasText(procedureName) || !hasText(locationId)) {
    return null;
  }
  return {
    procedureId,
    procedureName,
    description: getNullableString(value, ['description', 'summary', 'note']),
    locationId,
    status: value.status === 1 || value.status === '1' || value.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
    qrContent: getNullableString(value, ['qrContent', 'qrCode', 'qrData']),
    updatedAt: getString(value, ['updatedAt', 'modifiedAt', 'createdAt']) ?? '',
  };
}

export function mapLimitCounter(value: Record<string, unknown>, fallbackLocationId?: string) {
  const limitCounterId = getString(value, ['limitCounterId', 'idLimitCounter', 'id', '_id']);
  const locationId = getRelatedString(value, ['locationId', 'organizationId', 'idOrg'], ['organization'], ['idOrg', 'organizationId', 'locationId', 'id', '_id']) ?? fallbackLocationId;
  if (!hasText(limitCounterId) || !hasText(locationId)) {
    return null;
  }
  return {
    limitCounterId,
    locationId,
    serviceId: getRelatedString(value, ['serviceId', 'idService'], ['service'], ['serviceId', 'idService', 'id', '_id']) ?? null,
    typeLimit: getNullableString(value, ['typeLimit', 'limitType', 'type']),
    dateOfWeek: getStringArray(value, ['dateOfWeek', 'daysOfWeek', 'weekdays']),
    startTime: getNullableString(value, ['startTime', 'fromTime']),
    endTime: getNullableString(value, ['endTime', 'toTime']),
    issueDate: getNullableString(value, ['issueDate', 'effectiveDate', 'startDate']),
    expiredDate: getNullableString(value, ['expiredDate', 'expireDate', 'endDate']),
    maxTicket: getNumber(value, ['maxTicket', 'maxTickets', 'limit', 'quantity']),
    description: getNullableString(value, ['description', 'summary', 'note']),
  };
}

export function mapSurvey(value: Record<string, unknown>, fallbackLocationId?: string) {
  const surveyId = getString(value, ['surveyId', 'idSurvey', 'id', '_id']);
  const surveyName = getString(value, ['surveyName', 'name', 'title']);
  const locationId = getRelatedString(value, ['locationId', 'organizationId', 'idOrg'], ['organization'], ['idOrg', 'organizationId', 'locationId', 'id', '_id']) ?? fallbackLocationId;
  if (!hasText(surveyId) || !hasText(surveyName) || !hasText(locationId)) {
    return null;
  }
  const rawQuestions = value.questions;
  return {
    surveyId,
    surveyName,
    description: getNullableString(value, ['description', 'summary', 'note']),
    locationId,
    status: value.status === 1 || value.status === '1' || value.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
    questions: Array.isArray(rawQuestions) ? rawQuestions.filter(isRecord) : [],
    updatedAt: getString(value, ['updatedAt', 'modifiedAt', 'createdAt']) ?? '',
  };
}

export function mapWorkingTime(value: Record<string, unknown>, fallbackLocationId?: string) {
  const workingTimeId = getString(value, ['workingTimeId', 'idWorkingTime', 'id', '_id']);
  const locationId = fallbackLocationId ?? getRelatedString(value, ['locationId', 'organizationId', 'idOrg'], ['organization'], ['idOrg', 'organizationId', 'locationId', 'id', '_id']);
  if (!hasText(workingTimeId) || !hasText(locationId)) {
    return null;
  }
  return {
    workingTimeId,
    locationId,
    locationName: getRelatedString(value, ['locationName', 'organizationName'], ['organization'], ['locationName', 'organizationName', 'name']) ?? '',
    dayOfWeek: getString(value, ['dayOfWeek', 'weekday', 'day']) ?? '',
    openTime: getNullableString(value, ['openTime', 'startTime', 'fromTime']),
    closeTime: getNullableString(value, ['closeTime', 'endTime', 'toTime']),
    isClosed: getBoolean(value, ['isClosed', 'closed'], false),
  };
}

function getServiceFromList(serviceId: string | null | undefined, services: readonly Record<string, unknown>[]) {
  if (!hasText(serviceId)) {
    return null;
  }
  return services.find((service) => getServiceAliases(service).includes(serviceId)) ?? null;
}

export function mapServiceCounter(value: Record<string, unknown>, fallbackLocationId?: string, services: readonly Record<string, unknown>[] = []) {
  const serviceCounterId = getString(value, ['serviceCounterId', 'counterId', 'idCounter', 'id', '_id']);
  const counterObjectId = getString(value, ['_id', 'id']);
  const counterName = getString(value, ['counterName', 'name', 'title']);
  const locationId = fallbackLocationId ?? getRelatedString(value, ['locationId', 'organizationId', 'idOrg'], ['organization'], ['idOrg', 'organizationId', 'locationId', 'id', '_id']);
  if (!hasText(serviceCounterId) || !hasText(counterName) || !hasText(locationId)) {
    return null;
  }
  const serviceRelation = getNestedRecord(value, ['service']);
  const serviceId = getRelatedString(value, ['serviceId', 'idService'], ['service'], ['serviceId', 'idService', 'id', '_id']) ?? null;
  const service = getServiceFromList(serviceId, services);
  const serviceName = getString(value, ['serviceName'])
    ?? (serviceRelation === undefined ? undefined : getString(serviceRelation, ['serviceName', 'name', 'title']))
    ?? (service === null ? undefined : getString(service, ['serviceName', 'name', 'title']));
  return {
    serviceCounterId,
    ...(hasText(counterObjectId) ? { counterObjectId } : {}),
    counterName,
    locationId,
    locationName: getRelatedString(value, ['locationName', 'organizationName'], ['organization'], ['locationName', 'organizationName', 'name']) ?? '',
    serviceId: getString(value, ['idService', 'serviceId']) ?? (service === null ? serviceId : (getString(service, ['idService', 'serviceId']) ?? serviceId)),
    serviceName: serviceName ?? null,
    startNumber: getNumber(value, ['startNumber']) ?? 0,
    status: getString(value, ['status']) === 'CLOSED' ? 'CLOSED' : 'OPEN',
  };
}

export function hasOrganizationRelation(value: Record<string, unknown>, locationId: string): boolean {
  const related = getOrganizationRelation(value);
  return related === undefined || related === trimText(locationId);
}

export function getOrganizationRelation(value: Record<string, unknown>): string | undefined {
  return getRelatedString(value, ['locationId', 'organizationId', 'idOrg'], ['organization'], ['idOrg', 'organizationId', 'locationId', 'id', '_id']);
}

export function getOrganizationAliases(value: Record<string, unknown>): readonly string[] {
  const aliases = [
    getString(value, ['locationId', 'organizationId', 'idOrg', 'id', '_id']),
    getString(value, ['idOrg']),
    getString(value, ['_id']),
    getString(value, ['id']),
    getString(value, ['organizationId']),
    getString(value, ['locationId']),
  ].filter((item): item is string => item !== undefined);
  return Array.from(new Set(aliases));
}

export function hasOrganizationAliasRelation(value: Record<string, unknown>, aliases: ReadonlySet<string>): boolean {
  const related = getOrganizationRelation(value);
  return related === undefined || aliases.has(related);
}

function getRelatedName(value: Record<string, unknown>, scalarKeys: readonly string[], relationKeys: readonly string[]): string {
  return getRelatedString(value, scalarKeys, relationKeys, ['name', 'serviceName', 'organizationName', 'title']) ?? '';
}

function getStatus(value: Record<string, unknown>): string {
  const numericStatus = getNumber(value, ['status', 'state']);
  if (numericStatus === 0) {
    return 'WAITING';
  }
  if (numericStatus === 1) {
    return 'CALLING';
  }
  if (numericStatus === 2) {
    return 'FINISHED';
  }
  if (numericStatus === 3) {
    return 'CANCELLED';
  }
  const status = getString(value, ['status', 'state']);
  if (status === undefined) {
    return 'WAITING';
  }
  const normalized = status.toUpperCase();
  if (normalized === 'CALLED' || normalized === 'SERVING') {
    return 'CALLING';
  }
  if (normalized === 'COMPLETED') {
    return 'FINISHED';
  }
  if (normalized === 'EXPIRED') {
    return 'CANCELLED';
  }
  return ['WAITING', 'CALLING', 'FINISHED', 'CANCELLED'].includes(normalized) ? normalized : 'UNKNOWN';
}

export function mapBackendTicket(
  value: Record<string, unknown>,
  context: {
    readonly locationId: string;
    readonly locationName?: string;
    readonly serviceId?: string;
    readonly serviceName?: string;
    readonly customerName?: string;
  },
) {
  const ticketId = getString(value, ['ticketId', 'idTicket', 'bookingId', 'id', '_id']);
  if (!hasText(ticketId)) {
    return null;
  }
  const ticketNumber = getString(value, ['ticketNumber', 'number', 'ticketNo', 'code']) ?? '';
  const serviceId = context.serviceId ?? getRelatedString(value, ['serviceId', 'idService'], ['service'], ['idService', 'serviceId', 'id', '_id']) ?? '';
  const serviceName = context.serviceName ?? getRelatedName(value, ['serviceName'], ['service']);
  const locationName = context.locationName ?? getRelatedName(value, ['locationName', 'organizationName'], ['organization']);
  const fullName = context.customerName ?? getString(value, ['customerName', 'fullName', 'name']) ?? '';
  const createdAt = getString(value, ['createdAt']) ?? '';
  const updatedAt = getDateTimeText(value);
  const currentNumber = getString(value, ['currentNumber', 'currentTicketNumber', 'servingNumber']) ?? getNumber(value, ['currentNumber', 'currentTicketNumber', 'servingNumber']) ?? undefined;
  const waitingCount = getNumber(value, ['waitingCount', 'waiting', 'queueLength']) ?? undefined;
  const counterName = getRelatedName(value, ['counterName'], ['counter']);
  const counterId = getRelatedString(value, ['counterId', 'serviceCounterId', 'idCounter'], ['counter', 'serviceCounter'], ['idCounter', 'counterId', 'serviceCounterId', 'id', '_id']);
  const priorityLevel = getNumber(value, ['priorityLevel']) ?? undefined;
  return {
    ticketId,
    ticketNumber,
    locationId: context.locationId,
    locationName,
    areaId: '',
    areaName: '',
    serviceId,
    serviceName,
    fullName,
    bookingDate: '',
    bookingTime: '',
    status: getStatus(value),
    createdAt,
    updatedAt,
    checkInExpiresAt: '',
    qrPayload: '',
    canCancel: false,
    ...(hasText(counterId) ? { counterId } : {}),
    ...(currentNumber === undefined ? {} : { currentNumber }),
    ...(waitingCount === undefined ? {} : { waitingCount }),
    ...(hasText(counterName) ? { counterName } : {}),
    ...(priorityLevel === undefined ? {} : { priorityLevel }),
  };
}

export function mapBackendTicketStatus(
  value: Record<string, unknown>,
  context: {
    readonly ticketId: string;
    readonly locationId: string;
    readonly locationName?: string;
  },
) {
  const mapped = mapBackendTicket(value, {
    locationId: context.locationId,
    ...(context.locationName === undefined ? {} : { locationName: context.locationName }),
  });
  if (mapped !== null) {
    return {
      ...mapped,
      ticketId: mapped.ticketId || context.ticketId,
      updatedAt: getDateTimeText(value),
    };
  }
  const ticketNumber = getString(value, ['ticketNumber', 'number', 'ticketNo', 'code']) ?? '';
  const currentNumber = getString(value, ['currentNumber', 'currentTicketNumber', 'servingNumber']) ?? getNumber(value, ['currentNumber', 'currentTicketNumber', 'servingNumber']) ?? undefined;
  const waitingCount = getNumber(value, ['waitingCount', 'waiting', 'queueLength']) ?? undefined;
  const counterName = getRelatedName(value, ['counterName'], ['counter']);
  const counterId = getRelatedString(value, ['counterId', 'serviceCounterId', 'idCounter'], ['counter', 'serviceCounter'], ['idCounter', 'counterId', 'serviceCounterId', 'id', '_id']);
  const priorityLevel = getNumber(value, ['priorityLevel']) ?? undefined;
  return {
    ticketId: context.ticketId,
    ticketNumber,
    locationId: context.locationId,
    locationName: context.locationName ?? '',
    areaId: '',
    areaName: '',
    serviceId: getRelatedString(value, ['serviceId', 'idService'], ['service'], ['idService', 'serviceId', 'id', '_id']) ?? '',
    serviceName: getRelatedName(value, ['serviceName'], ['service']),
    fullName: getString(value, ['customerName', 'fullName', 'name']) ?? '',
    bookingDate: '',
    bookingTime: '',
    status: getStatus(value),
    createdAt: getString(value, ['createdAt']) ?? '',
    updatedAt: getDateTimeText(value),
    checkInExpiresAt: '',
    qrPayload: '',
    canCancel: false,
    ...(hasText(counterId) ? { counterId } : {}),
    ...(currentNumber === undefined ? {} : { currentNumber }),
    ...(waitingCount === undefined ? {} : { waitingCount }),
    ...(hasText(counterName) ? { counterName } : {}),
    ...(priorityLevel === undefined ? {} : { priorityLevel }),
  };
}
