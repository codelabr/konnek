import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Phone,
  Users,
  Search,
  Delete,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { clsx } from 'clsx';
import { DraggableDialog } from '../common/DraggableDialog';
import { Avatar } from '../common/Avatar';
import { useSipStore } from '../../store/sipStore';
import { useExternalContactStore } from '../../store/externalContactStore';
import { sipService } from '../../services/sipService';
import { KeypadIcon } from '../icons/KeypadIcon';
import {
  formatPhoneNumber,
  normalizePhoneNumber,
} from '../../utils/phoneValidation';
import type { ExternalContact } from '../../types/sip';

type Tab = 'dialpad' | 'contacts';

// Dial pad button configuration - iOS style
const DIALPAD_BUTTONS = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' },
];

export function SipCallDialog() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<Tab>('dialpad');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ExternalContact[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Tab indicator refs and state
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const dialpadTabRef = useRef<HTMLSpanElement>(null);
  const contactsTabRef = useRef<HTMLSpanElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });

  // Store states
  const isOpen = useSipStore((state) => state.isSipCallDialogOpen);
  const closeSipCallDialog = useSipStore((state) => state.closeSipCallDialog);
  const connectionStatus = useSipStore((state) => state.connectionStatus);

  const contacts = useExternalContactStore((state) => state.contacts);
  const loadContacts = useExternalContactStore((state) => state.loadContacts);
  const searchContacts = useExternalContactStore((state) => state.searchContacts);

  // Load contacts when dialog opens
  useEffect(() => {
    if (isOpen) {
      loadContacts();
    }
  }, [isOpen, loadContacts]);

  // Handle contact search (an empty query shows all contacts, see displayContacts)
  useEffect(() => {
    if (!searchQuery.trim()) return;

    const timeoutId = setTimeout(async () => {
      setIsSearching(true);
      const results = await searchContacts(searchQuery);
      setSearchResults(results);
      setIsSearching(false);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery, searchContacts]);

  // Handle dial pad button press
  const handleDigitPress = useCallback((digit: string) => {
    setPhoneNumber((prev) => prev + digit);
  }, []);

  // Handle backspace
  const handleBackspace = useCallback(() => {
    setPhoneNumber((prev) => prev.slice(0, -1));
  }, []);

  // Handle call
  const handleCall = useCallback(async (number: string, contactName?: string) => {
    const normalized = normalizePhoneNumber(number);
    if (!normalized) {
      return;
    }

    closeSipCallDialog();
    await sipService.makeCall(normalized, contactName);
  }, [closeSipCallDialog]);

  // Handle contact call
  const handleContactCall = useCallback((contact: ExternalContact) => {
    handleCall(contact.phoneNumber, contact.name);
  }, [handleCall]);

  // Handle close
  const handleClose = useCallback(() => {
    setPhoneNumber('');
    setSearchQuery('');
    closeSipCallDialog();
  }, [closeSipCallDialog]);

  // Keyboard support for dial pad
  useEffect(() => {
    if (!isOpen || activeTab !== 'dialpad') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input field
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      // Number keys (both main keyboard and numpad)
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setPhoneNumber((prev) => prev + e.key);
      }
      // Star and hash
      else if (e.key === '*' || e.key === '#') {
        e.preventDefault();
        setPhoneNumber((prev) => prev + e.key);
      }
      // Plus sign (for international numbers)
      else if (e.key === '+') {
        e.preventDefault();
        setPhoneNumber((prev) => prev + '+');
      }
      // Backspace and Delete
      else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        setPhoneNumber((prev) => prev.slice(0, -1));
      }
      // Enter to call
      else if (e.key === 'Enter' && phoneNumber) {
        e.preventDefault();
        handleCall(phoneNumber);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTab, phoneNumber, handleCall]);

  // Check if there are any digits entered
  const hasDigits = phoneNumber.replace(/\D/g, '').length > 0;
  const isConnected = connectionStatus === 'connected';

  // Update tab indicator position
  useEffect(() => {
    const updateIndicator = () => {
      const container = tabsContainerRef.current;
      const activeRef = activeTab === 'dialpad' ? dialpadTabRef.current : contactsTabRef.current;

      if (container && activeRef) {
        const containerRect = container.getBoundingClientRect();
        const activeRect = activeRef.getBoundingClientRect();

        setIndicatorStyle({
          left: activeRect.left - containerRect.left,
          width: activeRect.width,
        });
      }
    };

    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeTab, isOpen]);

  // Filter contacts for display
  const displayContacts = searchQuery.trim() ? searchResults : contacts;

  if (!isOpen) return null;

  return (
    <DraggableDialog
      open={isOpen}
      onClose={handleClose}
      title={t('sip.phone')}
      width="max-w-md"
      minWidth="min-w-[380px]"
      height="h-[600px]"
      noPadding
      noBodyScroll
      fullScreenOnMobile
    >
      {/* Full height flex container */}
      <div className="flex flex-col h-full">
        {/* Connection status banner */}
        {!isConnected && (
          <div className={clsx(
            'flex-shrink-0 flex items-center justify-center gap-2 px-4 py-2.5 text-sm',
            connectionStatus === 'failed'
              ? 'bg-red-50 text-red-600'
              : connectionStatus === 'connecting'
                ? 'bg-amber-50 text-amber-600'
                : 'bg-gray-50 text-gray-500'
          )}>
            {connectionStatus === 'connecting' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            <span>
              {connectionStatus === 'connecting'
                ? t('sip.connecting')
                : connectionStatus === 'failed'
                  ? t('sip.connectionFailed')
                  : t('sip.notConnected')}
            </span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex-shrink-0 border-b border-gray-200">
          <div ref={tabsContainerRef} className="relative flex">
            <button
              onClick={() => setActiveTab('dialpad')}
              className="flex-1 flex justify-center px-4 pt-3 pb-2.5"
            >
              <span
                ref={dialpadTabRef}
                className={clsx(
                  'flex items-center gap-2 text-sm font-medium transition-colors',
                  activeTab === 'dialpad' ? 'text-brand-600' : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <KeypadIcon className="w-4 h-4" />
                {t('sip.keypad')}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('contacts')}
              className="flex-1 flex justify-center px-4 pt-3 pb-2.5"
            >
              <span
                ref={contactsTabRef}
                className={clsx(
                  'flex items-center gap-2 text-sm font-medium transition-colors',
                  activeTab === 'contacts' ? 'text-brand-600' : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <Users className="w-4 h-4" />
                {t('sip.contacts')}
              </span>
            </button>
            {/* Sliding indicator */}
            <div
              className="absolute bottom-0 h-0.5 bg-brand-600 rounded-full transition-all duration-200 ease-out"
              style={{
                left: indicatorStyle.left,
                width: indicatorStyle.width,
              }}
            />
          </div>
        </div>

        {/* Tab content - fills remaining height */}
        <div className="flex-1 min-h-0">
          {activeTab === 'dialpad' ? (
            <DialPadTab
              phoneNumber={phoneNumber}
              canCall={hasDigits}
              isConnected={isConnected}
              onDigitPress={handleDigitPress}
              onBackspace={handleBackspace}
              onCall={() => handleCall(phoneNumber)}
            />
          ) : (
            <ContactsTab
              contacts={displayContacts}
              searchQuery={searchQuery}
              isSearching={isSearching}
              isConnected={isConnected}
              onSearchChange={setSearchQuery}
              onContactCall={handleContactCall}
            />
          )}
        </div>
      </div>
    </DraggableDialog>
  );
}

// Dial Pad Tab Component
interface DialPadTabProps {
  phoneNumber: string;
  canCall: boolean;
  isConnected: boolean;
  onDigitPress: (digit: string) => void;
  onBackspace: () => void;
  onCall: () => void;
}

function DialPadTab({
  phoneNumber,
  canCall,
  isConnected,
  onDigitPress,
  onBackspace,
  onCall,
}: DialPadTabProps) {
  const { t } = useTranslation();
  const [isActionHovered, setIsActionHovered] = useState(false);

  // Group buttons into rows for grid line styling
  const rows = [
    DIALPAD_BUTTONS.slice(0, 3),
    DIALPAD_BUTTONS.slice(3, 6),
    DIALPAD_BUTTONS.slice(6, 9),
    DIALPAD_BUTTONS.slice(9, 12),
  ];

  return (
    <div className="h-full flex flex-col">
      {/* Phone number input row */}
      <div className="flex-shrink-0 border-b border-gray-200">
        <div className="flex items-center h-16">
          {/* Number display - takes remaining space, right aligned */}
          <div className="flex-1 flex items-center justify-end px-4 min-w-0">
            {phoneNumber ? (
              <span className="text-3xl font-semibold tracking-tight text-gray-900 select-none truncate">
                {formatPhoneNumber(phoneNumber)}
              </span>
            ) : (
              <span className="text-lg text-gray-400">
                {t('sip.enterPhoneNumber')}
              </span>
            )}
          </div>

          {/* Backspace button */}
          <button
            onClick={onBackspace}
            disabled={!phoneNumber}
            onMouseEnter={() => setIsActionHovered(true)}
            onMouseLeave={() => setIsActionHovered(false)}
            className={clsx(
              'flex-shrink-0 flex items-center justify-center w-12 h-full',
              'hover:bg-gray-50 active:bg-gray-100 transition-colors',
              !phoneNumber && 'opacity-30 cursor-default'
            )}
          >
            <Delete className="w-5 h-5 text-gray-500" />
          </button>

          {/* Separator - hidden on hover */}
          <div
            className={clsx(
              'flex-shrink-0 w-px h-8 transition-opacity duration-150',
              isActionHovered ? 'opacity-0' : 'bg-gray-200'
            )}
          />

          {/* Call button - matching dial pad style */}
          <button
            onClick={onCall}
            disabled={!canCall || !isConnected}
            onMouseEnter={() => setIsActionHovered(true)}
            onMouseLeave={() => setIsActionHovered(false)}
            className={clsx(
              'flex-shrink-0 flex items-center justify-center w-14 h-full',
              'transition-colors',
              canCall && isConnected
                ? 'text-brand-600 hover:bg-brand-50 active:bg-brand-100'
                : 'text-gray-300 cursor-not-allowed'
            )}
          >
            <Phone className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Dial pad grid - fills remaining height */}
      <div className="flex-1 min-h-0 flex flex-col">
        {rows.map((row, rowIndex) => (
          <div
            key={rowIndex}
            className={clsx(
              'flex-1 grid grid-cols-3 min-h-0',
              rowIndex > 0 && 'border-t border-gray-200'
            )}
          >
            {row.map(({ digit, letters }, colIndex) => (
              <button
                key={digit}
                onClick={() => onDigitPress(digit)}
                className={clsx(
                  'flex flex-col items-center justify-center min-h-0',
                  'hover:bg-gray-50 active:bg-gray-100 transition-colors',
                  colIndex > 0 && 'border-l border-gray-200'
                )}
              >
                <span className="text-2xl font-medium text-gray-900">{digit}</span>
                {letters && (
                  <span className="text-[10px] font-medium text-gray-400 tracking-widest mt-0.5">
                    {letters}
                  </span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Contacts Tab Component
interface ContactsTabProps {
  contacts: ExternalContact[];
  searchQuery: string;
  isSearching: boolean;
  isConnected: boolean;
  onSearchChange: (query: string) => void;
  onContactCall: (contact: ExternalContact) => void;
}

function ContactsTab({
  contacts,
  searchQuery,
  isSearching,
  isConnected,
  onSearchChange,
  onContactCall,
}: ContactsTabProps) {
  const { t } = useTranslation();

  return (
    <div className="h-full flex flex-col">
      {/* Search bar */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-gray-200">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('sip.searchContacts')}
            className={clsx(
              'w-full pl-9 pr-9 py-2 text-sm',
              'bg-gray-50 border border-gray-200 rounded-lg',
              'placeholder:text-gray-400',
              'focus:outline-none focus:border-brand-300 focus:ring-1 focus:ring-brand-300'
            )}
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Contacts list */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {isSearching ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <Users className="w-12 h-12 text-gray-300 mb-3" />
            <p className="text-gray-900 font-medium">
              {searchQuery
                ? t('sip.noContactsFound')
                : t('sip.noContacts')}
            </p>
            {!searchQuery && (
              <p className="text-gray-500 text-sm mt-1">
                {t('sip.addContactsHint')}
              </p>
            )}
          </div>
        ) : (
          <div>
            {contacts.map((contact, index) => (
              <ContactItem
                key={contact.id}
                contact={contact}
                isConnected={isConnected}
                onCall={() => onContactCall(contact)}
                isFirst={index === 0}
                isLast={index === contacts.length - 1}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Contact Item Component
interface ContactItemProps {
  contact: ExternalContact;
  isConnected: boolean;
  onCall: () => void;
  isFirst?: boolean;
  isLast?: boolean;
}

function ContactItem({ contact, isConnected, onCall, isLast }: ContactItemProps) {
  return (
    <div
      className={clsx(
        'flex items-center gap-3 px-4 py-3',
        'hover:bg-gray-50 transition-colors',
        !isLast && 'border-b border-gray-100'
      )}
    >
      <Avatar
        src={contact.avatarUrl}
        alt={contact.name}
        size="sm"
        className="flex-shrink-0"
      />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-gray-900 text-sm truncate">{contact.name}</p>
        <p className="text-sm text-gray-500 truncate">
          {formatPhoneNumber(contact.phoneNumber)}
        </p>
      </div>
      <button
        onClick={onCall}
        disabled={!isConnected}
        className={clsx(
          'p-2 rounded-lg transition-colors',
          isConnected
            ? 'text-brand-600 hover:bg-brand-50 active:bg-brand-100'
            : 'text-gray-300 cursor-not-allowed'
        )}
      >
        <Phone className="w-5 h-5" />
      </button>
    </div>
  );
}
