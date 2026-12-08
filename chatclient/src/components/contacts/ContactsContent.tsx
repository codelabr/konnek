import { useTranslation } from 'react-i18next';
import { useUIStore } from '../../store/uiStore';
import { HamburgerButton } from '../common/HamburgerButton';
import { useFriends } from '../../hooks/useFriends';
import { FriendsList } from './FriendsList';
import { GroupsList } from './GroupsList';
import { SentRequestsList } from './SentRequestsList';
import { PendingRequestsList } from './PendingRequestsList';
import { PhoneContactsList } from './PhoneContactsList';

interface ContactsContentProps {
  isMobileView?: boolean;
}

export function ContactsContent({ isMobileView = false }: ContactsContentProps) {
  const { t } = useTranslation();
  const contactsView = useUIStore((state) => state.contactsView);
  const setMobileMenuOpen = useUIStore((state) => state.setMobileMenuOpen);

  // Load friends data when contacts view is opened
  const { isLoading } = useFriends();

  // Get the title based on current view
  const getTitle = () => {
    switch (contactsView) {
      case 'friends':
        return t('contacts.friends');
      case 'communities':
        return t('contacts.communities');
      case 'phone':
        return t('contacts.phoneContacts', 'Phone Contacts');
      case 'sent':
        return t('contacts.sentRequests');
      case 'pending':
        return t('contacts.pendingRequests');
      default:
        return t('contacts.title');
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-600" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      {/* Mobile Header with hamburger menu */}
      {isMobileView && (
        <div className="px-4 py-3 border-b border-gray-200 flex items-center gap-3 flex-shrink-0">
          <HamburgerButton
            onClick={() => setMobileMenuOpen(true)}
            tooltip={t('common.menu')}
            size="md"
            className="-ml-2"
          />
          <h1 className="text-lg font-semibold text-gray-800">{getTitle()}</h1>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {contactsView === 'friends' && <FriendsList />}
        {contactsView === 'communities' && <GroupsList />}
        {contactsView === 'phone' && <PhoneContactsList />}
        {contactsView === 'sent' && <SentRequestsList />}
        {contactsView === 'pending' && <PendingRequestsList />}
      </div>
    </div>
  );
}
