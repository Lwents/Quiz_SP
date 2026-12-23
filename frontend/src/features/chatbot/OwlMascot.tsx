import React from 'react';

export type ClaudeMood = 'idle' | 'walk' | 'jump' | 'drag' | 'happy';

interface OwlMascotProps {
  className?: string;
  thinking?: boolean;
  mood?: ClaudeMood;
  /** -1 looks left, 0 looks forward, 1 looks right. */
  facing?: -1 | 0 | 1;
  /** Draw a 3D soft ground shadow underneath Clawd for the freestanding floating buddy. */
  shadow?: boolean;
}

/**
 * 3D voxel Claude mascot (Clawd): extruded bevels, directional lighting, walking, jumping with squash & stretch.
 * Uses pure solid/layered fills (no url(#id) gradients) so cloned exit ghosts and multiple instances never flash white.
 */
export const OwlMascot: React.FC<OwlMascotProps> = ({
  className = 'size-10',
  thinking,
  mood = 'idle',
  facing = 0,
  shadow = false,
}) => (
  <svg
    viewBox="0 0 72 72"
    className={`overflow-visible ${className}`}
    data-mood={mood}
    style={{ '--claude-look-x': `${facing * 2.2}px` } as React.CSSProperties}
    role="img"
    aria-label="Claude, trợ lý học tập"
  >
    <style>{`
      @keyframes cl-blink { 0%, 91%, 100% { transform: scaleY(1) } 95% { transform: scaleY(.1) } }
      @keyframes cl-look { 0%, 100% { transform: translateX(-2px) } 50% { transform: translateX(2px) } }

      @keyframes cl-idle-body {
        0%, 100% { transform: translateY(0) scaleX(1) scaleY(1); }
        45% { transform: translateY(-2.5px) scaleX(.99) scaleY(1.02); }
        74% { transform: translateY(0) scaleX(1.03) scaleY(.97); }
        82% { transform: translateY(-7px) scaleX(.96) scaleY(1.05); }
        90% { transform: translateY(1px) scaleX(1.05) scaleY(.95); }
      }
      @keyframes cl-idle-shadow {
        0%, 100% { transform: scale(1); opacity: 1; }
        45% { transform: scale(.92); opacity: .88; }
        82% { transform: scale(.72); opacity: .55; }
        90% { transform: scale(1.06); opacity: 1; }
      }

      @keyframes cl-walk-body {
        0%, 100% { transform: translateY(0) rotate(-2deg); }
        50% { transform: translateY(-3px) rotate(2deg); }
      }
      @keyframes cl-step-a {
        0%, 44%, 100% { transform: translateY(0); }
        56%, 88% { transform: translateY(-4px); }
      }
      @keyframes cl-step-b {
        0%, 44% { transform: translateY(-4px); }
        56%, 100% { transform: translateY(0); }
      }

      /* Full 3D squash-and-stretch leap with ground shadow decoupling */
      @keyframes cl-jump-body {
        0%   { transform: translateY(0) scaleX(1) scaleY(1) rotate(0deg); }
        14%  { transform: translateY(3px) scaleX(1.14) scaleY(.84) rotate(0deg); }
        34%  { transform: translateY(-19px) scaleX(.92) scaleY(1.1) rotate(-4deg); }
        50%  { transform: translateY(-23px) scaleX(.96) scaleY(1.04) rotate(3deg); }
        74%  { transform: translateY(-3px) scaleX(.95) scaleY(1.07) rotate(-1deg); }
        86%  { transform: translateY(2.5px) scaleX(1.13) scaleY(.86) rotate(0deg); }
        94%  { transform: translateY(-1.5px) scaleX(.98) scaleY(1.02) rotate(0deg); }
        100% { transform: translateY(0) scaleX(1) scaleY(1) rotate(0deg); }
      }
      @keyframes cl-jump-shadow {
        0%   { transform: scale(1); opacity: 1; }
        14%  { transform: scale(1.14); opacity: 1; }
        50%  { transform: scale(.42); opacity: .38; }
        86%  { transform: scale(1.12); opacity: 1; }
        100% { transform: scale(1); opacity: 1; }
      }
      @keyframes cl-jump-arms {
        0%, 14%, 86%, 100% { transform: translateY(0); }
        35%, 65% { transform: translateY(-5px); }
      }
      @keyframes cl-jump-legs {
        0%, 14%, 86%, 100% { transform: translateY(0); }
        35%, 65% { transform: translateY(-3.5px); }
      }

      @keyframes cl-drag-body {
        0%, 100% { transform: translateY(-7px) rotate(-6deg); }
        50% { transform: translateY(-4px) rotate(6deg); }
      }

      @keyframes cl-happy-body {
        0%, 100% { transform: translateY(0) scaleX(1) scaleY(1); }
        18% { transform: translateY(2px) scaleX(1.1) scaleY(.88); }
        46% { transform: translateY(-13px) scaleX(.94) scaleY(1.08); }
        72% { transform: translateY(1.5px) scaleX(1.08) scaleY(.92); }
      }
      @keyframes cl-happy-shadow {
        0%, 100% { transform: scale(1); opacity: 1; }
        18% { transform: scale(1.08); opacity: 1; }
        46% { transform: scale(.62); opacity: .55; }
        72% { transform: scale(1.06); opacity: 1; }
      }

      @keyframes cl-wave-l { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }
      @keyframes cl-wave-r { 0%, 100% { transform: translateY(-4px) } 50% { transform: translateY(0) } }

      .cl-body { transform-origin: 35px 58px; }
      .cl-shadow { transform-origin: 36px 61px; transition: transform 180ms, opacity 180ms; }
      .cl-eyes-pos { transform: translateX(var(--claude-look-x, 0px)); transition: transform 180ms ease-out; }
      .cl-eyes { transform-origin: 33px 35.5px; animation: cl-blink 4.5s infinite; }
      .cl-look { animation: cl-look 1s ease-in-out infinite; }

      [data-mood='idle'] .cl-body { animation: cl-idle-body 4.2s ease-in-out infinite; }
      [data-mood='idle'] .cl-shadow { animation: cl-idle-shadow 4.2s ease-in-out infinite; }

      [data-mood='walk'] .cl-body { animation: cl-walk-body .34s ease-in-out infinite; }
      [data-mood='walk'] .cl-legs-a { animation: cl-step-a .34s linear infinite; }
      [data-mood='walk'] .cl-legs-b { animation: cl-step-b .34s linear infinite; }
      [data-mood='walk'] .cl-arm-l { animation: cl-wave-l .34s ease-in-out infinite; }
      [data-mood='walk'] .cl-arm-r { animation: cl-wave-r .34s ease-in-out infinite; }

      [data-mood='jump'] .cl-body { animation: cl-jump-body .82s cubic-bezier(.3, .7, .4, 1) infinite; }
      [data-mood='jump'] .cl-shadow { animation: cl-jump-shadow .82s cubic-bezier(.3, .7, .4, 1) infinite; }
      [data-mood='jump'] .cl-arm-l, [data-mood='jump'] .cl-arm-r { animation: cl-jump-arms .82s ease-in-out infinite; }
      [data-mood='jump'] .cl-legs-a, [data-mood='jump'] .cl-legs-b { animation: cl-jump-legs .82s ease-in-out infinite; }

      [data-mood='drag'] .cl-body { animation: cl-drag-body .45s ease-in-out infinite; }
      [data-mood='drag'] .cl-legs-a { animation: cl-step-a .19s linear infinite; }
      [data-mood='drag'] .cl-legs-b { animation: cl-step-b .19s linear infinite; }
      [data-mood='drag'] .cl-shadow { transform: scale(.55); opacity: .45; }

      [data-mood='happy'] .cl-body { animation: cl-happy-body .68s cubic-bezier(.28, .84, .42, 1) infinite; }
      [data-mood='happy'] .cl-shadow { animation: cl-happy-shadow .68s cubic-bezier(.28, .84, .42, 1) infinite; }
      [data-mood='happy'] .cl-arm-l { animation: cl-wave-l .34s ease-in-out infinite; }
      [data-mood='happy'] .cl-arm-r { animation: cl-wave-r .34s ease-in-out infinite; }

      @media (prefers-reduced-motion: reduce) {
        .cl-body, .cl-shadow, .cl-eyes, .cl-look,
        .cl-legs-a, .cl-legs-b, .cl-arm-l, .cl-arm-r { animation: none !important; }
      }
    `}</style>

    {/* Layered soft ground shadow (no SVG gradient IDs) */}
    {shadow && (
      <g className="cl-shadow">
        <ellipse cx="36" cy="61" rx="22" ry="4.8" fill="#0f172a" opacity="0.1" />
        <ellipse cx="36" cy="61" rx="15" ry="3.2" fill="#0f172a" opacity="0.16" />
      </g>
    )}

    <g className="cl-body">
      {/* 1. Four 3D extruded voxel legs (drawn behind torso so torso casts overhang) */}
      <g className="cl-legs-a">
        <polygon points="22.5,49 25.5,46.6 25.5,55.6 22.5,58" fill="#9E452B" />
        <rect x="18" y="49" width="4.5" height="9" fill="#D16A48" />
        <rect x="18" y="49" width="4.5" height="2.4" fill="#B65537" />
        <polygon points="41,49 44,46.6 44,55.6 41,58" fill="#9E452B" />
        <rect x="36.5" y="49" width="4.5" height="9" fill="#D16A48" />
        <rect x="36.5" y="49" width="4.5" height="2.4" fill="#B65537" />
      </g>
      <g className="cl-legs-b">
        <polygon points="30,49 33,46.6 33,55.6 30,58" fill="#9E452B" />
        <rect x="25.5" y="49" width="4.5" height="9" fill="#D16A48" />
        <rect x="25.5" y="49" width="4.5" height="2.4" fill="#B65537" />
        <polygon points="48.5,49 51.5,46.6 51.5,55.6 48.5,58" fill="#9E452B" />
        <rect x="44" y="49" width="4.5" height="9" fill="#D16A48" />
        <rect x="44" y="49" width="4.5" height="2.4" fill="#B65537" />
      </g>

      {/* 2. Left 3D arm */}
      <g className="cl-arm-l">
        <polygon points="9,31 13.5,27.6 15,27.6 15,31" fill="#F2A488" />
        <rect x="9" y="31" width="5.5" height="11" fill="#DA7857" />
        <rect x="9" y="40.6" width="5.5" height="1.4" fill="#A64A2F" />
      </g>

      {/* 3. Main 3D voxel torso */}
      <polygon points="14,24 19,20 57,20 52,24" fill="#F3A68A" />
      <polygon points="14,24 19,20 38,20 33,24" fill="#F8BCA6" opacity="0.55" />
      <polygon points="52,24 57,20 57,45 52,49" fill="#A84D31" />
      <polygon points="52,36 57,32 57,45 52,49" fill="#933E24" opacity="0.6" />
      <rect x="14" y="24" width="38" height="25" fill="#D97757" />
      <rect x="14" y="24" width="38" height="7" fill="#E38767" opacity="0.55" />
      <line x1="14.5" y1="24.5" x2="51.5" y2="24.5" stroke="#FCD2C0" strokeWidth="1" strokeOpacity="0.75" />
      <line x1="14.5" y1="24.5" x2="14.5" y2="48.5" stroke="#F5B398" strokeWidth="0.9" strokeOpacity="0.4" />
      <rect x="14" y="47.3" width="38" height="1.7" fill="#B55537" />

      {/* 4. Right 3D arm (in front of torso's extruded right side face) */}
      <g className="cl-arm-r">
        <polygon points="52,31 56,27.8 61.5,27.8 57.5,31" fill="#F2A488" />
        <polygon points="57.5,31 61.5,27.8 61.5,38.8 57.5,42" fill="#A44A2E" />
        <rect x="52" y="31" width="5.5" height="11" fill="#DA7857" />
        <rect x="52" y="40.6" width="5.5" height="1.4" fill="#A64A2F" />
      </g>

      {/* 5. Deep-set 3D pixel eyes with crisp specular catchlight */}
      <g className="cl-eyes-pos">
        <g className="cl-eyes">
          <g className={thinking ? 'cl-look' : undefined}>
            <rect x="21.5" y="32" width="4.5" height="8" rx="0.6" fill="#F0A083" opacity="0.55" />
            <rect x="21" y="31.5" width="4.5" height="8" rx="0.5" fill="#18181b" />
            <rect x="21.8" y="32.3" width="1.5" height="1.5" fill="#ffffff" opacity="0.9" />
            <rect x="41" y="32" width="4.5" height="8" rx="0.6" fill="#F0A083" opacity="0.55" />
            <rect x="40.5" y="31.5" width="4.5" height="8" rx="0.5" fill="#18181b" />
            <rect x="41.3" y="32.3" width="1.5" height="1.5" fill="#ffffff" opacity="0.9" />
          </g>
        </g>
      </g>
    </g>
  </svg>
);
