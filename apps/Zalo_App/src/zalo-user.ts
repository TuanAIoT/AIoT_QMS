import { getUserInfo } from 'zmp-sdk/apis';

export interface ZaloUserPrefill {
  readonly userId: string;
  readonly displayName: string;
}

interface ZaloUserInfoLike {
  readonly id?: unknown;
  readonly name?: unknown;
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getText(value: unknown): string {
  return typeof value === 'string'
    ? value.trim()
    : '';
}

export function normalizeDisplayName(
  value: unknown,
): string {
  return getText(value).replace(/\s+/g, ' ');
}

function logSanitized(
  message: string,
  details: Record<string, unknown>,
): void {
  if (import.meta.env.DEV) {
    console.debug(message, details);
  }
}

export function extractZaloUserPrefill(
  response: unknown,
): ZaloUserPrefill {
  const rawUserInfo =
    isRecord(response) &&
    isRecord(response.userInfo)
      ? response.userInfo as ZaloUserInfoLike
      : {};

  const userId = getText(rawUserInfo.id);
  console.info(
    '[QMS ZALO] USER ID:',
    userId || '(không nhận được userId)',
  );
  const displayName =
    normalizeDisplayName(rawUserInfo.name);

  logSanitized(
    '[QMS ZALO] getUserInfo sanitized',
    {
      success: true,
      hasUserId: userId.length > 0,
      hasDisplayName:
        displayName.length > 0,
    },
  );
  console.info(
    '[QMS ZALO] getUserInfo result:',
    {
      userId,
      displayName,
      responseKeys:
        isRecord(response)
          ? Object.keys(response)
          : [],
      userInfoKeys:
        isRecord(response) &&
        isRecord(response.userInfo)
          ? Object.keys(response.userInfo)
          : [],
    },
  );

  return {
    userId,
    displayName,
  };
}

export async function getZaloUserPrefill(
  autoRequestPermission = false,
): Promise<ZaloUserPrefill> {
  try {
    const response = await getUserInfo({
      autoRequestPermission,
    });

    return extractZaloUserPrefill(response);
  } catch (error) {
    logSanitized(
      '[QMS ZALO] getUserInfo failed',
      {
        autoRequestPermission,
        errorName:
          error instanceof Error
            ? error.name
            : typeof error,
      },
    );

    throw error;
  }
}