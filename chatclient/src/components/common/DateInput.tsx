import { useState, useEffect, useRef } from 'react';
import { Calendar } from 'lucide-react';

interface DateInputProps {
  value: string; // ISO format: yyyy-mm-dd
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

// Convert ISO date (yyyy-mm-dd) to display format (dd/mm/yyyy)
const isoToDisplay = (isoDate: string): string => {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return '';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

// Convert display format (dd/mm/yyyy) to ISO (yyyy-mm-dd)
const displayToIso = (displayDate: string): string => {
  if (!displayDate) return '';
  const parts = displayDate.split('/');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  if (!day || !month || !year) return '';
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

// Validate if a date string in dd/mm/yyyy format is valid
const isValidDate = (displayDate: string): boolean => {
  if (!displayDate) return true; // Empty is valid (optional field)
  const parts = displayDate.split('/');
  if (parts.length !== 3) return false;

  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (year < 1900 || year > 2100) return false;

  // Check for valid day in month
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
         date.getMonth() === month - 1 &&
         date.getDate() === day;
};

export function DateInput({ value, onChange, placeholder = 'dd/mm/yyyy', className = '' }: DateInputProps) {
  const [displayValue, setDisplayValue] = useState(() => isoToDisplay(value));
  const [isInvalid, setIsInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nativeDateRef = useRef<HTMLInputElement>(null);

  // Update display value when prop changes
  useEffect(() => {
    setDisplayValue(isoToDisplay(value));
  }, [value]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let input = e.target.value;

    // Only allow digits and slashes
    input = input.replace(/[^\d/]/g, '');

    // Auto-insert slashes
    const digits = input.replace(/\//g, '');
    if (digits.length <= 2) {
      input = digits;
    } else if (digits.length <= 4) {
      input = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    } else {
      input = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
    }

    setDisplayValue(input);

    // Validate and convert to ISO
    if (input.length === 10 && isValidDate(input)) {
      setIsInvalid(false);
      onChange(displayToIso(input));
    } else if (input === '') {
      setIsInvalid(false);
      onChange('');
    } else if (input.length === 10) {
      setIsInvalid(true);
    } else {
      setIsInvalid(false);
    }
  };

  const handleBlur = () => {
    // On blur, validate the date
    if (displayValue && displayValue.length > 0 && displayValue.length < 10) {
      setIsInvalid(true);
    }
  };

  // Handle native date picker change
  const handleNativeDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const isoValue = e.target.value;
    if (isoValue) {
      setDisplayValue(isoToDisplay(isoValue));
      setIsInvalid(false);
      onChange(isoValue);
    }
  };

  // Open native date picker
  const handleCalendarClick = () => {
    nativeDateRef.current?.showPicker?.();
  };

  return (
    <div className="relative flex items-center">
      <input
        ref={inputRef}
        type="text"
        value={displayValue}
        onChange={handleInputChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        maxLength={10}
        className={`${className} ${isInvalid ? 'border-red-500 focus:border-red-500' : ''}`}
      />
      {/* Hidden native date input for calendar picker */}
      <input
        ref={nativeDateRef}
        type="date"
        value={value}
        onChange={handleNativeDateChange}
        className="absolute opacity-0 pointer-events-none w-0 h-0"
        tabIndex={-1}
      />
      <button
        type="button"
        onClick={handleCalendarClick}
        className="absolute right-0 p-1 text-gray-400 hover:text-gray-600 transition-colors"
        tabIndex={-1}
      >
        <Calendar className="w-4 h-4" />
      </button>
    </div>
  );
}
