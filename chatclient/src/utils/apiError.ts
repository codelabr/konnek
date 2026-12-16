import { isAxiosError } from 'axios';

/** HTTP status of a failed axios request, or undefined for non-HTTP errors. */
export function getHttpStatus(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined;
}

/** The backend's `ErrorResponse.message`, if the error carries one. */
export function getServerErrorMessage(error: unknown): string | undefined {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || undefined;
  }
  return undefined;
}

/** Server message first, then the JS error message. */
export function getErrorMessage(error: unknown): string | undefined {
  return getServerErrorMessage(error) ?? (error instanceof Error ? error.message || undefined : undefined);
}

/** The backend's `ErrorResponse.error` code (e.g. SUMMARY_QUOTA), if the error carries one. */
export function getServerErrorCode(error: unknown): string | undefined {
  if (isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error || undefined;
  }
  return undefined;
}

/** Seconds from `details.retryAfterSeconds` or the Retry-After header of a 429/503 answer. */
export function getRetryAfterSeconds(error: unknown): number | undefined {
  if (!isAxiosError<{ details?: { retryAfterSeconds?: number } }>(error)) return undefined;
  const fromBody = error.response?.data?.details?.retryAfterSeconds;
  if (typeof fromBody === 'number' && fromBody > 0) return fromBody;
  const header = Number(error.response?.headers?.['retry-after']);
  return Number.isFinite(header) && header > 0 ? header : undefined;
}
