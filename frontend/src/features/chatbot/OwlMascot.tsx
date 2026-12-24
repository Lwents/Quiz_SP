import React, { useEffect, useState } from 'react';

interface OwlMascotProps {
  className?: string;
  thinking?: boolean;
  shadow?: boolean;
  /** Override seasonal outfit (defaults to Christmas Eve & Christmas Day: Dec 24–25). */
  festive?: boolean;
}

/** Claude wears the Santa outfit only on Christmas Eve & Christmas Day (Dec 24–25). */
export function isChristmasSeason(now: Date = new Date()): boolean {
  return now.getMonth() === 11 && (now.getDate() === 24 || now.getDate() === 25);
}

function useChristmasSeason(override?: boolean): boolean {
  const [festive, setFestive] = useState(() => override ?? isChristmasSeason());

  useEffect(() => {
    if (override !== undefined) {
      setFestive(override);
      return;
    }
    const current = isChristmasSeason();
    setFestive(current);
    if (!current) return;

    // Automatically switch back to normal Claude right at 00:00 Dec 26 without reload.
    const now = new Date();
    const endOfChristmas = new Date(now.getFullYear(), 11, 26, 0, 0, 1);
    const msLeft = endOfChristmas.getTime() - now.getTime();
    if (msLeft <= 0) {
      setFestive(false);
      return;
    }
    const timer = window.setTimeout(() => setFestive(isChristmasSeason()), msLeft);
    return () => window.clearTimeout(timer);
  }, [override]);

  return override ?? festive;
}

const SantaBody: React.FC<{ thinking?: boolean }> = ({ thinking }) => (
  <g className="claude-body">
    {/* Boots and sleeves */}
    <g className="claude-boots">
      {[18, 26, 36, 44].map(x => (
        <g key={x} transform={'translate(' + x + ' 55)'}>
          <path d="M0 0h5v8H0z" fill="#323247" />
          <path d="M5 0l2-2v9L5 8z" fill="#17182b" />
          <path d="M0 5h5v1H0z" fill="#55536a" />
        </g>
      ))}
    </g>

    <g className="claude-sleeve left-sleeve">
      <path d="M6 40l5-4h6l-5 4z" fill="#ff7360" />
      <path d="M6 40h9v13H6z" fill="#df2036" />
      <path d="M6 47h9v4H6z" fill="#fff5e6" />
      <path d="M7 51h7v4H7z" fill="#b21730" />
    </g>

    {/* Original terracotta face and pixel eyes */}
    <path d="M52 23l5-4v25l-5 4z" fill="#a84d31" />
    <path d="M14 23h38v22H14z" fill="#d97757" />
    <path d="M14 23h38v5H14z" fill="#b6583c" />
    <path d="M14 28h38v2H15v10h-1z" fill="#f39c76" />
    <path d="M17 36h5v2h-5zm27 0h5v2h-5z" fill="#f5947e" />
    <g className="claude-eyes">
      <g transform={thinking ? 'translate(1 -1)' : undefined}>
        {[21, 40.5].map(x => (
          <g key={x} transform={'translate(' + x + ' 29.5)'}>
            <rect x=".5" y=".5" width="4.5" height="8" rx=".6" fill="#f0a083" opacity=".55" />
            <rect width="4.5" height="8" rx=".5" fill="#18181b" />
            <path d="M.8.8h1.5v1.5H.8z" fill="white" />
          </g>
        ))}
      </g>
    </g>

    {/* Fur collar, crimson coat and gold belt buckle */}
    <path d="M52 40l5-4v17l-5 4z" fill="#9c1229" />
    <path d="M14 40h38v17H14z" fill="#e72136" />
    <path d="M14 41h3v13h-3z" fill="#ff524a" />
    <path d="M14 40h12v2h14v-2h12v3H42v2H24v-2H14z" fill="#fff7e9" />
    <path d="M31 44h4v11h-4z" fill="#fff7e9" />
    <path d="M14 48h38v5H14z" fill="#282337" />
    <path d="M52 48l5-4v5l-5 4z" fill="#151524" />
    <rect x="28" y="47" width="10" height="7" rx="1" fill="#ffbd22" />
    <path d="M29 48h8" stroke="#fff19a" />
    <path d="M30 49h6v3h-6z" fill="#49302a" />
    <path d="M13 55h40v3H13z" fill="#fff7e9" />
    <path d="M53 55l5-4v3l-5 4z" fill="#d1d8ea" />

    <g className="claude-sleeve right-sleeve">
      <path d="M52 40l5-4h7l-5 4z" fill="#ff7562" />
      <path d="M52 40h7v13h-7z" fill="#f33240" />
      <path d="M59 40l5-4v13l-5 4z" fill="#ae1729" />
      <path d="M52 47h7v4h-7z" fill="#fff8eb" />
      <path d="M59 47l5-4v4l-5 4z" fill="#d1d8ea" />
      <path d="M53 51h6v4h-6z" fill="#b21730" />
      <path d="M59 51l4-3v4l-4 3z" fill="#91142b" />
    </g>

    {/* Folded cap with a snowy brim and pompom on the left, clear of the close button. */}
    <path d="M7 17v-6h5V7h7V4h15v2h6v3h5v4h4v4h5v6H15v-9h-3v3z" fill="#e51f35" />
    <path d="M7 17v-6h5V7h7V4h15v3H21v3h-6v4h-3v3z" fill="#ff6553" />
    <path d="M12 17v-4h4v-3h7v3h-4v7h-4v-3zm23-9h5v2h5v4h4v4h5v4H42v-6h-3v-4h-4z" fill="#b3152e" />
    <path d="M24 10h5v2h-5zm-3 3h3v4h-3z" fill="#ff544b" />
    <path d="M12 21l5-4h41l-5 4z" fill="white" />
    <path d="M12 21h41v6H12z" fill="#fff8ec" />
    <path d="M12 25h41v2H12z" fill="#e5e7f3" />
    <path d="M53 21l5-4v6l-5 4z" fill="#c9d2e8" />
    <path d="M5 15h7v2h2v7h-2v2H5v-2H3v-7h2z" fill="#ccd5e8" />
    <path d="M5 15h7v2h1v5h-3v2H5v-2H3v-5h2z" fill="#fffdf7" />
  </g>
);

const ClassicBody: React.FC<{ thinking?: boolean }> = ({ thinking }) => (
  <g className="claude-body">
    {/* Four 3D extruded voxel legs */}
    <g className="claude-boots">
      {[18, 25.5, 36.5, 44].map(x => (
        <g key={x} transform={'translate(' + x + ' 51)'}>
          <path d="M4.5 0l3-2.4v9.4L4.5 10z" fill="#9e452b" />
          <path d="M0 0h4.5v10H0z" fill="#d16a48" />
          <path d="M0 0h4.5v2.4H0z" fill="#b65537" />
        </g>
      ))}
    </g>

    {/* Left 3D arm */}
    <g className="claude-sleeve left-sleeve">
      <path d="M8.5 34l4.5-3.4h2V34z" fill="#f2a488" />
      <path d="M8.5 34h6v11h-6z" fill="#da7857" />
      <path d="M8.5 43.5h6V45h-6z" fill="#a64a2f" />
    </g>

    {/* Main 3D voxel terracotta body */}
    <path d="M14 24l5-4h38l-5 4z" fill="#f3a68a" />
    <path d="M14 24l5-4h19l-5 4z" fill="#f8bca6" opacity=".55" />
    <path d="M52 24l5-4v27l-5 4z" fill="#a84d31" />
    <path d="M52 38l5-4v13l-5 4z" fill="#933e24" opacity=".55" />
    <path d="M14 24h38v27H14z" fill="#d97757" />
    <path d="M14 24h38v7H14z" fill="#e38767" opacity=".55" />
    <path d="M14.5 24.5h37" stroke="#fcd2c0" strokeOpacity=".75" />
    <path d="M14.5 24.5v26" stroke="#f5b398" strokeWidth=".9" strokeOpacity=".4" />
    <path d="M14 49.2h38V51H14z" fill="#b55537" />
    <path d="M17 39h5v2h-5zm27 0h5v2h-5z" fill="#f5947e" opacity=".7" />

    {/* Right 3D arm */}
    <g className="claude-sleeve right-sleeve">
      <path d="M52 34l4-3.2h6L58 34z" fill="#f2a488" />
      <path d="M58 34l4-3.2v11L58 45z" fill="#a44a2e" />
      <path d="M52 34h6v11h-6z" fill="#da7857" />
      <path d="M52 43.5h6V45h-6z" fill="#a64a2f" />
    </g>

    {/* Deep-set 3D pixel eyes with crisp specular catchlight */}
    <g className="claude-eyes">
      <g transform={thinking ? 'translate(1 -1)' : undefined}>
        {[21, 40.5].map(x => (
          <g key={x} transform={'translate(' + x + ' 31.5)'}>
            <rect x=".5" y=".5" width="4.5" height="8" rx=".6" fill="#f0a083" opacity=".55" />
            <rect width="4.5" height="8" rx=".5" fill="#18181b" />
            <path d="M.8.8h1.5v1.5H.8z" fill="white" />
          </g>
        ))}
      </g>
    </g>
  </g>
);

/** Voxel Claude mascot (wears Santa outfit on Dec 24–25, classic terracotta otherwise). Solid fills also work in cloned chat exit transitions. */
export const OwlMascot: React.FC<OwlMascotProps> = ({
  className = 'size-10',
  thinking,
  shadow = false,
  festive,
}) => {
  const showSanta = useChristmasSeason(festive);

  return (
    <svg viewBox="0 0 72 72" className={className} role="img" aria-label="Claude, trợ lý học tập">
      {shadow && (
        <g className="claude-shadow" fill="#0f172a">
          <ellipse cx="36" cy="64" rx="24" ry="4" opacity=".1" />
          <ellipse cx="36" cy="63" rx="17" ry="3" opacity=".16" />
        </g>
      )}
      {showSanta ? <SantaBody thinking={thinking} /> : <ClassicBody thinking={thinking} />}
    </svg>
  );
};
