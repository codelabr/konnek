import React, { useState } from 'react';
import { FileText, Download, File, FileSpreadsheet, FileCode, Archive } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';

interface FileMessageProps {
  mediaId: number;
  filename: string;
  size: number;
  mimeType: string;
  isSent: boolean;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

const getFileIcon = (mimeType: string, filename: string) => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  // Documents
  if (mimeType.includes('pdf') || ext === 'pdf') {
    return <FileText className="text-red-500" size={32} />;
  }
  if (mimeType.includes('word') || ['doc', 'docx'].includes(ext)) {
    return <FileText className="text-brand-500" size={32} />;
  }
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || ['xls', 'xlsx', 'csv'].includes(ext)) {
    return <FileSpreadsheet className="text-green-500" size={32} />;
  }
  if (mimeType.includes('presentation') || mimeType.includes('powerpoint') || ['ppt', 'pptx'].includes(ext)) {
    return <FileText className="text-orange-500" size={32} />;
  }

  // Code files
  if (mimeType.includes('javascript') || mimeType.includes('typescript') ||
      mimeType.includes('json') || mimeType.includes('text/plain') ||
      ['js', 'ts', 'jsx', 'tsx', 'json', 'html', 'css', 'py', 'java', 'cpp', 'c', 'go', 'rs', 'md', 'txt'].includes(ext)) {
    return <FileCode className="text-purple-500" size={32} />;
  }

  // Archives
  if (mimeType.includes('zip') || mimeType.includes('rar') || mimeType.includes('tar') ||
      ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) {
    return <Archive className="text-yellow-600" size={32} />;
  }

  return <File className="text-gray-500" size={32} />;
};

export const FileMessage: React.FC<FileMessageProps> = ({
  mediaId,
  filename,
  size,
  mimeType,
  isSent,
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const handleDownload = async () => {
    if (isDownloading) return;

    setIsDownloading(true);
    setDownloadProgress(0);

    try {
      const response = await axios.get(
        mediaApi.getMediaUrl(mediaId),
        {
          withCredentials: true,
          responseType: 'blob',
          onDownloadProgress: (progressEvent) => {
            if (progressEvent.total) {
              setDownloadProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
            }
          },
        }
      );

      // Create download link
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to download file:', error);
    } finally {
      setIsDownloading(false);
      setDownloadProgress(0);
    }
  };

  return (
    <div
      className={
        'flex items-center gap-3 p-2 rounded-lg min-w-[200px] cursor-pointer transition-colors ' +
        (isSent
          ? 'bg-white/50 ring-1 ring-brand-200 hover:bg-white/70'
          : 'bg-gray-100 hover:bg-gray-200')
      }
      onClick={handleDownload}
    >
      {/* File icon */}
      <div className="flex-shrink-0">
        {getFileIcon(mimeType, filename)}
      </div>

      {/* File info */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate text-gray-800">
          {filename}
        </div>
        <div className="text-xs text-gray-500">
          {formatFileSize(size)}
        </div>
      </div>

      {/* Download button/progress */}
      <div className="flex-shrink-0">
        {isDownloading ? (
          <div className="w-8 h-8 flex items-center justify-center">
            <div className="text-xs font-medium text-gray-600">
              {downloadProgress}%
            </div>
          </div>
        ) : (
          <div className="w-8 h-8 rounded-full flex items-center justify-center bg-gray-200 hover:bg-gray-300">
            <Download size={16} className="text-gray-600" />
          </div>
        )}
      </div>
    </div>
  );
};
