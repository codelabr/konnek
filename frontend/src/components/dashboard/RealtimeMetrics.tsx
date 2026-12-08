import { Users, MessageSquare, MessageCircle, AlertTriangle } from 'lucide-react';
import type { RealtimeMetrics } from '@/types';

interface RealtimeMetricsProps {
  metrics: RealtimeMetrics;
}

export function RealtimeMetrics({ metrics }: RealtimeMetricsProps) {
  const cards = [
    {
      title: 'Users Online',
      value: metrics.usersOnline,
      subtitle: 'Active now',
      icon: Users,
      color: 'text-green-600',
      bg: 'bg-green-50',
      border: 'border-green-200',
    },
    {
      title: 'Messages (Last Hour)',
      value: metrics.messagesLastHour,
      subtitle: 'Recent activity',
      icon: MessageSquare,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
      border: 'border-blue-200',
    },
    {
      title: 'Active Conversations',
      value: metrics.activeConversations,
      subtitle: 'In progress',
      icon: MessageCircle,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
      border: 'border-purple-200',
    },
    {
      title: 'Critical Alerts',
      value: metrics.criticalAlerts,
      subtitle: 'Needs attention',
      icon: AlertTriangle,
      color: metrics.criticalAlerts > 0 ? 'text-red-600' : 'text-gray-400',
      bg: metrics.criticalAlerts > 0 ? 'bg-red-50' : 'bg-gray-50',
      border: metrics.criticalAlerts > 0 ? 'border-red-200' : 'border-gray-200',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => (
        <div
          key={card.title}
          className={`bg-white rounded-lg border ${card.border} p-4 sm:p-5 hover:shadow-md transition-shadow`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-600">{card.title}</p>
              <p className="text-2xl sm:text-3xl font-bold text-gray-900 mt-2">
                {card.value.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">{card.subtitle}</p>
            </div>
            <div className={`${card.bg} p-2 sm:p-3 rounded-lg shrink-0`}>
              <card.icon className={`w-5 h-5 sm:w-6 sm:h-6 ${card.color}`} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
