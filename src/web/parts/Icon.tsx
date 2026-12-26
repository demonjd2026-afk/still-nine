const PATHS = {
  phone: 'M6.5 3.5 9 4l1 4-2 1.5a12 12 0 0 0 6 6L15.5 13.5l4 1 .5 2.5c0 2-1.5 3.5-3.5 3.5C9.5 20.5 3.5 14.5 3.5 7.5c0-2 1.5-4 3-4Z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  copy: 'M9 9h10v11H9zM5 15V4h10',
  flag: 'M6 21V4m0 1h11l-2.5 4L17 13H6',
  home: 'M4 11 12 4l8 7v9h-5v-5a3 3 0 0 0-6 0v5H4z',
  building: 'M5 21V5h14v16M3 21h18M9 9h1.5M13.5 9H15M9 13h1.5M13.5 13H15M10.5 21v-3.5h3V21',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  layers: 'm12 4 8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4',
  code: 'm8 8-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12',
  eye: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z',
  shield: 'M12 3.5 19 6v6c0 4-3 7-7 8.5C8 19 5 16 5 12V6z',
  route: 'M6 6.5a2 2 0 1 0 0-.010M18 18.5a2 2 0 1 0 0-.010M8 6h6a3.5 3.5 0 0 1 0 7h-4a3 3 0 0 0 0 6h6',
  film: 'M4 5h16v14H4zM10 9.2v5.6l4.8-2.8z',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  send: 'M4 12 20 4l-5 16-3.5-6.5zM11.5 13.5 20 4',
  back: 'm14.5 6-6 6 6 6',
  next: 'm9.5 6 6 6-6 6',
  chat: 'M4 5h16v11h-8l-4.5 4v-4H4z',
  people: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11ZM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M17.5 14.5c2.2.7 3.5 2.7 3.5 5.5',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Two windows. The amber one catches up with the other when you point at it. */
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect className="mark-wall" width="40" height="40" rx="9" />
      <path className="mark-old" d="M7 17a5.5 5.5 0 0 1 11 0v15H7z" />
      <path className="mark-new" d="M22 17a5.5 5.5 0 0 1 11 0v15H22z" />
      <path className="mark-hands" d="M12.5 24v-5M12.5 24h-3.6M27.5 24v5M27.5 24l-3-2.5" />
    </svg>
  );
}
