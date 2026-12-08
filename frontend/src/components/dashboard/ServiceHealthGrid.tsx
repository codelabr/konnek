import { CheckCircle, AlertCircle, XCircle, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import type { ServiceHealth } from '@/types';

interface ServiceHealthGridProps {
  services: ServiceHealth[];
}

export function ServiceHealthGrid({ services }: ServiceHealthGridProps) {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case 'degraded':
        return <AlertCircle className="w-5 h-5 text-yellow-600" />;
      case 'down':
        return <XCircle className="w-5 h-5 text-red-600" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'border-green-200 bg-green-50';
      case 'degraded':
        return 'border-yellow-200 bg-yellow-50';
      case 'down':
        return 'border-red-200 bg-red-50';
      default:
        return 'border-gray-200 bg-gray-50';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'bg-green-100 text-green-700';
      case 'degraded':
        return 'bg-yellow-100 text-yellow-700';
      case 'down':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">System Health</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {services.map((service) => (
          <div
            key={service.name}
            className={`bg-white rounded-lg border p-4 ${getStatusColor(service.status)}`}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2">
                {getStatusIcon(service.status)}
                <h3 className="font-semibold text-gray-900">{service.name}</h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(
                  service.status
                )}`}
              >
                {service.status}
              </span>
            </div>

            <div className="space-y-2 text-sm">
              {service.version && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Version</span>
                  <span className="font-medium text-gray-900">{service.version}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-gray-600">Last Checked</span>
                <span className="font-medium text-gray-900">
                  {formatDistanceToNow(new Date(service.lastChecked), { addSuffix: true })}
                </span>
              </div>
              {service.message && (
                <div className="pt-2 border-t border-gray-200">
                  <p className="text-xs text-gray-600">{service.message}</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
