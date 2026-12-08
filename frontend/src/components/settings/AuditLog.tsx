import { Fragment, useState } from 'react';
import {
  History24Regular,
  ChevronDown16Regular,
  ChevronRight16Regular,
  Search24Regular,
} from '@fluentui/react-icons';
import { useAuditLog } from '@/hooks/useAuditLog';
import { useDebounce } from '@/hooks/useDebounce';
import { useResettablePage } from '@/hooks/useResettablePage';
import { PaginationBar } from '@/components/common/PaginationBar';
import { getHttpStatus, getServerErrorMessage } from '@/utils/apiError';
import { cn } from '@/utils/cn';
import { localDayStartIso } from '@/utils/dates';
import { AUDIT_ACTIONS, type AuditAction, type AuditEvent } from '@/types';

const ACTOR_DEBOUNCE_MS = 300;
const TABLE_COLUMN_COUNT = 6;

const ACTION_LABELS: Record<AuditAction, string> = {
  USER_ENABLED: 'User enabled',
  USER_DISABLED: 'User disabled',
  USER_UPDATED: 'User updated',
  SETTINGS_SERVER_UPDATED: 'Server settings updated',
  SETTINGS_INTEGRATIONS_UPDATED: 'Integration settings updated',
  MAINTENANCE_CLEANUP: 'Maintenance cleanup',
  MAINTENANCE_CACHE_CLEAR: 'Cache cleared',
  MEDIA_DELETED: 'Media deleted',
  SIP_CONFIG_UPDATED: 'SIP configuration updated',
  SIP_SERVICE_CODE_ASSIGNED: 'SIP service code assigned',
  SIP_SERVICE_CODE_REVOKED: 'SIP service code revoked',
  SEARCH_REINDEX: 'Search index rebuilt',
  DATA_REENCRYPTED: 'Data re-encrypted',
  ROOM_UPDATED: 'Room updated',
  ROOM_MEMBERS_ADDED: 'Room members added',
  ROOM_MEMBER_REMOVED: 'Room member removed',
  ROOM_ARCHIVED: 'Room archived',
  ROOM_UNARCHIVED: 'Room unarchived',
  ROOM_DELETED: 'Room deleted',
  MEDIA_VIEWED: 'Media viewed by admin',
};

const timeFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

function isAuditAction(value: string): value is AuditAction {
  return (AUDIT_ACTIONS as readonly string[]).includes(value);
}

function actionLabel(action: string): string {
  return isAuditAction(action) ? ACTION_LABELS[action] : action;
}

function formatTarget(event: AuditEvent): string {
  if (!event.targetType && !event.targetId) return '—';
  return [event.targetType, event.targetId].filter(Boolean).join(':');
}

export default function AuditLog() {
  const [action, setAction] = useState<AuditAction | ''>('');
  const [actorInput, setActorInput] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const actor = useDebounce(actorInput.trim(), ACTOR_DEBOUNCE_MS);
  const from = fromDate ? localDayStartIso(fromDate) : undefined;
  // `to` is exclusive on the server, so send the start of the day after the selected end date
  const to = toDate ? localDayStartIso(toDate, 1) : undefined;
  const isRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  const resetKey = `${action}|${actor}|${from ?? ''}|${to ?? ''}`;
  const [page, setPage] = useResettablePage(resetKey);

  const { events, eventsPage, isLoading, isPlaceholderData, error, refetch } = useAuditLog(
    { action: action || undefined, actor, from, to, page },
    { enabled: !isRangeInvalid }
  );

  const hasFilters = Boolean(action || actorInput || fromDate || toDate);

  const handleClearFilters = () => {
    setAction('');
    setActorInput('');
    setFromDate('');
    setToDate('');
  };

  const errorMessage = error
    ? getHttpStatus(error) === 403
      ? 'You do not have permission to view the audit log.'
      : getServerErrorMessage(error) || 'Failed to load the audit log.'
    : null;

  const inputClass =
    'px-3 py-2 bg-white border border-neutral-300 rounded text-sm text-neutral-900 hover:border-neutral-400 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all duration-150';

  const renderBody = () => {
    if (isRangeInvalid) {
      return (
        <div className="py-12 text-center text-sm text-amber-700">
          The start date must be on or before the end date.
        </div>
      );
    }

    if (errorMessage) {
      return (
        <div className="py-12 flex flex-col items-center text-center">
          <p className="text-red-600 font-medium">{errorMessage}</p>
          <p className="text-neutral-500 text-sm mt-2">Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 px-3 py-1.5 text-sm border border-neutral-300 rounded hover:bg-neutral-50"
          >
            Retry
          </button>
        </div>
      );
    }

    if (isLoading) {
      return (
        <div className="py-12 flex flex-col items-center text-center">
          <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-neutral-500 mt-3">Loading audit events...</p>
        </div>
      );
    }

    if (events.length === 0) {
      return (
        <div className="py-12 flex flex-col items-center text-center">
          <Search24Regular className="text-neutral-400" />
          <p className="text-sm font-medium text-neutral-700 mt-2">
            {hasFilters ? 'No audit events match these filters' : 'No audit events recorded yet'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-4 px-3 py-1.5 text-sm border border-neutral-300 rounded hover:bg-neutral-50"
            >
              Clear filters
            </button>
          )}
        </div>
      );
    }

    const renderDetails = (event: AuditEvent) =>
      event.details && Object.keys(event.details).length > 0 ? (
        <pre className="text-xs bg-white border border-stroke-default rounded p-3 overflow-x-auto whitespace-pre-wrap break-all">
          {JSON.stringify(event.details, null, 2)}
        </pre>
      ) : (
        <p className="text-xs text-text-tertiary">No additional details recorded.</p>
      );

    const renderActor = (event: AuditEvent) =>
      event.actorUsername ?? (
        <span className="text-text-tertiary">{event.actorUserId != null ? `#${event.actorUserId}` : 'System'}</span>
      );

    return (
      <div className={cn('@container transition-opacity duration-150', isPlaceholderData && 'opacity-60')}>
        {/* Narrow containers: one expandable entry per event (the 6-column table would need sideways scrolling) */}
        <ul className="@2xl:hidden divide-y divide-stroke-default border-y border-stroke-default">
          {events.map((event) => {
            const isExpanded = expandedId === event.id;
            return (
              <li key={event.id} className={cn(isExpanded && 'bg-surface-secondary')}>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? null : event.id)}
                  className="w-full text-left px-2 py-3 flex items-start gap-2"
                >
                  <span className="pt-0.5 text-text-tertiary">
                    {isExpanded ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-text-primary">{actionLabel(event.action)}</span>
                      <time dateTime={event.occurredAt} className="text-xs text-text-tertiary shrink-0">
                        {timeFormatter.format(new Date(event.occurredAt))}
                      </time>
                    </span>
                    <span className="mt-0.5 block text-xs text-text-secondary break-all">
                      {renderActor(event)} · <span className="font-mono">{formatTarget(event)}</span>
                      {event.ipAddress ? <span className="font-mono"> · {event.ipAddress}</span> : null}
                    </span>
                  </span>
                </button>
                {isExpanded && <div className="px-3 pb-3">{renderDetails(event)}</div>}
              </li>
            );
          })}
        </ul>

        {/* Containers of 42rem and wider: table */}
        <div className="hidden @2xl:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stroke-default text-left text-xs font-semibold text-text-secondary uppercase tracking-wide">
              <th className="w-8 px-2 py-2" aria-label="Details" />
              <th className="px-3 py-2 whitespace-nowrap">Time</th>
              <th className="px-3 py-2">Actor</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Target</th>
              <th className="px-3 py-2">IP</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const isExpanded = expandedId === event.id;
              return (
                <Fragment key={event.id}>
                  <tr
                    className={cn(
                      'border-b border-stroke-default align-top hover:bg-surface-secondary cursor-pointer',
                      isExpanded && 'bg-surface-secondary'
                    )}
                    onClick={() => setExpandedId(isExpanded ? null : event.id)}
                  >
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? 'Hide details' : 'Show details'}
                        className="p-0.5 rounded text-text-tertiary hover:bg-surface-tertiary"
                      >
                        {isExpanded ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
                      </button>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-text-primary">
                      <time dateTime={event.occurredAt} title={event.occurredAt}>
                        {timeFormatter.format(new Date(event.occurredAt))}
                      </time>
                    </td>
                    <td className="px-3 py-2 text-text-primary">{renderActor(event)}</td>
                    <td className="px-3 py-2">
                      <div className="text-text-primary">{actionLabel(event.action)}</div>
                      <code className="text-xs text-text-tertiary">{event.action}</code>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-text-secondary break-all">
                      {formatTarget(event)}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-text-secondary whitespace-nowrap">
                      {event.ipAddress ?? '—'}
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="border-b border-stroke-default bg-surface-secondary">
                      <td colSpan={TABLE_COLUMN_COUNT} className="px-4 pb-3">
                        {renderDetails(event)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-text-primary">Audit Log</h2>
        <p className="text-sm text-text-secondary mt-1">
          Administrative actions recorded by the server, newest first
        </p>
      </div>

      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
            <History24Regular className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Admin Activity</h3>
            <p className="text-xs text-text-tertiary">Times are shown in your local timezone</p>
          </div>
        </div>

        {/* Filters */}
        <div className="px-6 py-4 border-b border-stroke-default flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
            Action
            <select
              value={action}
              onChange={(e) => setAction(isAuditAction(e.target.value) ? e.target.value : '')}
              className={inputClass}
            >
              <option value="">All actions</option>
              {AUDIT_ACTIONS.map((code) => (
                <option key={code} value={code}>
                  {ACTION_LABELS[code]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
            Actor
            <input
              type="text"
              placeholder="Username contains..."
              value={actorInput}
              onChange={(e) => setActorInput(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
            From
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
            To
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className={inputClass}
            />
          </label>
          {hasFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-3 py-2 text-sm text-text-secondary hover:text-text-primary"
            >
              Clear
            </button>
          )}
        </div>

        <div className="px-2 py-2">{renderBody()}</div>

        {!isRangeInvalid && !errorMessage && eventsPage && eventsPage.total > 0 && (
          <PaginationBar
            page={eventsPage.page}
            size={eventsPage.size}
            total={eventsPage.total}
            itemCount={events.length}
            hasMore={eventsPage.hasMore}
            onPageChange={(next) => {
              setExpandedId(null);
              setPage(next);
            }}
            itemLabel="events"
            disabled={isPlaceholderData}
            className="px-6 py-3 border-t border-stroke-default"
          />
        )}
      </div>
    </div>
  );
}
