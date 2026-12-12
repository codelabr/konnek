import { useRef, useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useClassificationStore, type ReadFilter } from '../../store/classificationStore';

type TabId = ReadFilter | 'calls';

interface SidebarTabsProps {
  unreadCount: number;
  missedCallCount?: number;
}

export function SidebarTabs({ unreadCount, missedCallCount = 0 }: SidebarTabsProps) {
  const { t } = useTranslation();
  const readFilter = useClassificationStore((state) => state.readFilter);
  const setReadFilter = useClassificationStore((state) => state.setReadFilter);
  const sidebarView = useClassificationStore((state) => state.sidebarView);
  const setSidebarView = useClassificationStore((state) => state.setSidebarView);

  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Map<TabId, HTMLSpanElement>>(new Map());
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });

  // Determine the active tab ID
  const activeTabId: TabId = sidebarView === 'calls' ? 'calls' : readFilter;

  const tabs: { id: TabId; label: string; count?: number; showDot?: boolean }[] = [
    { id: 'all', label: t('sidebar.all') },
    { id: 'unread', label: t('sidebar.unread'), count: unreadCount, showDot: true },
    { id: 'calls', label: t('sidebar.calls'), count: missedCallCount, showDot: true },
  ];

  const handleTabClick = (tabId: TabId) => {
    if (tabId === 'calls') {
      setSidebarView('calls');
    } else {
      setSidebarView('chats');
      setReadFilter(tabId as ReadFilter);
    }
  };

  const updateIndicator = useCallback(() => {
    const labelEl = labelRefs.current.get(activeTabId);
    const containerEl = containerRef.current;
    if (labelEl && containerEl) {
      const containerRect = containerEl.getBoundingClientRect();
      const labelRect = labelEl.getBoundingClientRect();
      setIndicatorStyle({
        left: labelRect.left - containerRect.left,
        width: labelRect.width,
      });
    }
  }, [activeTabId]);

  useEffect(() => {
    updateIndicator();
  }, [activeTabId, updateIndicator]);

  // Update on mount and when the language changes (labels change width)
  useEffect(() => {
    const timer = setTimeout(updateIndicator, 50);
    return () => clearTimeout(timer);
  }, [updateIndicator, t]);

  return (
    <div ref={containerRef} className="relative flex items-end gap-4 pb-2">
      {/* Sliding indicator */}
      <div
        className="absolute bottom-0 h-0.5 bg-brand-600 transition-all duration-200 ease-out"
        style={{
          left: indicatorStyle.left,
          width: indicatorStyle.width,
        }}
      />
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => handleTabClick(tab.id)}
          className={`relative whitespace-nowrap text-sm font-medium transition-colors duration-200 ${
            activeTabId === tab.id
              ? 'text-brand-600'
              : 'text-gray-500 hover:text-gray-700'
          }`}
        >
          <span
            ref={(el) => {
              if (el) labelRefs.current.set(tab.id, el);
            }}
            className="flex items-center gap-1.5"
          >
            {tab.label}
            {tab.showDot && tab.count !== undefined && tab.count > 0 && (
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
