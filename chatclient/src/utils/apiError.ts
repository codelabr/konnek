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
