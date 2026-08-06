import { describe, expect, it } from 'vitest';

import { FameHandlerError, HistoryStoreError } from '../src/index.js';
import { toFameHandlerError } from '../src/errors.js';

describe('error normalization', () => {
  it.each([
    [{ status: 401 }, 'AUTHENTICATION_FAILED'],
    [{ status: 404 }, 'NOT_FOUND'],
    [{ status: 429, headers: { 'retry-after': '20' } }, 'RATE_LIMITED'],
    [{ status: 403, headers: { 'x-ratelimit-remaining': '0' } }, 'RATE_LIMITED'],
    [{ status: 403, headers: { 'retry-after': '20' } }, 'RATE_LIMITED'],
    [{ code: 'ETIMEDOUT' }, 'NETWORK_ERROR'],
  ])('maps GitHub transport data %#', (details, expectedCode) => {
    expect(toFameHandlerError(Object.assign(new Error('failure'), details)).code).toBe(
      expectedCode,
    );
  });

  it('preserves existing handler errors and maps unknown failures', () => {
    const existing = new HistoryStoreError('disk unavailable');
    expect(toFameHandlerError(existing)).toBe(existing);
    expect(toFameHandlerError('bad')).toMatchObject({ code: 'API_ERROR' });
    expect(toFameHandlerError(new TypeError('fetch failed'))).toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('exposes structured optional metadata as null by default', () => {
    const error = new FameHandlerError('bad', { code: 'API_ERROR' });
    expect(error).toMatchObject({ status: null, retryAfterSeconds: null, cause: undefined });
  });
});
