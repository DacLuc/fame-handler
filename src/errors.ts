export type FameHandlerErrorCode =
  | 'INVALID_REPOSITORY'
  | 'AUTHENTICATION_FAILED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'API_ERROR'
  | 'STORAGE_ERROR';

export interface FameHandlerErrorOptions {
  code: FameHandlerErrorCode;
  status?: number;
  retryAfterSeconds?: number | null;
  cause?: unknown;
}

/** Base error for all actionable fame-handler failures. */
export class FameHandlerError extends Error {
  readonly code: FameHandlerErrorCode;
  readonly status: number | null;
  readonly retryAfterSeconds: number | null;
  override readonly cause: unknown;

  constructor(message: string, options: FameHandlerErrorOptions) {
    super(message);
    this.name = 'FameHandlerError';
    this.code = options.code;
    this.status = options.status ?? null;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
    this.cause = options.cause;
  }
}

export class InvalidRepositoryError extends FameHandlerError {
  constructor(message: string) {
    super(message, { code: 'INVALID_REPOSITORY' });
    this.name = 'InvalidRepositoryError';
  }
}

export class HistoryStoreError extends FameHandlerError {
  constructor(message: string, cause?: unknown) {
    super(message, { code: 'STORAGE_ERROR', cause });
    this.name = 'HistoryStoreError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function numberHeader(headers: unknown, name: string): number | null {
  if (!isRecord(headers)) return null;
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Convert GitHub and transport failures into stable, token-safe errors. */
export function toFameHandlerError(error: unknown): FameHandlerError {
  if (error instanceof FameHandlerError) return error;

  const details = isRecord(error) ? error : {};
  const status = typeof details.status === 'number' ? details.status : undefined;
  const headers = isRecord(details.response) ? details.response.headers : details.headers;
  const retryAfterSeconds = numberHeader(headers, 'retry-after');
  const rateLimitRemaining = numberHeader(headers, 'x-ratelimit-remaining');
  const message = error instanceof Error ? error.message : 'An unexpected GitHub request failed.';

  if (status === 401) {
    return new FameHandlerError('GitHub rejected the supplied token.', {
      code: 'AUTHENTICATION_FAILED',
      status,
      cause: error,
    });
  }

  if (status === 404) {
    return new FameHandlerError(
      'The repository was not found or is not accessible to this token.',
      {
        code: 'NOT_FOUND',
        status,
        cause: error,
      },
    );
  }

  if (
    status === 429 ||
    (status === 403 && (rateLimitRemaining === 0 || retryAfterSeconds !== null))
  ) {
    return new FameHandlerError('GitHub rate limited this request. Try again later.', {
      code: 'RATE_LIMITED',
      status,
      retryAfterSeconds,
      cause: error,
    });
  }

  if (error instanceof TypeError || (isRecord(error) && details.code === 'ETIMEDOUT')) {
    return new FameHandlerError('Unable to reach the GitHub API.', {
      code: 'NETWORK_ERROR',
      ...(status === undefined ? {} : { status }),
      cause: error,
    });
  }

  return new FameHandlerError(`GitHub API request failed: ${message}`, {
    code: 'API_ERROR',
    ...(status === undefined ? {} : { status }),
    retryAfterSeconds,
    cause: error,
  });
}
