import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { File, FileText, FileSpreadsheet, FileImage, Loader2 } from 'lucide-react';
import { useSearchStore } from '../../store/searchStore';
import { useChatStore } from '../../store/chatStore';
import { useUIStore } from '../../store/uiStore';
import { searchApi } from '../../api/searchApi';
import type { FileSearchItem } from '../../types';

export function FilesTabContent() {
  const { t } = useTranslation();
  const query = useSearchStore((state) => state.query);
  const results = useSearchStore((state) => state.results);
  const isLoading = useSearchStore((state) => state.isLoading);
  const fileItems = useSearchStore((state) => state.fileItems);
  const fileOffset = useSearchStore((state) => state.fileOffset);
  const isLoadingMoreFiles = useSearchStore((state) => state.isLoadingMoreFiles);
  const appendFiles = useSearchStore((state) => state.appendFiles);
  const setLoadingMoreFiles = useSearchStore((state) => state.setLoadingMoreFiles);

  const setActiveRoom = useChatStore((state) => state.setActiveRoom);
  const setTargetMessageId = useChatStore((state) => state.setTargetMessageId);
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);

  const hasMore = results?.files?.hasMore ?? false;

  const handleLoadMore = useCallback(async () => {
    if (isLoadingMoreFiles || !hasMore) return;

    setLoadingMoreFiles(true);
    try {
      const response = await searchApi.loadMoreFiles(query, fileOffset, 20);
      if (response.files?.items) {
        appendFiles(response.files.items, response.files.hasMore);
      }
    } catch (error) {
      console.error('Failed to load more files:', error);
    } finally {
      setLoadingMoreFiles(false);
    }
  }, [query, fileOffset, isLoadingMoreFiles, hasMore, appendFiles, setLoadingMoreFiles]);

  const handleFileClick = (file: FileSearchItem) => {
    // Keep search open so user can continue browsing results
    if (file.messageId) {
      setActiveRoom(file.roomId);
      setTargetMessageId(file.messageId);
      setActiveNavTab('chat');
    }
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return t('common.yesterday');
    } else if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.includes('pdf')) {
      return <FileText className="w-5 h-5 text-red-500" />;
    }
    if (mimeType.includes('word') || mimeType.includes('document')) {
      return <FileText className="w-5 h-5 text-blue-500" />;
    }
    if (mimeType.includes('sheet') || mimeType.includes('excel') || mimeType.includes('csv')) {
      return <FileSpreadsheet className="w-5 h-5 text-green-500" />;
    }
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) {
      return <FileImage className="w-5 h-5 text-orange-500" />;
    }
    return <File className="w-5 h-5 text-gray-500" />;
  };

  const getFileExtension = (filename: string) => {
    const lastDot = filename.lastIndexOf('.');
    return lastDot > 0 ? filename.substring(lastDot + 1).toUpperCase() : '';
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-brand-500 animate-spin" />
      </div>
    );
  }

  if (!results || fileItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
        <p className="text-sm text-gray-500">{t('search.noFilesFound')}</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="divide-y divide-gray-100">
        {fileItems.map((file) => (
          <button
            key={file.id}
            onClick={() => handleFileClick(file)}
            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
          >
            <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
              {getFileIcon(file.mimeType)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">{file.filename}</p>
              <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-0.5">
                <span className="px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">
                  {getFileExtension(file.filename)}
                </span>
                <span>{formatFileSize(file.fileSize)}</span>
                <span className="text-gray-300">|</span>
                <span className="truncate">{file.senderName}</span>
              </div>
              <p className="text-xs text-gray-400 mt-0.5">
                {t('search.inRoom', { room: file.roomName })} • {formatTimestamp(file.timestamp)}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Load More Button */}
      {hasMore && (
        <div className="p-4 border-t border-gray-100">
          <button
            onClick={handleLoadMore}
            disabled={isLoadingMoreFiles}
            className="w-full py-2 px-4 text-sm font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoadingMoreFiles ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('common.loading')}
              </>
            ) : (
              t('search.loadMore')
            )}
          </button>
        </div>
      )}

      {/* Results count */}
      <div className="px-4 py-2 text-xs text-gray-400 text-center border-t border-gray-100">
        {t('search.showingOfTotal', {
          showing: fileItems.length,
          total: results.files?.total || 0,
        })}
      </div>
    </div>
  );
}
