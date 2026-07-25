export interface BackendConfig {
  readonly baseUrl: string;
  readonly username: string;
  readonly password: string;
  readonly timeoutMs: number;
}

function parseTimeoutMs(value: string | undefined): number {
  const parsed = Number(value ?? '10000');
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 10_000;
}

export function loadBackendConfig(env: NodeJS.ProcessEnv = process.env): BackendConfig {
  return {
    baseUrl: env.REAL_QMS_API_BASE_URL ?? '',
    username: env.REAL_QMS_API_USERNAME ?? '',
    password: env.REAL_QMS_API_PASSWORD ?? '',
    timeoutMs: parseTimeoutMs(env.REAL_QMS_API_TIMEOUT_MS),
  };
}
