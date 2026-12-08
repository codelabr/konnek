import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Download, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import type { DownloadProgress } from '../../hooks/useFileDownload';

interface DownloadProgressToastProps {
  progress: DownloadProgress;
  onCancel: () => void;
  onDismiss: () => void;
}

const AUTO_DISMISS_DURATION = 20000; // 20 seconds

export function DownloadProgressToast({
  progress,
  onCancel,
  onDismiss,
}: DownloadProgressToastProps) {
  const { t } = useTranslation();
  const [dismissProgress, setDismissProgress] = useState(100);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const onDismissRef = useRef(onDismiss);

  // Keep onDismiss ref updated
  useEffect(() => {
    onDismissRef.current = onDismiss;
  });

  const isFinalStatus = progress.status === 'completed' || progress.status === 'cancelled';

  // Start countdown when in final status and no interval running
  useEffect(() => {
    if (isFinalStatus && !intervalRef.current && !startTimeRef.current) {
      startTimeRef.current = Date.now();

      intervalRef.current = setInterval(() => {
        if (startTimeRef.current) {
          const elapsed = Date.now() - startTimeRef.current;
          const remaining = Math.max(0, 100 - (elapsed / AUTO_DISMISS_DURATION) * 100);
          setDismissProgress(remaining);

          if (remaining <= 0) {
            if (intervalRef.current) {
              clearInterval(intervalRef.current);
              intervalRef.current = null;
            }
            onDismissRef.current();
          }
        }
      }, 100);
    }
  });

  // Cleanup only on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  const percentage = progress.totalFiles > 0
    ? Math.round((progress.completedFiles / progress.totalFiles) * 100)
    : 0;

  const renderIcon = () => {
    switch (progress.status) {
      case 'downloading':
        return <Download className="w-5 h-5 text-brand-500 animate-pulse" />;
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'cancelled':
        return <XCircle className="w-5 h-5 text-gray-500" />;
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      default:
        return null;
    }
  };

  const renderTitle = () => {
    switch (progress.status) {
      case 'downloading':
        return t('download.downloading');
      case 'completed':
        return t('download.complete');
      case 'cancelled':
        return t('download.cancelled');
      case 'error':
        return t('download.failed');
      default:
        return '';
    }
  };

  const renderContent = () => {
    switch (progress.status) {
      case 'downloading':
        return (
          <>
            {/* Progress bar */}
            <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
              <div
                className="bg-brand-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${percentage}%` }}
              />
            </div>
            <div className="flex items-center justify-between mt-1.5 text-xs text-gray-500">
              <span className="truncate max-w-[180px]">{progress.currentFileName}</span>
              <span>{progress.completedFiles}/{progress.totalFiles}</span>
            </div>
          </>
        );
      case 'completed': {
        const folderDisplay = progress.isDefaultDownload
          ? t('download.defaultFolder')
          : progress.folderName;

        return (
          <div className="mt-1">
            <p className="text-sm text-gray-600">
              {t('download.filesSaved', { count: progress.totalFiles })}
            </p>
            {folderDisplay && (
              <p className="text-xs text-gray-500 mt-1">
                {t('download.folder')}: {folderDisplay}
              </p>
            )}
          </div>
        );
      }
      case 'cancelled':
        return (
          <p className="text-sm text-gray-500 mt-1">
            {t('download.cancelled')}
          </p>
        );
      case 'error':
        return (
          <p className="text-sm text-red-600 mt-1">
            {progress.error || t('download.failed')}
          </p>
        );
      default:
        return null;
    }
  };

  const showCountdown = progress.status === 'completed' || progress.status === 'cancelled';

  return (
    <div className="bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden min-w-[300px] max-w-[350px]">
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0 mt-0.5">
            {renderIcon()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium text-gray-900">
                {renderTitle()}
              </h4>
              <button
                onClick={onDismiss}
                className="p-1 text-gray-400 hover:text-gray-600 rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderContent()}
          </div>
        </div>

        {/* Action buttons */}
        {progress.status === 'downloading' && (
          <div className="flex justify-end mt-3 pt-3 border-t border-gray-100">
            <button
              onClick={onCancel}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              {t('common.cancel')}
            </button>
          </div>
        )}
      </div>

      {/* Countdown progress bar */}
      {showCountdown && (
        <div className="h-1 bg-gray-100">
          <div
            className={`h-full transition-all duration-100 ${
              progress.status === 'completed' ? 'bg-green-500' : 'bg-gray-400'
            }`}
            style={{ width: `${dismissProgress}%` }}
          />
        </div>
      )}
    </div>
  );
}
