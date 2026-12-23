import { SubjectScene } from './SubjectScenes';
import type { CSSProperties, ReactNode } from 'react';

/** Style variables for the drawing animation in student.css. */
const order = (index: number) => ({ '--i': index }) as React.CSSProperties;
const nine = (draw: (index: number) => ReactNode) => Array.from({ length: 9 }, (_, index) => draw(index));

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
  { match: /kiểm thử|chất lượng/, color: '#0f766e', art: <SubjectScene scene="testing" /> },
  { match: /pháp luật|đạo đức/, color: '#9a3412', art: <SubjectScene scene="law" /> },
  { match: /đa phương tiện|truyền thông/, color: '#a21a58', art: <SubjectScene scene="media" /> },
  { match: /toán rời rạc/, color: '#4338ca', art: <SubjectScene scene="discrete" /> },
  { match: /mạng máy tính nâng cao/, color: '#036782', art: <SubjectScene scene="globe" /> },
  { match: /trí tuệ nhân tạo/, color: '#7927ac', art: <SubjectScene scene="robot" /> },
  { match: /toán|rời rạc|xác suất/, color: '#4338ca', art: graph },
  { match: /mạng/, color: '#1d4ed8', art: <SubjectScene scene="network" /> },
  { match: /dữ liệu/, color: '#0e7490', art: bars },
  { match: /lập trình|phần mềm/, color: '#334155', art: code },
];
const FALLBACK_COLORS = ['#1d4ed8', '#0f766e', '#a21a58', '#4338ca', '#9a3412'];

export function subjectLook(name: string, courseCode = ''): Look {
  const text = name.normalize('NFC').toLowerCase();
  const sum = [...courseCode].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return LOOKS.find((look) => look.match.test(text)) ?? { color: FALLBACK_COLORS[sum % FALLBACK_COLORS.length], art: pages };
}

/** The card, course outline and lesson share the same accent, independent of the welcome banner. */
export function subjectStyle(name: string, code?: string): CSSProperties {
  return { '--subject': subjectLook(name, code).color } as CSSProperties;
}

export function SubjectArt({ name, code: courseCode, wide, className = '' }: { name: string; code?: string; wide?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 300 180" preserveAspectRatio="xMidYMid meet" aria-hidden="true" fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" className={`subject-art ${wide ? 'subject-wide' : ''} ${className}`}>
      {subjectLook(name, courseCode).art}
    </svg>
  );
}
