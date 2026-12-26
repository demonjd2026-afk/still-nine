const PATHS = {
  phone: 'M6.5 3.5 9 4l1 4-2 1.5a12 12 0 0 0 6 6L15.5 13.5l4 1 .5 2.5c0 2-1.5 3.5-3.5 3.5C9.5 20.5 3.5 14.5 3.5 7.5c0-2 1.5-4 3-4Z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  flag: 'M6 21V4m0 1h11l-2.5 4L17 13H6',
} as const;

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Two windows, one still amber. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="6" fill="#1d3150" />
      <path d="M6 13a4.5 4.5 0 0 1 9 0v13H6z" fill="#f0a23a" />
      <path d="M17 13a4.5 4.5 0 0 1 9 0v13h-9z" fill="#e6f3ee" />
    </svg>
  );
}
