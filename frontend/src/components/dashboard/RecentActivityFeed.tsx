import { formatDistanceToNow } from 'date-fns';
import { MessageSquare, AlertCircle, Info } from 'lucide-react';
import type { RecentActivity } from '@/types';

interface RecentActivityFeedProps {
  activities: RecentActivity[];
}

export function RecentActivityFeed({ activities }: RecentActivityFeedProps) {
  const getIcon = (type: string, severity: string) => {
    if (severity === 'error') {
      return <AlertCircle className="w-4 h-4 text-red-600" />;
    }
    if (severity === 'warning') {
      return <AlertCircle className="w-4 h-4 text-yellow-600" />;
    }
    if (type === 'message_sent') {
      return <MessageSquare className="w-4 h-4 text-blue-600" />;
    }
    return <Info className="w-4 h-4 text-gray-600" />;
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'error':
        return 'bg-red-50 border-red-200';
      case 'warning':
        return 'bg-yellow-50 border-yellow-200';
      default:
        return 'bg-white border-gray-200';
    }
  };

  if (activities.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
        <div className="text-center py-8 text-gray-500">
          <Info className="w-12 h-12 mx-auto mb-2 text-gray-400" />
          <p>No recent activity</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
      <div className="space-y-2 max-h-96 overflow-y-auto">
        {activities.map((activity, index) => (
          <div
            key={index}
            className={`flex items-start gap-3 p-3 rounded border ${getSeverityColor(
              activity.severity
            )}`}
          >
            <div className="flex-shrink-0 mt-0.5">
              {getIcon(activity.type, activity.severity)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-900">
                <span className="font-medium">{activity.username}</span>{' '}
                <span className="text-gray-600">{activity.description}</span>
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {formatDistanceToNow(new Date(activity.timestamp), { addSuffix: true })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
