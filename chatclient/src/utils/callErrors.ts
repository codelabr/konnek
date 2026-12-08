import type { TFunction } from 'i18next';
import { isFriendshipRequiredError, isUserBusyError } from '../api/callApi';

/** User-facing message for a failed `initiateCall` (busy callee, friendship required, other errors). */
export function getCallStartErrorMessage(error: unknown, t: TFunction): string {
  if (isUserBusyError(error)) {
    return t('call.userInAnotherCall', 'This user is in another call');
  }
  if (isFriendshipRequiredError(error)) {
    return t('call.friendshipRequired', 'You need to be friends to make a call');
  }
  return t('call.failedToStart', 'Failed to start call');
}
