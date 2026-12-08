import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, MessageCircle, Users, Hash } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';
import { Tooltip } from './Tooltip';

interface NewButtonDropdownProps {
  isSearchMode?: boolean;
  onCloseSearch?: () => void;
}

export function NewButtonDropdown({ isSearchMode = false, onCloseSearch }: NewButtonDropdownProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const toggleNewChatModal = useUIStore((state) => state.toggleNewChatModal);
  const toggleNewGroupModal = useUIStore((state) => state.toggleNewGroupModal);
  const toggleFindChannelsModal = useUIStore((state) => state.toggleFindChannelsModal);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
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

  const handleNewDM = (e: React.MouseEvent) => {
    setIsOpen(false);
    toggleNewChatModal(e);
  };

  const handleNewGroup = (e: React.MouseEvent) => {
    setIsOpen(false);
    toggleNewGroupModal(e);
  };

  const handleFindChannels = (e: React.MouseEvent) => {
    setIsOpen(false);
    toggleFindChannelsModal(e);
  };

  const handleClick = () => {
    if (isSearchMode) {
      onCloseSearch?.();
    } else {
      setIsOpen(!isOpen);
    }
  };

  const tooltipText = isSearchMode ? t('common.close') : t('common.new');

  const buttonElement = (
    <button
      onClick={handleClick}
      className="flex items-center justify-center w-7 h-7 bg-gray-100 text-gray-500 hover:text-brand-600 hover:bg-gray-200 rounded-full transition-all duration-200 ease-out hover:scale-110 hover:shadow-md"
    >
      <Plus
        className={`w-4 h-4 transition-transform duration-300 ease-out ${isSearchMode ? 'rotate-45' : 'rotate-0'}`}
      />
    </button>
  );

  return (
    <div className="relative" ref={dropdownRef}>
      {isOpen && !isSearchMode ? buttonElement : (
        <Tooltip text={tooltipText} position="bottom">
          {buttonElement}
        </Tooltip>
      )}

      {isOpen && !isSearchMode && (
        <div className="absolute top-full right-0 mt-1 w-64 bg-white border border-gray-200 rounded-md shadow-lg z-50">
          <button
            onClick={handleNewDM}
            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-100 transition-colors text-left"
          >
            <MessageCircle className="w-5 h-5 text-brand-600 flex-shrink-0" />
            <div className="whitespace-nowrap">
              <div className="text-sm font-medium text-gray-900">{t('modal.newChat.directMessage')}</div>
              <div className="text-xs text-gray-500">{t('modal.newChat.directMessageDesc')}</div>
            </div>
          </button>

          <div className="border-t border-gray-100" />

          <button
            onClick={handleNewGroup}
            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-100 transition-colors text-left"
          >
            <Users className="w-5 h-5 text-green-600 flex-shrink-0" />
            <div className="whitespace-nowrap">
              <div className="text-sm font-medium text-gray-900">{t('modal.newChat.privateGroup')}</div>
              <div className="text-xs text-gray-500">{t('modal.newChat.privateGroupDesc')}</div>
            </div>
          </button>

          <div className="border-t border-gray-100" />

          <button
            onClick={handleFindChannels}
            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-100 transition-colors text-left"
          >
            <Hash className="w-5 h-5 text-purple-600 flex-shrink-0" />
            <div className="whitespace-nowrap">
              <div className="text-sm font-medium text-gray-900">{t('modal.newChat.findChannels')}</div>
              <div className="text-xs text-gray-500">{t('modal.newChat.findChannelsDesc')}</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
