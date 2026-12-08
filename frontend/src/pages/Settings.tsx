import { useState } from 'react';
import {
  Settings24Regular,
  Person24Regular,
  Server24Regular,
  Apps24Regular,
  Shield24Regular,
  Wrench24Regular,
  History24Regular,
} from '@fluentui/react-icons';
import AdminProfileSettings from '@/components/settings/AdminProfileSettings';
import ServerConfiguration from '@/components/settings/ServerConfiguration';
import IntegrationSettingsComponent from '@/components/settings/IntegrationSettingsComponent';
import SecurityAccess from '@/components/settings/SecurityAccess';
import AuditLog from '@/components/settings/AuditLog';
import Maintenance from '@/components/settings/Maintenance';
import { HorizontalScroller } from '@/components/common/HorizontalScroller';

type SettingsCategory =
  | 'profile'
  | 'server'
  | 'integrations'
  | 'security'
  | 'audit'
  | 'maintenance';

interface MenuItem {
  id: SettingsCategory;
  label: string;
  icon: React.ReactNode;
  description: string;
}

const menuItems: MenuItem[] = [
  {
    id: 'profile',
    label: 'Admin Profile',
    icon: <Person24Regular />,
    description: 'Your administrator account details',
  },
  {
    id: 'server',
    label: 'Server Configuration',
    icon: <Server24Regular />,
    description: 'Chat server settings and limits',
  },
  {
    id: 'integrations',
    label: 'Integration Settings',
    icon: <Apps24Regular />,
    description: 'Connected services and their status',
  },
  {
    id: 'security',
    label: 'Security & Access',
    icon: <Shield24Regular />,
    description: 'Authentication and access control',
  },
  {
    id: 'audit',
    label: 'Audit Log',
    icon: <History24Regular />,
    description: 'Who changed what, and when',
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    icon: <Wrench24Regular />,
    description: 'System maintenance and diagnostics',
  },
];

export function Settings() {
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('profile');

  const renderContent = () => {
    switch (activeCategory) {
      case 'profile':
        return <AdminProfileSettings />;
      case 'server':
        return <ServerConfiguration />;
      case 'integrations':
        return <IntegrationSettingsComponent />;
      case 'security':
        return <SecurityAccess />;
      case 'audit':
        return <AuditLog />;
      case 'maintenance':
        return <Maintenance />;
      default:
        return <AdminProfileSettings />;
    }
  };

  return (
    <div className="h-full flex flex-col xl:flex-row bg-white rounded-lg xl:rounded-none overflow-hidden">
      {/* Category navigation: a horizontal tab bar with scroll arrows below xl, a side column from xl */}
      <nav
        aria-label="Settings sections"
        className="shrink-0 border-b xl:border-b-0 xl:border-r border-gray-200 bg-white xl:w-64 xl:overflow-y-auto"
      >
        <div className="p-2 sm:p-3 xl:p-4">
          <div className="hidden xl:flex items-center gap-2 mb-6">
            <Settings24Regular className="text-gray-600" />
            <h2 className="text-lg font-semibold text-gray-900">Settings</h2>
          </div>
          <HorizontalScroller className="flex xl:flex-col gap-1 xl:overflow-visible">
            {menuItems.map((item) => {
              const isActive = activeCategory === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveCategory(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`shrink-0 xl:w-full text-left px-3 py-2 xl:py-2.5 rounded-lg transition-colors whitespace-nowrap xl:whitespace-normal ${
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center gap-2 xl:gap-3">
                    <div className={isActive ? 'text-blue-600' : 'text-gray-500'}>{item.icon}</div>
                    <div className="min-w-0">
                      <div className="font-medium text-sm">{item.label}</div>
                      <div className="hidden xl:block text-xs text-gray-500 truncate">{item.description}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </HorizontalScroller>
        </div>
      </nav>

      {/* Main content area */}
      <div className="flex-1 min-w-0 overflow-y-auto bg-white">
        <div className="p-3 sm:p-4 xl:p-6">
          {renderContent()}
        </div>
      </div>
    </div>
  );
}
