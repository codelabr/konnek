import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FileSpreadsheet, X, Download, Maximize2 } from 'lucide-react';
import axios from 'axios';
import { mediaApi } from '../../api/mediaApi';
import { useSettingsStore } from '../../store/settingsStore';
import { shouldAutoDownload } from '../../utils/autoDownloadUtils';

interface ExcelMessageProps {
  mediaId: number;
  filename: string;
  isSent: boolean;
}

interface SheetData {
  name: string;
  data: (string | number | null)[][];
}

export const ExcelMessage: React.FC<ExcelMessageProps> = ({
  mediaId,
  filename,
  isSent,
}) => {
  const { t } = useTranslation();
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [error, setError] = useState(false);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [manualLoadRequested, setManualLoadRequested] = useState(false);

  const autoDownloadMedia = useSettingsStore((state) => state.synced?.autoDownloadMedia ?? 'ALWAYS');
  const shouldLoad = shouldAutoDownload(autoDownloadMedia) || manualLoadRequested;
  const isLoading = shouldLoad && !blobUrl && !error;

  useEffect(() => {
    if (!shouldLoad || !mediaId || blobUrl || error) return;

    let cancelled = false;
    const load = async () => {
      let url: string | null = null;
      try {
        const response = await axios.get(mediaApi.getMediaUrl(mediaId), {
          withCredentials: true,
          responseType: 'arraybuffer',
        });

        // Blob URL for download
        const blob = new Blob([response.data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        url = URL.createObjectURL(blob);

        // Parse Excel file
        // xlsx (~730 KB) is loaded on demand, only when a spreadsheet preview is rendered
        const XLSX = await import('xlsx');
        const workbook = XLSX.read(response.data, { type: 'array' });
        const parsedSheets: SheetData[] = workbook.SheetNames.map(name => {
          const worksheet = workbook.Sheets[name];
          const jsonData = XLSX.utils.sheet_to_json<(string | number | null)[]>(worksheet, {
            header: 1,
            defval: null
          });
          return { name, data: jsonData };
        });

        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setSheets(parsedSheets);
        setBlobUrl(url);
      } catch (err) {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        console.error('Failed to fetch/parse Excel file:', err);
        // Keep the file downloadable even when the preview fails
        if (url) setBlobUrl(url);
        setError(true);
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, mediaId, blobUrl, error]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!blobUrl) return;

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleManualLoad = () => {
    setManualLoadRequested(true);
  };

  if (error) {
    return (
      <div
        className={
          'flex items-center gap-3 p-3 w-full rounded-lg ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
      >
        <FileSpreadsheet className="text-green-600" size={32} />
        <div className="flex-1">
          <div className="text-gray-800">
            {t('media.excelUnavailable')}
          </div>
        </div>
      </div>
    );
  }

  // Show placeholder when auto-download is disabled and not manually requested
  if (!shouldLoad && !blobUrl) {
    return (
      <div
        className={`w-full cursor-pointer rounded-lg overflow-hidden transition-colors ${
          isSent ? 'bg-white/50 ring-1 ring-brand-200 hover:bg-white/70' : 'bg-gray-100 hover:bg-gray-200'
        }`}
        onClick={handleManualLoad}
      >
        <div className="w-full h-32 flex flex-col items-center justify-center gap-2">
          <FileSpreadsheet className="text-green-600" size={32} />
          <span className="text-sm font-medium text-gray-800">{filename}</span>
          <span className={`text-xs ${isSent ? 'text-brand-600' : 'text-gray-500'}`}>
            {t('media.tapToLoad')}
          </span>
        </div>
      </div>
    );
  }

  const currentSheet = sheets[activeSheet];
  const previewRows = currentSheet?.data.slice(0, 5) || [];
  const previewCols = 4;

  const renderTable = (data: (string | number | null)[][], maxRows?: number, maxCols?: number) => {
    const rows = maxRows ? data.slice(0, maxRows) : data;
    return (
      <table className="w-full text-xs border-collapse text-gray-900">
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className={rowIndex === 0 ? 'bg-gray-100 font-semibold' : 'bg-white'}>
              {(maxCols ? row.slice(0, maxCols) : row).map((cell, colIndex) => (
                <td
                  key={colIndex}
                  className="border border-gray-300 px-2 py-1 truncate max-w-[100px] text-gray-800"
                >
                  {cell !== null && cell !== undefined ? String(cell) : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  return (
    <>
      <div
        className={
          'w-full cursor-pointer rounded-lg overflow-hidden ' +
          (isSent ? 'bg-white/50 ring-1 ring-brand-200' : 'bg-gray-100')
        }
        onClick={() => setShowFullscreen(true)}
      >
        {isLoading ? (
          <div className="w-full h-32 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="relative group">
            {/* Spreadsheet Preview */}
            <div className="w-64 max-h-48 overflow-hidden bg-white p-2 text-gray-900">
              {previewRows.length > 0 ? (
                renderTable(previewRows, 5, previewCols)
              ) : (
                <div className="text-gray-500 text-sm">{t('media.emptySpreadsheet')}</div>
              )}
            </div>

            {/* Overlay with actions */}
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
              <Maximize2 className="text-white" size={24} />
            </div>

            {/* Filename bar */}
            <div
              className={
                'flex items-center gap-2 p-2 ' +
                (isSent ? 'bg-gray-50' : 'bg-gray-200')
              }
            >
              <FileSpreadsheet className="text-green-600 flex-shrink-0" size={20} />
              <span className="text-sm flex-1 break-words text-gray-800">
                {filename}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {showFullscreen && sheets.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col"
          onClick={() => setShowFullscreen(false)}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 bg-black/50">
            <span className="text-white text-sm">{filename}</span>
            <div className="flex items-center gap-2">
              <button
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
                onClick={handleDownload}
              >
                <Download size={20} />
              </button>
              <button
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
                onClick={() => setShowFullscreen(false)}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Sheet Tabs */}
          {sheets.length > 1 && (
            <div className="flex gap-1 px-4 py-2 bg-gray-800 overflow-x-auto">
              {sheets.map((sheet, index) => (
                <button
                  key={index}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSheet(index);
                  }}
                  className={
                    'px-4 py-2 rounded-t text-sm whitespace-nowrap ' +
                    (activeSheet === index
                      ? 'bg-white text-gray-900'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600')
                  }
                >
                  {sheet.name}
                </button>
              ))}
            </div>
          )}

          {/* Spreadsheet Content */}
          <div
            className="flex-1 overflow-auto p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white rounded-lg p-4 min-h-full overflow-auto text-gray-900">
              {currentSheet && currentSheet.data.length > 0 ? (
                <table className="w-full text-sm border-collapse text-gray-800">
                  <tbody>
                    {currentSheet.data.map((row, rowIndex) => (
                      <tr
                        key={rowIndex}
                        className={rowIndex === 0 ? 'bg-gray-100 font-semibold sticky top-0' : 'hover:bg-gray-50 bg-white'}
                      >
                        {row.map((cell, colIndex) => (
                          <td
                            key={colIndex}
                            className="border border-gray-300 px-3 py-2 whitespace-nowrap text-gray-800"
                          >
                            {cell !== null && cell !== undefined ? String(cell) : ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-gray-500 text-center py-8">
                  {t('media.emptySheet')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
