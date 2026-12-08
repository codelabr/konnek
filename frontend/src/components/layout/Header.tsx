import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search, Menu } from 'lucide-react';
import { UserMenu } from './UserMenu';
import { SEARCH_PARAM } from '../../hooks/useUrlSearchQuery';

interface HeaderProps {
  onToggleSidebar: () => void;
  isDrawerOpen: boolean;
}

// The header search filters the Rooms page while it is open, and the Users page everywhere else
function searchTargetFor(pathname: string): { path: string; label: string } {
  return pathname.startsWith('/rooms')
    ? { path: '/rooms', label: 'Search rooms by name...' }
    : { path: '/users', label: 'Search users by name or username...' };
}

export function Header({ onToggleSidebar, isDrawerOpen }: HeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const target = searchTargetFor(location.pathname);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `${target.path}?${SEARCH_PARAM}=${encodeURIComponent(trimmed)}` : target.path);
    setQuery('');
  };

  return (
    <header className="bg-white border-b border-neutral-200 px-3 sm:px-4 py-2.5 shadow-elevation-4">
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        {/* Left section */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <button
            onClick={onToggleSidebar}
            className="p-2 lg:p-1.5 hover:bg-neutral-100 rounded transition-all duration-150 text-neutral-700 hover:text-neutral-900 shrink-0"
            aria-label="Toggle navigation"
            aria-expanded={isDrawerOpen}
          >
            <Menu className="w-5 h-5 lg:w-4 lg:h-4" />
          </button>

          {/* Search bar */}
          <form role="search" onSubmit={handleSubmit} className="relative flex-1 min-w-0 max-w-xl">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={target.label}
              aria-label={target.label}
              className="w-full min-w-0 pl-9 pr-3 py-1.5 bg-white border border-neutral-300 rounded text-sm text-neutral-900 placeholder:text-neutral-500 hover:border-neutral-400 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-all duration-150"
            />
          </form>
        </div>

        {/* Right section */}
        <div className="flex items-center gap-1">
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
