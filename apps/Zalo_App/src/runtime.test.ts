// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('zmp-sdk/apis', () => ({
  getSystemInfo: vi.fn(),
  openUrl: vi.fn(),
  openWebview: vi.fn(),
}));

import * as zaloApis from 'zmp-sdk/apis';
import { openExternalUrl } from './runtime';

type MockedZaloApis = typeof zaloApis & {
  openUrl?: ReturnType<typeof vi.fn>;
  openWebview?: ReturnType<typeof vi.fn>;
};

const mockedZaloApis = zaloApis as MockedZaloApis;

describe('runtime openExternalUrl', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects non-http urls without calling the Zalo SDK', async () => {
    expect(await openExternalUrl('mailto:test@example.com')).toBe(false);
    expect(mockedZaloApis.openWebview).not.toHaveBeenCalled();
    expect(mockedZaloApis.openUrl).not.toHaveBeenCalled();
  });

  it('prefers openWebview when available', async () => {
    mockedZaloApis.openWebview?.mockResolvedValue(undefined);
    mockedZaloApis.openUrl?.mockResolvedValue(undefined);

    await expect(openExternalUrl('https://aiots.vn')).resolves.toBe(true);
    expect(mockedZaloApis.openWebview).toHaveBeenCalledWith({ url: 'https://aiots.vn' });
    expect(mockedZaloApis.openUrl).not.toHaveBeenCalled();
  });

  it('falls back to openUrl when openWebview fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockedZaloApis.openWebview?.mockRejectedValue(new Error('blocked'));
    mockedZaloApis.openUrl?.mockResolvedValue(undefined);

    await expect(openExternalUrl('https://dichvucong.gov.vn/')).resolves.toBe(true);
    expect(mockedZaloApis.openWebview).toHaveBeenCalledWith({ url: 'https://dichvucong.gov.vn/' });
    expect(mockedZaloApis.openUrl).toHaveBeenCalledWith({ url: 'https://dichvucong.gov.vn/' });
  });
});
