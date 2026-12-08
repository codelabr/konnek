import { cn } from '../../utils/cn';

interface StatusBadgeProps {
  status: 'ONLINE' | 'OFFLINE' | 'AWAY' | 'healthy' | 'degraded' | 'down';
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const getStatusStyles = () => {
    switch (status) {
      case 'ONLINE':
      case 'healthy':
        return 'bg-green-50 text-green-700 border-green-200';
      case 'AWAY':
      case 'degraded':
        return 'bg-yellow-50 text-yellow-700 border-yellow-200';
      case 'OFFLINE':
      case 'down':
        return 'bg-gray-100 text-gray-600 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-600 border-gray-200';
    }
  };

  const getStatusLabel = () => {
    switch (status) {
      case 'ONLINE':
        return 'Online';
      case 'OFFLINE':
        return 'Offline';
      case 'AWAY':
        return 'Away';
      case 'healthy':
        return 'Healthy';
      case 'degraded':
        return 'Degraded';
      case 'down':
        return 'Down';
      default:
        return status;
    }
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border',
        getStatusStyles(),
        className
      )}
    >
      <span className="w-2 h-2 rounded-full bg-current animate-pulse"></span>
      {getStatusLabel()}
    </span>
  );
}
