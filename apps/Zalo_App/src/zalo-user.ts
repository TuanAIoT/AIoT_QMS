import { getPhoneNumber, getUserInfo } from 'zmp-sdk/apis';

export interface ZaloUserPrefill {
  readonly displayName: string;
  readonly phoneNumber: string;
  readonly dateOfBirth: string;
}

export interface ZaloPhonePrefill {
  readonly phoneNumber: string;
  readonly requiresServerExchange: boolean;
}

interface ZaloUserInfoLike {
  readonly name?: unknown;
  readonly displayName?: unknown;
  readonly birthday?: unknown;
  readonly dateOfBirth?: unknown;
  readonly dob?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function logSanitized(message: string, details: Record<string, unknown>): void {
  if (import.meta.env.DEV) {
    console.debug(message, details);
  }
}

function getKeys(value: unknown): readonly string[] {
  return isRecord(value) ? Object.keys(value) : [];
}

export function normalizeDisplayName(value: unknown): string {
  const text = getText(value).replace(/\s+/g, ' ');
  return text.length > 1 ? text : text;
}

export function extractZaloUserPrefill(response: unknown): ZaloUserPrefill {
  const rawUserInfo = isRecord(response) && isRecord(response.userInfo) ? response.userInfo as ZaloUserInfoLike : {};
  const displayName = normalizeDisplayName(rawUserInfo.name)
    || normalizeDisplayName(rawUserInfo.displayName)
    || (isRecord(response) ? normalizeDisplayName(response.name) || normalizeDisplayName(response.displayName) : '');
  const dateOfBirth = normalizeDateOfBirth(
    rawUserInfo.birthday
    ?? rawUserInfo.dateOfBirth
    ?? rawUserInfo.dob
    ?? (isRecord(response) ? response.birthday ?? response.dateOfBirth ?? response.dob : undefined),
  );
  logSanitized('[QMS ZALO] getUserInfo sanitized', {
    success: true,
    responseKeys: getKeys(response),
    userInfoKeys: getKeys(rawUserInfo),
    nameType: typeof rawUserInfo.name,
    nameLength: getText(rawUserInfo.name).length,
    displayNameType: typeof rawUserInfo.displayName,
    displayNameLength: getText(rawUserInfo.displayName).length,
  });
  return { displayName, phoneNumber: '', dateOfBirth };
}

export function normalizeDateOfBirth(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  }

  const text = getText(value);
  if (text.length === 0) {
    return '';
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  const ddmmyyyy = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (ddmmyyyy !== null) {
    const [, day, month, year] = ddmmyyyy;
    return `${year}-${month}-${day}`;
  }

  const timestamp = Number(text);
  if (Number.isFinite(timestamp) && timestamp > 0) {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  }

  return '';
}

export function normalizePhoneNumber(value: unknown): string {
  const text = getText(value);
  return /^[+\d][+\d\s().-]*$/.test(text) ? text.replace(/[^\d+]/g, '') : '';
}

export async function getZaloUserPrefill(autoRequestPermission = false): Promise<ZaloUserPrefill> {
  try {
    const response = await getUserInfo({ autoRequestPermission });
    return extractZaloUserPrefill(response);
  } catch (error) {
    logSanitized('[QMS ZALO] getUserInfo failed', {
      autoRequestPermission,
      errorName: error instanceof Error ? error.name : typeof error,
      errorMessage: error instanceof Error ? error.message : '',
    });
    throw error;
  }
}

export async function requestZaloPhoneNumber(): Promise<ZaloPhonePrefill> {
  try {
    const response = await getPhoneNumber();
    const rawPhoneNumber = isRecord(response) ? response.number : undefined;
    const phoneNumber = normalizePhoneNumber(rawPhoneNumber);
    const hasToken = isRecord(response) && getText(response.token).length > 0;
    const hasCode = isRecord(response) && getText((response as Record<string, unknown>)['code']).length > 0;
    logSanitized('[QMS ZALO] getPhoneNumber sanitized', {
      success: true,
      responseKeys: getKeys(response),
      hasDirectNumber: phoneNumber.length > 0,
      numberLength: phoneNumber.length,
      hasToken,
      hasCode,
    });
    return {
      phoneNumber,
      requiresServerExchange: phoneNumber.length === 0 && (hasToken || hasCode),
    };
  } catch (error) {
    logSanitized('[QMS ZALO] getPhoneNumber failed', {
      errorName: error instanceof Error ? error.name : typeof error,
      errorMessage: error instanceof Error ? error.message : '',
    });
    throw error;
  }
}
