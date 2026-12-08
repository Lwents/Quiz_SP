import React from 'react';

/** "Cú", the Lwent study assistant: an original owl with a graduation cap. It blinks now and then. */
export const OwlMascot: React.FC<{ className?: string; thinking?: boolean }> = ({ className = 'size-10', thinking }) => (
  <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Cú, trợ lý học tập">
    <style>{`
      @keyframes cu-blink { 0%, 92%, 100% { transform: scaleY(1) } 95% { transform: scaleY(.1) } }
      @keyframes cu-look { 0%, 100% { transform: translateX(-1.5px) } 50% { transform: translateX(1.5px) } }
      .cu-eyes { transform-origin: 32px 33px; animation: cu-blink 4.5s infinite }
      .cu-look { animation: cu-look 1s ease-in-out infinite }
      @media (prefers-reduced-motion: reduce) { .cu-eyes, .cu-look { animation: none } }
    `}</style>
    {/* ears and body */}
    <path d="M12 24 L14 11 L24 18 Z M52 24 L50 11 L40 18 Z" fill="#1e40af" />
    <ellipse cx="32" cy="38" rx="23" ry="22" fill="#2563eb" />
    <ellipse cx="32" cy="46" rx="13" ry="12" fill="#bfdbfe" />
    <path d="M26 44 q3 3 6 0 q3 3 6 0 M29 50 q3 3 6 0" stroke="#60a5fa" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M10 36 q-3 10 5 17 q1-10 -1-18 Z M54 36 q3 10 -5 17 q-1-10 1-18 Z" fill="#1d4ed8" />
    {/* eyes */}
    <circle cx="23" cy="33" r="9" fill="#fff" />
    <circle cx="41" cy="33" r="9" fill="#fff" />
    <g className="cu-eyes">
      <g className={thinking ? 'cu-look' : undefined}>
        <circle cx="24" cy="33" r="4.4" fill="#0f172a" />
        <circle cx="40" cy="33" r="4.4" fill="#0f172a" />
        <circle cx="25.6" cy="31.4" r="1.4" fill="#fff" />
        <circle cx="41.6" cy="31.4" r="1.4" fill="#fff" />
      </g>
    </g>
    <path d="M32 37 l-3.5 4 3.5 3.5 3.5 -3.5 Z" fill="#f59e0b" />
    {/* graduation cap */}
    <path d="M32 4 L54 13 L32 22 L10 13 Z" fill="#0f172a" />
    <path d="M22 17 v5 q10 4 20 0 v-5 l-10 4 Z" fill="#1e293b" />
    <path d="M50 14.5 v9" stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="50" cy="25" r="2.4" fill="#f59e0b" />
    {/* feet */}
    <path d="M24 59 v3 M28 59.5 v3 M36 59.5 v3 M40 59 v3" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
