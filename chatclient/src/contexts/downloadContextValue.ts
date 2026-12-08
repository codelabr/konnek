import { createContext, useContext } from 'react';
import type { DownloadFile } from '../hooks/useFileDownload';

export interface DownloadContextValue {
  downloadFiles: (files: DownloadFile[]) => Promise<void>;
  isFileSystemAccessSupported: boolean;
}

export const DownloadContext = createContext<DownloadContextValue | null>(null);

export function useDownload() {
  const context = useContext(DownloadContext);
  if (!context) {
    throw new Error('useDownload must be used within a DownloadProvider');
  }
  return context;
}
