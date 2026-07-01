export type ZaloRuntimeKind = 'zalo-mini-app' | 'browser-development';

export type ZaloRuntimeState =
  | { readonly phase: 'initializing' }
  | { readonly phase: 'ready'; readonly runtime: ZaloRuntimeKind }
  | { readonly phase: 'unsupported' }
  | { readonly phase: 'configuration-error' };

export interface ZaloRuntimeConfig {
  readonly miniAppId?: string;
  readonly browserDevelopmentEnabled: boolean;
  readonly systemInfoTimeoutMs?: number;
}

export type SystemInfoReader = () => unknown | Promise<unknown>;

const DEFAULT_SYSTEM_INFO_TIMEOUT_MS = 1_500;

async function readZaloSystemInfo(): Promise<unknown> {
  const moduleName = 'zmp-sdk/apis';
  const sdkModule = (await import(/* @vite-ignore */ moduleName)) as unknown;
  if (
    !isRecord(sdkModule) ||
    typeof sdkModule.getSystemInfo !== 'function'
  ) {
    throw new Error('Zalo SDK getSystemInfo is unavailable.');
  }
  return sdkModule.getSystemInfo();
}

async function loadZaloApis(): Promise<unknown> {
  const moduleName = 'zmp-sdk/apis';
  return import(/* @vite-ignore */ moduleName);
}

function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isBrowserDevelopmentEnabled(
  isDevelopment: boolean,
  configuredValue: string | undefined,
): boolean {
  return isDevelopment && configuredValue === 'true';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isZaloSystemInfo(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  return (
    (value.platform === 'android' || value.platform === 'iOS' || value.platform === 'wp') &&
    typeof value.apiVersion === 'string' &&
    value.apiVersion.trim().length > 0
  );
}

function hasConfiguredMiniAppId(value: string | undefined): boolean {
  return (
    value !== undefined && value.trim().length > 0 && value !== 'replace-with-zalo-mini-app-id'
  );
}

export async function initializeZaloRuntime(
  config: ZaloRuntimeConfig,
  readSystemInfo: SystemInfoReader = readZaloSystemInfo,
): Promise<ZaloRuntimeState> {
  if (config.browserDevelopmentEnabled) {
    return { phase: 'ready', runtime: 'browser-development' };
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutMs = config.systemInfoTimeoutMs ?? DEFAULT_SYSTEM_INFO_TIMEOUT_MS;
    const systemInfo = await Promise.race([
      Promise.resolve().then(readSystemInfo),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () => reject(new Error('Zalo runtime detection timed out')),
          timeoutMs,
        );
      }),
    ]);
    if (isZaloSystemInfo(systemInfo)) {
      return hasConfiguredMiniAppId(config.miniAppId)
        ? { phase: 'ready', runtime: 'zalo-mini-app' }
        : { phase: 'configuration-error' };
    }
  } catch {
    // SDK loading and bridge failures are contained here; they must not become unhandled rejections.
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }

  return { phase: 'unsupported' };
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (url.trim().length === 0 || !isHttpUrl(url)) {
    return false;
  }
  try {
    const sdkModule = await loadZaloApis();
    if (isRecord(sdkModule) && typeof sdkModule.openWebview === 'function') {
      try {
        await sdkModule.openWebview({ url });
        return true;
      } catch (error) {
        console.warn('openWebview failed', error);
      }
    }
    if (isRecord(sdkModule) && typeof sdkModule.openUrl === 'function') {
      try {
        await sdkModule.openUrl({ url });
        return true;
      } catch (error) {
        console.warn('openUrl failed', error);
      }
    }
  } catch (error) {
    console.warn('Zalo SDK external navigation unavailable', error);
  }

  try {
    if (typeof window.location?.assign === 'function') {
      window.location.assign(url);
      return true;
    }
  } catch (error) {
    console.warn('window.location.assign failed', error);
  }

  try {
    if (typeof window.open === 'function') {
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      return opened !== null;
    }
  } catch (error) {
    console.warn('window.open failed', error);
  }

  return false;
}

export function getRuntimeConfig(): ZaloRuntimeConfig {
  const miniAppId = import.meta.env.VITE_ZALO_MINI_APP_ID;
  return {
    ...(miniAppId === undefined ? {} : { miniAppId }),
    browserDevelopmentEnabled: isBrowserDevelopmentEnabled(
      import.meta.env.DEV,
      import.meta.env.VITE_ZALO_BROWSER_DEVELOPMENT,
    ),
  };
}
