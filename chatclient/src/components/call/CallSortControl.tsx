import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown, ArrowUp, ArrowDown, Check, ChevronDown } from 'lucide-react';
import { useCallStore, type CallSortOrder } from '../../store/callStore';

export function CallSortControl() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const callSortOrder = useCallStore((state) => state.callSortOrder);
  const setCallSortOrder = useCallStore((state) => state.setCallSortOrder);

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

  const handleSelect = (order: CallSortOrder) => {
    setCallSortOrder(order);
    setIsOpen(false);
  };

  const sortOptions: { id: CallSortOrder; label: string; icon: React.ReactNode }[] = [
    {
      id: 'desc',
      label: t('call.sortNewestFirst', 'Newest first'),
      icon: <ArrowDown className="w-4 h-4" />,
    },
    {
      id: 'asc',
      label: t('call.sortOldestFirst', 'Oldest first'),
      icon: <ArrowUp className="w-4 h-4" />,
    },
  ];

  return (
    <div className="relative" ref={menuRef}>
      {/* Sort button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-1 rounded-md text-sm transition-colors text-gray-600 hover:bg-gray-100"
        title={t('call.sort', 'Sort')}
      >
        <ArrowUpDown className="w-4 h-4" />
        <span className="hidden sm:inline">{t('call.sort', 'Sort')}</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-1 min-w-40 w-max bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-[60]">
          {sortOptions.map((option) => (
            <button
              key={option.id}
              onClick={() => handleSelect(option.id)}
              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <span className="text-gray-500">{option.icon}</span>
              <span className="flex-1 text-left">{option.label}</span>
              {callSortOrder === option.id && <Check className="w-4 h-4 text-brand-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
