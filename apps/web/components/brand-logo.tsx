import React from 'react';

/**
 * Pragya Mitra school crest: collegiate navy emblem with open book and scholar's lamp in gold.
 */
export function BrandLogo({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="pm-crest-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f2342" />
          <stop offset="100%" stopColor="#1e437a" />
        </linearGradient>
        <linearGradient id="pm-crest-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8c36c" />
          <stop offset="100%" stopColor="#c98a1a" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#pm-crest-bg)" />
      <rect
        x="5"
        y="5"
        width="54"
        height="54"
        rx="11"
        fill="none"
        stroke="#dfa93c"
        strokeOpacity="0.55"
        strokeWidth="1.4"
      />
      {/* open book */}
      <path
        d="M32 45c-4.8-3-10.4-4-15.6-3.1V28.5c5.2-0.8 10.8 0.2 15.6 3.2 4.8-3 10.4-4 15.6-3.2v13.4c-5.2-0.9-10.8 0.1-15.6 3.1Z"
        fill="#faf9f6"
      />
      <path d="M32 31.7v13.3" stroke="#c98a1a" strokeWidth="1.6" />
      {/* scholar's lamp flame */}
      <path
        d="M32 13c2.5 3 3.7 5.2 3.7 7.4a3.7 3.7 0 1 1-7.4 0c0-2.2 1.2-4.4 3.7-7.4Z"
        fill="url(#pm-crest-gold)"
      />
    </svg>
  );
}
