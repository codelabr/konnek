import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useIntegrationSettings } from '@/hooks/useSettings';
import type { ConnectionTestService } from '@/services/settingsService';
import { sipService } from '@/services/sipService';
import type { IntegrationStatus } from '@/types';
import { SipConfigurationModal } from './SipConfigurationModal';
import { useToast } from '../common/ToastContextValue';
import {
  Checkmark24Regular,
  Dismiss24Regular,
  ArrowSync24Regular,
  Database24Regular,
  Cloud24Regular,
  Video24Regular,
  ShieldKeyhole24Regular,
  Call24Regular,
  Sparkle24Regular,
} from '@fluentui/react-icons';

type ServiceName = ConnectionTestService;

const SERVICE_LABELS: Record<ServiceName, string> = {
  s3: 'Object storage',
  redis: 'Redis',
  keycloak: 'Keycloak',
  livekit: 'LiveKit',
  sip: 'SIP',
  llm: 'LLM',
};

export default function IntegrationSettingsComponent() {
  const [testingService, setTestingService] = useState<ServiceName | null>(null);
  const [sipModalOpen, setSipModalOpen] = useState(false);
  const { showToast } = useToast();

  const { data: integrations, isLoading, error, testConnection } = useIntegrationSettings();

  const { data: sipConfig, isLoading: sipLoading } = useQuery({
    queryKey: ['sip-configuration'],
    queryFn: sipService.getConfiguration,
  });

  const handleTestConnection = (service: ServiceName) => {
    setTestingService(service);
    testConnection.mutate(service, {
      onSuccess: (data) => {
        if (data.success) {
          showToast('success', `${SERVICE_LABELS[service]}: connection successful`);
        } else {
          showToast('error', `${SERVICE_LABELS[service]}: connection failed`);
        }
      },
      onError: () => {
        showToast('error', `Could not test the ${SERVICE_LABELS[service]} connection`);
      },
      onSettled: () => setTestingService(null),
    });
  };

  if (error && !integrations) {
    return (
      <div className="p-6 text-sm text-red-700">
        Could not load the integration settings. Check that the backend is running and try again.
      </div>
    );
  }

  if (isLoading || !integrations) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-48 bg-surface-secondary rounded-lg"></div>
          <div className="h-48 bg-surface-secondary rounded-lg"></div>
          <div className="h-48 bg-surface-secondary rounded-lg"></div>
        </div>
      </div>
    );
  }

  const getStatusBadge = (status: IntegrationStatus) => {
    const isHealthy = status === 'Connected';
    const colors = isHealthy
      ? 'bg-green-100 text-green-700'
      : status === 'Not configured'
        ? 'bg-gray-100 text-gray-600'
        : status === 'Model missing'
          ? 'bg-amber-100 text-amber-700'
          : 'bg-red-100 text-red-700';
    return (
      <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${colors}`}>
        {isHealthy ? (
          <Checkmark24Regular className="w-3 h-3" />
        ) : (
          <Dismiss24Regular className="w-3 h-3" />
        )}
        {status}
      </div>
    );
  };

  const formatBytes = (bytes: number) => {
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(2)} GB`;
  };

  const storage = integrations.storage;
  const usagePercent =
    storage.globalLimitBytes > 0 ? (storage.currentUsageBytes / storage.globalLimitBytes) * 100 : 0;
  const usageBarColor =
    usagePercent >= storage.criticalThresholdPercent
      ? 'bg-red-500'
      : usagePercent >= storage.warningThresholdPercent
        ? 'bg-amber-500'
        : 'bg-accent-primary';

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-text-primary">Integration Settings</h2>
        <p className="text-sm text-text-secondary mt-1">
          External services this server uses. Each status is a live connection test made when this page loads.
        </p>
      </div>

      {/* Keycloak */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
              <ShieldKeyhole24Regular className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Keycloak</h3>
              <p className="text-xs text-text-tertiary">Authentication & Authorization</p>
            </div>
          </div>
          {getStatusBadge(integrations.keycloak.status)}
        </div>
        <div className="p-6 space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-text-tertiary mb-1">Realm</div>
              <div className="text-sm font-medium text-text-primary">{integrations.keycloak.realm}</div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary mb-1">Client ID</div>
              <div className="text-sm font-medium text-text-primary">{integrations.keycloak.clientId}</div>
            </div>
            <div className="col-span-2">
              <div className="text-xs text-text-tertiary mb-1">Issuer URI</div>
              <div className="text-sm font-mono text-text-secondary break-all">{integrations.keycloak.issuerUri}</div>
            </div>
          </div>
          <div className="pt-3 flex justify-end">
            <button
              onClick={() => handleTestConnection('keycloak')}
              disabled={testingService === 'keycloak'}
              className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowSync24Regular className={`w-4 h-4 ${testingService === 'keycloak' ? 'animate-spin' : ''}`} />
              {testingService === 'keycloak' ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </div>
      </div>

      {/* LiveKit */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center">
              <Video24Regular className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">LiveKit</h3>
              <p className="text-xs text-text-tertiary">Video & Audio Calls</p>
            </div>
          </div>
          {getStatusBadge(integrations.livekit.status)}
        </div>
        <div className="p-6 space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-text-tertiary mb-1">API Key</div>
              <div className="text-sm font-mono text-text-secondary">
                {integrations.livekit.apiKey || 'Not set'}
              </div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary mb-1">WebSocket URL</div>
              <div className="text-sm font-mono text-text-secondary break-all">
                {integrations.livekit.wsUrl || 'Not set'}
              </div>
            </div>
          </div>
          <div className="pt-3 flex justify-end">
            <button
              onClick={() => handleTestConnection('livekit')}
              disabled={testingService === 'livekit' || integrations.livekit.status === 'Not configured'}
              className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowSync24Regular className={`w-4 h-4 ${testingService === 'livekit' ? 'animate-spin' : ''}`} />
              {testingService === 'livekit' ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </div>
      </div>

      {/* SIP Configuration */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center">
              <Call24Regular className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">SIP / Phone</h3>
              <p className="text-xs text-text-tertiary">VoIP Phone Integration</p>
            </div>
          </div>
          {sipLoading ? (
            <div className="h-6 w-24 bg-surface-secondary rounded-full animate-pulse" />
          ) : sipConfig ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
              <Checkmark24Regular className="w-3 h-3" />
              Configured
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
              <Dismiss24Regular className="w-3 h-3" />
              Not Configured
            </div>
          )}
        </div>
        <div className="p-6 space-y-3">
          {sipConfig ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-text-tertiary mb-1">Name</div>
                  <div className="text-sm font-medium text-text-primary">{sipConfig.name}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-text-tertiary mb-1">SIP Domain</div>
                  <div className="text-sm font-mono text-text-secondary break-all">{sipConfig.sipUri}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-text-tertiary mb-1">WebSocket Server</div>
                  <div className="text-sm font-mono text-text-secondary break-all">{sipConfig.wsServer}</div>
                </div>
                {sipConfig.description && (
                  <div className="col-span-2">
                    <div className="text-xs text-text-tertiary mb-1">Description</div>
                    <div className="text-sm text-text-secondary">{sipConfig.description}</div>
                  </div>
                )}
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  onClick={() => handleTestConnection('sip')}
                  disabled={testingService === 'sip'}
                  className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  <ArrowSync24Regular className={`w-4 h-4 ${testingService === 'sip' ? 'animate-spin' : ''}`} />
                  {testingService === 'sip' ? 'Testing...' : 'Test Connection'}
                </button>
                <button
                  onClick={() => setSipModalOpen(true)}
                  className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors"
                >
                  Edit Configuration
                </button>
              </div>
            </>
          ) : (
            <div className="text-center py-4">
              <p className="text-sm text-text-secondary mb-4">
                SIP integration is not configured. Set up SIP to enable phone call functionality.
              </p>
              <button
                onClick={() => setSipModalOpen(true)}
                className="px-4 py-2 text-sm font-medium bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
              >
                Configure SIP
              </button>
            </div>
          )}
        </div>
      </div>

      {/* SIP Configuration Modal */}
      <SipConfigurationModal
        open={sipModalOpen}
        onClose={() => setSipModalOpen(false)}
        existingConfig={sipConfig || null}
      />

      {/* Object Storage */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center">
              <Cloud24Regular className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Object Storage</h3>
              <p className="text-xs text-text-tertiary">Object Storage (S3-compatible)</p>
            </div>
          </div>
          {getStatusBadge(integrations.storage.status)}
        </div>
        <div className="p-6 space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-text-tertiary mb-1">Endpoint</div>
              <div className="text-sm font-mono text-text-secondary break-all">{integrations.storage.endpoint}</div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary mb-1">Bucket Name</div>
              <div className="text-sm font-medium text-text-primary">{integrations.storage.bucketName}</div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary mb-1">Region</div>
              <div className="text-sm font-medium text-text-primary">{integrations.storage.region}</div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary mb-1">Storage Limit</div>
              <div className="text-sm font-medium text-text-primary">{formatBytes(storage.globalLimitBytes)}</div>
            </div>
            <div className="col-span-2">
              <div className="text-xs text-text-tertiary mb-2">Current Usage</div>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-2 bg-surface-tertiary rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${usageBarColor}`}
                    style={{ width: `${Math.min(usagePercent, 100)}%` }}
                  />
                </div>
                <div className="text-sm font-medium text-text-primary">
                  {formatBytes(storage.currentUsageBytes)} / {formatBytes(storage.globalLimitBytes)}
                </div>
              </div>
              <div className="text-xs text-text-tertiary mt-1">
                Warning at {storage.warningThresholdPercent}%, critical at {storage.criticalThresholdPercent}%
              </div>
            </div>
          </div>
          <div className="pt-3 flex justify-end">
            <button
              onClick={() => handleTestConnection('s3')}
              disabled={testingService === 's3'}
              className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowSync24Regular className={`w-4 h-4 ${testingService === 's3' ? 'animate-spin' : ''}`} />
              {testingService === 's3' ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </div>
      </div>

      {/* Redis */}
      <div className="bg-surface-base border border-stroke-default rounded-lg">
        <div className="px-6 py-4 border-b border-stroke-default flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center">
              <Database24Regular className="text-white" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-text-primary">Redis</h3>
              <p className="text-xs text-text-tertiary">Caches, presence, rate limits and job locks</p>
            </div>
          </div>
          {getStatusBadge(integrations.redis.status)}
        </div>
        <div className="p-6 space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-text-tertiary mb-1">Host</div>
              <div className="text-sm font-mono text-text-secondary">{integrations.redis.host}</div>
            </div>
            <div>
              <div className="text-xs text-text-tertiary mb-1">Port</div>
              <div className="text-sm font-medium text-text-primary">{integrations.redis.port}</div>
            </div>
          </div>
          <div className="pt-3 flex justify-end">
            <button
              onClick={() => handleTestConnection('redis')}
              disabled={testingService === 'redis'}
              className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <ArrowSync24Regular className={`w-4 h-4 ${testingService === 'redis' ? 'animate-spin' : ''}`} />
              {testingService === 'redis' ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </div>
      </div>

      {/* LLM */}
      {integrations.llm && (
        <div className="bg-surface-base border border-stroke-default rounded-lg">
          <div className="px-6 py-4 border-b border-stroke-default flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-500 to-violet-600 flex items-center justify-center">
                <Sparkle24Regular className="text-white" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-text-primary">LLM</h3>
                <p className="text-xs text-text-tertiary">Writes room summaries (OpenAI-compatible API, e.g. Ollama)</p>
              </div>
            </div>
            {getStatusBadge(integrations.llm.status)}
          </div>
          <div className="p-6 space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-text-tertiary mb-1">Endpoint</div>
                <div className="text-sm font-mono text-text-secondary break-all">
                  {integrations.llm.baseUrl || 'Not set (LLM_BASE_URL)'}
                </div>
              </div>
              <div>
                <div className="text-xs text-text-tertiary mb-1">Model</div>
                <div className="text-sm font-mono text-text-secondary break-all">{integrations.llm.model}</div>
              </div>
            </div>
            {integrations.llm.status === 'Model missing' && (
              <p className="text-xs text-amber-700">
                The server answers but does not have this model. Pull it on the LLM server (for Ollama:{' '}
                <code className="font-mono">ollama pull {integrations.llm.model}</code>).
              </p>
            )}
            <div className="pt-3 flex justify-end">
              <button
                onClick={() => handleTestConnection('llm')}
                disabled={testingService === 'llm' || !integrations.llm.baseUrl}
                title={integrations.llm.baseUrl ? undefined : 'Set LLM_BASE_URL on the backend first'}
                className="px-3 py-1.5 text-sm font-medium border border-stroke-default rounded-lg hover:bg-surface-secondary transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <ArrowSync24Regular className={`w-4 h-4 ${testingService === 'llm' ? 'animate-spin' : ''}`} />
                {testingService === 'llm' ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Info Notice */}
      <div className="bg-surface-secondary border border-stroke-default rounded-lg p-4">
        <div className="flex gap-3">
          <div className="flex-shrink-0 w-5 h-5 rounded-full bg-accent-primary/10 flex items-center justify-center">
            <span className="text-accent-primary text-xs">i</span>
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-medium text-text-primary">Configuration Note</h4>
            <p className="text-sm text-text-secondary mt-1">
              Keycloak, LiveKit, object storage, Redis and the LLM are configured through the backend environment
              variables and are read-only here; changing them means redeploying the backend. SIP is configured
              on this page.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
