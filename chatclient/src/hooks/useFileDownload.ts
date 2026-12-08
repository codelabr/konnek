import { useState, useCallback, useRef } from 'react';

export interface DownloadFile {
  url: string;
  filename: string;
}

export interface DownloadProgress {
  id: string;
  totalFiles: number;
  completedFiles: number;
  currentFileName: string;
  status: 'downloading' | 'completed' | 'cancelled' | 'error';
  error?: string;
  folderName?: string; // Folder name (File System Access API only provides name, not full path)
  isDefaultDownload?: boolean; // True when using fallback download method
}

interface UseFileDownloadOptions {
  onProgress?: (progress: DownloadProgress) => void;
  onComplete?: (progress: DownloadProgress) => void;
  onError?: (progress: DownloadProgress) => void;
}

// Check if File System Access API is supported (Chromium browsers)
export const isFileSystemAccessSupported = (): boolean => {
  return 'showDirectoryPicker' in window;
};

// Generate filename with DD-MM-YYYY prefix
export const generateFileName = (originalName: string, index?: number): string => {
  const now = new Date();
  const day = now.getDate().toString().padStart(2, '0');
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const year = now.getFullYear();
  const datePrefix = `${day}-${month}-${year}`;

  // Extract name and extension
  const lastDotIndex = originalName.lastIndexOf('.');
  const name = lastDotIndex > 0 ? originalName.substring(0, lastDotIndex) : originalName;
  const ext = lastDotIndex > 0 ? originalName.substring(lastDotIndex) : '';

  if (index !== undefined) {
    return `${datePrefix}_${name}_${index + 1}${ext}`;
  }
  return `${datePrefix}_${name}${ext}`;
};

// Fetch file as blob with authentication (cookie-based)
const fetchFileAsBlob = async (url: string): Promise<Blob> => {
  const response = await fetch(url, {
    credentials: 'include', // Include cookies for authentication
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch file: ${response.statusText}`);
  }
  return response.blob();
};

export function useFileDownload(options: UseFileDownloadOptions = {}) {
  const { onProgress, onComplete, onError } = options;
  const [downloads, setDownloads] = useState<Map<string, DownloadProgress>>(new Map());
  const cancelledRef = useRef<Set<string>>(new Set());

  // Generate unique download ID
  const generateDownloadId = useCallback(() => {
    return `download_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }, []);

  // Update progress
  const updateProgress = useCallback((id: string, update: Partial<DownloadProgress>) => {
    setDownloads((prev) => {
      const current = prev.get(id);
      if (!current) return prev;
      const updated = { ...current, ...update };
      const newMap = new Map(prev);
      newMap.set(id, updated);
      return newMap;
    });
  }, []);

  // Result type for download functions
  interface DownloadResult {
    success: boolean;
    folderName?: string;
    isDefaultDownload?: boolean;
  }

  // Download using File System Access API (Chromium)
  const downloadWithFolderPicker = useCallback(async (
    files: DownloadFile[],
    downloadId: string
  ): Promise<DownloadResult> => {
    try {
      // Request directory access
      if (!window.showDirectoryPicker) {
        return { success: false };
      }
      const dirHandle = await window.showDirectoryPicker({
        mode: 'readwrite',
      });

      // Get folder name from the handle (full path is not available for security reasons)
      const folderName = dirHandle.name;

      for (let i = 0; i < files.length; i++) {
        // Check if cancelled
        if (cancelledRef.current.has(downloadId)) {
          updateProgress(downloadId, { status: 'cancelled', folderName });
          onProgress?.({ ...downloads.get(downloadId)!, status: 'cancelled', folderName });
          return { success: false, folderName };
        }

        const file = files[i];
        const newFileName = generateFileName(file.filename, files.length > 1 ? i : undefined);

        updateProgress(downloadId, {
          currentFileName: newFileName,
          completedFiles: i,
          folderName,
        });
        onProgress?.({
          id: downloadId,
          totalFiles: files.length,
          completedFiles: i,
          currentFileName: newFileName,
          status: 'downloading',
          folderName,
        });

        // Fetch the file
        const blob = await fetchFileAsBlob(file.url);

        // Write to the selected directory
        const fileHandle = await dirHandle.getFileHandle(newFileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
      }

      return { success: true, folderName };
    } catch (error) {
      // User cancelled the folder picker
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { success: false };
      }
      throw error;
    }
  }, [downloads, onProgress, updateProgress]);

  // Download using standard browser download (fallback)
  const downloadToDefault = useCallback(async (
    files: DownloadFile[],
    downloadId: string
  ): Promise<DownloadResult> => {
    for (let i = 0; i < files.length; i++) {
      // Check if cancelled
      if (cancelledRef.current.has(downloadId)) {
        updateProgress(downloadId, { status: 'cancelled', isDefaultDownload: true });
        onProgress?.({ ...downloads.get(downloadId)!, status: 'cancelled', isDefaultDownload: true });
        return { success: false, isDefaultDownload: true };
      }

      const file = files[i];
      const newFileName = generateFileName(file.filename, files.length > 1 ? i : undefined);

      updateProgress(downloadId, {
        currentFileName: newFileName,
        completedFiles: i,
        isDefaultDownload: true,
      });
      onProgress?.({
        id: downloadId,
        totalFiles: files.length,
        completedFiles: i,
        currentFileName: newFileName,
        status: 'downloading',
        isDefaultDownload: true,
      });

      // Fetch the file
      const blob = await fetchFileAsBlob(file.url);

      // Create download link
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = newFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      // Small delay between downloads to prevent browser blocking
      if (i < files.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }

    return { success: true, isDefaultDownload: true };
  }, [downloads, onProgress, updateProgress]);

  // Main download function
  const download = useCallback(async (files: DownloadFile[]): Promise<string> => {
    const downloadId = generateDownloadId();

    // Initialize progress
    const initialProgress: DownloadProgress = {
      id: downloadId,
      totalFiles: files.length,
      completedFiles: 0,
      currentFileName: files[0]?.filename || '',
      status: 'downloading',
    };

    setDownloads((prev) => new Map(prev).set(downloadId, initialProgress));
    onProgress?.(initialProgress);

    try {
      let result: DownloadResult;

      if (isFileSystemAccessSupported()) {
        result = await downloadWithFolderPicker(files, downloadId);
      } else {
        result = await downloadToDefault(files, downloadId);
      }

      if (result.success) {
        const completedProgress: DownloadProgress = {
          id: downloadId,
          totalFiles: files.length,
          completedFiles: files.length,
          currentFileName: '',
          status: 'completed',
          folderName: result.folderName,
          isDefaultDownload: result.isDefaultDownload,
        };
        updateProgress(downloadId, completedProgress);
        onComplete?.(completedProgress);
      }

      return downloadId;
    } catch (error) {
      const errorProgress: DownloadProgress = {
        id: downloadId,
        totalFiles: files.length,
        completedFiles: downloads.get(downloadId)?.completedFiles || 0,
        currentFileName: '',
        status: 'error',
        error: (error instanceof Error && error.message) || 'Download failed',
      };
      updateProgress(downloadId, errorProgress);
      onError?.(errorProgress);
      return downloadId;
    }
  }, [generateDownloadId, downloadWithFolderPicker, downloadToDefault, onProgress, onComplete, onError, updateProgress, downloads]);

  // Cancel a download
  const cancelDownload = useCallback((downloadId: string) => {
    cancelledRef.current.add(downloadId);
  }, []);

  // Remove a download from tracking
  const removeDownload = useCallback((downloadId: string) => {
    setDownloads((prev) => {
      const newMap = new Map(prev);
      newMap.delete(downloadId);
      return newMap;
    });
    cancelledRef.current.delete(downloadId);
  }, []);

  return {
    download,
    cancelDownload,
    removeDownload,
    downloads,
    isFileSystemAccessSupported: isFileSystemAccessSupported(),
  };
}
