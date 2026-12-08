import type { UserStatus } from '../../types';

interface UserPresenceProps {
  status: UserStatus;
  showLabel?: boolean;
}

export function UserPresence({ status, showLabel = false }: UserPresenceProps) {
  const statusConfig = {
    ONLINE: { color: 'bg-green-500', label: 'Online' },
    AWAY: { color: 'bg-yellow-500', label: 'Away' },
    OFFLINE: { color: 'bg-gray-400', label: 'Offline' },
  };

  const config = statusConfig[status];

  return (
    <div className="flex items-center gap-2">
      <span className={`w-2 h-2 ${config.color} rounded-full`} />
      {showLabel && <span className="text-xs text-gray-600">{config.label}</span>}
    </div>
  );
}
