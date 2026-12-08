import { clsx } from 'clsx';

// Profile field component for view mode - two column layout
interface ProfileFieldViewProps {
  label: string;
  value: string | null | undefined;
  placeholder?: string;
}

export function ProfileFieldView({ label, value, placeholder = '—' }: ProfileFieldViewProps) {
  const hasValue = value !== null && value !== undefined && value !== '';

  return (
    <div className="flex items-baseline">
      <span className="w-28 flex-shrink-0 text-sm text-gray-500">{label}</span>
      <span className={clsx(
        'text-sm flex-1',
        hasValue ? 'font-semibold text-gray-900' : 'text-gray-400 italic'
      )}>
        {hasValue ? value : placeholder}
      </span>
    </div>
  );
}

// Profile field component for edit mode - two column layout with inline input
interface ProfileFieldEditProps {
  label: string;
  children: React.ReactNode;
}

export function ProfileFieldEdit({ label, children }: ProfileFieldEditProps) {
  return (
    <div className="flex items-center">
      <label className="w-28 flex-shrink-0 text-sm text-gray-500">{label}</label>
      <div className="flex-1">{children}</div>
    </div>
  );
}
