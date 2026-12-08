import type { DateRange } from '@/services/analyticsService';
import { useMessageAnalytics } from '@/hooks/useAnalytics';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface MessagesTabProps {
  dateRange: DateRange;
}

export function MessagesTab({ dateRange }: MessagesTabProps) {
  const { data: messages, isLoading } = useMessageAnalytics(dateRange);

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

  // Message type distribution
  const messageTypeData = [
    { name: 'Text Messages', value: messages?.textMessages || 0, color: '#0078D4' },
    { name: 'Media Messages', value: messages?.mediaMessages || 0, color: '#107C10' },
  ];

  // Hourly distribution
  const hourlyData = Object.entries(messages?.hourlyDistribution || {}).map(([hour, count]) => ({
    hour: `${hour}:00`,
    messages: count,
  }));

  return (
    <div className="space-y-6">
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Total Messages</p>
          <p className="text-3xl font-semibold text-primary-600">
            {messages?.totalMessages.toLocaleString() || 0}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Text Messages</p>
          <p className="text-3xl font-semibold text-neutral-700">
            {messages?.textMessages.toLocaleString() || 0}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Media Messages</p>
          <p className="text-3xl font-semibold text-neutral-700">
            {messages?.mediaMessages.toLocaleString() || 0}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Peak Hour (local time)</p>
          <p className="text-3xl font-semibold text-neutral-700">
            {messages?.peakHour || 0}:00
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Message Type Distribution */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Message Types</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={messageTypeData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name}: ${((percent ?? 0) * 100).toFixed(0)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {messageTypeData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Peak Hours Distribution */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Hourly Distribution (local time)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={hourlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
              <XAxis dataKey="hour" stroke="#737373" style={{ fontSize: 11 }} angle={-45} textAnchor="end" height={80} minTickGap={8} />
              <YAxis stroke="#737373" style={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #e5e5e5',
                  borderRadius: '4px',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="messages" fill="#0078D4" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
