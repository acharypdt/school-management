import React from 'react';

/**
 * Pragya Mitra brand mark: an open book cradling a lit scholar's lamp.
 * Pure SVG so it stays crisp at favicon size and never needs an image file.
 */
export function BrandLogo({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="pm-peacock" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0d4f3f" />
          <stop offset="100%" stopColor="#052b23" />
        </linearGradient>
        <linearGradient id="pm-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffc94d" />
          <stop offset="100%" stopColor="#ed8f00" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#pm-peacock)" />
      <rect x="2" y="2" width="60" height="60" rx="16" fill="none" stroke="#f29a07" strokeOpacity="0.35" strokeWidth="1.5" />
      {/* open book */}
      <path
        d="M32 42c-4.5-3-10-4-15-3.2V26c5-0.8 10.5 0.2 15 3.2 4.5-3 10-4 15-3.2v12.8c-5-0.8-10.5 0.2-15 3.2Z"
        fill="#f8fafc"
      />
      <path d="M32 29.2v12.8" stroke="#ce7a06" strokeWidth="1.6" />
      {/* scholar's lamp flame */}
      <path
        d="M32 11c2.4 3 3.6 5 3.6 7.2a3.6 3.6 0 1 1-7.2 0C28.4 16 29.6 14 32 11Z"
        fill="url(#pm-flame)"
      />
      <circle cx="20" cy="17" r="1.6" fill="#fcc94d" opacity="0.85" />
      <circle cx="44" cy="17" r="1.6" fill="#fcc94d" opacity="0.85" />
    </svg>
  );
}
