import './pageScene.css';
import { useState, type CSSProperties } from 'react';
import type { BannerId } from './catalog';
import { skyNow } from './StudyCity';
import { useCalmMotion } from './useCalmMotion';

type Land = 'hills' | 'waves' | 'peaks' | 'roofs' | 'city';
type Bit = 'star' | 'dot' | 'petal' | 'leaf' | 'bubble' | 'cloud' | 'square' | 'ring' | 'note' | 'lantern';

interface Look {
  /** Top of the page; the navigation strip takes the same colour. */
  ground: string;
  /** Bottom of the page. */
  low: string;
  bit: Bit;
  colors: string[];
  /** Far and near colour of the land along the bottom. */
  land?: [Land, string, string];
  dark?: boolean;
}

const WHITE = ['#ffffff'];
const LOOKS: Record<Exclude<BannerId, 'city'>, Look> = {
  garden: { ground: '#edf7e7', low: '#d3eecd', bit: 'petal', colors: ['#ff9fb8', '#ffc46b', '#7ccf8c'], land: ['hills', '#b8e2b6', '#97d2a3'] },
  stars: { ground: '#0c1130', low: '#2d2868', bit: 'star', colors: WHITE, dark: true },
  mountain: { ground: '#25356a', low: '#a9749a', bit: 'star', colors: WHITE, land: ['peaks', '#4a4783', '#2f3870'], dark: true },
  treasure: { ground: '#f8ecce', low: '#efd8a3', bit: 'dot', colors: ['#b98d52'], land: ['waves', '#e6ca8f', '#dab873'] },
  bookshelf: { ground: '#163c32', low: '#24604e', bit: 'dot', colors: ['#ffe9a8'], dark: true },
  train: { ground: '#dcefff', low: '#fff1dc', bit: 'cloud', colors: WHITE, land: ['hills', '#bfe0bd', '#9acb9e'] },
  planets: { ground: '#110d2b', low: '#40216a', bit: 'star', colors: WHITE, dark: true },
  ocean: { ground: '#0b5688', low: '#08264e', bit: 'bubble', colors: ['#cdeeff'], land: ['waves', '#3f7f86', '#b89a63'], dark: true },
  lanterns: { ground: '#1c1040', low: '#7a2f4c', bit: 'lantern', colors: ['#ffc061'], land: ['roofs', '#35173c', '#1a0f33'], dark: true },
  piano: { ground: '#fff1e8', low: '#ffd5de', bit: 'note', colors: ['#ef7f45', '#17b897', '#8f6bf2', '#29a9e0'] },
  blossom: { ground: '#fff2f2', low: '#ffd8e0', bit: 'petal', colors: ['#ff8fab', '#ffb3c6'], land: ['hills', '#f4c3cc', '#e9aab6'] },
  balloons: { ground: '#dbf5f4', low: '#ade6e2', bit: 'cloud', colors: WHITE, land: ['hills', '#8bd0bf', '#68bba9'] },
  puzzle: { ground: '#281a52', low: '#44307c', bit: 'square', colors: ['#ffb84d', '#8f6bf2'], dark: true },
  number: { ground: '#fdeae2', low: '#f8cdbd', bit: 'bubble', colors: ['#c2391f'] },
  blocks: { ground: '#f0edff', low: '#d5e3ff', bit: 'square', colors: ['#8f6bf2', '#29a9e0', '#ee5d8c', '#f2b632'] },
  rings: { ground: '#f6f8fc', low: '#e3eaf6', bit: 'ring', colors: ['#ef7f45', '#17b897', '#8f6bf2', '#29a9e0', '#f2b632'] },
  terraces: { ground: '#ffedce', low: '#ffd8a3', bit: 'dot', colors: ['#e9a41f'], land: ['hills', '#f3c566', '#e5ac3a'] },
  bridge: { ground: '#dcf0f1', low: '#b9dde0', bit: 'cloud', colors: WHITE, land: ['waves', '#8fc6cd', '#6dadb6'] },
  desk: { ground: '#fff3cf', low: '#ffe29c', bit: 'dot', colors: ['#f2a93b', '#ef7f45'] },
  aurora: { ground: '#07152c', low: '#13405a', bit: 'star', colors: ['#ffffff', '#9ff3d0', '#c9b8ff'], land: ['peaks', '#0f3148', '#0a2637'], dark: true },
};

/** The page behind the city follows the hour, like the city itself. */
const CITY: Record<ReturnType<typeof skyNow>['hour'], Look> = {
  dawn: { ground: '#e8e9fb', low: '#ffdccd', bit: 'cloud', colors: WHITE, land: ['city', '#bcbbe0', '#9d9bcd'] },
  day: { ground: '#e3eeff', low: '#c8dfff', bit: 'cloud', colors: WHITE, land: ['city', '#b3ccf2', '#93b4ea'] },
  dusk: { ground: '#3a2460', low: '#b4607a', bit: 'star', colors: WHITE, land: ['city', '#4b2a5c', '#2f1c4f'], dark: true },
  night: { ground: '#0b1433', low: '#2a3f8a', bit: 'star', colors: WHITE, land: ['city', '#14245c', '#0a1230'], dark: true },
};

const LANDS: Record<Land, [string, string]> = {
  hills: [
    'M0 120C160 60 330 70 520 110S880 150 1070 96S1330 70 1440 96V200H0Z',
    'M0 160C200 120 380 130 600 158S1000 176 1180 146S1370 128 1440 140V200H0Z',
  ],
  waves: [
    'M0 126q90-34 180 0t180 0t180 0t180 0t180 0t180 0t180 0t180 0V200H0Z',
    'M0 164q60-22 120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0t120 0V200H0Z',
  ],
  peaks: [
    'M0 150L170 60L300 128L470 30L660 138L820 76L990 140L1180 44L1330 120L1440 80V200H0Z',
    'M0 180L140 122L260 168L420 112L560 172L760 126L900 176L1080 118L1260 170L1440 134V200H0Z',
  ],
  roofs: [
    'M0 150h90l24-34h60l24 34h110l24-52h70l24 52h120l24-30h60l24 30h130l24-56h76l24 56h120l24-34h60l24 34h110l24-44h64l24 44h136V200H0Z',
    'M0 176h160l20-24h70l20 24h200l20-30h90l20 30h230l20-22h80l20 22h200l20-28h90l20 28h150V200H0Z',
  ],
  city: [
    'M0 110h70V70h60v40h50V92h80V44h44v48h70v34h90V60h66v66h60V84h90v42h56V36h52v90h84V78h70v48h62V56h58v54h78V88h70v38h130V200H0Z',
    'M0 160h110v-28h64v28h120v-42h56v42h140v-24h90v24h130v-48h60v48h150v-30h80v30h140v-40h64v40h120v-22h76v22h40V200H0Z',
  ],
};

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
      <div ref={calm} className="page-scene" style={{ '--low': look.low } as CSSProperties} aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <i key={`${banner}-${index}`} className={`page-bit page-bit-${look.bit} page-${motion}`} style={{
            left: `${spread(index, 37) + 1}%`,
            top: `${spread(index, 53) + 1}%`,
            '--c': look.colors[index % look.colors.length],
            '--s': 0.6 + (spread(index, 29) % 9) / 10,
            '--i': index,
          } as CSSProperties}>{look.bit === 'note' ? (index % 2 ? '♪' : '♫') : null}</i>
        ))}
        {look.land && (
          <svg className="page-land" viewBox="0 0 1440 200" preserveAspectRatio="none" focusable="false">
            <path d={LANDS[look.land[0]][0]} fill={look.land[1]} />
            <path d={LANDS[look.land[0]][1]} fill={look.land[2]} />
          </svg>
        )}
      </div>
    </>
  );
}
