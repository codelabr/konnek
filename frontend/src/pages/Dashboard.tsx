import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { dashboardService } from '@/services/dashboardService';
import { RealtimeMetrics } from '@/components/dashboard/RealtimeMetrics';
import { ServiceHealthGrid } from '@/components/dashboard/ServiceHealthGrid';
import { RecentActivityFeed } from '@/components/dashboard/RecentActivityFeed';
import { ServerResourcesMonitor } from '@/components/dashboard/ServerResourcesMonitor';

export function Dashboard() {
  const { data: dashboard, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: dashboardService.getDashboardData,
    refetchInterval: 30000, // Auto-refresh every 30 seconds
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-sm text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Failed to load dashboard data</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-600 mt-1">
            Real-time operational monitoring and system health
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isRefetching}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
          <span className="text-sm font-medium">Refresh</span>
        </button>
      </div>

      {/* Real-time Metrics */}
      <RealtimeMetrics metrics={dashboard.realtimeMetrics} />

      {/* System health */}
      <ServiceHealthGrid services={dashboard.serviceHealth} />

      {/* Activity and Resources */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <RecentActivityFeed activities={dashboard.recentActivity} />
        <ServerResourcesMonitor resources={dashboard.serverResources} />
      </div>
    </div>
  );
}
