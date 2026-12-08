import { useTranslation } from 'react-i18next';
import { Users, MessageCircle, Hash, UserPlus, Compass } from 'lucide-react';
import { useUIStore } from '../../store/uiStore';

// Floating animation component for icons
function FloatingIcon({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <div
      className="animate-float"
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

// Compact illustration for sidebar empty state
function EmptySidebarIllustration() {
  return (
    <div className="relative w-32 h-24 flex items-center justify-center mx-auto">
      {/* Central icon - people/contacts */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <FloatingIcon>
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 shadow-lg shadow-brand-200 flex items-center justify-center">
            <Users className="w-7 h-7 text-white" />
          </div>
        </FloatingIcon>
      </div>

      {/* Floating chat bubble - top left */}
      <div className="absolute left-0 top-0">
        <FloatingIcon delay={200}>
          <div className="w-8 h-8 rounded-xl bg-brand-100 flex items-center justify-center">
            <MessageCircle className="w-4 h-4 text-brand-500" />
          </div>
        </FloatingIcon>
      </div>

      {/* Floating channel icon - top right */}
      <div className="absolute right-0 top-1">
        <FloatingIcon delay={400}>
          <div className="w-6 h-6 rounded-lg bg-purple-100 flex items-center justify-center">
            <Hash className="w-3 h-3 text-purple-500" />
          </div>
        </FloatingIcon>
      </div>

      {/* Small decorative dot - bottom */}
      <div className="absolute right-4 bottom-0">
        <FloatingIcon delay={300}>
          <div className="w-3 h-3 rounded-full bg-brand-200" />
        </FloatingIcon>
      </div>
    </div>
  );
}

export function EmptySidebar() {
  const { t } = useTranslation();
  const setActiveNavTab = useUIStore((state) => state.setActiveNavTab);
  const toggleFindChannelsModal = useUIStore((state) => state.toggleFindChannelsModal);

  const handleAddContacts = () => {
    setActiveNavTab('contacts');
  };

  const handleExploreChannels = () => {
    toggleFindChannelsModal();
  };

  return (
    <div className="flex flex-col items-center justify-center px-6 py-8 text-center h-full">
      {/* Illustration */}
      <EmptySidebarIllustration />

      {/* Friendly headline */}
      <h3 className="mt-5 text-base font-semibold text-gray-800">
        {t('sidebar.empty.title')}
      </h3>

      {/* Warm description */}
      <p className="mt-1.5 text-sm text-gray-500 leading-relaxed max-w-[200px]">
        {t('sidebar.empty.description')}
      </p>

      {/* Primary CTA - Add Contacts */}
      <button
        onClick={handleAddContacts}
        className="mt-5 flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-full hover:bg-brand-700 transition-colors shadow-sm"
      >
        <UserPlus className="w-4 h-4" />
        {t('sidebar.empty.addContacts')}
      </button>

      {/* Secondary option - Explore channels */}
      <button
        onClick={handleExploreChannels}
        className="mt-3 flex items-center gap-1.5 text-sm text-gray-500 hover:text-brand-600 transition-colors"
      >
        <Compass className="w-3.5 h-3.5" />
        {t('sidebar.empty.exploreChannels')}
      </button>
    </div>
  );
}
