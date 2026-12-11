type IconProps = { className?: string };

const base = { viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;

export function BrandMark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="1" y="1" width="62" height="62" rx="21" fill="#e7c89f" />
      <path d="M14 20.5 32 14l18 6.5v23L32 50l-18-6.5v-23Z" fill="#f9f3e8" stroke="#174b43" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="m14.5 21 17.5 7 17.5-7M32 28v21" fill="none" stroke="#a56845" strokeWidth="2" strokeLinecap="round" />
      <path d="M22 35c3-3 5-3 8 0s5 3 8 0 5-3 8 0M22 41c3-3 5-3 8 0s5 3 8 0 5-3 8 0" fill="none" stroke="#174b43" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="32" cy="22" r="2.6" fill="#b9754f" />
    </svg>
  );
}

export const BoxIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="m4 7 8-4 8 4v10l-8 4-8-4V7Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="m4.5 7.5 7.5 4 7.5-4M12 12v8.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
);
export const StackIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>
);
export const AlertIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M12 3.5 21 20H3l9-16.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="M12 9v4.5m0 3.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
);
export const CoinIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" /><path d="M15.5 8.5c-.8-.8-1.8-1.2-3.2-1.2-1.7 0-2.8.8-2.8 2s1 1.8 2.8 2.2c1.8.4 2.8 1.1 2.8 2.3s-1.1 2.1-2.9 2.1c-1.4 0-2.6-.5-3.5-1.4M12 5.5v13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
);
export const SearchIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" /><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
);
export const EditIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="m14 5 5 5M4 20l4.4-.9L19 8.5a2.1 2.1 0 0 0-3-3L5.4 16.1 4 20Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const PlusIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
export const TrashIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const RestoreIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const MovementIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M7 4v14m0 0-3-3m3 3 3-3M17 20V6m0 0-3 3m3-3 3 3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const TextileIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><path d="M5 7.5 12 5l7 2.5v9L12 19l-7-2.5v-9Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="m5.5 8 6.5 2.5L18.5 8M12 10.5V19m-4.5-6.2c1.7-1.2 2.8 1.2 4.5 0s2.8 1.2 4.5 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const LockIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className}><rect x="4" y="8.5" width="12" height="8.5" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M6.5 8.5V6a3.5 3.5 0 1 1 7 0v2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><path d="M10 11.5v2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
);
export const UsersIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.6" /><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.4c1.5.7 2.5 2.2 3 4.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);
export const ClockIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" /><path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const KeyIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}><circle cx="8" cy="14" r="4" stroke="currentColor" strokeWidth="1.6" /><path d="m11 11 8-8m-3 3 2.5 2.5M14 8l2 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
);
export const SortIcon = ({ direction }: { direction: "asc" | "desc" | null }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className="sort-icon">
    <path d="M6 2.5 8.5 5h-5L6 2.5Z" fill="currentColor" opacity={direction === "asc" ? 1 : 0.3} />
    <path d="M6 9.5 3.5 7h5L6 9.5Z" fill="currentColor" opacity={direction === "desc" ? 1 : 0.3} />
  </svg>
);
