import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, X } from 'lucide-react';
import { summaryApi } from '../../api/summaryApi';
import { useSettingsStore } from '../../store/settingsStore';
import { useUIStore } from '../../store/uiStore';
import { summariesOnForType } from '../../utils/summaries';
import type { Room } from '../../types';
import type { RoomSummaryCatchUp } from '../../types/summary';

/** Unread messages before the card is offered (RoomSummaryQueryService.CATCH_UP_THRESHOLD) */
const CATCH_UP_THRESHOLD = 20;
const MAX_OVERVIEWS = 3;
const dismissKey = (roomId: number) => `konnek.summaryCardDismissed.${roomId}`;

interface MissedSummaryCardProps {
  room: Room;
}

/**
 * "You missed N messages" with the overviews of the summaries covering them. Mount it keyed by room id: the unread
 * count is read once, before opening the room clears it. Dismissing hides it for this unread range (session).
 */
export function MissedSummaryCard({ room }: MissedSummaryCardProps) {
  const { t } = useTranslation();
  const [unreadAtOpen] = useState(() => room.unreadCount ?? 0);
  const summariesAvailable = useSettingsStore((state) => state.clientSettings?.summariesAvailable ?? false);
  const userSettings = useSettingsStore((state) => state.synced);
  const [catchUp, setCatchUp] = useState<RoomSummaryCatchUp | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const eligible = summariesAvailable
    && !room.summariesDisabled
    && summariesOnForType(userSettings, room.type)
    && unreadAtOpen >= CATCH_UP_THRESHOLD;

  useEffect(() => {
    if (!eligible) return;
    let cancelled = false;
    summaryApi
      .catchUp(room.id)
      .then((result) => {
        if (!cancelled) setCatchUp(result);
      })
      .catch(() => {
        // The card is optional; the room works without it
      });
    return () => {
      cancelled = true;
    };
  }, [eligible, room.id]);

  if (!eligible || dismissed || !catchUp || catchUp.segments.length === 0) return null;
  const range = String(catchUp.lastReadMessageId ?? 0);
  if (sessionStorage.getItem(dismissKey(room.id)) === range) return null;

  const handleDismiss = () => {
    sessionStorage.setItem(dismissKey(room.id), range);
    setDismissed(true);
  };

  const count = Math.max(catchUp.unreadCount, unreadAtOpen);
  const overviews = catchUp.segments.slice(-MAX_OVERVIEWS).map((segment) => segment.content.overview);

  return (
    <div className="px-4 pt-3">
      <div role="region" aria-label={t('summary.missedTitle', { count })} className="rounded-lg border border-brand-200 bg-white shadow-sm p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Sparkles className="w-4 h-4 text-brand-600 shrink-0" />
            {t('summary.missedTitle', { count })}
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t('summary.dismiss')}
            className="p-1 -m-1 rounded hover:bg-gray-100"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>
        <div className="mt-2 space-y-1.5">
          {overviews.map((overview, i) => (
            <p key={i} className="text-sm text-gray-700 line-clamp-3">{overview}</p>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-gray-400">{t('summary.footer')}</span>
          <button
            type="button"
            onClick={() => useUIStore.getState().openSummaryPanel()}
            className="text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            {t('summary.openSummary')}
          </button>
        </div>
      </div>
    </div>
  );
}
