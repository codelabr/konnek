import type { DateRange } from '@/services/analyticsService';
import { useMediaAnalytics, formatLocalDay } from '@/hooks/useAnalytics';
import { AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface MediaTabProps {
  dateRange: DateRange;
}

export function MediaTab({ dateRange }: MediaTabProps) {
  const { data: media, isLoading } = useMediaAnalytics(dateRange);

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

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  // File type distribution
  const fileTypeData = Object.entries(media?.fileTypeDistribution || {}).map(([type, count]) => ({
    name: type,
    value: count,
  }));

  const COLORS = ['#0078D4', '#107C10', '#FFB900', '#D13438', '#8E8CD8'];

  // Storage growth timeline
  const storageGrowthData = Object.entries(media?.storageGrowthTimeline || {}).map(([date, bytes]) => ({
    date: formatLocalDay(date),
    storage: bytes / (1024 * 1024), // Convert to MB
  }));

  return (
    <div className="space-y-6">
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Total Files</p>
          <p className="text-3xl font-semibold text-primary-600">
            {media?.totalFiles.toLocaleString() || 0}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Total Storage</p>
          <p className="text-3xl font-semibold text-neutral-700">
            {media ? formatBytes(media.totalStorage) : '0 Bytes'}
          </p>
        </div>
        <div className="bg-white border border-neutral-300 rounded p-4">
          <p className="text-sm text-neutral-600 mb-1">Largest File</p>
          <p className="text-lg font-semibold text-neutral-700">
            {media?.largestFile ? formatBytes(media.largestFile.size) : 'N/A'}
          </p>
          {media?.largestFile && (
            <p className="text-xs text-neutral-500 mt-1 truncate">{media.largestFile.filename}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* File Type Distribution */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">File Type Distribution</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={fileTypeData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name}: ${((percent ?? 0) * 100).toFixed(0)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {fileTypeData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Storage Growth */}
        <div className="bg-white border border-neutral-300 rounded p-6">
          <h3 className="text-lg font-semibold text-neutral-900 mb-4">Storage Growth (MB)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={storageGrowthData}>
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
                formatter={(value) => [`${(value as number).toFixed(2)} MB`, 'Storage']}
              />
              <Area
                type="monotone"
                dataKey="storage"
                stroke="#0078D4"
                fill="#0078D4"
                fillOpacity={0.2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Uploaders */}
      <div className="bg-white border border-neutral-300 rounded p-6">
        <h3 className="text-lg font-semibold text-neutral-900 mb-4">Top Uploaders</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">Rank</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-neutral-700">User</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-neutral-700">Uploads</th>
              </tr>
            </thead>
            <tbody>
              {media?.topUploaders.map((uploader, index) => (
                <tr key={uploader.userId} className="border-b border-neutral-100 hover:bg-neutral-50">
                  <td className="py-3 px-4 text-sm text-neutral-600">#{index + 1}</td>
                  <td className="py-3 px-4">
                    <div className="text-sm font-medium text-neutral-900">{uploader.displayName}</div>
                    <div className="text-xs text-neutral-500">@{uploader.username}</div>
                  </td>
                  <td className="py-3 px-4 text-sm text-neutral-600 text-right">
                    {uploader.uploadCount.toLocaleString()}
                  </td>
                </tr>
              ))}
              {(!media?.topUploaders || media.topUploaders.length === 0) && (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-sm text-neutral-500">
                    No upload data available for this period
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
