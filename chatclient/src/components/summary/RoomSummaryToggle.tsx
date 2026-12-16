import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { summaryApi } from '../../api/summaryApi';
import { useAuthStore } from '../../store/authStore';
import { useChatStore } from '../../store/chatStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToastStore } from '../../store/toastStore';
import { canManageRoomSummaries } from '../../utils/summaries';
import type { Room } from '../../types';

/**
 * "Allow summaries in this room", for DM participants, the group creator and admins. Turning it off deletes the
 * room's summaries for everyone, so it asks first.
 */
export function RoomSummaryToggle({ room }: { room: Room }) {
  const { t } = useTranslation();
  const summariesAvailable = useSettingsStore((state) => state.clientSettings?.summariesAvailable ?? false);
  const user = useAuthStore((state) => state.user);
  const isAdmin = useAuthStore((state) => state.hasRole('KONNEK_ADMIN'));
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!summariesAvailable || !canManageRoomSummaries(room, user, isAdmin)) return null;
  const allowed = !room.summariesDisabled;

  const save = async (disabled: boolean) => {
    setSaving(true);
    try {
      const result = await summaryApi.setRoomDisabled(room.id, disabled);
      useChatStore.getState().updateRoom(room.id, { summariesDisabled: result.summariesDisabled });
      setConfirming(false);
    } catch {
      useToastStore.getState().addToast({ message: t('summary.roomToggleError'), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-4 py-3 border-t border-gray-100">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-gray-500 mt-0.5 shrink-0" />
          <div>
            <div className="text-sm font-medium text-gray-700">{t('summary.roomToggle')}</div>
            <p className="text-xs text-gray-500 mt-0.5">{t('summary.roomToggleDescription')}</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={allowed}
          aria-label={t('summary.roomToggle')}
          disabled={saving}
          onClick={() => (allowed ? setConfirming(true) : save(false))}
          className={clsx(
            'relative w-11 h-6 rounded-full transition-colors flex-shrink-0 disabled:opacity-50',
            allowed ? 'bg-brand-600' : 'bg-gray-300'
          )}
        >
          <span
            className={clsx(
              'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform',
              allowed ? 'translate-x-5' : 'translate-x-0'
            )}
          />
        </button>
      </div>
      {confirming && (
        <div className="mt-3 rounded-lg bg-red-50 p-3">
          <p className="text-xs text-red-700">{t('summary.roomToggleConfirm')}</p>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-3 py-1 text-xs font-medium text-gray-600 hover:bg-white rounded"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => save(true)}
              disabled={saving}
              className="px-3 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded disabled:opacity-50"
            >
              {t('summary.turnOff')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
