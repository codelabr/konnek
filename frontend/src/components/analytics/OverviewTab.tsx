import type { DateRange } from '@/services/analyticsService';
import { useAnalyticsOverview, formatLocalDay } from '@/hooks/useAnalytics';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface OverviewTabProps {
  dateRange: DateRange;
}

export function OverviewTab({ dateRange }: OverviewTabProps) {
  const { data: overview, isLoading } = useAnalyticsOverview(dateRange);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white border border-neutral-300 rounded p-6 animate-pulse">
            <div className="h-6 bg-neutral-200 rounded w-48 mb-4"></div>
            <div className="h-64 bg-neutral-200 rounded"></div>
          </div>
        ))}
      </div>
    );
  }

  // Transform message timeline data for chart
  const messageTimelineData = Object.entries(overview?.messageTimeline || {}).map(([date, count]) => ({
    date: formatLocalDay(date),
    messages: count,
  }));

  // Top rooms data
  const topRoomsData = overview?.topRooms || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Message Activity Chart */}
      <div className="bg-white border border-neutral-300 rounded p-6">
        <h3 className="text-lg font-semibold text-neutral-900 mb-4">Message Activity</h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={messageTimelineData}>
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
              dataKey="messages"
              stroke="#0078D4"
              strokeWidth={2}
              dot={{ fill: '#0078D4', r: 4 }}
              activeDot={{ r: 6 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Top Active Rooms */}
      <div className="bg-white border border-neutral-300 rounded p-6">
        <h3 className="text-lg font-semibold text-neutral-900 mb-4">Top Active Rooms</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={topRoomsData.slice(0, 8)} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
            <XAxis type="number" stroke="#737373" style={{ fontSize: 12 }} />
            <YAxis
              dataKey="roomName"
              type="category"
              stroke="#737373"
              style={{ fontSize: 12 }}
              width={120}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#fff',
                border: '1px solid #e5e5e5',
                borderRadius: '4px',
                fontSize: 12,
              }}
            />
            <Bar dataKey="messageCount" fill="#0078D4" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Top Rooms Table */}
      <div className="bg-white border border-neutral-300 rounded p-6 lg:col-span-2">
        <h3 className="text-lg font-semibold text-neutral-900 mb-4">Room Activity Details</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Rank</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Room Name</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-700">Messages</th>
              </tr>
            </thead>
            <tbody>
              {topRoomsData.map((room, index) => (
                <tr key={room.roomId} className="border-b border-neutral-100 hover:bg-neutral-50">
                  <td className="py-3 px-4 text-sm text-neutral-600">#{index + 1}</td>
                  <td className="py-3 px-4 text-sm font-medium text-neutral-900">{room.roomName}</td>
                  <td className="py-3 px-4 text-sm text-neutral-600 text-right">
                    {room.messageCount.toLocaleString()}
                  </td>
                </tr>
              ))}
              {topRoomsData.length === 0 && (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-sm text-neutral-500">
                    No data available for this period
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
