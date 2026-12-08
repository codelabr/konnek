import { useRef, useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchStore } from '../../store/searchStore';
import type { SearchCategory } from '../../types';

const tabs: { key: SearchCategory; labelKey: string }[] = [
  { key: 'all', labelKey: 'search.tabAll' },
  { key: 'contacts', labelKey: 'search.tabContacts' },
  { key: 'messages', labelKey: 'search.tabMessages' },
  { key: 'files', labelKey: 'search.tabFiles' },
];

export function SearchTabs() {
  const { t } = useTranslation();
  const activeTab = useSearchStore((state) => state.activeTab);
  const setActiveTab = useSearchStore((state) => state.setActiveTab);

  const containerRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Map<SearchCategory, HTMLSpanElement>>(new Map());
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });

  const updateIndicator = useCallback(() => {
    const labelEl = labelRefs.current.get(activeTab);
    const containerEl = containerRef.current;
    if (labelEl && containerEl) {
      const containerRect = containerEl.getBoundingClientRect();
      const labelRect = labelEl.getBoundingClientRect();
      setIndicatorStyle({
        left: labelRect.left - containerRect.left,
        width: labelRect.width,
      });
    }
  }, [activeTab]);

  useEffect(() => {
    updateIndicator();
  }, [activeTab, updateIndicator]);

  // Update on mount and when translations might change
  useEffect(() => {
    const timer = setTimeout(updateIndicator, 50);
    return () => clearTimeout(timer);
  }, [updateIndicator]);

  return (
    <div ref={containerRef} className="relative flex border-b border-gray-200">
      {/* Sliding indicator */}
      <div
        className="absolute bottom-0 h-0.5 bg-brand-600 transition-all duration-200 ease-out"
        style={{
          left: indicatorStyle.left,
          width: indicatorStyle.width,
        }}
      />
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;

        return (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 px-3 py-2 text-sm font-medium transition-colors duration-200 ${
              isActive
                ? 'text-brand-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <span
              ref={(el) => {
                if (el) labelRefs.current.set(tab.key, el);
              }}
            >
              {t(tab.labelKey)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
