import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, Users, MessageSquare, FileText } from 'lucide-react';
import { SearchTabs } from './SearchTabs';
import { AllTabContent } from './AllTabContent';
import { ContactsTabContent } from './ContactsTabContent';
import { MessagesTabContent } from './MessagesTabContent';
import { FilesTabContent } from './FilesTabContent';
import { useSearchStore } from '../../store/searchStore';
import type { SearchCategory } from '../../types';

const MIN_QUERY_LENGTH = 2;
const ALL_TABS: SearchCategory[] = ['all', 'contacts', 'messages', 'files'];
const MAX_TILT = 40; // Maximum tilt angle in degrees

export function SearchExpandedContent() {
  const { t } = useTranslation();
  const query = useSearchStore((state) => state.query);
  const activeTab = useSearchStore((state) => state.activeTab);

  const [visibleTab, setVisibleTab] = useState<SearchCategory>(activeTab);
  // The old tab fades out while it is still the visible one
  const isTransitioning = activeTab !== visibleTab;
  const transitionTimeoutRef = useRef<number | null>(null);

  // 3D tilt effect state
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const orbitContainerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!orbitContainerRef.current) return;

    const rect = orbitContainerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Calculate mouse position relative to center (-1 to 1)
    const relX = (e.clientX - centerX) / (rect.width / 2);
    const relY = (e.clientY - centerY) / (rect.height / 2);

    // Apply tilt (invert Y for natural feel)
    setTilt({
      x: -relY * MAX_TILT,
      y: relX * MAX_TILT,
    });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setTilt({ x: 0, y: 0 });
  }, []);

  // Handle smooth tab transitions
  useEffect(() => {
    if (activeTab !== visibleTab) {
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }

      transitionTimeoutRef.current = window.setTimeout(() => {
        setVisibleTab(activeTab);
      }, 150);
    }

    return () => {
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
    };
  }, [activeTab, visibleTab]);

  const showHint = query.trim().length < MIN_QUERY_LENGTH;
  const showResults = query.trim().length >= MIN_QUERY_LENGTH;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Show hint before MIN_QUERY_LENGTH characters */}
      {showHint && (
        <div
          ref={orbitContainerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="flex-1 flex flex-col items-center justify-center py-8 px-4 cursor-pointer"
          style={{ perspective: '300px' }}
        >
          {/* Orbital animation container with 3D tilt */}
          <div
            className="relative w-36 h-36 mb-6 transition-transform duration-150 ease-out"
            style={{
              transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${1 + Math.abs(tilt.x + tilt.y) * 0.002})`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Orbital paths (decorative rings) */}
            <div
              className="absolute inset-2 rounded-full border-2 border-brand-200 opacity-60"
              style={{ transform: 'translateZ(-10px)' }}
            />
            <div
              className="absolute inset-0 rounded-full border border-brand-100 opacity-40"
              style={{ transform: 'translateZ(-20px)' }}
            />

            {/* Central search icon (the sun) */}
            <div
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-xl shadow-brand-300 animate-pulse-slow"
              style={{ transform: 'translate(-50%, -50%) translateZ(40px)' }}
            >
              <Search className="w-7 h-7 text-white" />
            </div>

            {/* Orbiting icon 1 - Users (contacts) */}
            <div className="absolute inset-0 animate-orbit" style={{ transformStyle: 'preserve-3d' }}>
              <div
                className="absolute -top-2 left-1/2 w-10 h-10 rounded-full bg-white shadow-lg flex items-center justify-center animate-counter-orbit border border-brand-100"
                style={{ transform: 'translateX(-50%) translateZ(25px)' }}
              >
                <Users className="w-5 h-5 text-brand-500" />
              </div>
            </div>

            {/* Orbiting icon 2 - MessageSquare (messages) */}
            <div className="absolute inset-0 animate-orbit animation-delay-2000" style={{ transformStyle: 'preserve-3d' }}>
              <div
                className="absolute -top-2 left-1/2 w-10 h-10 rounded-full bg-white shadow-lg flex items-center justify-center animate-counter-orbit animation-delay-2000 border border-purple-100"
                style={{ transform: 'translateX(-50%) translateZ(25px)' }}
              >
                <MessageSquare className="w-5 h-5 text-purple-500" />
              </div>
            </div>

            {/* Orbiting icon 3 - FileText (files) */}
            <div className="absolute inset-0 animate-orbit animation-delay-4000" style={{ transformStyle: 'preserve-3d' }}>
              <div
                className="absolute -top-2 left-1/2 w-10 h-10 rounded-full bg-white shadow-lg flex items-center justify-center animate-counter-orbit animation-delay-4000 border border-pink-100"
                style={{ transform: 'translateX(-50%) translateZ(25px)' }}
              >
                <FileText className="w-5 h-5 text-pink-500" />
              </div>
            </div>
          </div>

          {/* Text with shimmer effect */}
          <div className="text-center">
            <p className="text-sm font-medium bg-gradient-to-r from-gray-400 via-gray-600 to-gray-400 bg-clip-text text-transparent animate-shimmer-text bg-[length:200%_100%]">
              {t('search.typeToSearch')}
            </p>
            <div className="flex items-center justify-center gap-2 mt-2">
              <span className="text-xs text-gray-400">{t('search.contacts')}</span>
              <span className="w-1 h-1 rounded-full bg-gray-300" />
              <span className="text-xs text-gray-400">{t('search.messages')}</span>
              <span className="w-1 h-1 rounded-full bg-gray-300" />
              <span className="text-xs text-gray-400">{t('search.files')}</span>
            </div>
          </div>
        </div>
      )}

      {/* Show tabs and results after MIN_QUERY_LENGTH characters */}
      {showResults && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Tabs */}
          <div className="flex-shrink-0">
            <SearchTabs />
          </div>

          {/* Tab Content with smooth transitions */}
          <div className="flex-1 min-h-0 relative overflow-hidden">
            {ALL_TABS.map((tab) => (
              <div
                key={tab}
                className={`absolute inset-0 overflow-y-auto transition-opacity duration-150 ease-out ${
                  visibleTab === tab
                    ? isTransitioning
                      ? 'opacity-0'
                      : 'opacity-100'
                    : 'opacity-0 pointer-events-none'
                }`}
                style={{
                  visibility: visibleTab === tab ? 'visible' : 'hidden',
                }}
              >
                {tab === 'all' && <AllTabContent />}
                {tab === 'contacts' && <ContactsTabContent />}
                {tab === 'messages' && <MessagesTabContent />}
                {tab === 'files' && <FilesTabContent />}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
