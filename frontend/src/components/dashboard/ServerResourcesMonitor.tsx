import { Cpu, HardDrive, MemoryStick } from 'lucide-react';
import type { ServerResources } from '@/types';

interface ServerResourcesMonitorProps {
  resources: ServerResources;
}

export function ServerResourcesMonitor({ resources }: ServerResourcesMonitorProps) {
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const getUsageColor = (usage: number) => {
    if (usage >= 90) return 'bg-red-500';
    if (usage >= 75) return 'bg-yellow-500';
    return 'bg-green-500';
  };

  const metrics = [
    {
      label: 'Backend CPU (process)',
      value: resources.cpuUsage != null ? `${resources.cpuUsage.toFixed(1)}%` : 'N/A',
      percentage: resources.cpuUsage ?? 0,
      icon: Cpu,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      label: 'JVM Heap Usage',
      value: `${formatBytes(resources.memoryUsed)} / ${formatBytes(resources.memoryTotal)}`,
      percentage: resources.memoryUsage,
      icon: MemoryStick,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
    },
    {
      label: 'Disk Usage',
      value: resources.diskUsage > 0 ? `${resources.diskUsage.toFixed(1)}%` : 'N/A',
      percentage: resources.diskUsage,
      icon: HardDrive,
      color: 'text-orange-600',
      bg: 'bg-orange-50',
    },
  ];

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Server Resources</h2>
      <div className="space-y-4">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className={`${metric.bg} p-2 rounded`}>
                  <metric.icon className={`w-4 h-4 ${metric.color}`} />
                </div>
                <span className="text-sm font-medium text-gray-700">{metric.label}</span>
              </div>
              <span className="text-sm font-semibold text-gray-900">{metric.value}</span>
            </div>
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${getUsageColor(metric.percentage)}`}
                style={{ width: `${Math.min(metric.percentage, 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
