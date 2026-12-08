import { type ChangeEvent, type MouseEvent, type RefObject, type TouchEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Camera, Check, Trash2, Move } from 'lucide-react';
import { clsx } from 'clsx';
import { Tooltip } from '../../common/Tooltip';
import { getFullUrl } from './profileUtils';
import type { User } from '../../../types';

interface ProfileCoverProps {
  user: User;
  coverContainerRef: RefObject<HTMLDivElement | null>;
  coverImageRef: RefObject<HTMLImageElement | null>;
  coverInputRef: RefObject<HTMLInputElement | null>;
  isPositioningCover: boolean;
  isDragging: boolean;
  coverPositionY: number;
  isSavingPosition: boolean;
  isUploadingCover: boolean;
  handleCoverMouseDown: (e: MouseEvent) => void;
  handleCoverTouchStart: (e: TouchEvent) => void;
  handleCancelPositioning: () => void;
  handleSaveCoverPosition: () => void;
  handleEditCoverPosition: () => void;
  handleRemoveCover: () => void;
  handleCoverChange: (e: ChangeEvent<HTMLInputElement>) => void;
}

/** 3:1 cover photo with upload, reposition (drag) and remove controls. */
export function ProfileCover({
  user,
  coverContainerRef,
  coverImageRef,
  coverInputRef,
  isPositioningCover,
  isDragging,
  coverPositionY,
  isSavingPosition,
  isUploadingCover,
  handleCoverMouseDown,
  handleCoverTouchStart,
  handleCancelPositioning,
  handleSaveCoverPosition,
  handleEditCoverPosition,
  handleRemoveCover,
  handleCoverChange,
}: ProfileCoverProps) {
  const { t } = useTranslation();

  return (
    <div
      ref={coverContainerRef}
      className={clsx(
        'w-full bg-gradient-to-br from-brand-700 via-brand-500 to-teal-400 relative overflow-hidden',
        isPositioningCover && 'cursor-grab',
        isDragging && 'cursor-grabbing'
      )}
      style={{ aspectRatio: '3/1' }}
      onMouseDown={handleCoverMouseDown}
      onTouchStart={handleCoverTouchStart}
    >
      {user.coverPhotoUrl && (
        <img
          ref={coverImageRef}
          src={getFullUrl(user.coverPhotoUrl)}
          alt=""
          className="w-full h-full object-cover select-none"
          style={{ objectPosition: `center ${coverPositionY}%` }}
          draggable={false}
        />
      )}

      {/* Positioning mode overlay */}
      {isPositioningCover && user.coverPhotoUrl && (
        <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
          <div className="flex items-center gap-2 px-4 py-2 bg-black/50 rounded-full text-white text-sm">
            <Move className="w-4 h-4" />
            <span>{t('userProfile.dragToReposition')}</span>
          </div>
        </div>
      )}

      {/* Action buttons */}
      {isPositioningCover ? (
        /* Positioning mode buttons: Save and Cancel */
        <div className="absolute bottom-3 right-3 flex gap-2">
          <Tooltip text={t('common.cancel')} position="left">
            <button
              onClick={handleCancelPositioning}
              disabled={isSavingPosition}
              className="p-2 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip text={t('common.save')} position="left">
            <button
              onClick={handleSaveCoverPosition}
              disabled={isSavingPosition}
              className="p-2 bg-brand-600 hover:bg-brand-700 text-white rounded-full transition-colors disabled:opacity-50"
            >
              {isSavingPosition ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
            </button>
          </Tooltip>
        </div>
      ) : user.coverPhotoUrl ? (
        /* View mode with cover: Edit position, Remove, and Change buttons */
        <div className="absolute bottom-3 right-3 flex gap-2">
          <Tooltip text={t('userProfile.repositionCover')} position="left">
            <button
              onClick={handleEditCoverPosition}
              className="p-2 bg-black/40 hover:bg-black/60 text-white rounded-full transition-colors"
            >
              <Move className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip text={t('userProfile.removeCover')} position="left">
            <button
              onClick={handleRemoveCover}
              className="p-2 bg-black/40 hover:bg-black/60 text-white rounded-full transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      ) : null}

      {/* Upload/Change cover button (always available when not positioning) */}
      {!isPositioningCover && (
        <div className="absolute top-3 left-3">
          <Tooltip text={user.coverPhotoUrl ? t('userProfile.changeCover') : t('userProfile.addCover')} position="bottom" align="start">
            <button
              onClick={() => coverInputRef.current?.click()}
              disabled={isUploadingCover}
              className="p-2 bg-black/40 hover:bg-black/60 text-white rounded-full transition-colors disabled:opacity-50"
            >
              {isUploadingCover ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
          </Tooltip>
        </div>
      )}
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={handleCoverChange}
        className="hidden"
      />
    </div>
  );
}
