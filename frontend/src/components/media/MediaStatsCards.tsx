import { HardDrive, FileText, TrendingUp, AlertTriangle } from 'lucide-react';
import { cn } from '@/utils/cn';
import type { MediaStats } from '@/types';

interface MediaStatsCardsProps {
  stats?: MediaStats;
  isLoading?: boolean;
}

export function MediaStatsCards({ stats, isLoading }: MediaStatsCardsProps) {
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  if (isLoading || !stats) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white border border-neutral-300 rounded p-4 animate-pulse">
            <div className="h-4 bg-neutral-200 rounded w-24 mb-3"></div>
            <div className="h-8 bg-neutral-200 rounded w-16"></div>
          </div>
        ))}
      </div>
    );
  }

  const storagePercentage = (stats.totalStorage / stats.storageLimit) * 100;
  const isStorageWarning = storagePercentage > 80;
  const isStorageCritical = storagePercentage > 95;

  const cards = [
    {
      title: 'Total Files',
      value: stats.totalFiles.toLocaleString(),
      icon: FileText,
      color: 'text-primary-600',
      bg: 'bg-primary-50',
    },
    {
      title: 'Storage Used',
      value: formatBytes(stats.totalStorage),
      subtitle: `of ${formatBytes(stats.storageLimit)}`,
      icon: HardDrive,
      color: isStorageCritical ? 'text-error' : isStorageWarning ? 'text-warning' : 'text-success',
      bg: isStorageCritical ? 'bg-red-50' : isStorageWarning ? 'bg-yellow-50' : 'bg-green-50',
      progress: storagePercentage,
    },
    {
      title: 'Files This Month',
      value: stats.filesThisMonth.toLocaleString(),
      icon: TrendingUp,
      color: 'text-primary-600',
      bg: 'bg-primary-50',
    },
    {
      title: 'Storage Health',
      value: isStorageCritical ? 'Critical' : isStorageWarning ? 'Warning' : 'Good',
      icon: AlertTriangle,
      color: isStorageCritical ? 'text-error' : isStorageWarning ? 'text-warning' : 'text-success',
      bg: isStorageCritical ? 'bg-red-50' : isStorageWarning ? 'bg-yellow-50' : 'bg-green-50',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
      {cards.map((card, index) => (
        <div
          key={index}
          className="bg-white border border-neutral-300 rounded p-4 hover:shadow-elevation-8 transition-all duration-150"
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-neutral-600 mb-1">{card.title}</p>
              <p className="text-xl sm:text-2xl font-semibold text-neutral-900 break-words">{card.value}</p>
              {card.subtitle && (
                <p className="text-xs text-neutral-500 mt-1">{card.subtitle}</p>
              )}
            </div>
            <div className={cn('p-2 rounded shrink-0', card.bg)}>
              <card.icon className={cn('w-5 h-5', card.color)} />
            </div>
          </div>

          {/* Progress bar for storage */}
          {card.progress !== undefined && (
            <div className="mt-3">
              <div className="w-full bg-neutral-200 rounded-full h-1.5">
                <div
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300',
                    isStorageCritical
                      ? 'bg-error'
                      : isStorageWarning
                      ? 'bg-warning'
                      : 'bg-success'
                  )}
                  style={{ width: `${Math.min(card.progress, 100)}%` }}
                />
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                {card.progress.toFixed(1)}% used
              </p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
