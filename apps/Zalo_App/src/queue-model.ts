export type PublicQueueTicketStatus = 'WAITING' | 'CALLING' | 'FINISHED' | 'CANCELLED' | 'UNKNOWN';

export interface QueueServiceLike {
  readonly serviceId?: string | null;
  readonly serviceName?: string | null;
  readonly _id?: string | null;
  readonly idService?: string | null;
  readonly name?: string | null;
}

export interface QueueCounterLike {
  readonly serviceCounterId?: string;
  readonly counterObjectId?: string;
  readonly counterId?: string;
  readonly idCounter?: string;
  readonly _id?: string;
  readonly locationId?: string;
  readonly counterName?: string;
  readonly name?: string;
  readonly serviceId?: string | null;
  readonly serviceName?: string | null;
  readonly startNumber?: number;
  readonly service?: unknown;
}

export interface QueueTicketLike {
  readonly ticketId: string;
  readonly ticketNumber?: string | number | null;
  readonly status?: unknown;
  readonly priorityLevel?: number;
  readonly serviceCounter?: unknown;
  readonly serviceCounterId?: string | null;
  readonly counterId?: string | null;
  readonly counter?: unknown;
  readonly createdAt?: string;
}

export interface PublicQueueTicket {
  readonly ticketId: string;
  readonly ticketNumber: number | null;
  readonly status: PublicQueueTicketStatus;
  readonly priorityLevel: number;
  readonly counterId: string | null;
  readonly createdAt?: string;
}

export interface PublicQueueCounter {
  readonly counterKey: string;
  readonly counterAliases: readonly string[];
  readonly counterId: string;
  readonly counterObjectId?: string;
  readonly counterName: string;
  readonly serviceId: string | null;
  readonly serviceName: string | null;
  readonly services: readonly QueueCounterService[];
  readonly startNumber: number;
  readonly callingTickets: readonly PublicQueueTicket[];
  readonly waitingTickets: readonly PublicQueueTicket[];
  readonly finishedTickets: readonly PublicQueueTicket[];
  readonly cancelledTickets: readonly PublicQueueTicket[];
}

export interface QueueCounterService {
  readonly serviceId: string;
  readonly serviceName: string;
}

export interface GroupedQueue {
  readonly counters: readonly PublicQueueCounter[];
  readonly unassignedTickets: readonly PublicQueueTicket[];
}

const collator = new Intl.Collator('vi-VN', { numeric: true, sensitivity: 'base' });

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function trimText(value: string): string {
  return value.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown, keys: readonly string[]): string | null {
  if (!isRecord(value)) {
    return null;
  }
  for (const key of keys) {
    const candidate = value[key];
    if (hasText(candidate)) {
      return trimText(candidate);
    }
  }
  return null;
}

function serviceAliases(service: QueueServiceLike): readonly string[] {
  return [service.serviceId, service.idService, service._id].filter(hasText).map(trimText);
}

function resolveService(serviceValue: unknown, services: readonly QueueServiceLike[]): { readonly serviceId: string | null; readonly serviceName: string | null } {
  const directServiceId = hasText(serviceValue) ? trimText(serviceValue) : readString(serviceValue, ['serviceId', 'idService', '_id', 'id']);
  const directServiceName = readString(serviceValue, ['serviceName', 'name', 'title']);
  const matchedService = directServiceId === null ? undefined : services.find((service) => serviceAliases(service).includes(directServiceId));
  return {
    serviceId: readString(serviceValue, ['idService', 'serviceId']) ?? matchedService?.serviceId ?? matchedService?.idService ?? directServiceId,
    serviceName: directServiceName ?? matchedService?.serviceName ?? matchedService?.name ?? null,
  };
}

function ticketCounterAliases(ticket: QueueTicketLike): readonly string[] {
  return [
    ticket.serviceCounterId,
    ticket.counterId,
    readString(ticket.serviceCounter, ['_id', 'idCounter', 'counterId', 'serviceCounterId', 'id']),
    hasText(ticket.serviceCounter) ? trimText(ticket.serviceCounter) : null,
    readString(ticket.counter, ['_id', 'idCounter', 'counterId', 'serviceCounterId', 'id']),
  ].filter(hasText).map(trimText);
}

function toTicketNumber(value: string | number | null | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (hasText(value)) {
    const match = value.match(/\d+/);
    if (match !== null) {
      const parsed = Number(match[0]);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

export function normalizeQueueTicketStatus(status: unknown): PublicQueueTicketStatus {
  if (status === 0 || status === '0') {
    return 'WAITING';
  }
  if (status === 1 || status === '1') {
    return 'CALLING';
  }
  if (status === 2 || status === '2') {
    return 'FINISHED';
  }
  if (status === 3 || status === '3') {
    return 'CANCELLED';
  }
  if (!hasText(status)) {
    return 'UNKNOWN';
  }
  const normalized = status.trim().toUpperCase();
  if (normalized === 'WAITING') {
    return 'WAITING';
  }
  if (normalized === 'CALLING' || normalized === 'CALLED' || normalized === 'SERVING') {
    return 'CALLING';
  }
  if (normalized === 'FINISHED' || normalized === 'COMPLETED') {
    return 'FINISHED';
  }
  if (normalized === 'CANCELLED' || normalized === 'CANCELED' || normalized === 'EXPIRED') {
    return 'CANCELLED';
  }
  return 'UNKNOWN';
}

export function getTicketStatusLabel(status: unknown): string {
  const normalized = normalizeQueueTicketStatus(status);
  if (normalized === 'WAITING') {
    return 'Đang chờ';
  }
  if (normalized === 'CALLING') {
    return 'Đang gọi';
  }
  if (normalized === 'FINISHED') {
    return 'Đã hoàn thành';
  }
  if (normalized === 'CANCELLED') {
    return 'Đã hủy';
  }
  return 'Chưa xác định';
}

function compareTickets(left: PublicQueueTicket, right: PublicQueueTicket): number {
  const priorityDelta = right.priorityLevel - left.priorityLevel;
  if (priorityDelta !== 0) {
    return priorityDelta;
  }
  const leftNumber = left.ticketNumber;
  const rightNumber = right.ticketNumber;
  if (leftNumber !== null && rightNumber !== null && leftNumber !== rightNumber) {
    return leftNumber - rightNumber;
  }
  if (leftNumber === null && rightNumber !== null) {
    return 1;
  }
  if (leftNumber !== null && rightNumber === null) {
    return -1;
  }
  return collator.compare(left.createdAt ?? '', right.createdAt ?? '');
}

function compareCounters(left: PublicQueueCounter, right: PublicQueueCounter): number {
  const naturalId = collator.compare(left.counterId, right.counterId);
  if (naturalId !== 0) {
    return naturalId;
  }
  const naturalName = collator.compare(left.counterName, right.counterName);
  if (naturalName !== 0) {
    return naturalName;
  }
  return collator.compare(left.counterObjectId ?? '', right.counterObjectId ?? '');
}

function compareServices(left: QueueCounterService, right: QueueCounterService): number {
  const idCompare = collator.compare(left.serviceId, right.serviceId);
  return idCompare !== 0 ? idCompare : collator.compare(left.serviceName, right.serviceName);
}

function normalizeKey(value: string): string {
  return value.trim().toLocaleLowerCase('vi-VN');
}

function getCounterPublicId(counter: QueueCounterLike): string {
  return counter.serviceCounterId ?? counter.idCounter ?? counter.counterId ?? counter._id ?? counter.counterObjectId ?? '';
}

function getCounterObjectId(counter: QueueCounterLike): string | undefined {
  if (hasText(counter.counterObjectId)) {
    return trimText(counter.counterObjectId);
  }
  if (hasText(counter._id)) {
    return trimText(counter._id);
  }
  return undefined;
}

function getCounterName(counter: QueueCounterLike, counterId: string): string {
  return counter.counterName ?? counter.name ?? counterId;
}

function getCounterKey(counter: QueueCounterLike, fallbackIndex: number): string {
  const objectId = counter.counterObjectId ?? counter._id;
  if (hasText(objectId)) {
    return `object:${normalizeKey(objectId)}`;
  }
  const publicId = counter.idCounter ?? counter.serviceCounterId ?? counter.counterId;
  if (hasText(publicId)) {
    return `${hasText(counter.locationId) ? normalizeKey(counter.locationId) : 'location'}:${normalizeKey(publicId)}`;
  }
  const name = counter.counterName ?? counter.name;
  return hasText(name) ? `name:${normalizeKey(name)}:${fallbackIndex}` : `unknown:${fallbackIndex}`;
}

function toCounterServices(counter: QueueCounterLike, services: readonly QueueServiceLike[]): readonly QueueCounterService[] {
  const service = resolveService(counter.service ?? counter.serviceId, services);
  const serviceId = counter.serviceId ?? service.serviceId;
  const serviceName = counter.serviceName ?? service.serviceName;
  if (!hasText(serviceId) || !hasText(serviceName)) {
    return [];
  }
  return [{ serviceId: trimText(serviceId), serviceName: trimText(serviceName) }];
}

function toPublicCounter(counter: QueueCounterLike, services: readonly QueueServiceLike[], fallbackIndex: number): PublicQueueCounter {
  const counterId = getCounterPublicId(counter);
  const counterObjectId = getCounterObjectId(counter);
  const resolvedService = resolveService(counter.service ?? counter.serviceId, services);
  const counterServices = toCounterServices(counter, services);
  const firstService = counterServices[0];
  return {
    counterKey: getCounterKey(counter, fallbackIndex),
    counterAliases: [],
    counterId,
    ...(counterObjectId === undefined ? {} : { counterObjectId }),
    counterName: getCounterName(counter, counterId),
    serviceId: firstService?.serviceId ?? counter.serviceId ?? resolvedService.serviceId ?? null,
    serviceName: firstService?.serviceName ?? null,
    services: counterServices,
    startNumber: typeof counter.startNumber === 'number' && Number.isFinite(counter.startNumber) ? counter.startNumber : 0,
    callingTickets: [],
    waitingTickets: [],
    finishedTickets: [],
    cancelledTickets: [],
  };
}

function counterAliases(counter: PublicQueueCounter): readonly string[] {
  return [counter.counterId, counter.counterObjectId].filter(hasText).map(trimText);
}

function mergeCounterRecords(counters: readonly QueueCounterLike[], services: readonly QueueServiceLike[]): readonly PublicQueueCounter[] {
  const groups = new Map<string, {
    counter: PublicQueueCounter;
    aliases: Set<string>;
    services: Map<string, QueueCounterService>;
  }>();

  for (const [index, rawCounter] of counters.entries()) {
    const publicCounter = toPublicCounter(rawCounter, services, index);
    if (!hasText(publicCounter.counterId) && !hasText(publicCounter.counterName)) {
      continue;
    }
    const existing = groups.get(publicCounter.counterKey);
    const serviceEntries = publicCounter.services;
    if (existing === undefined) {
      groups.set(publicCounter.counterKey, {
        counter: { ...publicCounter, counterAliases: counterAliases(publicCounter) },
        aliases: new Set(counterAliases(publicCounter)),
        services: new Map(serviceEntries.map((service) => [normalizeKey(service.serviceId), service])),
      });
      continue;
    }
    for (const alias of counterAliases(publicCounter)) {
      existing.aliases.add(alias);
    }
    for (const service of serviceEntries) {
      existing.services.set(normalizeKey(service.serviceId), service);
    }
    existing.counter = {
      ...existing.counter,
      ...(existing.counter.counterObjectId === undefined && publicCounter.counterObjectId !== undefined ? { counterObjectId: publicCounter.counterObjectId } : {}),
      startNumber: existing.counter.startNumber || publicCounter.startNumber,
    };
  }

  return Array.from(groups.values()).map((group) => {
    const mergedServices = Array.from(group.services.values()).sort(compareServices);
    const firstService = mergedServices[0];
    return {
      ...group.counter,
      counterAliases: Array.from(group.aliases),
      services: mergedServices,
      serviceId: firstService?.serviceId ?? group.counter.serviceId,
      serviceName: firstService?.serviceName ?? null,
    };
  }).sort(compareCounters);
}

function toPublicTicket(ticket: QueueTicketLike): PublicQueueTicket {
  const aliases = ticketCounterAliases(ticket);
  const priorityLevel = typeof ticket.priorityLevel === 'number' && Number.isFinite(ticket.priorityLevel) ? ticket.priorityLevel : 0;
  return {
    ticketId: ticket.ticketId,
    ticketNumber: toTicketNumber(ticket.ticketNumber),
    status: normalizeQueueTicketStatus(ticket.status),
    priorityLevel,
    counterId: aliases[0] ?? null,
    ...(hasText(ticket.createdAt) ? { createdAt: ticket.createdAt } : {}),
  };
}

export function groupQueueByCounters(
  counters: readonly QueueCounterLike[],
  tickets: readonly QueueTicketLike[],
  services: readonly QueueServiceLike[] = [],
): GroupedQueue {
  const groups = mergeCounterRecords(counters, services);
  const aliasesByCounterKey = new Map<string, Set<string>>();
  for (const group of groups) {
    aliasesByCounterKey.set(group.counterKey, new Set(group.counterAliases));
  }
  const mutableGroups = groups.map((group) => ({
    ...group,
    callingTickets: [] as PublicQueueTicket[],
    waitingTickets: [] as PublicQueueTicket[],
    finishedTickets: [] as PublicQueueTicket[],
    cancelledTickets: [] as PublicQueueTicket[],
  }));
  const unassignedTickets: PublicQueueTicket[] = [];

  for (const ticket of tickets) {
    const publicTicket = toPublicTicket(ticket);
    const ticketAliases = ticketCounterAliases(ticket);
    const group = mutableGroups.find((candidate) => {
      const aliases = aliasesByCounterKey.get(candidate.counterKey) ?? new Set<string>();
      return ticketAliases.some((alias) => aliases.has(alias));
    });
    if (group === undefined) {
      unassignedTickets.push(publicTicket);
      continue;
    }
    if (publicTicket.status === 'CALLING') {
      group.callingTickets.push(publicTicket);
    } else if (publicTicket.status === 'WAITING') {
      group.waitingTickets.push(publicTicket);
    } else if (publicTicket.status === 'FINISHED') {
      group.finishedTickets.push(publicTicket);
    } else if (publicTicket.status === 'CANCELLED') {
      group.cancelledTickets.push(publicTicket);
    }
  }

  return {
    counters: mutableGroups.map((group) => ({
      ...group,
      callingTickets: group.callingTickets.sort(compareTickets),
      waitingTickets: group.waitingTickets.sort(compareTickets),
      finishedTickets: group.finishedTickets.sort(compareTickets),
      cancelledTickets: group.cancelledTickets.sort(compareTickets),
    })),
    unassignedTickets: unassignedTickets
      .filter((ticket) => ticket.status === 'CALLING' || ticket.status === 'WAITING')
      .sort(compareTickets),
  };
}

