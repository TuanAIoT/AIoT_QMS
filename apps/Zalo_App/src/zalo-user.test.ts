// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';

const sdkMock = vi.hoisted(() => ({
  getPhoneNumber: vi.fn(),
  getUserInfo: vi.fn(),
}));

vi.mock('zmp-sdk/apis', () => sdkMock);

import { extractZaloUserPrefill, getZaloUserPrefill, normalizeDateOfBirth, normalizeDisplayName, normalizePhoneNumber, requestZaloPhoneNumber } from './zalo-user';

describe('Zalo user helpers', () => {
  it('normalizes birthday values without inventing defaults', () => {
    expect(normalizeDateOfBirth('1990-02-03')).toBe('1990-02-03');
    expect(normalizeDateOfBirth('03/02/1990')).toBe('1990-02-03');
    expect(normalizeDateOfBirth(Date.UTC(1990, 1, 3))).toBe('1990-02-03');
    expect(normalizeDateOfBirth('')).toBe('');
    expect(normalizeDateOfBirth(undefined)).toBe('');
  });

  it('accepts editable phone-like input and rejects non-phone text', () => {
    expect(normalizePhoneNumber('+84 971 868 316')).toBe('+84971868316');
    expect(normalizePhoneNumber('0971.868.316')).toBe('0971868316');
    expect(normalizePhoneNumber('not a phone')).toBe('');
  });

  it('keeps the full Zalo display name instead of the first character', () => {
    expect(normalizeDisplayName('  Tuan   Nguyen Dinh  ')).toBe('Tuan Nguyen Dinh');
    expect(extractZaloUserPrefill({ userInfo: { name: 'Tuan Nguyen Dinh', avatar: 'hidden' } }).displayName).toBe('Tuan Nguyen Dinh');
    expect(extractZaloUserPrefill({ userInfo: { displayName: 'Tên hiển thị' } }).displayName).toBe('Tên hiển thị');
    expect(extractZaloUserPrefill({ displayName: 'Top Level Name' }).displayName).toBe('Top Level Name');
    expect(extractZaloUserPrefill({ userInfo: { name: { value: 'Do not stringify' } } }).displayName).toBe('');
  });

  it('passes permission mode to getUserInfo and normalizes nested birthday aliases', async () => {
    sdkMock.getUserInfo.mockResolvedValueOnce({ userInfo: { name: 'Tuan Nguyen Dinh', birthday: '03/02/1990' } });

    await expect(getZaloUserPrefill(true)).resolves.toEqual({ displayName: 'Tuan Nguyen Dinh', phoneNumber: '', dateOfBirth: '1990-02-03' });
    expect(sdkMock.getUserInfo).toHaveBeenCalledWith({ autoRequestPermission: true });
  });

  it('distinguishes direct phone numbers from token/code-only responses', async () => {
    sdkMock.getPhoneNumber
      .mockResolvedValueOnce({ number: '+84 971 868 316' })
      .mockResolvedValueOnce({ token: 'secret-token' })
      .mockResolvedValueOnce({ code: 'secret-code' });

    await expect(requestZaloPhoneNumber()).resolves.toEqual({ phoneNumber: '+84971868316', requiresServerExchange: false });
    await expect(requestZaloPhoneNumber()).resolves.toEqual({ phoneNumber: '', requiresServerExchange: true });
    await expect(requestZaloPhoneNumber()).resolves.toEqual({ phoneNumber: '', requiresServerExchange: true });
  });
});
