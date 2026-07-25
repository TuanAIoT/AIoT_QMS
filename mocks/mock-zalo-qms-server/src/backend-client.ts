import type { BackendConfig } from './backend-config.js';

export type BackendErrorCode =
  | 'BACKEND_CONFIGURATION_ERROR'
  | 'BACKEND_AUTH_FAILED'
  | 'BACKEND_FORBIDDEN'
  | 'BACKEND_HTTP_ERROR'
  | 'BACKEND_INVALID_RESPONSE'
  | 'BACKEND_TIMEOUT'
  | 'BACKEND_NETWORK_ERROR';

export class BackendClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: BackendErrorCode,
    message: string,
    readonly backendStatus?: number,
    readonly backendBody?: unknown,
  ) {
    super(message);
    this.name = 'BackendClientError';
  }
}

interface AuthSession {
  readonly accessToken: string;
  readonly refreshToken: string;
}

interface BackendStatus {
  readonly configured: boolean;
  readonly backendBaseUrl: string;
  readonly authenticated: boolean;
  readonly lastLoginStatus: number | null;
  readonly lastRequestStatus: number | null;
  readonly lastErrorCode: string | null;
}

interface RequestOptions {
  readonly method?: 'GET' | 'POST';
  readonly query?: Readonly<Record<string, string | undefined>>;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function extractEnvelopeData(value: unknown): unknown {
  if (!isRecord(value)) {
    throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend trả về dữ liệu không hợp lệ.', undefined, value);
  }
  const statusCode = value.statusCode;
  if (statusCode !== undefined && typeof statusCode !== 'number') {
    throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend trả về statusCode không hợp lệ.', undefined, value);
  }
  if (!('data' in value)) {
    throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend trả về envelope thiếu data.', undefined, value);
  }
  return value.data;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.trim().length === 0) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Backend trả về JSON không hợp lệ.', response.status, text);
  }
}

export class BackendClient {
  private session: AuthSession | null = null;
  private lastLoginStatus: number | null = null;
  private lastRequestStatus: number | null = null;
  private lastErrorCode: string | null = null;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly config: BackendConfig,
    fetchImplementation: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.fetchImpl = fetchImplementation;
  }

  getStatus(): BackendStatus {
    return {
      configured: hasText(this.config.baseUrl) && hasText(this.config.username) && hasText(this.config.password),
      backendBaseUrl: this.config.baseUrl,
      authenticated: this.session !== null,
      lastLoginStatus: this.lastLoginStatus,
      lastRequestStatus: this.lastRequestStatus,
      lastErrorCode: this.lastErrorCode,
    };
  }

  async requestBackend(path: string, options: RequestOptions = {}): Promise<unknown> {
    const response = await this.requestRawBackend(path, options);
    return this.handleBackendResponse(path, response.status, response.body);
  }

  async requestRawBackend(path: string, options: RequestOptions = {}): Promise<{ readonly status: number; readonly body: unknown }> {
    await this.ensureAuthenticated(options.signal);
    const first = await this.fetchBackend(path, options);
    if (first.status !== 401) {
      return first;
    }

    if (await this.tryRefresh(options.signal)) {
      return this.fetchBackend(path, options);
    }

    await this.login(options.signal);
    return this.fetchBackend(path, options);
  }

  private async ensureAuthenticated(signal?: AbortSignal): Promise<void> {
    if (this.session !== null) {
      return;
    }
    await this.login(signal);
  }

  private async login(signal?: AbortSignal): Promise<void> {
    if (!hasText(this.config.baseUrl) || !hasText(this.config.username) || !hasText(this.config.password)) {
      throw new BackendClientError(500, 'BACKEND_CONFIGURATION_ERROR', 'BFF thiếu cấu hình backend.');
    }
    const started = Date.now();
    const response = await this.fetchWithTimeout('/auth/login', {
      method: 'POST',
      body: { username: this.config.username, password: this.config.password },
      authenticated: false,
      ...(signal === undefined ? {} : { signal }),
    });
    this.lastLoginStatus = response.status;
    this.log('LOGIN', 'POST', '/auth/login', response.status, Date.now() - started);
    if (response.status < 200 || response.status >= 300) {
      this.lastErrorCode = 'BACKEND_AUTH_FAILED';
      throw new BackendClientError(502, 'BACKEND_AUTH_FAILED', 'Không đăng nhập được backend.', response.status, response.body);
    }
    const data = extractEnvelopeData(response.body);
    if (!isRecord(data) || !hasText(data.accessToken) || !hasText(data.refreshToken)) {
      this.lastErrorCode = 'BACKEND_INVALID_RESPONSE';
      throw new BackendClientError(502, 'BACKEND_INVALID_RESPONSE', 'Login backend trả về token không hợp lệ.', response.status, response.body);
    }
    this.session = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    };
    this.lastErrorCode = null;
    console.info('[QMS BFF] LOGIN tokenExists=true tokenLength=%d refreshTokenLength=%d', data.accessToken.length, data.refreshToken.length);
  }

  private async tryRefresh(signal?: AbortSignal): Promise<boolean> {
    if (this.session === null) {
      return false;
    }
    const started = Date.now();
    const response = await this.fetchWithTimeout('/auth/refresh-token', {
      method: 'POST',
      body: { refreshToken: this.session.refreshToken },
      authenticated: false,
      ...(signal === undefined ? {} : { signal }),
    });
    this.log('REFRESH', 'POST', '/auth/refresh-token', response.status, Date.now() - started);
    if (response.status < 200 || response.status >= 300) {
      this.session = null;
      this.lastErrorCode = 'BACKEND_AUTH_FAILED';
      return false;
    }
    const data = extractEnvelopeData(response.body);
    if (!isRecord(data) || !hasText(data.accessToken) || !hasText(data.refreshToken)) {
      this.session = null;
      this.lastErrorCode = 'BACKEND_INVALID_RESPONSE';
      return false;
    }
    this.session = {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    };
    this.lastErrorCode = null;
    return true;
  }

  private async fetchBackend(path: string, options: RequestOptions): Promise<{ readonly status: number; readonly body: unknown }> {
    const started = Date.now();
    const response = await this.fetchWithTimeout(path, { ...options, authenticated: true });
    this.lastRequestStatus = response.status;
    this.log('BACKEND', options.method ?? 'GET', path, response.status, Date.now() - started);
    return response;
  }

  private handleBackendResponse(path: string, status: number, body: unknown): unknown {
    if (status === 403) {
      this.lastErrorCode = 'BACKEND_FORBIDDEN';
      console.error('[QMS BFF] BACKEND_FORBIDDEN path=%s status=%d body=%o', path, status, body);
      throw new BackendClientError(502, 'BACKEND_FORBIDDEN', 'Backend từ chối quyền truy cập dữ liệu.', status, body);
    }
    if (status === 401) {
      this.lastErrorCode = 'BACKEND_AUTH_FAILED';
      throw new BackendClientError(502, 'BACKEND_AUTH_FAILED', 'Backend xác thực thất bại.', status, body);
    }
    if (status < 200 || status >= 300) {
      this.lastErrorCode = 'BACKEND_HTTP_ERROR';
      const publicStatus = status === 400 || status === 404 || status === 409 ? status : 502;
      throw new BackendClientError(publicStatus, 'BACKEND_HTTP_ERROR', 'Backend trả về lỗi.', status, body);
    }
    this.lastErrorCode = null;
    return extractEnvelopeData(body);
  }

  private async fetchWithTimeout(
    path: string,
    options: RequestOptions & { readonly authenticated: boolean },
  ): Promise<{ readonly status: number; readonly body: unknown }> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeoutMs);
    const abort = (): void => controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    try {
      const url = new URL(joinUrl(this.config.baseUrl, path));
      for (const [key, value] of Object.entries(options.query ?? {})) {
        if (hasText(value)) {
          url.searchParams.set(key, value);
        }
      }
      const headers: Record<string, string> = { Accept: 'application/json' };
      const body = options.body === undefined ? undefined : JSON.stringify(options.body);
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      if (options.authenticated && this.session !== null) {
        headers.Authorization = `Bearer ${this.session.accessToken}`;
      }
      const init: RequestInit = {
        method: options.method ?? 'GET',
        headers,
        signal: controller.signal,
      };
      if (body !== undefined) {
        init.body = body;
      }
      const response = await this.fetchImpl(url.toString(), init);
      return { status: response.status, body: await readJson(response) };
    } catch (error) {
      if (error instanceof BackendClientError) {
        throw error;
      }
      if (controller.signal.aborted) {
        this.lastErrorCode = 'BACKEND_TIMEOUT';
        throw new BackendClientError(504, 'BACKEND_TIMEOUT', 'Backend quá thời gian phản hồi.');
      }
      this.lastErrorCode = 'BACKEND_NETWORK_ERROR';
      throw new BackendClientError(502, 'BACKEND_NETWORK_ERROR', error instanceof Error ? error.message : 'Không gọi được backend.');
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', abort);
    }
  }

  private log(scope: string, method: string, path: string, status: number, elapsedMs: number): void {
    console.info('[QMS BFF] %s %s %s %d %dms', scope, method, path, status, elapsedMs);
  }
}
