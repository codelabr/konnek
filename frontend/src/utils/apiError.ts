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

/** The backend's `ErrorResponse.error` code (e.g. `account_disabled`), if the error carries one. */
export function getServerErrorCode(error: unknown): string | undefined {
  if (isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error || undefined;
  }
  return undefined;
}
