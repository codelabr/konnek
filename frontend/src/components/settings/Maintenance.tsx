import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Info24Regular,
  Delete24Regular,
  ArrowClockwise24Regular,
  Database24Regular,
  Server24Regular,
  Clock24Regular,
  Search24Regular,
  LockClosedKey24Regular,
} from '@fluentui/react-icons';
import { settingsService } from '@/services/settingsService';
import { securityService } from '@/services/securityService';
import { AUDIT_LOG_KEY } from '@/hooks/useAuditLog';
import { useMaintenanceActions, useServerSettings, useSystemInfo } from '@/hooks/useSettings';
import { useToast } from '@/components/common/ToastContextValue';
import { DraggableDialog } from '@/components/common/DraggableDialog';
import { getServerErrorMessage } from '@/utils/apiError';
import type { CacheClearResult, CleanupOptions, CleanupResult, ReencryptResult } from '@/types';
import { formatDistanceToNow } from 'date-fns';

const NO_CLEANUP: CleanupOptions = {
  deleteOldMessages: false,
  deleteUnusedMedia: false,
  archiveInactiveRooms: false,
};

const DAY_MS = 24 * 60 * 60 * 1000;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function InfoTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-surface-secondary rounded-lg p-3 sm:p-4 min-w-0">
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <div className="font-medium text-sm text-text-primary">{label}</div>
      </div>
      <div className="text-sm text-text-secondary break-words">{value}</div>
    </div>
  );
}

function OptionToggle({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <div className={`flex items-center justify-between gap-4 p-3 bg-surface-secondary rounded-lg ${disabled ? 'opacity-60' : ''}`}>
      <div className="flex-1">
        <div className="font-medium text-sm text-text-primary">{title}</div>
        <div className="text-xs text-text-tertiary mt-0.5">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={onChange}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed ${
          checked ? 'bg-accent-primary' : 'bg-surface-tertiary'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export default function Maintenance() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: systemInfo, isLoading } = useSystemInfo();
  const { data: serverSettings } = useServerSettings();
  const { runCleanup, clearCache } = useMaintenanceActions();
  const [reencryptResult, setReencryptResult] = useState<ReencryptResult | null>(null);
  const [cleanupOptions, setCleanupOptions] = useState<CleanupOptions>(NO_CLEANUP);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Time the confirmation was opened; the dialog shows the approximate cutoff dates relative to it
  const [confirmAt, setConfirmAt] = useState(0);
  const [cleanupResult, setCleanupResult] = useState<CleanupResult | null>(null);
  const [cacheResult, setCacheResult] = useState<CacheClearResult | null>(null);

  const retentionDays = serverSettings?.messageRetentionDays ?? 0;
  const thresholdDays = serverSettings?.inactiveThresholdDays ?? 0;
  const retentionOn = retentionDays > 0;
  // Approximate dates for the confirmation text; the server computes the exact cutoffs when it runs
  const messageCutoff = new Date(confirmAt - retentionDays * DAY_MS).toLocaleDateString();
  const roomCutoff = new Date(confirmAt - thresholdDays * DAY_MS).toLocaleDateString();

  const reindexSearchMutation = useMutation({
    mutationFn: settingsService.reindexSearch,
    onSuccess: (data) => {
      showToast(
        'success',
        data.searchEnabled
          ? `Search index rebuild started: ${data.queuedMessages.toLocaleString()} messages queued. Results fill in over the next minutes.`
          : 'Meilisearch is not configured (MEILI_URL is empty). Message search uses the database, so there is nothing to rebuild.'
      );
    },
    onError: (error) => {
      showToast('error', getServerErrorMessage(error) || 'Failed to start the search index rebuild');
    },
  });

  const reencryptMutation = useMutation({
    mutationFn: securityService.reencryptData,
    onSuccess: (data) => {
      setReencryptResult(data);
      queryClient.invalidateQueries({ queryKey: AUDIT_LOG_KEY });
      const total = Object.values(data).reduce((sum, count) => sum + count, 0);
      showToast('success', `Re-encryption finished: ${total.toLocaleString()} rows updated.`);
    },
    onError: (error) => {
      showToast('error', getServerErrorMessage(error) || 'Failed to re-encrypt sensitive data');
    },
  });

  const handleReencrypt = () => {
    if (
      confirm(
        'Re-encrypt all sensitive data with the active encryption key?\n\n' +
          'This is only needed after rotating DATA_ENCRYPTION_KEY. It rewrites every encrypted column ' +
          'and may take a while on large databases.'
      )
    ) {
      setReencryptResult(null);
      reencryptMutation.mutate();
    }
  };

  const handleReindexSearch = () => {
    if (confirm('Rebuild the message search index? The current index is cleared first, so search results are incomplete until it finishes.')) {
      reindexSearchMutation.mutate();
    }
  };

  const handleClearCache = () => {
    if (confirm('Clear the contact and room-membership caches? They are rebuilt from the database on the next request.')) {
      clearCache.mutate(undefined, {
        onSuccess: (data) => {
          setCacheResult(data);
          showToast('success', `Cache cleared: ${data.keysRemoved.toLocaleString()} keys removed`);
        },
        onError: (error) => {
          showToast('error', getServerErrorMessage(error) || 'Failed to clear the caches');
        },
      });
    }
  };

  const hasAnyOption = Object.values(cleanupOptions).some(Boolean);

  const handleConfirmCleanup = () => {
    runCleanup.mutate(cleanupOptions, {
      onSuccess: (data) => {
        setConfirmOpen(false);
        setCleanupResult(data);
        setCleanupOptions(NO_CLEANUP);
        showToast(data.failures > 0 ? 'warning' : 'success',
          data.failures > 0 ? `Cleanup finished with ${data.failures} failed items` : 'Cleanup finished');
      },
      onError: (error) => {
        setConfirmOpen(false);
        showToast('error', getServerErrorMessage(error) || 'Failed to run cleanup');
      },
    });
  };

  if (isLoading || !systemInfo) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-48 bg-surface-secondary rounded-lg"></div>
          <div className="h-48 bg-surface-secondary rounded-lg"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-text-primary">Maintenance</h2>
        <p className="text-sm text-text-secondary mt-1">
          System information, diagnostics, and maintenance operations
        </p>
      </div>

      {/* System Information */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
            <Info24Regular className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">System Information</h3>
            <p className="text-xs text-text-tertiary">The backend node that answered this request</p>
          </div>
        </div>
        <div className="p-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {systemInfo.applicationVersion && (
              <InfoTile
                icon={<Server24Regular className="text-accent-primary" />}
                label="Application Version"
                value={systemInfo.applicationVersion}
              />
            )}
            <InfoTile
              icon={<Server24Regular className="text-accent-primary" />}
              label="Spring Boot"
              value={systemInfo.springBootVersion}
            />
            <InfoTile
              icon={<Server24Regular className="text-accent-primary" />}
              label="Java Version"
              value={systemInfo.javaVersion}
            />
            <InfoTile
              icon={<Clock24Regular className="text-accent-primary" />}
              label="Uptime"
              value={formatUptime(systemInfo.uptimeSeconds)}
            />
            <InfoTile
              icon={<Clock24Regular className="text-accent-primary" />}
              label="Last Restart"
              value={formatDistanceToNow(new Date(systemInfo.lastRestart), { addSuffix: true })}
            />
            {systemInfo.databaseType && (
              <InfoTile
                icon={<Database24Regular className="text-accent-primary" />}
                label="Database"
                value={systemInfo.databaseType}
              />
            )}
            {systemInfo.databaseSizeBytes !== undefined && (
              <InfoTile
                icon={<Database24Regular className="text-accent-primary" />}
                label="Database Size"
                value={formatBytes(systemInfo.databaseSizeBytes)}
              />
            )}
          </div>
        </div>
      </div>

      {/* Cache Management */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center">
            <Database24Regular className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Cache Management</h3>
            <p className="text-xs text-text-tertiary">Redis caches rebuilt from the database</p>
          </div>
        </div>
        <div className="p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <p className="flex-1 text-sm text-text-secondary">
              Clears the contact cache (<code className="text-xs">user:contacts:*</code>, used to scope presence
              updates) and the room-membership cache (<code className="text-xs">room:members:*</code>). Both are
              rebuilt from the database on the next request, so this is safe during normal operation. Sessions,
              presence and rate limits are not touched.
            </p>
            <button
              onClick={handleClearCache}
              disabled={clearCache.isPending}
              className="px-4 py-2 text-sm font-medium bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
            >
              <Delete24Regular className="w-4 h-4" />
              {clearCache.isPending ? 'Clearing...' : 'Clear Caches'}
            </button>
          </div>
          {cacheResult && (
            <div className="bg-surface-secondary rounded-lg p-3 sm:p-4 min-w-0">
              <div className="font-medium text-sm text-text-primary mb-2">
                {cacheResult.keysRemoved.toLocaleString()} keys removed
              </div>
              <ul className="space-y-1">
                {Object.entries(cacheResult.keysRemovedByPattern).map(([pattern, count]) => (
                  <li key={pattern} className="flex justify-between gap-4 text-sm">
                    <code className="text-text-secondary">{pattern}</code>
                    <span className="font-medium text-text-primary">{count.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Search Index */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center">
            <Search24Regular className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Search Index</h3>
            <p className="text-xs text-text-tertiary">Message search (Meilisearch)</p>
          </div>
        </div>
        <div className="p-6 flex flex-col md:flex-row md:items-center gap-4">
          <p className="flex-1 text-sm text-text-secondary">
            The index stays in sync automatically. Rebuild it only if search results look wrong or after restoring
            the database from a backup. It is rebuilt in the background from the database.
          </p>
          <button
            onClick={handleReindexSearch}
            disabled={reindexSearchMutation.isPending}
            className="px-4 py-2 text-sm font-medium bg-accent-primary text-white rounded-lg hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
          >
            <ArrowClockwise24Regular className="w-4 h-4" />
            {reindexSearchMutation.isPending ? 'Starting...' : 'Rebuild Search Index'}
          </button>
        </div>
      </div>

      {/* Data Encryption Keys */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500 to-indigo-600 flex items-center justify-center">
            <LockClosedKey24Regular className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Data Encryption Keys</h3>
            <p className="text-xs text-text-tertiary">Encryption of sensitive database columns</p>
          </div>
        </div>
        <div className="p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center gap-4">
            <p className="flex-1 text-sm text-text-secondary">
              Only needed after rotating <code className="text-xs">DATA_ENCRYPTION_KEY</code>: rewrites sensitive
              columns with the active key so the old key can be retired.
            </p>
            <button
              onClick={handleReencrypt}
              disabled={reencryptMutation.isPending}
              className="px-4 py-2 text-sm font-medium bg-accent-primary text-white rounded-lg hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
            >
              <LockClosedKey24Regular className="w-4 h-4" />
              {reencryptMutation.isPending ? 'Re-encrypting...' : 'Re-encrypt Sensitive Data'}
            </button>
          </div>
          {reencryptResult && (
            <div className="bg-surface-secondary rounded-lg p-3 sm:p-4 min-w-0">
              <div className="font-medium text-sm text-text-primary mb-2">Rows re-encrypted</div>
              {Object.keys(reencryptResult).length === 0 ? (
                <p className="text-sm text-text-secondary">No encrypted columns reported.</p>
              ) : (
                <ul className="space-y-1">
                  {Object.entries(reencryptResult).map(([column, count]) => (
                    <li key={column} className="flex justify-between gap-4 text-sm">
                      <code className="text-text-secondary">{column}</code>
                      <span className="font-medium text-text-primary">{count.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Data Cleanup */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center">
            <Delete24Regular className="text-white" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-text-primary">Data Cleanup</h3>
            <p className="text-xs text-text-tertiary">
              Runs now; the same retention and auto-archive rules also run daily at 03:30 UTC when enabled in
              Server Configuration
            </p>
          </div>
        </div>
        <div className="p-6 space-y-4">
          <div className="space-y-3">
            <OptionToggle
              title="Delete Old Messages"
              description={
                retentionOn
                  ? `Delete messages older than the retention period (${retentionDays} days)`
                  : 'Retention is set to keep messages forever. Set a retention period in Server Configuration first.'
              }
              checked={cleanupOptions.deleteOldMessages}
              disabled={!retentionOn}
              onChange={() => setCleanupOptions({ ...cleanupOptions, deleteOldMessages: !cleanupOptions.deleteOldMessages })}
            />
            <OptionToggle
              title="Delete Unused Media"
              description="Delete uploaded files that no remaining message uses"
              checked={cleanupOptions.deleteUnusedMedia}
              onChange={() => setCleanupOptions({ ...cleanupOptions, deleteUnusedMedia: !cleanupOptions.deleteUnusedMedia })}
            />
            <OptionToggle
              title="Archive Inactive Rooms"
              description={`Archive groups and channels without a message in the last ${thresholdDays} days`}
              checked={cleanupOptions.archiveInactiveRooms}
              onChange={() =>
                setCleanupOptions({ ...cleanupOptions, archiveInactiveRooms: !cleanupOptions.archiveInactiveRooms })
              }
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={() => {
                setConfirmAt(Date.now());
                setConfirmOpen(true);
              }}
              disabled={!hasAnyOption || runCleanup.isPending}
              className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors font-medium text-sm flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowClockwise24Regular className="w-4 h-4" />
              {runCleanup.isPending ? 'Running Cleanup...' : 'Run Cleanup...'}
            </button>
          </div>

          {cleanupResult && (
            <div className="bg-surface-secondary rounded-lg p-4 space-y-1 text-sm">
              <div className="font-medium text-text-primary mb-2">
                Last cleanup ({new Date(cleanupResult.timestamp).toLocaleString()})
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-text-secondary">Messages deleted</span>
                <span className="font-medium text-text-primary">{cleanupResult.messagesDeleted.toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-text-secondary">Media files deleted</span>
                <span className="font-medium text-text-primary">
                  {cleanupResult.mediaDeleted.toLocaleString()} ({formatBytes(cleanupResult.mediaBytesFreed)})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-text-secondary">Rooms archived</span>
                <span className="font-medium text-text-primary">{cleanupResult.roomsArchived.toLocaleString()}</span>
              </div>
              {cleanupResult.failures > 0 && (
                <p className="text-red-700 pt-1">
                  {cleanupResult.failures.toLocaleString()} items could not be processed; the server log has the
                  details.
                </p>
              )}
              {cleanupResult.incomplete && (
                <p className="text-amber-700 pt-1">
                  The per-run limit was reached. Run cleanup again to continue with the remaining items.
                </p>
              )}
            </div>
          )}

          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex gap-3">
              <div className="flex-shrink-0 w-5 h-5 rounded-full bg-red-100 flex items-center justify-center">
                <span className="text-red-600 text-xs">!</span>
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-medium text-red-900 mb-1">Warning</h4>
                <p className="text-sm text-red-800">
                  Deleted messages and media cannot be restored. Make sure you have a database and storage backup
                  before running cleanup.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <DraggableDialog
        open={confirmOpen}
        onClose={() => !runCleanup.isPending && setConfirmOpen(false)}
        title="Run data cleanup?"
        width="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              disabled={runCleanup.isPending}
              className="px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmCleanup}
              disabled={runCleanup.isPending}
              className="px-4 py-2 text-sm font-medium bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50"
            >
              {runCleanup.isPending ? 'Running...' : 'Run Cleanup'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-gray-700">
          <p>The following will happen now:</p>
          <ul className="list-disc pl-5 space-y-2">
            {cleanupOptions.deleteOldMessages && (
              <li>
                Every message sent before about <strong>{messageCutoff}</strong> (older than {retentionDays} days) is
                deleted for everyone in all rooms: its text, reactions and pin are removed and it shows as deleted.
                This cannot be undone.
              </li>
            )}
            {cleanupOptions.deleteUnusedMedia && (
              <li>
                Uploaded files that no remaining message uses (including attachments of deleted messages) and that
                are older than 24 hours are deleted from storage, together with their thumbnails. They also disappear
                from the Media Library. This cannot be undone.
              </li>
            )}
            {cleanupOptions.archiveInactiveRooms && (
              <li>
                Groups and channels with no message since about <strong>{roomCutoff}</strong> ({thresholdDays} days)
                are archived and disappear from their members&apos; room lists. Direct conversations are not touched.
                Archived rooms can be unarchived on the Rooms page.
              </li>
            )}
          </ul>
        </div>
      </DraggableDialog>
    </div>
  );
}
