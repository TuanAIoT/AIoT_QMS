import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { BackendClient, BackendClientError } from './backend-client.js';
import { loadBackendConfig } from './backend-config.js';
import {
  getOrganizationAliases,
  getServiceAliases,
  hasOrganizationAliasRelation,
  mapBackendTicket,
  mapBackendTicketStatus,
  mapContentToDocument,
  mapLimitCounter,
  mapOrganizationToLocation,
  mapProcedure,
  mapService,
  mapServiceCounter,
  mapSurvey,
  mapWorkingTime,
  normalizeBackendList,
} from './backend-mappers.js';
import { MockZaloQmsState } from './state.js';

const MAX_BODY_BYTES = 16 * 1024;
const ALLOW_METHODS = 'GET, POST, OPTIONS';
const ALLOW_HEADERS = 'Content-Type, X-QMS-Mock-User-Id, X-Request-ID';
const ORGANIZATIONS_BACKEND_PATH = '/zaloapp/organizations';
const SERVICES_BACKEND_PATH = '/zaloapp/services';
const TICKET_BACKEND_PATH = '/zaloapp/ticket';
const TICKET_STATUS_BACKEND_PATH = '/zaloapp/ticket-status';
const CANONICAL_GET_PATHS = new Set<string>(['/contents', '/procedures']);
const BACKEND_PENDING_MESSAGE = 'Chá»©c nÄƒng Ä‘ang Ä‘Æ°á»£c cáº­p nháº­t.';

export interface MockZaloQmsServerOptions {
  readonly corsOrigins?: readonly string[];
  readonly backendClient?: BackendClient;
}

export interface MockZaloQmsServer {
  readonly state: MockZaloQmsState;
  listen(port?: number, host?: string): Promise<number>;
  close(): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function getText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parsePathSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new BackendClientError(400, 'BACKEND_INVALID_RESPONSE', 'Tham sá»‘ URL khÃ´ng há»£p lá»‡.');
  }
}

function getRecord(value: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const candidate = value[key];
  return isRecord(candidate) ? candidate : null;
}

function describeField(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    return { type: 'string', empty: value.trim().length === 0, length: value.trim().length };
  }
  if (typeof value === 'number') {
    return { type: 'number' };
  }
  if (value === null) {
    return { type: 'null' };
  }
  if (Array.isArray(value)) {
    return { type: 'array', length: value.length };
  }
  if (isRecord(value)) {
    return { type: 'object', keys: Object.keys(value).filter((key) => ['_id', 'id', 'idOrg', 'organizationId', 'locationId', 'name'].includes(key)) };
  }
  return { type: typeof value };
}

function sanitizeProcedureShape(value: Record<string, unknown>): Record<string, unknown> {
  return {
    _id: describeField(value._id),
    idProcedure: describeField(value.idProcedure),
    name: describeField(value.name),
    organization: describeField(value.organization),
    organizationNestedId: describeField(getRecord(value, 'organization')?._id),
    organizationNestedIdOrg: describeField(getRecord(value, 'organization')?.idOrg),
    organizationId: describeField(value.organizationId),
    status: describeField(value.status),
    qrContent: {
      exists: Object.hasOwn(value, 'qrContent'),
      ...describeField(value.qrContent),
    },
  };
}

function sanitizeServiceCounterItem(value: unknown): unknown {
  if (!isRecord(value)) {
    return value;
  }
  const { staff: _staff, device: _device, ...safeValue } = value;
  void [_staff, _device];
  return safeValue;
}

function sanitizeServiceCountersEnvelope(value: unknown): unknown {
  if (!isRecord(value)) {
    return value;
  }
  const data = value.data;
  if (!isRecord(data) || !Array.isArray(data.items)) {
    return value;
  }
  return {
    ...value,
    data: {
      ...data,
      items: data.items.map(sanitizeServiceCounterItem),
    },
  };
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.byteLength;
    if (size > MAX_BODY_BYTES) {
      throw new BackendClientError(413, 'BACKEND_INVALID_RESPONSE', 'Request body quÃ¡ lá»›n.');
    }
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text.trim().length === 0) {
    return {};
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BackendClientError(400, 'BACKEND_INVALID_RESPONSE', 'JSON khÃ´ng há»£p lá»‡.');
  }
}

class NativeMockZaloQmsServer implements MockZaloQmsServer {
  readonly state = new MockZaloQmsState();
  private readonly httpServer: Server;
  private readonly backendClient: BackendClient;
  private readonly corsOrigins: readonly string[];

  constructor(options: MockZaloQmsServerOptions = {}) {
    this.backendClient = options.backendClient ?? new BackendClient(loadBackendConfig());
    this.corsOrigins = options.corsOrigins ?? ['*'];
    void [
      this.proxyDocuments,
      this.proxyProcedures,
      this.proxyLimitCounters,
      this.proxySurveys,
      this.proxyWorkingTimes,
      this.proxyServiceCounters,
    ];
    this.httpServer = createServer((request, response) => {
      void this.handleRequest(request, response);
    });
  }

  listen(port = 0, host = '127.0.0.1'): Promise<number> {
    return new Promise((resolve, reject) => {
      this.httpServer.once('error', reject);
      this.httpServer.listen(port, host, () => {
        this.httpServer.off('error', reject);
        const address = this.httpServer.address() as AddressInfo | null;
        if (address === null) {
          reject(new Error('Mock Zalo QMS Server did not expose a listening address.'));
          return;
        }
        resolve(address.port);
      });
    });
  }

  close(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.httpServer.close((error) => (error === undefined ? resolve() : reject(error)));
    });
  }

  private async handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    this.applyHeaders(request, response);
    try {
      if (request.method === 'OPTIONS') {
        response.writeHead(204);
        response.end();
        return;
      }

      const method = request.method ?? 'GET';
      const url = new URL(request.url ?? '/', 'http://qms-zalo-bff.local');

      if (method === 'GET' && url.pathname === '/health') {
        this.sendRawJson(response, 200, { ok: true });
        return;
      }

      if (method === 'GET' && url.pathname === '/api/zalo/dev/backend-status') {
        this.sendSuccess(response, this.backendClient.getStatus());
        return;
      }

      if (method === 'GET' && url.pathname === ORGANIZATIONS_BACKEND_PATH) {
        await this.mirrorBackend(response, ORGANIZATIONS_BACKEND_PATH, { query: this.queryFromUrl(url) });
        return;
      }

      if (method === 'GET' && url.pathname === SERVICES_BACKEND_PATH) {
        await this.mirrorBackend(response, SERVICES_BACKEND_PATH, { query: this.queryFromUrl(url) });
        return;
      }

      if (method === 'POST' && url.pathname === TICKET_BACKEND_PATH) {
        await this.mirrorBackend(response, TICKET_BACKEND_PATH, { method: 'POST', body: await readJson(request) });
        return;
      }

      if (method === 'POST' && url.pathname === TICKET_STATUS_BACKEND_PATH) {
        await this.mirrorBackend(response, TICKET_STATUS_BACKEND_PATH, { method: 'POST', body: await readJson(request) });
        return;
      }

      if (method === 'GET' && CANONICAL_GET_PATHS.has(url.pathname)) {
        await this.mirrorBackend(response, url.pathname, { query: this.queryFromUrl(url) });
        return;
      }

      if (method === 'GET' && url.pathname === '/service-counters') {
        await this.mirrorBackend(response, url.pathname, {
          query: this.queryFromUrl(url),
          transform: sanitizeServiceCountersEnvelope,
        });
        return;
      }

      if (method === 'GET' && url.pathname === '/api/zalo/locations') {
        const data = await this.proxyList('/api/zalo/locations', ORGANIZATIONS_BACKEND_PATH, mapOrganizationToLocation, 'organizations');
        this.sendSuccess(response, data);
        return;
      }

      const locationMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)$/);
      if (method === 'GET' && locationMatch?.[1] !== undefined) {
        await this.handleLocationDetail(response, parsePathSegment(locationMatch[1]));
        return;
      }

      const areasMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/areas$/);
      if (method === 'GET' && areasMatch?.[1] !== undefined) {
        this.sendSuccess(response, []);
        return;
      }

      if (method === 'GET' && url.pathname === '/api/zalo/services') {
        const locationId = url.searchParams.get('locationId') ?? undefined;
        const services = await this.proxyServices(locationId, url.searchParams.get('areaId') ?? undefined);
        this.sendSuccess(response, services);
        return;
      }

      const servicesMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/services$/);
      if (method === 'GET' && servicesMatch?.[1] !== undefined) {
        const locationId = parsePathSegment(servicesMatch[1]);
        const services = await this.proxyServices(locationId, url.searchParams.get('areaId') ?? undefined);
        this.sendSuccess(response, services);
        return;
      }

      const documentsMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/documents$/);
      if (method === 'GET' && documentsMatch?.[1] !== undefined) {
        this.sendBackendNotSupported(response);
        return;
      }

      const proceduresMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/procedures$/);
      if (method === 'GET' && proceduresMatch?.[1] !== undefined) {
        this.sendBackendNotSupported(response);
        return;
      }

      const limitCountersMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/limit-counters$/);
      if (method === 'GET' && limitCountersMatch?.[1] !== undefined) {
        this.sendBackendNotSupported(response);
        return;
      }

      const surveysMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/surveys$/);
      if (method === 'GET' && surveysMatch?.[1] !== undefined) {
        this.sendBackendNotSupported(response);
        return;
      }

      const workingTimesMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/working-times$/);
      if (method === 'GET' && workingTimesMatch?.[1] !== undefined) {
        this.sendBackendNotSupported(response);
        return;
      }

      const serviceCountersMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/service-counters$/);
      if (method === 'GET' && serviceCountersMatch?.[1] !== undefined) {
        this.sendBackendNotSupported(response);
        return;
      }

      const devicesMatch = url.pathname.match(/^\/api\/zalo\/locations\/([^/]+)\/devices$/);
      if (method === 'GET' && devicesMatch?.[1] !== undefined) {
        this.sendSuccess(response, []);
        return;
      }

      if (method === 'POST' && url.pathname === '/api/zalo/bookings') {
        const booking = await this.createBooking(await readJson(request));
        this.sendSuccess(response, booking, 201);
        return;
      }

      if (method === 'POST' && url.pathname === '/api/zalo/bookings/status') {
        const booking = await this.getBookingStatus(await readJson(request));
        this.sendSuccess(response, booking);
        return;
      }

      if (this.isUnsupportedPublicEndpoint(method, url.pathname)) {
        await readJson(request);
        this.sendBackendNotSupported(response);
        return;
      }

      if (this.isDisabledDevEndpoint(method, url.pathname)) {
        await readJson(request);
        this.sendError(response, 501, 'DEV_MOCK_DISABLED', 'Dev mock mutation Ä‘Ã£ táº¯t trong BFF mode.');
        return;
      }

      if (method === 'POST' && url.pathname === '/api/zalo/dev/reset') {
        this.sendSuccess(response, { reset: true });
        return;
      }

      if (method === 'GET' && (url.pathname === '/api/zalo/dev/notifications' || url.pathname === '/api/zalo/dev/bookings')) {
        this.sendSuccess(response, []);
        return;
      }

      this.sendError(response, 404, 'NOT_FOUND', 'KhÃ´ng tÃ¬m tháº¥y endpoint BFF.');
    } catch (error) {
      if (error instanceof BackendClientError) {
        this.sendBackendError(response, error);
        return;
      }
      console.error('[QMS BFF] INTERNAL_ERROR', error);
      this.sendError(response, 500, 'INTERNAL_ERROR', 'BFF gáº·p lá»—i.');
    }
  }

  private async proxyList<T>(
    publicPath: string,
    backendPath: string,
    mapper: (value: Record<string, unknown>) => T | null,
    mappingName: string,
  ): Promise<readonly T[]> {
    console.info('[QMS BFF] PROXY GET %s -> %s', publicPath, backendPath);
    const raw = await this.backendClient.requestBackend(backendPath);
    const input = normalizeBackendList(raw);
    const output = input.map(mapper).filter((item): item is T => item !== null);
    console.info('[QMS BFF] MAPPING %s input=%d output=%d', mappingName, input.length, output.length);
    return output;
  }

  private async handleLocationDetail(response: ServerResponse, locationId: string): Promise<void> {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s -> %s', locationId, ORGANIZATIONS_BACKEND_PATH);
    try {
      const rawDetail = null;
      if (isRecord(rawDetail)) {
        const mapped = mapOrganizationToLocation(rawDetail);
        if (mapped !== null) {
          this.sendSuccess(response, mapped);
          return;
        }
      }
    } catch (error) {
      if (!(error instanceof BackendClientError) || error.backendStatus !== 404) {
        throw error;
      }
    }
    const locations = await this.proxyList('/api/zalo/locations', ORGANIZATIONS_BACKEND_PATH, mapOrganizationToLocation, 'organizations');
    const found = locations.find((location) => location.locationId === locationId);
    if (found === undefined) {
      this.sendError(response, 404, 'LOCATION_NOT_FOUND', 'KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n vá»‹.');
      return;
    }
    this.sendSuccess(response, found);
  }

  private async proxyServices(locationId: string | undefined, areaId: string | undefined) {
    if (locationId === undefined || locationId.trim().length === 0) {
      throw new BackendClientError(400, 'BACKEND_INVALID_RESPONSE', 'Vui lÃƒÂ²ng chÃ¡Â»Ân Ã„â€˜Ã†Â¡n vÃ¡Â»â€¹ trÃ†Â°Ã¡Â»â€ºc khi tÃ¡ÂºÂ£i dÃ¡Â»â€¹ch vÃ¡Â»Â¥.');
    }
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/services -> %s?organizationId=<organization _id>', locationId, SERVICES_BACKEND_PATH);
    const organization = await this.findBackendOrganization(locationId);
    if (organization === null) {
      throw new BackendClientError(404, 'BACKEND_INVALID_RESPONSE', 'KhÃƒÂ´ng tÃƒÂ¬m thÃ¡ÂºÂ¥y Ã„â€˜Ã†Â¡n vÃ¡Â»â€¹ Ã„â€˜Ã¡Â»Æ’ tÃ¡ÂºÂ£i dÃ¡Â»â€¹ch vÃ¡Â»Â¥.');
    }
    const organizationAliases = new Set(getOrganizationAliases(organization));
    const backendOrganizationId = this.getBackendOrganizationId(organization);
    if (backendOrganizationId === null) {
      throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend trÃ¡ÂºÂ£ vÃ¡Â»Â Ã„â€˜Ã†Â¡n vÃ¡Â»â€¹ thiÃ¡ÂºÂ¿u _id.');
    }
    const raw = await this.backendClient.requestBackend(SERVICES_BACKEND_PATH, { query: { organizationId: backendOrganizationId } });
    const input = normalizeBackendList(raw);
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map((item) => mapService(item, locationId))
      .filter((item): item is NonNullable<ReturnType<typeof mapService>> => item !== null)
      .filter((service) => (areaId === undefined || areaId.length === 0 ? true : service.areaId === areaId));
    console.info('[QMS BFF] MAPPING services input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private async findBackendOrganization(locationId: string): Promise<Record<string, unknown> | null> {
    const rawOrganizations = await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH);
    const organizations = normalizeBackendList(rawOrganizations);
    return organizations.find((organization) => getOrganizationAliases(organization).includes(locationId)) ?? null;
  }

  private getBackendOrganizationId(organization: Record<string, unknown>): string | null {
    const id = organization._id;
    return hasText(id) ? id.trim() : null;
  }

  private async getOrganizationContext(locationId: string): Promise<{
    readonly backendOrganizationId: string;
    readonly locationId: string;
    readonly locationName: string;
    readonly aliases: ReadonlySet<string>;
  } | null> {
    const organization = await this.findBackendOrganization(locationId);
    if (organization === null) {
      return null;
    }
    const backendOrganizationId = this.getBackendOrganizationId(organization);
    if (backendOrganizationId === null) {
      throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend returned organization without _id.');
    }
    const mapped = mapOrganizationToLocation(organization);
    return {
      backendOrganizationId,
      locationId: mapped?.locationId ?? locationId,
      locationName: mapped?.locationName ?? '',
      aliases: new Set(getOrganizationAliases(organization)),
    };
  }

  private async resolveBackendService(
    publicServiceId: string,
    organizationContext: { readonly backendOrganizationId: string; readonly aliases: ReadonlySet<string> },
  ): Promise<{ readonly backendServiceId: string; readonly publicServiceId: string; readonly serviceName: string } | null> {
    const raw = await this.backendClient.requestBackend(SERVICES_BACKEND_PATH, { query: { organizationId: organizationContext.backendOrganizationId } });
    const services = normalizeBackendList(raw).filter((item) => hasOrganizationAliasRelation(item, organizationContext.aliases));
    const service = services.find((item) => getServiceAliases(item).includes(publicServiceId)) ?? null;
    if (service === null) {
      return null;
    }
    const backendServiceId = getText(service._id);
    if (backendServiceId.length === 0) {
      throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend returned service without _id.');
    }
    const mapped = mapService(service);
    return {
      backendServiceId,
      publicServiceId: mapped?.serviceId ?? publicServiceId,
      serviceName: mapped?.serviceName ?? '',
    };
  }

  private async createBooking(body: unknown) {
    if (!isRecord(body)) {
      this.throwValidation('Request Ä‘áº·t sá»‘ khÃ´ng há»£p lá»‡.');
    }
    const locationId = getText(body.locationId);
    const serviceId = getText(body.serviceId);
    const customerName = getText(body.customerName ?? body.fullName);
    if (locationId.length === 0) {
      this.throwValidation('Vui lÃ²ng chá»n Ä‘Æ¡n vá»‹.');
    }
    if (serviceId.length === 0) {
      this.throwValidation('Vui lÃ²ng chá»n dá»‹ch vá»¥.');
    }
    if (customerName.length === 0) {
      this.throwValidation('Vui lÃ²ng nháº­p há» vÃ  tÃªn.');
    }
    const organizationContext = await this.getOrganizationContext(locationId);
    if (organizationContext === null) {
      throw new BackendClientError(404, 'BACKEND_INVALID_RESPONSE', 'KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n vá»‹.');
    }
    const serviceContext = await this.resolveBackendService(serviceId, organizationContext);
    if (serviceContext === null) {
      throw new BackendClientError(404, 'BACKEND_INVALID_RESPONSE', 'KhÃ´ng tÃ¬m tháº¥y dá»‹ch vá»¥ thuá»™c Ä‘Æ¡n vá»‹.');
    }
    console.info('[QMS BFF] PROXY POST /api/zalo/bookings -> %s', TICKET_BACKEND_PATH);
    const raw = await this.backendClient.requestBackend(TICKET_BACKEND_PATH, {
      method: 'POST',
      body: {
        customerName,
        serviceId: serviceContext.backendServiceId,
        organizationId: organizationContext.backendOrganizationId,
      },
    });
    const ticket = isRecord(raw) ? mapBackendTicket(raw, {
      locationId: organizationContext.locationId,
      locationName: organizationContext.locationName,
      serviceId: serviceContext.publicServiceId,
      serviceName: serviceContext.serviceName,
      customerName,
    }) : null;
    if (ticket === null) {
      throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend returned invalid ticket.', undefined, raw);
    }
    return ticket;
  }

  private async getBookingStatus(body: unknown) {
    if (!isRecord(body)) {
      this.throwValidation('Request tráº¡ng thÃ¡i phiáº¿u khÃ´ng há»£p lá»‡.');
    }
    const locationId = getText(body.locationId);
    const ticketId = getText(body.ticketId);
    if (locationId.length === 0) {
      this.throwValidation('Vui lÃ²ng chá»n Ä‘Æ¡n vá»‹.');
    }
    if (ticketId.length === 0) {
      this.throwValidation('Thiáº¿u mÃ£ phiáº¿u.');
    }
    const organizationContext = await this.getOrganizationContext(locationId);
    if (organizationContext === null) {
      throw new BackendClientError(404, 'BACKEND_INVALID_RESPONSE', 'KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n vá»‹.');
    }
    console.info('[QMS BFF] PROXY POST /api/zalo/bookings/status -> %s', TICKET_STATUS_BACKEND_PATH);
    const raw = await this.backendClient.requestBackend(TICKET_STATUS_BACKEND_PATH, {
      method: 'POST',
      body: {
        ticketId,
        organizationId: organizationContext.backendOrganizationId,
      },
    });
    const ticket = isRecord(raw) ? mapBackendTicketStatus(raw, {
      ticketId,
      locationId: organizationContext.locationId,
      locationName: organizationContext.locationName,
    }) : null;
    if (ticket === null) {
      throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend returned invalid ticket status.', undefined, raw);
    }
    return ticket;
  }

  private throwValidation(message: string): never {
    throw new BackendClientError(400, 'BACKEND_INVALID_RESPONSE', message);
  }

  private async proxyDocuments(locationId: string) {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/documents -> /contents', locationId);
    const organizationAliases = this.getLocationOrganizationAliases(await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH), locationId);
    const raw = await this.backendClient.requestBackend('/contents');
    const input = normalizeBackendList(raw);
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map(mapContentToDocument)
      .filter((item): item is NonNullable<ReturnType<typeof mapContentToDocument>> => item !== null);
    console.info('[QMS BFF] MAPPING contents input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private async proxyProcedures(locationId: string) {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/procedures -> backend procedures sync', locationId);
    const rawOrganizations = await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH);
    const organizationAliases = this.getLocationOrganizationAliases(rawOrganizations, locationId);
    const rawProcedures = await this.backendClient.requestBackend('/procedures');
    const input = normalizeBackendList(rawProcedures);
    console.info('[QMS BFF] PROCEDURES_SHAPE %s', JSON.stringify(input.map(sanitizeProcedureShape)));
    console.info('[QMS BFF] PROCEDURE_ORGANIZATION_ALIASES locationId=%s aliases=%s', locationId, JSON.stringify(Array.from(organizationAliases)));
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map((item) => mapProcedure(item, locationId))
      .filter((item): item is NonNullable<ReturnType<typeof mapProcedure>> => item !== null);
    console.info('[QMS BFF] MAPPING procedures input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private getLocationOrganizationAliases(rawOrganizations: unknown, locationId: string): ReadonlySet<string> {
    const organizations = normalizeBackendList(rawOrganizations);
    const requestedAliases = new Set([locationId]);
    for (const organization of organizations) {
      const aliases = getOrganizationAliases(organization);
      if (aliases.includes(locationId)) {
        for (const alias of aliases) {
          if (hasText(alias)) {
            requestedAliases.add(alias);
          }
        }
      }
    }
    return requestedAliases;
  }

  private async proxyLimitCounters(locationId: string) {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/limit-counters -> backend limit-counters sync', locationId);
    const organizationAliases = this.getLocationOrganizationAliases(await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH), locationId);
    const raw = await this.backendClient.requestBackend('/limit-counters');
    const input = normalizeBackendList(raw);
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map((item) => mapLimitCounter(item, locationId))
      .filter((item): item is NonNullable<ReturnType<typeof mapLimitCounter>> => item !== null);
    console.info('[QMS BFF] MAPPING limit-counters input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private async proxySurveys(locationId: string) {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/surveys -> backend surveys sync', locationId);
    const organizationAliases = this.getLocationOrganizationAliases(await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH), locationId);
    const raw = await this.backendClient.requestBackend('/surveys');
    const input = normalizeBackendList(raw);
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map((item) => mapSurvey(item, locationId))
      .filter((item): item is NonNullable<ReturnType<typeof mapSurvey>> => item !== null);
    console.info('[QMS BFF] MAPPING surveys input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private async proxyWorkingTimes(locationId: string) {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/working-times -> /working-times', locationId);
    const organizationAliases = this.getLocationOrganizationAliases(await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH), locationId);
    const raw = await this.backendClient.requestBackend('/working-times');
    const input = normalizeBackendList(raw);
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map((item) => mapWorkingTime(item, locationId))
      .filter((item): item is NonNullable<ReturnType<typeof mapWorkingTime>> => item !== null);
    console.info('[QMS BFF] MAPPING working-times input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private async proxyServiceCounters(locationId: string) {
    console.info('[QMS BFF] PROXY GET /api/zalo/locations/%s/service-counters -> /service-counters', locationId);
    const organizationsRaw = await this.backendClient.requestBackend(ORGANIZATIONS_BACKEND_PATH);
    const organizationAliases = this.getLocationOrganizationAliases(organizationsRaw, locationId);
    const organizationContext = await this.getOrganizationContext(locationId);
    const services = organizationContext === null
      ? []
      : normalizeBackendList(await this.backendClient.requestBackend(SERVICES_BACKEND_PATH, { query: { organizationId: organizationContext.backendOrganizationId } }));
    const raw = await this.backendClient.requestBackend('/service-counters');
    const input = normalizeBackendList(raw);
    const mapped = input
      .filter((item) => hasOrganizationAliasRelation(item, organizationAliases))
      .map((item) => mapServiceCounter(item, locationId, services))
      .filter((item): item is NonNullable<ReturnType<typeof mapServiceCounter>> => item !== null);
    console.info('[QMS BFF] MAPPING service-counters input=%d output=%d', input.length, mapped.length);
    return mapped;
  }

  private isUnsupportedPublicEndpoint(method: string, pathname: string): boolean {
    return (
      (method === 'GET' && pathname === '/api/zalo/bookings') ||
      (method === 'GET' && pathname === '/api/zalo/tickets') ||
      (method === 'GET' && pathname === '/api/zalo/notifications') ||
      (method === 'GET' && /^\/api\/zalo\/bookings\/[^/]+$/.test(pathname)) ||
      (method === 'POST' && /^\/api\/zalo\/bookings\/[^/]+\/cancel$/.test(pathname)) ||
      (method === 'GET' && /^\/api\/zalo\/locations\/[^/]+\/bookings\/current$/.test(pathname)) ||
      (method === 'GET' && /^\/api\/zalo\/locations\/[^/]+\/bookings\/history$/.test(pathname)) ||
      (method === 'GET' && /^\/api\/zalo\/locations\/[^/]+\/queue-status$/.test(pathname))
    );
  }

  private isDisabledDevEndpoint(method: string, pathname: string): boolean {
    return method === 'POST' && (
      pathname === '/api/zalo/dev/call-next' ||
      pathname === '/api/zalo/dev/evaluate-notifications' ||
      pathname === '/api/zalo/dev/complete-current' ||
      pathname === '/api/zalo/dev/reset-notifications'
    );
  }

  private queryFromUrl(url: URL): Readonly<Record<string, string>> {
    return Object.fromEntries(url.searchParams.entries());
  }

  private async mirrorBackend(
    response: ServerResponse,
    path: string,
    options: { readonly method?: 'GET' | 'POST'; readonly query?: Readonly<Record<string, string | undefined>>; readonly body?: unknown; readonly transform?: (body: unknown) => unknown } = {},
  ): Promise<void> {
    const backendResponse = await this.backendClient.requestRawBackend(path, options);
    this.sendRawJson(response, backendResponse.status, options.transform?.(backendResponse.body) ?? backendResponse.body);
  }

  private applyHeaders(request: IncomingMessage, response: ServerResponse): void {
    const origin = request.headers.origin;
    const allowsAnyOrigin = this.corsOrigins.includes('*');
    const allowedOrigin = allowsAnyOrigin ? '*' : typeof origin === 'string' && this.corsOrigins.includes(origin) ? origin : this.corsOrigins[0] ?? '*';
    response.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    response.setHeader('Access-Control-Allow-Methods', ALLOW_METHODS);
    response.setHeader('Access-Control-Allow-Headers', ALLOW_HEADERS);
    response.setHeader('Access-Control-Max-Age', '86400');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Request-ID', randomUUID());
    response.setHeader('X-QMS-BFF', 'zalo');
  }

  private sendSuccess<T>(response: ServerResponse, data: T, status = 200): void {
    this.sendRawJson(response, status, { ok: true, data });
  }

  private sendBackendNotSupported(response: ServerResponse): void {
    this.sendError(response, 501, 'BACKEND_NOT_SUPPORTED', BACKEND_PENDING_MESSAGE);
  }

  private sendBackendError(response: ServerResponse, error: BackendClientError): void {
    const status = error.code === 'BACKEND_FORBIDDEN' ? 502 : error.status;
    this.sendError(response, status, error.code, error.message);
  }

  private sendError(response: ServerResponse, status: number, code: string, message: string): void {
    this.sendRawJson(response, status, { ok: false, error: { code, message } });
  }

  private sendRawJson(response: ServerResponse, status: number, body: unknown): void {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(body));
  }
}

export function createMockZaloQmsServer(options?: MockZaloQmsServerOptions): MockZaloQmsServer {
  return new NativeMockZaloQmsServer(options);
}
