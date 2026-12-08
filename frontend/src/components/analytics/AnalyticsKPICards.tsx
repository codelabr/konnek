import { useAnalyticsOverview } from '@/hooks/useAnalytics';
import { Users, MessageSquare, DoorOpen, HardDrive, TrendingUp, TrendingDown } from 'lucide-react';
import type { DateRange } from '@/services/analyticsService';
import { cn } from '@/utils/cn';

interface AnalyticsKPICardsProps {
  dateRange: DateRange;
}

export function AnalyticsKPICards({ dateRange }: AnalyticsKPICardsProps) {
  const { data: overview, isLoading } = useAnalyticsOverview(dateRange);

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const cards = [
    {
      title: 'Total Users',
      value: overview?.totalUsers.toLocaleString() || '0',
      icon: Users,
      color: 'text-primary-600',
      bg: 'bg-primary-50',
    },
    {
      title: 'Total Messages',
      value: overview?.totalMessages.toLocaleString() || '0',
      icon: MessageSquare,
      color: 'text-primary-600',
      bg: 'bg-primary-50',
      growth: overview?.messageGrowth,
    },
    {
      title: 'Active Rooms',
      value: overview?.activeRooms.toLocaleString() || '0',
      icon: DoorOpen,
      color: 'text-primary-600',
      bg: 'bg-primary-50',
    },
    {
      title: 'Storage Used',
      value: overview ? formatBytes(overview.totalStorage) : '0 Bytes',
      icon: HardDrive,
      color: 'text-primary-600',
      bg: 'bg-primary-50',
    },
  ];

  if (isLoading) {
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

              {/* Growth indicator */}
              {card.growth !== undefined && (
                <div className={cn(
                  'flex items-center gap-1 mt-1 text-xs font-medium',
                  card.growth >= 0 ? 'text-success' : 'text-error'
                )}>
                  {card.growth >= 0 ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  <span>{Math.abs(card.growth).toFixed(1)}%</span>
                </div>
              )}
            </div>
            <div className={cn('p-2 rounded shrink-0', card.bg)}>
              <card.icon className={cn('w-5 h-5', card.color)} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
