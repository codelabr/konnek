import type { DateRange } from '@/services/analyticsService';
import { useUserAnalytics, formatLocalDay } from '@/hooks/useAnalytics';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface UsersTabProps {
  dateRange: DateRange;
}

export function UsersTab({ dateRange }: UsersTabProps) {
  const { data: users, isLoading } = useUserAnalytics(dateRange);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-neutral-300 rounded p-6 animate-pulse">
            <div className="h-6 bg-neutral-200 rounded w-48 mb-4"></div>
            <div className="h-64 bg-neutral-200 rounded"></div>
          </div>
        ))}
      </div>
    );
  }

  // Metrics
  const metrics = [
    { label: 'New Users', value: users?.newUsers || 0, color: 'text-primary-600' },
    { label: 'Active Users (sent a message)', value: users?.activeUsers || 0, color: 'text-success' },
    { label: 'Total Users', value: users?.totalUsers || 0, color: 'text-neutral-600' },
  ];

  // User growth timeline
  const userGrowthData = Object.entries(users?.userGrowthTimeline || {}).map(([date, count]) => ({
    date: formatLocalDay(date),
    users: count,
  }));

  return (
    <div className="space-y-6">
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {metrics.map((metric, index) => (
          <div key={index} className="bg-white border border-neutral-300 rounded p-4">
            <p className="text-sm text-neutral-600 mb-1">{metric.label}</p>
            <p className={`text-3xl font-semibold ${metric.color}`}>{metric.value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Growth Chart */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">User Growth</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={userGrowthData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
              <XAxis dataKey="date" stroke="#737373" style={{ fontSize: 12 }} minTickGap={24} />
              <YAxis stroke="#737373" style={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e5e5e5',
                  borderRadius: '4px',
                  fontSize: 12,
                }}
              />
              <Line
                type="monotone"
                dataKey="users"
                stroke="#107C10"
                strokeWidth={2}
                dot={{ fill: '#107C10', r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Top Contributors Table */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Top Contributors</h3>
          <div className="overflow-auto max-h-80">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="text-left py-2 px-3 text-sm font-semibold text-neutral-700">Rank</th>
                  <th className="text-left py-2 px-3 text-sm font-semibold text-neutral-700">User</th>
                  <th className="text-right py-2 px-3 text-sm font-semibold text-neutral-700">Messages</th>
                </tr>
              </thead>
              <tbody>
                {users?.topContributors.map((contributor, index) => (
                  <tr key={contributor.userId} className="border-b border-neutral-100">
                    <td className="py-2 px-3 text-sm text-neutral-600">#{index + 1}</td>
                    <td className="py-2 px-3">
                      <div className="text-sm font-medium text-neutral-900">{contributor.displayName}</div>
                      <div className="text-xs text-neutral-500">@{contributor.username}</div>
                    </td>
                    <td className="py-2 px-3 text-sm text-neutral-600 text-right">
                      {contributor.messageCount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
