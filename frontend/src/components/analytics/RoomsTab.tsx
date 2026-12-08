import type { DateRange } from '@/services/analyticsService';
import { useRoomAnalytics, formatLocalDay } from '@/hooks/useAnalytics';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface RoomsTabProps {
  dateRange: DateRange;
}

export function RoomsTab({ dateRange }: RoomsTabProps) {
  const { data: rooms, isLoading } = useRoomAnalytics(dateRange);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((i) => (
          <div key={i} className="bg-white border border-neutral-300 rounded p-6 animate-pulse">
            <div className="h-6 bg-neutral-200 rounded w-48 mb-4"></div>
            <div className="h-64 bg-neutral-200 rounded"></div>
          </div>
        ))}
      </div>
    );
  }

  // Room creation timeline
  const roomCreationData = Object.entries(rooms?.roomCreationTimeline || {}).map(([date, count]) => ({
    date: formatLocalDay(date),
    rooms: count,
  }));

  return (
    <div className="space-y-6">
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Total Rooms</p>
          <p className="text-3xl font-semibold text-primary-600">
            {rooms?.totalRooms.toLocaleString() || 0}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Avg Members/Room</p>
          <p className="text-3xl font-semibold text-neutral-700">
            {rooms?.avgMembersPerRoom.toFixed(1) || 0}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Empty Rooms</p>
          <p className="text-3xl font-semibold text-neutral-700">
            {rooms?.emptyRooms || 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Room Activity Ranking */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Room Activity Ranking</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={rooms?.roomActivityRanking.slice(0, 10) || []} layout="vertical">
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

        {/* Room Creation Trend */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Room Creation Trend</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={roomCreationData}>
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
                dataKey="rooms"
                stroke="#107C10"
                strokeWidth={2}
                dot={{ fill: '#107C10', r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Room Details Table */}
      <div className="bg-white border border-neutral-300 rounded p-6">
        <h3 className="text-lg font-semibold text-neutral-900 mb-4">Room Details</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Rank</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Room Name</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-700">Members</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-700">Messages</th>
              </tr>
            </thead>
            <tbody>
              {rooms?.roomActivityRanking.map((room, index) => (
                <tr key={room.roomId} className="border-b border-neutral-100 hover:bg-neutral-50">
                  <td className="py-3 px-4 text-sm text-neutral-600">#{index + 1}</td>
                  <td className="py-3 px-4 text-sm font-medium text-neutral-900">{room.roomName}</td>
                  <td className="py-3 px-4 text-sm text-neutral-600 text-right">
                    {room.memberCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-sm text-neutral-600 text-right">
                    {room.messageCount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
