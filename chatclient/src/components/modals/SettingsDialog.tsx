import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Palette,
  Bell,
  MessageSquare,
  Shield,
  Globe,
  Image,
  Phone,
  AlertCircle,
  RotateCcw,
  Volume2,
  Sparkles,
} from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useSettingsStore, type LocalSettings, type UserSettings } from '../../store/settingsStore';
import { DraggableDialog } from '../common/DraggableDialog';
import { CustomSelect } from '../common/CustomSelect';
import { notificationService } from '../../services/notificationService';
import { DEFAULT_LANGUAGE, LANGUAGES } from '../../i18n';
import { SummarySettings } from '../summary/SummarySettings';

// Category definitions
type SettingsCategory = 'appearance' | 'notifications' | 'chat' | 'privacy' | 'language' | 'media' | 'calls' | 'summaries';

interface CategoryConfig {
  id: SettingsCategory;
  icon: typeof Palette;
  labelKey: string;
}

const CATEGORIES: CategoryConfig[] = [
  { id: 'appearance', icon: Palette, labelKey: 'settings.categories.appearance' },
  { id: 'notifications', icon: Bell, labelKey: 'settings.categories.notifications' },
  { id: 'chat', icon: MessageSquare, labelKey: 'settings.categories.chat' },
  { id: 'calls', icon: Phone, labelKey: 'settings.categories.calls' },
  { id: 'privacy', icon: Shield, labelKey: 'settings.categories.privacy' },
  { id: 'language', icon: Globe, labelKey: 'settings.categories.language' },
  { id: 'media', icon: Image, labelKey: 'settings.categories.media' },
  // Shown only while the server offers summaries
  { id: 'summaries', icon: Sparkles, labelKey: 'settings.categories.summaries' },
];

// Draft state combining local and synced settings
interface DraftSettings {
  local: LocalSettings;
  synced: UserSettings;
}

export function SettingsDialog() {
  const { t, i18n } = useTranslation();
  const isOpen = useUIStore((state) => state.showSettingsModal);
  const closeModal = useCallback(() => useUIStore.getState().setShowSettingsModal(false), []);

  // Store values
  const storeLocal = useSettingsStore((state) => state.local);
  const storeSynced = useSettingsStore((state) => state.synced);
  const syncedLoading = useSettingsStore((state) => state.syncedLoading);
  const fetchUserSettings = useSettingsStore((state) => state.fetchUserSettings);
  const updateUserSettings = useSettingsStore((state) => state.updateUserSettings);
  const setFontSize = useSettingsStore((state) => state.setFontSize);
  const setMessageDensity = useSettingsStore((state) => state.setMessageDensity);
  const setTimeFormat = useSettingsStore((state) => state.setTimeFormat);
  const setSoundVolume = useSettingsStore((state) => state.setSoundVolume);
  const summariesAvailable = useSettingsStore((state) => state.clientSettings?.summariesAvailable ?? false);

  // Local component state
  const [selectedCategory, setActiveCategory] = useState<SettingsCategory>('appearance');
  const categories = CATEGORIES.filter((c) => c.id !== 'summaries' || summariesAvailable);
  const activeCategory = categories.some((c) => c.id === selectedCategory) ? selectedCategory : 'appearance';
  const [draft, setDraft] = useState<DraftSettings>({ local: storeLocal, synced: storeSynced });
  const [showDiscardWarning, setShowDiscardWarning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isVolumeAnimating, setIsVolumeAnimating] = useState(false);
  const [isEnterKeyDescHighlighted, setIsEnterKeyDescHighlighted] = useState(false);

  // Load settings when dialog opens
  useEffect(() => {
    if (isOpen) {
      fetchUserSettings();
      setDraft({ local: storeLocal, synced: storeSynced });
    }
  }, [isOpen, fetchUserSettings, storeLocal, storeSynced]);

  // Check if there are unsaved changes
  const hasUnsavedChanges = useCallback(() => {
    return (
      JSON.stringify(draft.local) !== JSON.stringify(storeLocal) ||
      JSON.stringify(draft.synced) !== JSON.stringify(storeSynced)
    );
  }, [draft, storeLocal, storeSynced]);

  // Update draft local setting
  const updateLocalDraft = <K extends keyof LocalSettings>(key: K, value: LocalSettings[K]) => {
    setDraft((prev) => ({
      ...prev,
      local: { ...prev.local, [key]: value },
    }));
  };

  // Update draft synced setting
  const updateSyncedDraft = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    setDraft((prev) => ({
      ...prev,
      synced: { ...prev.synced, [key]: value },
    }));
  };

  // Handle close with unsaved changes check
  const handleClose = useCallback(() => {
    if (hasUnsavedChanges()) {
      setShowDiscardWarning(true);
    } else {
      closeModal();
    }
  }, [hasUnsavedChanges, closeModal]);

  // Discard changes and close
  const handleDiscard = useCallback(() => {
    setShowDiscardWarning(false);
    setDraft({ local: storeLocal, synced: storeSynced });
    closeModal();
  }, [closeModal, storeLocal, storeSynced]);

  // Save all changes
  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      // Save local settings
      setFontSize(draft.local.fontSize);
      setMessageDensity(draft.local.messageDensity);
      setTimeFormat(draft.local.timeFormat);
      setSoundVolume(draft.local.soundVolume);

      // Save synced settings to backend
      await updateUserSettings(draft.synced);

      // Update language if changed
      if (draft.synced.language !== i18n.language) {
        i18n.changeLanguage(draft.synced.language);
      }

      closeModal();
    } catch (error) {
      console.error('Failed to save settings:', error);
    } finally {
      setSaving(false);
    }
  }, [draft, setFontSize, setMessageDensity, setTimeFormat, setSoundVolume, updateUserSettings, i18n, closeModal]);

  // Reset to defaults
  const handleReset = useCallback(async () => {
    const defaultLocal: LocalSettings = {
      fontSize: 'medium',
      messageDensity: 'comfortable',
      timeFormat: '24h',
      soundVolume: 50,
      hasPromptedNotificationPermission: draft.local.hasPromptedNotificationPermission,
    };

    const defaultSynced: UserSettings = {
      desktopNotifications: true,
      notificationSounds: true,
      showMessagePreview: true,
      notificationDelaySeconds: 3,
      notificationDisplaySeconds: 5,
      emoticonConversion: true,
      enterKeySends: true,
      showLinkPreviews: true,
      showOnlineStatus: true,
      sendReadReceipts: true,
      showTypingIndicator: true,
      imageSendQuality: 'STANDARD',
      autoDownloadMedia: 'ALWAYS',
      audioRecordingQuality: 'STANDARD',
      maxAudioDurationMinutes: 5,
      emojiAnimations: true,
      allowStrangersToCall: true,
      callTimeoutSeconds: 30,
      videoResolution: 'HD_720P',
      bandwidthAdaptation: true,
      dataSaverMode: false,
      shareAudioOnScreenShare: false,
      reconnectTimeoutSeconds: 30,
      language: DEFAULT_LANGUAGE,
      summaryEnabled: false,
      summaryDirect: true,
      summaryGroup: true,
      summaryChannel: true,
    };

    setDraft({ local: defaultLocal, synced: defaultSynced });
  }, [draft.local.hasPromptedNotificationPermission]);

  // Check if notifications are blocked by browser
  const isNotificationBlocked = notificationService.getPermissionStatus() === 'denied';

  // Play sound preview when volume slider is released
  const handleVolumePreview = useCallback((volume: number) => {
    // Don't play if volume is 0
    if (volume === 0) return;

    // Temporarily set the volume and play the sound
    notificationService.setVolume(volume);
    notificationService.playSound();

    // Animate the volume icon
    setIsVolumeAnimating(true);
    setTimeout(() => setIsVolumeAnimating(false), 400);
  }, []);

  // Handle desktop notification toggle
  const handleDesktopNotificationToggle = useCallback(async (enabled: boolean) => {
    if (enabled) {
      const permissionStatus = notificationService.getPermissionStatus();
      if (permissionStatus === 'granted') {
        updateSyncedDraft('desktopNotifications', true);
      } else if (permissionStatus === 'default') {
        const permission = await notificationService.requestPermission();
        updateSyncedDraft('desktopNotifications', permission === 'granted');
      } else {
        updateSyncedDraft('desktopNotifications', false);
      }
    } else {
      updateSyncedDraft('desktopNotifications', false);
    }
  }, []);

  // Render setting row with toggle switch (iOS-style)
  const renderToggle = (
    label: string,
    description: string | null,
    checked: boolean,
    onChange: (checked: boolean) => void,
    disabled?: boolean
  ) => (
    <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
      <div className="flex-1 mr-4">
        <span className="text-sm font-medium text-gray-700">{label}</span>
        {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => !disabled && onChange(!checked)}
        disabled={disabled}
        className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
          checked ? 'bg-brand-600' : 'bg-gray-300'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  // Render select dropdown
  const renderSelect = <T extends string>(
    label: string,
    description: string | null,
    value: T,
    options: { value: T; label: string }[],
    onChange: (value: T) => void
  ) => (
    <div className="py-3 border-b border-gray-100 last:border-0">
      <div className="flex items-center justify-between">
        <div className="flex-1 mr-4">
          <span className="text-sm font-medium text-gray-700">{label}</span>
          {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
        </div>
        <CustomSelect
          value={value}
          options={options}
          onChange={onChange}
          className="w-44"
        />
      </div>
    </div>
  );

  // Render slider
  const renderSlider = (
    label: string,
    description: string | null,
    value: number,
    min: number,
    max: number,
    onChange: (value: number) => void,
    disabled?: boolean,
    options?: {
      icon?: React.ReactNode;
      isIconAnimating?: boolean;
      onRelease?: (value: number) => void;
    }
  ) => (
    <div className="py-3 border-b border-gray-100 last:border-0">
      <div className="flex items-center justify-between mb-2">
        <div className="flex-1 mr-4">
          <div className="flex items-center gap-2">
            {options?.icon && (
              <span className={`text-gray-500 transition-transform ${options.isIconAnimating ? 'animate-pulse scale-125 text-brand-600' : ''}`}>
                {options.icon}
              </span>
            )}
            <span className="text-sm font-medium text-gray-700">{label}</span>
          </div>
          {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
        </div>
        <span className="text-sm text-gray-600 w-12 text-right">{value}%</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => options?.onRelease?.(Number((e.target as HTMLInputElement).value))}
        onKeyUp={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            options?.onRelease?.(Number((e.target as HTMLInputElement).value));
          }
        }}
        disabled={disabled}
        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed accent-brand-600"
      />
    </div>
  );

  // Render category content
  const renderCategoryContent = () => {
    switch (activeCategory) {
      case 'appearance':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.appearance')}</h3>
            {renderSelect(
              t('settings.appearance.fontSize'),
              t('settings.appearance.fontSizeDescription'),
              draft.local.fontSize,
              [
                { value: 'small', label: t('settings.appearance.fontSizeSmall') },
                { value: 'medium', label: t('settings.appearance.fontSizeMedium') },
                { value: 'large', label: t('settings.appearance.fontSizeLarge') },
              ],
              (v) => updateLocalDraft('fontSize', v)
            )}
            {renderSelect(
              t('settings.appearance.messageDensity'),
              t('settings.appearance.messageDensityDescription'),
              draft.local.messageDensity,
              [
                { value: 'compact', label: t('settings.appearance.messageDensityCompact') },
                { value: 'comfortable', label: t('settings.appearance.messageDensityComfortable') },
                { value: 'spacious', label: t('settings.appearance.messageDensitySpacious') },
              ],
              (v) => updateLocalDraft('messageDensity', v)
            )}
            {renderSelect(
              t('settings.appearance.timeFormat'),
              t('settings.appearance.timeFormatDescription'),
              draft.local.timeFormat,
              [
                { value: '12h', label: t('settings.appearance.timeFormat12h') },
                { value: '24h', label: t('settings.appearance.timeFormat24h') },
              ],
              (v) => updateLocalDraft('timeFormat', v)
            )}
            {renderToggle(
              t('settings.appearance.emojiAnimations'),
              t('settings.appearance.emojiAnimationsDescription'),
              draft.synced.emojiAnimations,
              (v) => updateSyncedDraft('emojiAnimations', v)
            )}
          </div>
        );

      case 'notifications':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.notifications')}</h3>
            <div className="mb-2">
              {renderToggle(
                t('settings.notifications.desktopNotifications'),
                isNotificationBlocked ? t('settings.notifications.blocked') : t('settings.notifications.desktopNotificationsDescription'),
                draft.synced.desktopNotifications,
                handleDesktopNotificationToggle,
                isNotificationBlocked
              )}
              {isNotificationBlocked && (
                <p className="text-xs text-amber-600 flex items-center gap-1 mt-1 ml-0">
                  <AlertCircle className="w-3 h-3" />
                  {t('settings.notifications.blockedHint')}
                </p>
              )}
            </div>
            {renderToggle(
              t('settings.notifications.sounds'),
              t('settings.notifications.soundsDescription'),
              draft.synced.notificationSounds,
              (v) => updateSyncedDraft('notificationSounds', v),
              !draft.synced.desktopNotifications
            )}
            {renderSlider(
              t('settings.notifications.volume'),
              t('settings.notifications.volumeDescription'),
              draft.local.soundVolume,
              0,
              100,
              (v) => updateLocalDraft('soundVolume', v),
              !draft.synced.notificationSounds,
              {
                icon: <Volume2 className="w-4 h-4" />,
                isIconAnimating: isVolumeAnimating,
                onRelease: handleVolumePreview,
              }
            )}
            {renderToggle(
              t('settings.notifications.showPreview'),
              t('settings.notifications.showPreviewDescription'),
              draft.synced.showMessagePreview,
              (v) => updateSyncedDraft('showMessagePreview', v),
              !draft.synced.desktopNotifications
            )}
            {renderSelect(
              t('settings.notifications.delay'),
              t('settings.notifications.delayDescription'),
              String(draft.synced.notificationDelaySeconds),
              [
                { value: '0', label: t('settings.notifications.delayInstant') },
                { value: '1', label: t('settings.notifications.delay1s') },
                { value: '2', label: t('settings.notifications.delay2s') },
                { value: '3', label: t('settings.notifications.delay3s') },
                { value: '5', label: t('settings.notifications.delay5s') },
              ],
              (v) => updateSyncedDraft('notificationDelaySeconds', Number(v))
            )}
            {renderSelect(
              t('settings.notifications.displayDuration'),
              t('settings.notifications.displayDurationDescription'),
              String(draft.synced.notificationDisplaySeconds),
              [
                { value: '3', label: t('settings.notifications.display3s') },
                { value: '5', label: t('settings.notifications.display5s') },
                { value: '10', label: t('settings.notifications.display10s') },
                { value: '15', label: t('settings.notifications.display15s') },
                { value: '30', label: t('settings.notifications.display30s') },
              ],
              (v) => updateSyncedDraft('notificationDisplaySeconds', Number(v))
            )}
          </div>
        );

      case 'chat':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.chat')}</h3>
            {renderToggle(
              t('settings.chat.emoticonConversion'),
              t('settings.chat.emoticonConversionDescription'),
              draft.synced.emoticonConversion,
              (v) => updateSyncedDraft('emoticonConversion', v)
            )}
            {/* Special toggle for Enter Key with dynamic description and highlight animation */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
              <div className="flex-1 mr-4">
                <span className="text-sm font-medium text-gray-700">{t('settings.chat.enterKeySends')}</span>
                <p
                  className={`text-xs mt-0.5 transition-all duration-300 ${
                    isEnterKeyDescHighlighted
                      ? 'text-brand-600 bg-brand-50 -mx-1 px-1 rounded font-medium'
                      : 'text-gray-500'
                  }`}
                >
                  {draft.synced.enterKeySends
                    ? t('settings.chat.enterKeySendsDescription')
                    : t('settings.chat.enterKeySendsDescriptionOff')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const newValue = !draft.synced.enterKeySends;
                  updateSyncedDraft('enterKeySends', newValue);
                  // Trigger highlight animation
                  setIsEnterKeyDescHighlighted(true);
                  setTimeout(() => setIsEnterKeyDescHighlighted(false), 1500);
                }}
                className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 cursor-pointer ${
                  draft.synced.enterKeySends ? 'bg-brand-600' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                    draft.synced.enterKeySends ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            {renderToggle(
              t('settings.chat.linkPreviews'),
              t('settings.chat.linkPreviewsDescription'),
              draft.synced.showLinkPreviews,
              (v) => updateSyncedDraft('showLinkPreviews', v)
            )}
          </div>
        );

      case 'privacy':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.privacy')}</h3>
            {renderToggle(
              t('settings.privacy.showOnlineStatus'),
              t('settings.privacy.showOnlineStatusDescription'),
              draft.synced.showOnlineStatus,
              (v) => updateSyncedDraft('showOnlineStatus', v)
            )}
            {renderToggle(
              t('settings.privacy.sendReadReceipts'),
              t('settings.privacy.sendReadReceiptsDescription'),
              draft.synced.sendReadReceipts,
              (v) => updateSyncedDraft('sendReadReceipts', v)
            )}
            {renderToggle(
              t('settings.privacy.showTypingIndicator'),
              t('settings.privacy.showTypingIndicatorDescription'),
              draft.synced.showTypingIndicator,
              (v) => updateSyncedDraft('showTypingIndicator', v)
            )}
          </div>
        );

      case 'language':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.language')}</h3>
            {renderSelect(
              t('settings.language.language'),
              t('settings.language.languageDescription'),
              draft.synced.language,
              LANGUAGES.map((language) => ({ value: language.code, label: language.nativeName })),
              (v) => updateSyncedDraft('language', v)
            )}
          </div>
        );

      case 'summaries':
        return (
          <SummarySettings
            settings={draft.synced}
            onChange={(key, value) => updateSyncedDraft(key, value)}
            renderToggle={renderToggle}
          />
        );

      case 'media':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.media')}</h3>
            {renderSelect(
              t('settings.media.imageSendQuality'),
              t('settings.media.imageSendQualityDescription'),
              draft.synced.imageSendQuality,
              [
                { value: 'ORIGINAL', label: t('settings.media.qualityOriginal') },
                { value: 'STANDARD', label: t('settings.media.qualityStandard') },
              ],
              (v) => updateSyncedDraft('imageSendQuality', v)
            )}
            {renderSelect(
              t('settings.media.autoDownload'),
              t('settings.media.autoDownloadDescription'),
              draft.synced.autoDownloadMedia,
              [
                { value: 'ALWAYS', label: t('settings.media.autoDownloadAlways') },
                { value: 'WIFI_ONLY', label: t('settings.media.autoDownloadWifiOnly') },
                { value: 'NEVER', label: t('settings.media.autoDownloadNever') },
              ],
              (v) => updateSyncedDraft('autoDownloadMedia', v)
            )}
            {renderSelect(
              t('settings.media.audioQuality'),
              t('settings.media.audioQualityDescription'),
              draft.synced.audioRecordingQuality,
              [
                { value: 'STANDARD', label: t('settings.media.qualityStandard') },
                { value: 'HIGH', label: t('settings.media.qualityHigh') },
              ],
              (v) => updateSyncedDraft('audioRecordingQuality', v)
            )}
            {renderSelect(
              t('settings.media.maxAudioDuration'),
              t('settings.media.maxAudioDurationDescription'),
              String(draft.synced.maxAudioDurationMinutes),
              [
                { value: '1', label: t('settings.media.duration1min') },
                { value: '3', label: t('settings.media.duration3min') },
                { value: '5', label: t('settings.media.duration5min') },
                { value: '10', label: t('settings.media.duration10min') },
              ],
              (v) => updateSyncedDraft('maxAudioDurationMinutes', Number(v))
            )}
          </div>
        );

      case 'calls':
        return (
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{t('settings.categories.calls')}</h3>
            {renderToggle(
              t('settings.calls.allowStrangersToCall'),
              t('settings.calls.allowStrangersToCallDescription'),
              draft.synced.allowStrangersToCall,
              (v) => updateSyncedDraft('allowStrangersToCall', v)
            )}
            {renderSelect(
              t('settings.calls.callTimeout'),
              t('settings.calls.callTimeoutDescription'),
              String(draft.synced.callTimeoutSeconds),
              [
                { value: '15', label: t('settings.calls.timeout15s') },
                { value: '30', label: t('settings.calls.timeout30s') },
                { value: '45', label: t('settings.calls.timeout45s') },
                { value: '60', label: t('settings.calls.timeout60s') },
              ],
              (v) => updateSyncedDraft('callTimeoutSeconds', Number(v))
            )}
            {renderSelect(
              t('settings.calls.videoResolution'),
              t('settings.calls.videoResolutionDescription'),
              draft.synced.videoResolution,
              [
                { value: 'SD_360P', label: t('settings.calls.resolution360p') },
                { value: 'HD_720P', label: t('settings.calls.resolution720p') },
                { value: 'FHD_1080P', label: t('settings.calls.resolution1080p') },
              ],
              (v) => updateSyncedDraft('videoResolution', v)
            )}
            {renderToggle(
              t('settings.calls.bandwidthAdaptation'),
              t('settings.calls.bandwidthAdaptationDescription'),
              draft.synced.bandwidthAdaptation,
              (v) => updateSyncedDraft('bandwidthAdaptation', v)
            )}
            {renderToggle(
              t('settings.calls.dataSaverMode'),
              t('settings.calls.dataSaverModeDescription'),
              draft.synced.dataSaverMode,
              (v) => updateSyncedDraft('dataSaverMode', v)
            )}
            {renderToggle(
              t('settings.calls.shareAudioOnScreenShare'),
              t('settings.calls.shareAudioOnScreenShareDescription'),
              draft.synced.shareAudioOnScreenShare,
              (v) => updateSyncedDraft('shareAudioOnScreenShare', v)
            )}
            {renderSelect(
              t('settings.calls.reconnectTimeout'),
              t('settings.calls.reconnectTimeoutDescription'),
              String(draft.synced.reconnectTimeoutSeconds),
              [
                { value: '15', label: t('settings.calls.timeout15s') },
                { value: '30', label: t('settings.calls.timeout30s') },
                { value: '45', label: t('settings.calls.timeout45s') },
                { value: '60', label: t('settings.calls.timeout60s') },
              ],
              (v) => updateSyncedDraft('reconnectTimeoutSeconds', Number(v))
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <>
      <DraggableDialog
        open={isOpen}
        onClose={handleClose}
        title={t('settings.title')}
        width="w-[800px] max-w-[95vw]"
        height="min-h-[400px] h-[70vh] max-h-[80vh]"
        noBodyScroll
        footer={
          <div className="flex flex-col w-full gap-3">
            {/* Unsaved changes warning */}
            {hasUnsavedChanges() && (
              <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span className="text-sm text-amber-700">{t('settings.unsavedChangesWarning')}</span>
              </div>
            )}
            {/* Action buttons */}
            <div className="flex items-center justify-between">
              <button
                onClick={handleReset}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                {t('settings.resetToDefaults')}
              </button>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleClose}
                  className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || syncedLoading}
                  className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </div>
          </div>
        }
      >
        <div className="flex h-full">
          {/* Sidebar */}
          <div className="w-48 flex-shrink-0 border-r border-gray-200 pr-4 overflow-y-auto">
            <nav className="space-y-1">
              {categories.map((category) => {
                const Icon = category.icon;
                const isActive = activeCategory === category.id;
                return (
                  <button
                    key={category.id}
                    onClick={() => setActiveCategory(category.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'text-brand-600' : 'text-gray-500'}`} />
                    {t(category.labelKey)}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Content */}
          <div className="flex-1 pl-6 pr-4 overflow-y-auto">
            {renderCategoryContent()}
          </div>
        </div>
      </DraggableDialog>

      {/* Discard Changes Warning */}
      {showDiscardWarning && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-sm mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">{t('settings.unsavedChanges')}</h3>
            </div>
            <p className="text-sm text-gray-600 mb-6">{t('settings.unsavedChangesMessage')}</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowDiscardWarning(false)}
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
              >
                {t('settings.keepEditing')}
              </button>
              <button
                onClick={handleDiscard}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
              >
                {t('settings.discardChanges')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
