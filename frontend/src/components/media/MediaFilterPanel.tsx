import { useState } from 'react';
import { X, Filter } from 'lucide-react';
import { Button } from '@/components/common/Button';
import type { MediaFilters, MediaType } from '@/types';

interface MediaFilterPanelProps {
  filters: MediaFilters;
  onFiltersChange: (filters: MediaFilters) => void;
  onClearFilters: () => void;
}

const MEDIA_TYPES: { id: MediaType; label: string; formats: string }[] = [
  { id: 'image', label: 'Images', formats: 'PNG, JPG, WEBP' },
  { id: 'video', label: 'Videos', formats: 'MP4, MOV' },
  { id: 'document', label: 'Documents', formats: 'PDF, DOCX' },
  { id: 'audio', label: 'Audio', formats: 'MP3, WAV' },
];

export function MediaFilterPanel({ filters, onFiltersChange, onClearFilters }: MediaFilterPanelProps) {
  // Collapsed by default on phones and tablets, where the panel would push the files below the fold
  const [isCollapsed, setIsCollapsed] = useState(() => !window.matchMedia('(min-width: 1024px)').matches);

  const handleMediaTypeToggle = (typeId: MediaType) => {
    const newTypes = filters.mediaTypes.includes(typeId)
      ? filters.mediaTypes.filter((t) => t !== typeId)
      : [...filters.mediaTypes, typeId];
    onFiltersChange({ ...filters, mediaTypes: newTypes });
  };

  const activeFilterCount = filters.mediaTypes.length;

  // Below lg the panel sits above the grid (full width) instead of beside it
  if (isCollapsed) {
    return (
      <div className="w-full lg:w-12 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-neutral-300 flex lg:flex-col items-center gap-2 px-4 py-2 lg:px-0 lg:py-4">
        <button
          onClick={() => setIsCollapsed(false)}
          className="p-2 hover:bg-neutral-100 rounded transition-all duration-150 flex items-center gap-2 text-sm text-neutral-700"
          title="Show filters"
          aria-expanded={false}
        >
          <Filter className="w-4 h-4 text-neutral-700" />
          <span className="lg:hidden">Filters</span>
        </button>
        {activeFilterCount > 0 && (
          <div className="lg:mt-2 w-5 h-5 bg-primary-500 text-white text-xs rounded-full flex items-center justify-center font-medium">
            {activeFilterCount}
          </div>
        )}
      </div>
    );
  }

  return (
    <aside className="w-full lg:w-72 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-neutral-300 flex flex-col lg:h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-neutral-700" />
          <h2 className="font-semibold text-sm text-neutral-900">Filters</h2>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 bg-primary-500 text-white text-xs rounded font-medium">
              {activeFilterCount}
            </span>
          )}
        </div>
        <button
          onClick={() => setIsCollapsed(true)}
          className="p-1 hover:bg-neutral-100 rounded transition-all duration-150"
          title="Hide filters"
        >
          <X className="w-4 h-4 text-neutral-600" />
        </button>
      </div>

      {/* Filters Content */}
      <div className="lg:flex-1 overflow-y-auto p-4 space-y-6">
        {/* Media Type */}
        <div>
          <h3 className="text-xs font-semibold text-neutral-900 mb-2">Media Type</h3>
          <div className="flex flex-wrap gap-x-6 gap-y-2 lg:block lg:space-y-2">
            {MEDIA_TYPES.map((type) => (
              <label key={type.id} className="flex items-start gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={filters.mediaTypes.includes(type.id)}
                  onChange={() => handleMediaTypeToggle(type.id)}
                  className="mt-0.5 w-4 h-4 text-primary-500 border-neutral-300 rounded focus:ring-primary-500 focus:ring-2"
                />
                <div className="flex-1">
                  <span className="text-sm text-neutral-900 group-hover:text-neutral-700">
                    {type.label}
                  </span>
                  {type.formats && (
                    <p className="text-xs text-neutral-500">{type.formats}</p>
                  )}
                </div>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Footer - Clear Filters */}
      {activeFilterCount > 0 && (
        <div className="px-4 py-3 border-t border-neutral-200">
          <Button
            variant="subtle"
            size="sm"
            onClick={onClearFilters}
            className="w-full"
            icon={<X className="w-4 h-4" />}
          >
            Clear all filters
          </Button>
        </div>
      )}
    </aside>
  );
}
