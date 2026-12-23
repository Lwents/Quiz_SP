import './pageScene.css';
import { useState, type CSSProperties } from 'react';
import type { BannerId } from './catalog';
import { skyNow } from './StudyCity';
import { useCalmMotion } from './useCalmMotion';

type Bit = 'star' | 'dot' | 'petal' | 'leaf' | 'bubble' | 'cloud' | 'square' | 'ring' | 'note' | 'lantern';

interface Look {
  /** Top of the page; the navigation strip takes the same colour. */
  ground: string;
  /** Bottom of the page. */
  low: string;
  bit: Bit;
  colors: string[];
  dark?: boolean;
}

const WHITE = ['#ffffff'];
const LOOKS: Record<Exclude<BannerId, 'city'>, Look> = {
  garden: { ground: '#edf7e7', low: '#d3eecd', bit: 'petal', colors: ['#ff9fb8', '#ffc46b', '#7ccf8c'] },
  stars: { ground: '#0c1130', low: '#2d2868', bit: 'star', colors: WHITE, dark: true },
  mountain: { ground: '#25356a', low: '#a9749a', bit: 'star', colors: WHITE, dark: true },
  treasure: { ground: '#f8ecce', low: '#efd8a3', bit: 'dot', colors: ['#b98d52'] },
  bookshelf: { ground: '#163c32', low: '#24604e', bit: 'dot', colors: ['#ffe9a8'], dark: true },
  train: { ground: '#dcefff', low: '#fff1dc', bit: 'cloud', colors: WHITE },
  planets: { ground: '#110d2b', low: '#40216a', bit: 'star', colors: WHITE, dark: true },
  ocean: { ground: '#0b5688', low: '#08264e', bit: 'bubble', colors: ['#cdeeff'], dark: true },
  lanterns: { ground: '#1c1040', low: '#7a2f4c', bit: 'lantern', colors: ['#ffc061'], dark: true },
  piano: { ground: '#fff1e8', low: '#ffd5de', bit: 'note', colors: ['#ef7f45', '#17b897', '#8f6bf2', '#29a9e0'] },
  blossom: { ground: '#fff2f2', low: '#ffd8e0', bit: 'petal', colors: ['#ff8fab', '#ffb3c6'] },
  balloons: { ground: '#dbf5f4', low: '#ade6e2', bit: 'cloud', colors: WHITE },
  puzzle: { ground: '#281a52', low: '#44307c', bit: 'square', colors: ['#ffb84d', '#8f6bf2'], dark: true },
  number: { ground: '#fdeae2', low: '#f8cdbd', bit: 'bubble', colors: ['#c2391f'] },
  blocks: { ground: '#f0edff', low: '#d5e3ff', bit: 'square', colors: ['#8f6bf2', '#29a9e0', '#ee5d8c', '#f2b632'] },
  rings: { ground: '#f6f8fc', low: '#e3eaf6', bit: 'ring', colors: ['#ef7f45', '#17b897', '#8f6bf2', '#29a9e0', '#f2b632'] },
  terraces: { ground: '#ffedce', low: '#ffd8a3', bit: 'dot', colors: ['#e9a41f'] },
  bridge: { ground: '#dcf0f1', low: '#b9dde0', bit: 'cloud', colors: WHITE },
  desk: { ground: '#fff3cf', low: '#ffe29c', bit: 'dot', colors: ['#f2a93b', '#ef7f45'] },
  aurora: { ground: '#07152c', low: '#13405a', bit: 'star', colors: ['#ffffff', '#9ff3d0', '#c9b8ff'], dark: true },
};

/** The page behind the city follows the hour, like the city itself. */
const CITY: Record<ReturnType<typeof skyNow>['hour'], Look> = {
  dawn: { ground: '#e8e9fb', low: '#ffdccd', bit: 'cloud', colors: WHITE },
  day: { ground: '#e3eeff', low: '#c8dfff', bit: 'cloud', colors: WHITE },
  dusk: { ground: '#3a2460', low: '#b4607a', bit: 'star', colors: WHITE, dark: true },
  night: { ground: '#0b1433', low: '#2a3f8a', bit: 'star', colors: WHITE, dark: true },
};

/** A square of floor tiles that repeats without a seam; light and shade only, so the colour behind shows through. */
function tiles(dark: boolean) {
  const size = 72;
  const tones = [0.5, 0.15, 0.32, 0, 0.1, 0.4, 0, 0.26, 0.34, 0, 0.46, 0.12, 0.05, 0.28, 0.18, 0.42];
  const shade = dark ? '#000' : '#1b2550';
  const line = (d: string, color: string, opacity: number, width: number) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}"/>`;
  const faces = tones.map((tone, index) => {
    const x = (index % 4) * size;
    const y = Math.floor(index / 4) * size;
    return `<rect x="${x + 2}" y="${y + 2}" width="${size - 4}" height="${size - 4}" rx="7" fill="#fff" fill-opacity="${dark ? tone * 0.12 : tone}"/>`
      + line(`M${x + 4} ${y + size - 9}V${y + 9}q0-5 5-5H${x + size - 9}`, '#fff', dark ? 0.13 : 0.75, 2)
      + line(`M${x + size - 4} ${y + 9}V${y + size - 9}q0 5-5 5H${x + 9}`, shade, dark ? 0.32 : 0.09, 2);
  }).join('');
  const grout = [0, 1, 2, 3, 4].map((step) => `M0 ${step * size}H${4 * size}M${step * size} 0V${4 * size}`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${4 * size}" height="${4 * size}">${faces}${line(grout, shade, dark ? 0.34 : 0.08, 3)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const TILES = { light: tiles(false), dark: tiles(true) };

const RISING: Bit[] = ['bubble', 'lantern', 'note'];
const FALLING: Bit[] = ['petal', 'leaf'];
/** Spread over the page without clumps, the same every time. */
const spread = (index: number, step: number) => (index * step) % 97;

/** A quiet scene behind the course page that matches the chosen banner. */
export function PageScene({ banner }: { banner: BannerId }) {
  const [sky] = useState(skyNow);
  const calm = useCalmMotion<HTMLDivElement>(10, 6, banner);
  const look = banner === 'city' ? CITY[sky.hour] : LOOKS[banner];
  const motion = look.bit === 'star' ? 'twinkle' : RISING.includes(look.bit) ? 'rise' : FALLING.includes(look.bit) ? 'fall' : 'float';
  const count = look.bit === 'star' ? 60 : look.bit === 'cloud' ? 7 : 20;
  return (
    <>
      {/* The navigation strip and its shadow use these, so they blend into the scene. */}
      <style>{`.app-ui{isolation:isolate;--soft-ground:${look.ground}${look.dark ? ';--soft-shadow:0 10px 26px #00000059' : ''}}${look.dark ? '.app-ui .page-heading{color:#fff}' : ''}`}</style>
      <div ref={calm} className="page-scene" style={{ '--low': look.low, '--tiles': look.dark ? TILES.dark : TILES.light } as CSSProperties} aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <i key={`${banner}-${index}`} className={`page-bit page-bit-${look.bit} page-${motion}`} style={{
            left: `${spread(index, 37) + 1}%`,
            top: `${spread(index, 53) + 1}%`,
            '--c': look.colors[index % look.colors.length],
            '--s': 0.6 + (spread(index, 29) % 9) / 10,
            '--i': index,
          } as CSSProperties}>{look.bit === 'note' ? (index % 2 ? '♪' : '♫') : null}</i>
        ))}
      </div>
    </>
  );
}
