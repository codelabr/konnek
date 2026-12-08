import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Filter, ChevronDown, Check, Settings } from 'lucide-react';
import { useClassificationStore } from '../../store/classificationStore';
import { ClassificationManagementModal } from './ClassificationManagementModal';

export function ClassificationFilter() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const classifications = useClassificationStore((state) => state.classifications);
  const selectedFilter = useClassificationStore((state) => state.selectedFilter);
  const setSelectedFilter = useClassificationStore((state) => state.setSelectedFilter);
  const fetchClassifications = useClassificationStore((state) => state.fetchClassifications);

  // Fetch classifications on mount
  useEffect(() => {
    if (classifications.length === 0) {
      fetchClassifications().catch(console.error);
    }
  }, [classifications.length, fetchClassifications]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const selectedClassification = selectedFilter
    ? classifications.find((c) => c.id === selectedFilter)
    : null;

  const handleSelect = (classificationId: number | null) => {
    setSelectedFilter(classificationId);
    setIsOpen(false);
  };

  const hasClassifications = classifications.length > 0;

  return (
    <div className="relative" ref={menuRef}>
      {/* Filter button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-sm transition-colors ${
          selectedFilter
            ? 'bg-brand-100 text-brand-700 hover:bg-brand-200'
            : 'text-gray-600 hover:bg-gray-100'
        }`}
        title={t('sidebar.filter')}
      >
        {selectedClassification ? (
          <>
            <div
              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
              style={{ backgroundColor: selectedClassification.color }}
            />
            <span className="max-w-[80px] truncate">{selectedClassification.name}</span>
          </>
        ) : (
          <>
            <Filter className="w-4 h-4" />
            <span>{t('sidebar.filter')}</span>
          </>
        )}
        <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-1 min-w-48 w-max max-w-64 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-[60]">
          {hasClassifications ? (
            <>
              {/* All conversations option */}
              <button
                onClick={() => handleSelect(null)}
                className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <div className="w-3 h-3" />
                <span className="flex-1 text-left truncate">{t('sidebar.allConversations')}</span>
                {selectedFilter === null && <Check className="w-4 h-4 text-brand-600" />}
              </button>

              {/* Divider */}
              <div className="my-1 border-t border-gray-200" />

              {/* Classification options */}
              {classifications.map((classification) => (
                <button
                  key={classification.id}
                  onClick={() => handleSelect(classification.id)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ backgroundColor: classification.color }}
                  />
                  <span className="flex-1 text-left truncate">{classification.name}</span>
                  {selectedFilter === classification.id && (
                    <Check className="w-4 h-4 text-brand-600" />
                  )}
                </button>
              ))}

              {/* Divider */}
              <div className="my-1 border-t border-gray-200" />
            </>
          ) : (
            /* Empty state when no classifications */
            <div className="px-3 py-2 text-sm text-gray-500 whitespace-nowrap">
              {t('classification.noClassificationsYet')}
            </div>
          )}

          {/* Manage classifications */}
          <button
            onClick={() => {
              setIsOpen(false);
              setShowManageModal(true);
            }}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-brand-600 hover:bg-brand-50 transition-colors"
          >
            <Settings className="w-4 h-4 flex-shrink-0" />
            <span className="whitespace-nowrap">{t('classification.manage')}</span>
          </button>
        </div>
      )}

      {/* Classification Management Modal */}
      <ClassificationManagementModal
        isOpen={showManageModal}
        onClose={() => setShowManageModal(false)}
      />
    </div>
  );
}
