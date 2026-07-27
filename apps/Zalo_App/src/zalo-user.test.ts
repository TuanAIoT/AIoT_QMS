// @vitest-environment jsdom

import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const sdkMock = vi.hoisted(() => ({
  getUserInfo: vi.fn(),
}));

vi.mock('zmp-sdk/apis', () => sdkMock);

import {
  extractZaloUserPrefill,
  getZaloUserPrefill,
  normalizeDisplayName,
} from './zalo-user';

describe('Zalo user helpers', () => {
  it('normalizes the display name', () => {
    expect(
      normalizeDisplayName(
        '  Tuan   Nguyen Dinh  ',
      ),
    ).toBe('Tuan Nguyen Dinh');
  });

  it('extracts user ID and display name', () => {
    expect(
      extractZaloUserPrefill({
        userInfo: {
          id: 'zalo-user-123',
          name: 'Nguyễn Văn An',
        },
      }),
    ).toEqual({
      userId: 'zalo-user-123',
      displayName: 'Nguyễn Văn An',
    });
  });

  it('returns empty values for invalid data', () => {
    expect(
      extractZaloUserPrefill({}),
    ).toEqual({
      userId: '',
      displayName: '',
    });
  });

  it('passes permission mode to getUserInfo', async () => {
    sdkMock.getUserInfo.mockResolvedValueOnce({
      userInfo: {
        id: 'zalo-user-123',
        name: 'Nguyễn Văn An',
      },
    });

    await expect(
      getZaloUserPrefill(true),
    ).resolves.toEqual({
      userId: 'zalo-user-123',
      displayName: 'Nguyễn Văn An',
    });

    expect(
      sdkMock.getUserInfo,
    ).toHaveBeenCalledWith({
      autoRequestPermission: true,
    });
  });
});