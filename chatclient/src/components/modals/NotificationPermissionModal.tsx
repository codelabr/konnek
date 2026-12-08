import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellOff, Loader2 } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';
import { notificationService } from '../../services/notificationService';
import { useSettingsStore } from '../../store/settingsStore';

interface NotificationPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NotificationPermissionModal({ isOpen, onClose }: NotificationPermissionModalProps) {
  const { t } = useTranslation();
  const [isRequesting, setIsRequesting] = useState(false);
  const setHasPromptedNotificationPermission = useSettingsStore((state) => state.setHasPromptedNotificationPermission);
  const setSyncedSetting = useSettingsStore((state) => state.setSyncedSetting);

  const handleEnable = async () => {
    setIsRequesting(true);
    try {
      const permission = await notificationService.requestPermission();
      setHasPromptedNotificationPermission(true);

      if (permission === 'granted') {
        setSyncedSetting('desktopNotifications', true);
      } else {
        setSyncedSetting('desktopNotifications', false);
      }
    } catch {
      // Permission request failed
      setSyncedSetting('desktopNotifications', false);
    } finally {
      setIsRequesting(false);
      onClose();
    }
  };

  const handleSkip = () => {
    setHasPromptedNotificationPermission(true);
    setSyncedSetting('desktopNotifications', false);
    onClose();
  };

  return (
    <DraggableDialog
      open={isOpen}
      onClose={handleSkip}
      title={t('notifications.permissionTitle')}
      width="max-w-md"
    >
      <div className="space-y-6">
        {/* Illustration */}
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-full bg-brand-100 flex items-center justify-center">
            <Bell className="w-10 h-10 text-brand-600" />
          </div>
        </div>

        {/* Description */}
        <div className="text-center space-y-2">
          <p className="text-gray-700">
            {t('notifications.permissionDescription')}
          </p>
          <p className="text-sm text-gray-500">
            {t('notifications.permissionHint')}
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3">
          <button
            onClick={handleEnable}
            disabled={isRequesting}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 transition-colors disabled:opacity-50"
          >
            {isRequesting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Bell className="w-4 h-4" />
                {t('notifications.enableNotifications')}
              </>
            )}
          </button>
          <button
            onClick={handleSkip}
            disabled={isRequesting}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            <BellOff className="w-4 h-4" />
            {t('notifications.notNow')}
          </button>
        </div>

        {/* Footer note */}
        <p className="text-xs text-center text-gray-400">
          {t('notifications.settingsNote')}
        </p>
      </div>
    </DraggableDialog>
  );
}
