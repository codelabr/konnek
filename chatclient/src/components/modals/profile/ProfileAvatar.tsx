import { type ChangeEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Trash2, Move } from 'lucide-react';
import { Avatar } from '../../common/Avatar';
import { Tooltip } from '../../common/Tooltip';
import { getFullUrl } from './profileUtils';
import type { User } from '../../../types';

interface ProfileAvatarProps {
  user: User;
  avatarInputRef: RefObject<HTMLInputElement | null>;
  isUploadingAvatar: boolean;
  handleEditAvatarPosition: () => void;
  handleRemoveAvatar: () => void;
  handleAvatarChange: (e: ChangeEvent<HTMLInputElement>) => void;
}

/** Avatar overlapping the cover, with change / reposition / remove buttons on hover. */
export function ProfileAvatar({
  user,
  avatarInputRef,
  isUploadingAvatar,
  handleEditAvatarPosition,
  handleRemoveAvatar,
  handleAvatarChange,
}: ProfileAvatarProps) {
  const { t } = useTranslation();

  return (
    <div className="absolute -bottom-12 left-6">
      <div className="relative group">
        <div className="w-24 h-24 rounded-full border-4 border-white shadow-lg overflow-hidden bg-gray-200">
          {user.avatarUrl ? (
            <img
              src={getFullUrl(user.avatarUrl)}
              alt={user.displayName}
              className="w-full h-full object-cover"
              style={{
                transformOrigin: `${user.avatarPositionX ?? 50}% ${user.avatarPositionY ?? 50}%`,
                transform: `scale(${user.avatarZoom ?? 1})`,
              }}
            />
          ) : (
            <Avatar
              alt={user.displayName}
              size="xl"
            />
          )}
        </div>

        {/* Avatar action buttons - shown on hover */}
        <div className="absolute inset-0 rounded-full flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-black/30">
          {/* Change avatar button */}
          <Tooltip text={t('userProfile.changeAvatar')} position="bottom">
            <button
              onClick={() => avatarInputRef.current?.click()}
              disabled={isUploadingAvatar}
              className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors disabled:opacity-50"
            >
              {isUploadingAvatar ? (
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
            </button>
          </Tooltip>

          {/* Reposition button - only shown when avatar exists */}
          {user.avatarUrl && (
            <Tooltip text={t('userProfile.repositionAvatar')} position="bottom">
              <button
                onClick={handleEditAvatarPosition}
                className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
              >
                <Move className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}

          {/* Remove button - only shown when avatar exists */}
          {user.avatarUrl && (
            <Tooltip text={t('userProfile.removeAvatar')} position="bottom">
              <button
                onClick={handleRemoveAvatar}
                className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
        </div>

        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          onChange={handleAvatarChange}
          className="hidden"
        />
      </div>
    </div>
  );
}
