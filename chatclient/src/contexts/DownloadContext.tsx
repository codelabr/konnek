import { useState, useCallback, type ReactNode } from 'react';
import { useFileDownload, type DownloadFile, type DownloadProgress } from '../hooks/useFileDownload';
import { DownloadProgressToast } from '../components/common/DownloadProgressToast';
import { DownloadContext } from './downloadContextValue';

export function DownloadProvider({ children }: { children: ReactNode }) {
  const [activeDownloads, setActiveDownloads] = useState<DownloadProgress[]>([]);

  const handleProgress = useCallback((progress: DownloadProgress) => {
    setActiveDownloads((prev) => {
      const existing = prev.findIndex((p) => p.id === progress.id);
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing] = progress;
        return updated;
      }
      return [...prev, progress];
    });
  }, []);

  const handleComplete = useCallback((progress: DownloadProgress) => {
    setActiveDownloads((prev) => {
      const existing = prev.findIndex((p) => p.id === progress.id);
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing] = progress;
        return updated;
      }
      return prev;
    });
  }, []);

  const handleError = useCallback((progress: DownloadProgress) => {
    setActiveDownloads((prev) => {
      const existing = prev.findIndex((p) => p.id === progress.id);
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing] = progress;
        return updated;
      }
      return prev;
    });
  }, []);

  const { download, cancelDownload, removeDownload, isFileSystemAccessSupported } = useFileDownload({
    onProgress: handleProgress,
    onComplete: handleComplete,
    onError: handleError,
  });

  const downloadFiles = useCallback(async (files: DownloadFile[]) => {
    await download(files);
  }, [download]);

  const handleCancel = useCallback((downloadId: string) => {
    cancelDownload(downloadId);
  }, [cancelDownload]);

  const handleDismiss = useCallback((downloadId: string) => {
    removeDownload(downloadId);
    setActiveDownloads((prev) => prev.filter((p) => p.id !== downloadId));
  }, [removeDownload]);

  return (
    <DownloadContext.Provider value={{ downloadFiles, isFileSystemAccessSupported }}>
      {children}

      {/* Download toasts container */}
      {activeDownloads.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[3000] flex flex-col gap-2">
          {activeDownloads.map((progress) => (
            <DownloadProgressToast
              key={progress.id}
              progress={progress}
              onCancel={() => handleCancel(progress.id)}
              onDismiss={() => handleDismiss(progress.id)}
            />
          ))}
        </div>
      )}
    </DownloadContext.Provider>
  );
}
