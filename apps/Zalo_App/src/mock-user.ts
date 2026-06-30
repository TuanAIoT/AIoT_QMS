const MOCK_USER_STORAGE_KEY = 'qms_mock_user_id';
const MOCK_USER_PREFIX = 'mock-user-';

function generateMockUserId(): string {
  const randomPart = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
  return `${MOCK_USER_PREFIX}${randomPart}`;
}

export function getMockUserId(): string {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'mock-user-default';
  }

  const storedValue = window.localStorage.getItem(MOCK_USER_STORAGE_KEY);
  if (typeof storedValue === 'string' && storedValue.startsWith(MOCK_USER_PREFIX) && storedValue.length > MOCK_USER_PREFIX.length) {
    return storedValue;
  }

  const nextValue = generateMockUserId();
  window.localStorage.setItem(MOCK_USER_STORAGE_KEY, nextValue);
  return nextValue;
}
