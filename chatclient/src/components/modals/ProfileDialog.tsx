import { useState, useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Info, Check } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useAuthStore } from '../../store/authStore';
import { userApi } from '../../api/userApi';
import { AvatarPositionModal } from './AvatarPositionModal';
import { toast } from 'react-hot-toast';
import { validateFileSize } from '../../utils/fileValidation';
import { getServerErrorMessage } from '../../utils/apiError';
import { clsx } from 'clsx';
import type { Gender } from '../../types';
import { getFullUrl } from './profile/profileUtils';
import { removeAvatarWithUndo, removeCoverWithUndo } from './profile/removeWithUndo';
import { useCoverDrag } from './profile/useCoverDrag';
import { ProfileCover } from './profile/ProfileCover';
import { ProfileAvatar } from './profile/ProfileAvatar';
import { ProfilePersonalInfo } from './profile/ProfilePersonalInfo';

export function ProfileDialog() {
  const { t } = useTranslation();
  const isOpen = useUIStore((state) => state.showUserProfileModal);
  const closeModal = () => useUIStore.getState().setShowUserProfileModal(false);
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);

  // Mode state
  const [isEditMode, setIsEditMode] = useState(false);

  // Form state (for edit mode)
  const [displayName, setDisplayName] = useState('');
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');

  // Photo upload state
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Cover positioning state
  const [isPositioningCover, setIsPositioningCover] = useState(false);
  const [coverPositionY, setCoverPositionY] = useState(50);
  const [isSavingPosition, setIsSavingPosition] = useState(false);
  const isCoverUploadingRef = useRef(false); // Track if we're in cover upload flow

  // Avatar positioning state
  const [showAvatarPositionModal, setShowAvatarPositionModal] = useState(false);
  const [avatarPositionX, setAvatarPositionX] = useState(50);
  const [avatarPositionY, setAvatarPositionY] = useState(50);
  const [avatarZoom, setAvatarZoom] = useState(1.0);
  const [isSavingAvatarPosition, setIsSavingAvatarPosition] = useState(false);
  const [pendingAvatarUrl, setPendingAvatarUrl] = useState<string | null>(null);
  const isAvatarUploadingRef = useRef(false); // Track if we're in upload flow

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const coverContainerRef = useRef<HTMLDivElement>(null);
  const coverImageRef = useRef<HTMLImageElement>(null);

  // Initialize form state when modal opens or user changes
  useEffect(() => {
    if (isOpen && user) {
      setDisplayName(user.displayName || '');
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setDateOfBirth(user.dateOfBirth || '');
      setGender(user.gender || '');
      setIsEditMode(false);
      setDisplayNameError(null);

      // Only reset cover positioning state if not in upload flow
      if (!isCoverUploadingRef.current) {
        setCoverPositionY(user.coverPositionY ?? 50);
        setIsPositioningCover(false);
      }

      // Only reset avatar positioning state if not in upload flow
      if (!isAvatarUploadingRef.current) {
        setAvatarPositionX(user.avatarPositionX ?? 50);
        setAvatarPositionY(user.avatarPositionY ?? 50);
        setAvatarZoom(user.avatarZoom ?? 1.0);
        setShowAvatarPositionModal(false);
        setPendingAvatarUrl(null);
      }
    }
  }, [isOpen, user]);

  // Check if form has changes
  const hasChanges = useCallback(() => {
    if (!user) return false;
    return (
      displayName !== (user.displayName || '') ||
      phone !== (user.phone || '') ||
      email !== (user.email || '') ||
      dateOfBirth !== (user.dateOfBirth || '') ||
      gender !== (user.gender || '')
    );
  }, [user, displayName, phone, email, dateOfBirth, gender]);

  // Handle avatar upload (then enter positioning mode)
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const sizeCheck = validateFileSize(file);
    if (!sizeCheck.valid) {
      toast.error(sizeCheck.error ?? t('common.uploadFailed'));
      if (avatarInputRef.current) avatarInputRef.current.value = '';
      return;
    }

    setIsUploadingAvatar(true);
    isAvatarUploadingRef.current = true; // Mark that we're in upload flow
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadResult = await userApi.uploadAvatar(formData);

      // Update profile with new avatar URL and default position/zoom
      const updatedUser = await userApi.updateProfile({
        avatarUrl: uploadResult.url,
        avatarPositionX: 50,
        avatarPositionY: 50,
        avatarZoom: 1.0,
      });
      setUser(updatedUser);

      // Set positioning state AFTER setUser to ensure they're not reset
      setAvatarPositionX(50);
      setAvatarPositionY(50);
      setAvatarZoom(1.0);
      setPendingAvatarUrl(getFullUrl(uploadResult.url) || null);
      setShowAvatarPositionModal(true);
    } catch (error) {
      console.error('Failed to upload avatar:', error);
      toast.error(getServerErrorMessage(error) ?? t('common.uploadFailed'));
      isAvatarUploadingRef.current = false; // Reset on error
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
      }
    }
  };

  // Handle cover photo upload (then enter positioning mode)
  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    const sizeCheck = validateFileSize(file);
    if (!sizeCheck.valid) {
      toast.error(sizeCheck.error ?? t('common.uploadFailed'));
      if (coverInputRef.current) coverInputRef.current.value = '';
      return;
    }

    setIsUploadingCover(true);
    isCoverUploadingRef.current = true; // Mark that we're in upload flow
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadResult = await userApi.uploadCoverPhoto(formData);

      // Update profile with new cover URL and default position
      const updatedUser = await userApi.updateProfile({
        coverPhotoUrl: uploadResult.url,
        coverPositionY: 50 // Default to center
      });
      setUser(updatedUser);

      // Set positioning state AFTER setUser to ensure they're not reset
      setCoverPositionY(50);
      setIsPositioningCover(true);
      toast.success(t('userProfile.dragToPosition'));
    } catch (error) {
      console.error('Failed to upload cover:', error);
      toast.error(getServerErrorMessage(error) ?? t('common.uploadFailed'));
      isCoverUploadingRef.current = false; // Reset on error
    } finally {
      setIsUploadingCover(false);
      if (coverInputRef.current) {
        coverInputRef.current.value = '';
      }
    }
  };

  const { isDragging, handleCoverMouseDown, handleCoverTouchStart } = useCoverDrag({
    isPositioningCover,
    coverPositionY,
    setCoverPositionY,
    coverContainerRef,
  });

  // Save cover position
  const handleSaveCoverPosition = async () => {
    if (!user) return;

    setIsSavingPosition(true);
    try {
      const updatedUser = await userApi.updateProfile({ coverPositionY });
      setUser(updatedUser);
      setIsPositioningCover(false);
      isCoverUploadingRef.current = false; // Reset upload flow flag
      toast.success(t('userProfile.positionSaved'));
    } catch (error) {
      console.error('Failed to save cover position:', error);
      toast.error(t('common.error'));
    } finally {
      setIsSavingPosition(false);
    }
  };

  // Cancel cover positioning
  const handleCancelPositioning = () => {
    setCoverPositionY(user?.coverPositionY ?? 50);
    setIsPositioningCover(false);
    isCoverUploadingRef.current = false; // Reset upload flow flag
  };

  // Enter cover positioning mode
  const handleEditCoverPosition = () => {
    setIsPositioningCover(true);
  };

  // Remove cover photo with undo
  const handleRemoveCover = () => {
    if (!user) return;
    removeCoverWithUndo(user, setUser, t);
  };

  // Save avatar position and zoom
  const handleSaveAvatarPosition = async (posX: number, posY: number, zoom: number) => {
    if (!user) return;

    setIsSavingAvatarPosition(true);
    try {
      const updatedUser = await userApi.updateProfile({
        avatarPositionX: posX,
        avatarPositionY: posY,
        avatarZoom: zoom,
      });
      setUser(updatedUser);
      setAvatarPositionX(posX);
      setAvatarPositionY(posY);
      setAvatarZoom(zoom);
      setShowAvatarPositionModal(false);
      setPendingAvatarUrl(null);
      isAvatarUploadingRef.current = false; // Reset upload flow flag
      toast.success(t('userProfile.avatarPositionSaved'));
    } catch (error) {
      console.error('Failed to save avatar position:', error);
      toast.error(t('common.error'));
    } finally {
      setIsSavingAvatarPosition(false);
    }
  };

  // Cancel avatar positioning
  const handleCancelAvatarPosition = () => {
    setShowAvatarPositionModal(false);
    setPendingAvatarUrl(null);
    isAvatarUploadingRef.current = false; // Reset upload flow flag
  };

  // Open avatar positioning modal for existing avatar
  const handleEditAvatarPosition = () => {
    if (user?.avatarUrl) {
      setAvatarPositionX(user.avatarPositionX ?? 50);
      setAvatarPositionY(user.avatarPositionY ?? 50);
      setAvatarZoom(user.avatarZoom ?? 1.0);
      setPendingAvatarUrl(getFullUrl(user.avatarUrl) || null);
      setShowAvatarPositionModal(true);
    }
  };

  // Remove avatar with undo
  const handleRemoveAvatar = () => {
    if (!user) return;
    removeAvatarWithUndo(user, setUser, t);
  };

  // Validate display name
  const validateDisplayName = useCallback((value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) {
      return t('userProfile.displayNameRequired');
    }
    if (trimmed.length < 2) {
      return t('userProfile.displayNameMinLength');
    }
    if (trimmed.length > 50) {
      return t('userProfile.displayNameMaxLength');
    }
    return null;
  }, [t]);

  // Handle display name change with validation
  const handleDisplayNameChange = useCallback((value: string) => {
    setDisplayName(value);
    // Clear error when user starts typing, validate on blur or save
    if (displayNameError) {
      setDisplayNameError(null);
    }
  }, [displayNameError]);

  // Handle save profile info
  const handleSave = async () => {
    if (!user) return;

    // Validate display name
    const nameError = validateDisplayName(displayName);
    if (nameError) {
      setDisplayNameError(nameError);
      return;
    }

    if (!hasChanges()) return;

    setIsSaving(true);
    try {
      const updatedUser = await userApi.updateProfile({
        displayName: displayName.trim() || undefined,
        phone: phone || undefined,
        email: email || undefined,
        dateOfBirth: dateOfBirth || undefined,
        gender: gender || undefined,
      });
      setUser(updatedUser);
      toast.success(t('userProfile.profileUpdated'));
      setIsEditMode(false);
      setDisplayNameError(null);
    } catch (error) {
      console.error('Failed to update profile:', error);
      toast.error(t('common.error'));
    } finally {
      setIsSaving(false);
    }
  };

  // Handle discard changes
  const handleDiscard = () => {
    if (user) {
      setDisplayName(user.displayName || '');
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setDateOfBirth(user.dateOfBirth || '');
      setGender(user.gender || '');
    }
    setIsEditMode(false);
    setDisplayNameError(null);
  };

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-neutral-900/40 backdrop-blur-sm"
        onClick={closeModal}
      />

      {/* Dialog */}
      <div
        className="relative bg-white rounded-lg shadow-elevation-64 w-[450px] max-w-[95vw] max-h-[90vh] overflow-hidden flex flex-col border border-neutral-300"
      >
        {/* Close button */}
        <button
          onClick={closeModal}
          className="absolute top-3 right-3 z-20 p-1.5 text-white/80 hover:text-white hover:bg-black/20 rounded-full transition-colors"
          aria-label={t('common.close')}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Fixed header section */}
        <div className="flex-shrink-0">
          {/* Cover Photo Section */}
          <div className="relative">
            {/* Cover photo with 3:1 aspect ratio */}
            <ProfileCover
              user={user}
              coverContainerRef={coverContainerRef}
              coverImageRef={coverImageRef}
              coverInputRef={coverInputRef}
              isPositioningCover={isPositioningCover}
              isDragging={isDragging}
              coverPositionY={coverPositionY}
              isSavingPosition={isSavingPosition}
              isUploadingCover={isUploadingCover}
              handleCoverMouseDown={handleCoverMouseDown}
              handleCoverTouchStart={handleCoverTouchStart}
              handleCancelPositioning={handleCancelPositioning}
              handleSaveCoverPosition={handleSaveCoverPosition}
              handleEditCoverPosition={handleEditCoverPosition}
              handleRemoveCover={handleRemoveCover}
              handleCoverChange={handleCoverChange}
            />

            {/* Avatar overlapping cover */}
            <ProfileAvatar
              user={user}
              avatarInputRef={avatarInputRef}
              isUploadingAvatar={isUploadingAvatar}
              handleEditAvatarPosition={handleEditAvatarPosition}
              handleRemoveAvatar={handleRemoveAvatar}
              handleAvatarChange={handleAvatarChange}
            />
          </div>

          {/* User info header */}
          <div className="pt-14 px-6 pb-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-semibold text-gray-900 truncate">
                  {isEditMode ? displayName || user.displayName : user.displayName}
                </h2>
                <p className="text-sm text-gray-500 truncate">@{user.username}</p>
              </div>
              {isEditMode ? (
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={handleDiscard}
                    disabled={isSaving}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-800 border border-transparent hover:border-gray-300 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <X className="w-4 h-4" />
                    {t('common.cancel')}
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={isSaving || !hasChanges()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 border border-transparent hover:border-brand-300 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {isSaving ? (
                      <div className="w-4 h-4 border-2 border-brand-300 border-t-brand-600 rounded-full animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    {isSaving ? t('common.saving') : t('userProfile.saveChanges')}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setIsEditMode(true)}
                  className="px-3 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                >
                  {t('userProfile.editProfile')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable form content */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {/* Display Name Section (only in edit mode) */}
          {isEditMode && (
            <div className="px-6 py-4 bg-brand-50/50 border-l-2 border-brand-400">
              <div className="space-y-1">
                <label className="block text-sm text-gray-500">
                  {t('userProfile.displayName')}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => handleDisplayNameChange(e.target.value)}
                  onBlur={() => {
                    const error = validateDisplayName(displayName);
                    setDisplayNameError(error);
                  }}
                  placeholder={t('userProfile.displayNamePlaceholder')}
                  maxLength={50}
                  className={clsx(
                    'w-full px-3 py-2 text-sm font-semibold text-gray-900 bg-white border rounded-lg focus:outline-none focus:ring-2 transition-colors',
                    displayNameError
                      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
                      : 'border-gray-300 focus:ring-brand-500 focus:border-brand-500'
                  )}
                />
                {displayNameError && (
                  <p className="text-xs text-red-500 mt-1">{displayNameError}</p>
                )}
                <p className="text-xs text-gray-400 mt-1">
                  {displayName.length}/50
                </p>
              </div>
            </div>
          )}

          {/* Divider between Basic Info and Personal Info (only in edit mode) */}
          {isEditMode && <div className="mx-6 border-t border-gray-200" />}

          {/* Personal Information Section with slide transition */}
          <ProfilePersonalInfo
            user={user}
            isEditMode={isEditMode}
            dateOfBirth={dateOfBirth}
            setDateOfBirth={setDateOfBirth}
            gender={gender}
            setGender={setGender}
            phone={phone}
            setPhone={setPhone}
            email={email}
            setEmail={setEmail}
          />

          {/* Privacy note */}
          <div className="px-6 pb-4">
            <div className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg">
              <Info className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-gray-500">
                {t('userProfile.privacyNote')}
              </p>
            </div>
          </div>
        </div>

      </div>

      {/* Avatar Position Modal */}
      {pendingAvatarUrl && (
        <AvatarPositionModal
          isOpen={showAvatarPositionModal}
          imageUrl={pendingAvatarUrl}
          initialPositionX={avatarPositionX}
          initialPositionY={avatarPositionY}
          initialZoom={avatarZoom}
          onSave={handleSaveAvatarPosition}
          onCancel={handleCancelAvatarPosition}
          isSaving={isSavingAvatarPosition}
        />
      )}
    </div>
  );
}
