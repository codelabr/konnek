import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Calendar, Download } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { AnalyticsKPICards } from '@/components/analytics/AnalyticsKPICards';
import { OverviewTab } from '@/components/analytics/OverviewTab';
import { UsersTab } from '@/components/analytics/UsersTab';
import { MessagesTab } from '@/components/analytics/MessagesTab';
import { RoomsTab } from '@/components/analytics/RoomsTab';
import { MediaTab } from '@/components/analytics/MediaTab';
import { useToast } from '@/components/common/ToastContextValue';
import { analyticsQueries, customRange, presetRange, type AnalyticsPreset } from '@/hooks/useAnalytics';
import type { DateRange } from '@/services/analyticsService';
import { analyticsCsvFilename, buildAnalyticsCsv, downloadTextFile } from '@/services/analyticsExport';
import { getServerErrorMessage } from '@/utils/apiError';
import { HorizontalScroller } from '@/components/common/HorizontalScroller';

type TabType = 'overview' | 'users' | 'messages' | 'rooms' | 'media';
type DateRangeType = AnalyticsPreset | 'custom';

const TABS: Array<{ id: TabType; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Users' },
  { id: 'messages', label: 'Messages' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'media', label: 'Media & Storage' },
];

const INPUT_CLASS =
  'px-3 py-2 bg-white border border-neutral-300 rounded text-sm text-neutral-900 hover:border-neutral-400 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all duration-150';

export function Analytics() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [dateRange, setDateRange] = useState<DateRangeType>('30days');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  // The range every query uses: resolved once per selection, so tab switches reuse the cached results.
  // While a custom range is incomplete, the previous range stays applied.
  const [appliedRange, setAppliedRange] = useState<DateRange>(() => presetRange('30days'));
  const [isExporting, setIsExporting] = useState(false);

  const handleRangeTypeChange = (value: DateRangeType) => {
    setDateRange(value);
    if (value === 'custom') {
      const range = customRange(customFrom, customTo);
      if (range) setAppliedRange(range);
    } else {
      setAppliedRange(presetRange(value));
    }
  };

  const handleCustomChange = (from: string, to: string) => {
    setCustomFrom(from);
    setCustomTo(to);
    const range = customRange(from, to);
    if (range) setAppliedRange(range);
  };

  const customIncomplete = dateRange === 'custom' && customRange(customFrom, customTo) === null;

  const handleExport = async () => {
    setIsExporting(true);
    try {
      // Served from the cache when the tabs already loaded them for this range
      const [overview, users] = await Promise.all([
        queryClient.fetchQuery(analyticsQueries.overview(appliedRange)),
        queryClient.fetchQuery(analyticsQueries.users(appliedRange)),
      ]);
      downloadTextFile(
        analyticsCsvFilename(appliedRange),
        buildAnalyticsCsv(appliedRange, overview, users),
        'text/csv;charset=utf-8'
      );
    } catch (error) {
      showToast('error', getServerErrorMessage(error) ?? 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Page Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-neutral-900">Analytics</h1>
        <p className="text-sm text-neutral-600 mt-1">Insights and statistics about your chat server</p>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        {/* Date Range Selector */}
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-neutral-600" />
          <select
            value={dateRange}
            onChange={(e) => handleRangeTypeChange(e.target.value as DateRangeType)}
            className={INPUT_CLASS}
            aria-label="Date range"
          >
            <option value="7days">Last 7 days</option>
            <option value="30days">Last 30 days</option>
            <option value="90days">Last 90 days</option>
            <option value="custom">Custom range</option>
          </select>
        </div>

        {/* Custom Date Inputs */}
        {dateRange === 'custom' && (
          <>
            <input
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => handleCustomChange(e.target.value, customTo)}
              className={INPUT_CLASS}
              aria-label="From date"
            />
            <span className="text-neutral-600">to</span>
            <input
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => handleCustomChange(customFrom, e.target.value)}
              className={INPUT_CLASS}
              aria-label="To date"
            />
            {customIncomplete && (
              <span className="text-xs text-neutral-500">Pick both dates; the previous range is shown until then</span>
            )}
          </>
        )}

        <div className="flex-1" />

        {/* Export Button */}
        <Button
          variant="default"
          size="sm"
          onClick={handleExport}
          loading={isExporting}
          disabled={isExporting}
          icon={<Download className="w-4 h-4" />}
        >
          Export CSV
        </Button>
      </div>

      {/* KPI Cards */}
      <AnalyticsKPICards dateRange={appliedRange} />

      {/* Tabs Navigation */}
      <HorizontalScroller wrapperClassName="border-b border-neutral-200 mb-6" className="flex gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-all duration-150 border-b-2 ${
              activeTab === tab.id
                ? 'text-primary-600 border-primary-600'
                : 'text-neutral-600 border-transparent hover:text-neutral-900 hover:border-neutral-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </HorizontalScroller>

      {/* Tab Content */}
      <div className="flex-1 overflow-auto">
        {activeTab === 'overview' && <OverviewTab dateRange={appliedRange} />}
        {activeTab === 'users' && <UsersTab dateRange={appliedRange} />}
        {activeTab === 'messages' && <MessagesTab dateRange={appliedRange} />}
        {activeTab === 'rooms' && <RoomsTab dateRange={appliedRange} />}
        {activeTab === 'media' && <MediaTab dateRange={appliedRange} />}
      </div>
    </div>
  );
}
