import { useCallback, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { useChatStore } from '../../store/chatStore';
import { useRoomSummaries } from '../../hooks/useRoomSummaries';
import { useTimeFormatPattern } from '../../hooks/useFormattedTime';
import { getDateFnsLocale } from '../../i18n';
import { minutesUntil } from '../../utils/summaries';
import { Tooltip } from '../common/Tooltip';
import { SummarySegmentCard } from './SummarySegmentCard';

/** Right-hand panel with the active room's summaries and "Summarize now". */
export function SummaryPanel() {
  const { t, i18n } = useTranslation();
  const closeSummaryPanel = useUIStore((state) => state.closeSummaryPanel);
  const activeRoomId = useChatStore((state) => state.activeRoomId);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);
  const { short } = useTimeFormatPattern();
  const { segments, state, isLoading, isError, retry, hasOlder, loadOlder, isLoadingOlder, refresh, blockedUntil } =
    useRoomSummaries(activeRoomId);

  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  // Re-render once a minute so "Available in N min" counts down
  const [now, setNow] = useState(() => Date.now());

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setIsVisible(true));
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, []);

  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    setIsVisible(false);
    setTimeout(() => closeSummaryPanel(), 300);
  }, [closeSummaryPanel, isClosing]);

  const handleJump = (messageId: number) => {
    setTargetMessageId(messageId);
    handleClose();
  };

  const readable = state && state.available && state.enabledForUser && !state.roomDisabled;
  const showButton = readable && state.manualPerHour > 0;

  // Why "Summarize now" is unavailable right now, if it is
  const cooldownUntil = [state?.cooldownUntil ? new Date(state.cooldownUntil).getTime() : 0, blockedUntil ?? 0]
    .reduce((a, b) => Math.max(a, b), 0);
  const working = refresh.isPending || (state?.queued ?? false);
  const upToDate = state ? state.pendingMessages < Math.max(1, state.manualMinNewMessages) : false;
  const buttonLabel = working
    ? t('summary.summarizing')
    : cooldownUntil > now
      ? t('summary.availableIn', { count: minutesUntil(new Date(cooldownUntil).toISOString(), now) })
      : upToDate
        ? t('summary.upToDate')
        : t('summary.summarizeNow');
  const buttonDisabled = working || cooldownUntil > now || upToDate;
  const quota = refresh.data?.remainingThisHour !== undefined && refresh.data.remainingToday !== undefined
    ? t('summary.remaining', { hour: refresh.data.remainingThisHour, day: refresh.data.remainingToday })
    : null;

  const locale = getDateFnsLocale(i18n.language);
  const statusLine = state && readable && state.pendingMessages > 0
    ? [
        t('summary.pending', { count: state.pendingMessages }),
        state.nextScheduledAt
          ? t('summary.nextAround', { time: format(new Date(state.nextScheduledAt), short, { locale }) })
          : null,
      ].filter(Boolean).join(' · ')
    : null;

  const renderBody = () => {
    if (isLoading) {
      return (
        <div className="flex justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      );
    }
    if (isError || !state) {
      return (
        <EmptyState title={t('summary.loadError')}>
          <button onClick={() => retry()} className="text-sm font-medium text-brand-600 hover:text-brand-700">
            {t('summary.retry')}
          </button>
        </EmptyState>
      );
    }
    if (!state.available) return <EmptyState title={t('summary.unavailableTitle')} />;
    if (state.roomDisabled) return <EmptyState title={t('summary.roomOff')} />;
    if (!state.enabledForUser) {
      return (
        <EmptyState title={t('summary.offTitle')} description={t('summary.offForUser')}>
          <button
            onClick={() => useUIStore.getState().setShowSettingsModal(true)}
            className="text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            {t('summary.openSettings')}
          </button>
        </EmptyState>
      );
    }
    if (segments.length === 0) {
      return <EmptyState title={t('summary.emptyTitle')} description={t('summary.emptyDescription')} />;
    }
    return (
      <div className="space-y-3">
        {segments.map((segment, index) => (
          <SummarySegmentCard key={segment.id} segment={segment} onJump={handleJump} defaultExpanded={index === 0} />
        ))}
        {hasOlder && (
          <button
            onClick={() => loadOlder()}
            disabled={isLoadingOlder}
            className="w-full py-2 text-sm font-medium text-brand-600 hover:bg-brand-50 rounded-lg disabled:opacity-50"
          >
            {isLoadingOlder ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : t('summary.loadOlder')}
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-40 transition-opacity duration-300 ease-out ${isVisible ? 'bg-black/20' : 'bg-transparent'}`}
        onClick={handleClose}
      />
      <aside
        aria-label={t('summary.title')}
        className={`fixed inset-y-0 right-0 w-full sm:w-[420px] bg-gray-50 shadow-2xl z-50 flex flex-col transition-transform duration-300 ease-out ${
          isVisible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-gray-200 bg-white">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-800">
            <Sparkles className="w-5 h-5 text-brand-600" />
            {t('summary.title')}
          </h2>
          <div className="flex items-center gap-1">
            {showButton && (
              <Tooltip text={quota ?? buttonLabel} position="bottom" align="end">
                <button
                  type="button"
                  onClick={() => refresh.mutate()}
                  disabled={buttonDisabled}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg text-white bg-brand-600 hover:bg-brand-700 disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed"
                >
                  {working ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                  {buttonLabel}
                </button>
              </Tooltip>
            )}
            <button
              onClick={handleClose}
              aria-label={t('summary.close')}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>
        </div>

        {statusLine && <div className="px-4 py-2 text-xs text-gray-500 border-b border-gray-200 bg-white">{statusLine}</div>}

        <div className="flex-1 overflow-y-auto p-4">{renderBody()}</div>

        {readable && (
          <div className="px-4 py-2 text-center text-xs text-gray-400 border-t border-gray-200 bg-white">
            {t('summary.footer')}
          </div>
        )}
      </aside>
    </>
  );
}

function EmptyState({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-2 py-12 px-6">
      <Sparkles className="w-8 h-8 text-gray-300" />
      <p className="text-sm font-medium text-gray-700">{title}</p>
      {description && <p className="text-xs text-gray-500">{description}</p>}
      {children}
    </div>
  );
}
