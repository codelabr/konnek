import type { TFunction } from 'i18next';
import { toast } from 'react-hot-toast';
import { useToastStore } from '../../../store/toastStore';
import { userApi } from '../../../api/userApi';
import type { User } from '../../../types';

// Remove cover photo with undo: optimistic update, then the delete request once the undo toast expires
export const removeCoverWithUndo = (user: User, setUser: (user: User) => void, t: TFunction) => {
  // Store current cover data for potential undo
  const previousCoverUrl = user.coverPhotoUrl;
  const previousCoverPositionY = user.coverPositionY ?? 50;

  // Optimistically update UI
  setUser({ ...user, coverPhotoUrl: undefined, coverPositionY: 50 });

  // Track if undo was clicked
  let undoClicked = false;

  // Show toast with undo option
  useToastStore.getState().addToast({
    message: t('userProfile.coverRemoved'),
    type: 'info',
    action: {
      label: t('common.undo'),
      onClick: () => {
        undoClicked = true;
        // Restore cover on undo
        setUser({ ...user, coverPhotoUrl: previousCoverUrl, coverPositionY: previousCoverPositionY });
      },
    },
    duration: 5000,
  });

  // Wait for toast duration then send delete request if not undone
  setTimeout(async () => {
    if (!undoClicked) {
      try {
        await userApi.removeCoverPhoto();
      } catch (error) {
        console.error('Failed to remove cover photo:', error);
        // Restore cover on error
        setUser({ ...user, coverPhotoUrl: previousCoverUrl, coverPositionY: previousCoverPositionY });
        toast.error(t('common.error'));
      }
    }
  }, 5000);
};

// Remove avatar with undo: optimistic update, then the delete request once the undo toast expires
export const removeAvatarWithUndo = (user: User, setUser: (user: User) => void, t: TFunction) => {
  // Store current avatar data for potential undo
  const previousAvatarUrl = user.avatarUrl;
  const previousAvatarPositionX = user.avatarPositionX ?? 50;
  const previousAvatarPositionY = user.avatarPositionY ?? 50;
  const previousAvatarZoom = user.avatarZoom ?? 1.0;

  // Optimistically update UI
  setUser({ ...user, avatarUrl: undefined, avatarPositionX: 50, avatarPositionY: 50, avatarZoom: 1.0 });

  // Track if undo was clicked
  let undoClicked = false;

  // Show toast with undo option
  useToastStore.getState().addToast({
    message: t('userProfile.avatarRemoved'),
    type: 'info',
    action: {
      label: t('common.undo'),
      onClick: () => {
        undoClicked = true;
        // Restore avatar on undo
        setUser({
          ...user,
          avatarUrl: previousAvatarUrl,
          avatarPositionX: previousAvatarPositionX,
          avatarPositionY: previousAvatarPositionY,
          avatarZoom: previousAvatarZoom,
        });
      },
    },
    duration: 5000,
  });

  // Wait for toast duration then send delete request if not undone
  setTimeout(async () => {
    if (!undoClicked) {
      try {
        await userApi.removeAvatar();
      } catch (error) {
        console.error('Failed to remove avatar:', error);
        // Restore avatar on error
        setUser({
          ...user,
          avatarUrl: previousAvatarUrl,
          avatarPositionX: previousAvatarPositionX,
          avatarPositionY: previousAvatarPositionY,
          avatarZoom: previousAvatarZoom,
        });
        toast.error(t('common.error'));
      }
    }
  }, 5000);
};
