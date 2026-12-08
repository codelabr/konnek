interface KeypadIconProps {
  className?: string;
}

export function KeypadIcon({ className = 'w-5 h-5' }: KeypadIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Phone dialpad style - 3x4 grid of rounded rectangles */}
      {/* Row 1: 1, 2, 3 */}
      <rect x="3" y="2" width="4" height="3" rx="0.75" />
      <rect x="10" y="2" width="4" height="3" rx="0.75" />
      <rect x="17" y="2" width="4" height="3" rx="0.75" />
      {/* Row 2: 4, 5, 6 */}
      <rect x="3" y="7.5" width="4" height="3" rx="0.75" />
      <rect x="10" y="7.5" width="4" height="3" rx="0.75" />
      <rect x="17" y="7.5" width="4" height="3" rx="0.75" />
      {/* Row 3: 7, 8, 9 */}
      <rect x="3" y="13" width="4" height="3" rx="0.75" />
      <rect x="10" y="13" width="4" height="3" rx="0.75" />
      <rect x="17" y="13" width="4" height="3" rx="0.75" />
      {/* Row 4: *, 0, # */}
      <rect x="3" y="18.5" width="4" height="3" rx="0.75" />
      <rect x="10" y="18.5" width="4" height="3" rx="0.75" />
      <rect x="17" y="18.5" width="4" height="3" rx="0.75" />
    </svg>
  );
}
