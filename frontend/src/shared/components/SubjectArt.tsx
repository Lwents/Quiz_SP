import type { ReactNode } from 'react';

/** Style variables for the drawing animation in student.css. */
const order = (index: number) => ({ '--i': index }) as React.CSSProperties;
const nine = (draw: (index: number) => ReactNode) => Array.from({ length: 9 }, (_, index) => draw(index));

// Every picture is drawn in white on the course colour, inside a 300 x 280 box, centred on 150, 92.
const ticks = nine((i) => (
  <path key={i} className="art-line" style={order(i)} pathLength={1} d={`M${65 + (i % 3) * 63} ${46 + Math.floor(i / 3) * 48}l14 14 28-30`} strokeWidth="11" strokeOpacity={i > 6 ? 0.35 : 1} />
));
const scales = (
  <>
    <path className="art-line" style={order(0)} pathLength={1} d="M150 14v164M104 178h92" strokeWidth="11" />
    <path className="art-line" style={order(2)} pathLength={1} d="M66 48h168" strokeWidth="11" />
    <path className="art-line" style={order(4)} pathLength={1} d="M68 48 34 112M68 48l34 64M232 48l-34 64M232 48l34 64" strokeWidth="4" />
    <path className="art-dot" style={order(6)} d="M30 112a38 38 0 0 0 76 0zM194 112a38 38 0 0 0 76 0z" fill="#fff" stroke="none" />
  </>
);
const waves = nine((i) => (
  <path key={i} className="art-line" style={order(i)} pathLength={1} d={`M-20 ${20 + i * 23}Q75 ${-60 + i * 33} 150 ${34 + i * 21}T320 ${10 + i * 25}`} strokeWidth="8" strokeOpacity={0.25 + i * 0.08} />
));
const graph = nine((i) => {
  const at = (step: number) => [150 + Math.cos(step * 0.698) * 80, 92 + Math.sin(step * 0.698) * 76];
  const [x, y] = at(i);
  const [toX, toY] = at((i * 4) % 9);
  return (
    <g key={i}>
      <path className="art-line" style={order(i)} pathLength={1} d={`M${x} ${y}L${toX} ${toY}`} strokeWidth="4" strokeOpacity=".55" />
      <circle className="art-dot" style={order(i)} cx={x} cy={y} r="11" fill="#fff" stroke="none" />
    </g>
  );
});
const signal = nine((i) => (
  <circle key={i} className="art-dot" style={order(i)} cx="150" cy="92" r={16 + i * 24} strokeWidth={11 - i} strokeOpacity={0.95 - i * 0.095} />
));
const bars = nine((i) => (
  <rect key={i} className="art-bar" style={order(i)} x={16 + i * 31} y={150 - Math.sin(i * 0.8 + 0.4) ** 2 * 126} width="21" height="300" rx="10" fill="#fff" fillOpacity={0.35 + i * 0.07} stroke="none" />
));
const code = nine((i) => {
  const [indent, length] = [[0, 90], [26, 120], [26, 70], [52, 130], [52, 84], [26, 104], [0, 60], [0, 132], [26, 88]][i];
  return <path key={i} className="art-line" style={order(i)} pathLength={1} d={`M${54 + indent} ${18 + i * 23}h${length}`} strokeWidth="11" strokeOpacity={i % 3 ? 0.55 : 1} />;
});
const pages = nine((i) => (
  <rect key={i} className="art-dot" style={order(i)} x={132 - i * 21} y={74 - i * 21} width={36 + i * 42} height={36 + i * 42} rx={10 + i * 3} strokeWidth={10 - i} strokeOpacity={0.95 - i * 0.095} transform="rotate(12 150 92)" />
));

type Look = { color: string; art: ReactNode };
/** Picture and colour follow the course, so it looks the same on every page. */
const LOOKS: (Look & { match: RegExp })[] = [
  { match: /kiểm thử|chất lượng/, color: '#0f766e', art: ticks },
  { match: /pháp luật|đạo đức/, color: '#9a3412', art: scales },
  { match: /đa phương tiện|truyền thông/, color: '#a21a58', art: waves },
  { match: /toán|rời rạc|xác suất/, color: '#4338ca', art: graph },
  { match: /mạng/, color: '#1d4ed8', art: signal },
  { match: /dữ liệu/, color: '#0e7490', art: bars },
  { match: /lập trình|phần mềm/, color: '#334155', art: code },
];
const FALLBACK_COLORS = ['#1d4ed8', '#0f766e', '#a21a58', '#4338ca', '#9a3412'];

export function subjectLook(name: string, courseCode = ''): Look {
  const text = name.normalize('NFC').toLowerCase();
  const sum = [...courseCode].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return LOOKS.find((look) => look.match.test(text)) ?? { color: FALLBACK_COLORS[sum % FALLBACK_COLORS.length], art: pages };
}

/** `wide` is for banners: the picture fills them. Otherwise it leaves room for a label below. */
export function SubjectArt({ name, code: courseCode, wide, className = '' }: { name: string; code?: string; wide?: boolean; className?: string }) {
  return (
    <svg viewBox={wide ? '0 0 300 184' : '0 0 300 280'} preserveAspectRatio={wide ? 'xMidYMid slice' : 'xMidYMin slice'} aria-hidden="true" fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" className={`subject-art ${className}`}>
      {subjectLook(name, courseCode).art}
    </svg>
  );
}
