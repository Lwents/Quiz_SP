import './studyCity.css';
import type { CSSProperties } from 'react';
import type { BannerCourse } from './progress';

const HOURS = [[5, 'dawn'], [8, 'day'], [17, 'dusk'], [18.5, 'night']] as const;

/** The sky outside right now. `at` is how far the sun or the moon has travelled. */
export function skyNow() {
  const now = new Date();
  const time = now.getHours() + now.getMinutes() / 60;
  const hour = ([...HOURS].reverse().find(([from]) => time >= from) ?? HOURS[HOURS.length - 1])[1];
  return { hour, at: hour === 'night' ? ((time - 18.5 + 24) % 24) / 10.5 : (time - 5) / 13.5 };
}

const STARS = [[8, 12], [21, 78], [34, 9], [44, 30], [52, 14], [61, 34], [68, 10], [77, 22], [85, 8], [93, 28], [97, 12]];

export function Sky({ hour, at }: ReturnType<typeof skyNow>) {
  return (
    <>
      <span className="city-orb" style={{ '--at': at } as CSSProperties} />
      {hour === 'night'
        ? STARS.map(([left, top], index) => <i key={left} className="city-star" style={{ left: `${left}%`, top: `${top}%`, '--i': index } as CSSProperties} />)
        : [[56, 16], [82, 30]].map(([left, top]) => <i key={left} className="city-cloud" style={{ left: `${left}%`, top: `${top}%` }} />)}
    </>
  );
}

const CELL = { width: 19, height: 23 };
const PAD = 9;
const BASE = 26;
const GAP = 13;
const ROOF = 62;
/** Trees and lamps need a little room on both sides. */
const EDGE = 34;

type Building = { course: BannerCourse; columns: number; width: number; height: number };

function plan(course: BannerCourse): Building {
  const lessons = course.lessons.length;
  const columns = Math.max(2, Math.round(Math.sqrt(lessons * 0.8)));
  return { course, columns, width: columns * CELL.width + PAD * 2, height: Math.ceil(lessons / columns) * CELL.height + BASE + PAD };
}

/** Tallest in the middle and lower ones to both sides, like a real skyline. */
const skyline = (buildings: Building[]) =>
  [...buildings].sort((a, b) => b.height - a.height).reduce<Building[]>((row, building, index) => (index % 2 ? [...row, building] : [building, ...row]), []);

function Roof({ kind, width }: { kind: number; width: number }) {
  const middle = width / 2;
  if (kind === 0) return <path className="city-trim" d={`M-3 0L${middle} -24L${width + 3} 0Z`} />;
  if (kind === 1) return <><rect className="city-trim" x="-3" y="-6" width={width + 6} height="7" rx="2" /><path className="city-mast" d={`M${middle} -6V-34M${middle - 7} -22h14`} /><circle className="city-beacon" cx={middle} cy="-36" r="2.6" /></>;
  if (kind === 2) return <><path className="city-trim" d={`M${middle - 17} -4a17 17 0 0 1 34 0Z`} /><rect className="city-trim" x="-3" y="-5" width={width + 6} height="6" rx="2" /></>;
  return <><rect className="city-trim" x={middle - 13} y="-12" width="26" height="13" rx="2" /><rect className="city-trim" x="-3" y="-4" width={width + 6} height="5" rx="2" /></>;
}

/** The house cat, keeping an eye on the city from the highest roof. */
const Cat = ({ x }: { x: number }) => (
  <g transform={`translate(${x} -5)`} stroke="#6b4a37" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
    <path className="city-tail" d="M11 -3C22 -2 21 11 16 17" fill="none" stroke="#6b4a37" strokeWidth="6.4" />
    <path className="city-tail" d="M11 -3C22 -2 21 11 16 17" fill="none" stroke="#f3b56c" strokeWidth="4" />
    <path d="M-11 0C-13 -14 -7 -21 0 -21S13 -14 11 0Z" fill="#f7c68a" />
    <path d="M-5 0C-6 -9 -3 -13 0 -13S6 -9 5 0Z" fill="#fff4e3" stroke="none" />
    <path d="M-11.5 -29L-11 -41L-4 -36H4L11 -41L11.5 -29C11.5 -21 6 -17.5 0 -17.500S-11.5 -21 -11.5 -29Z" fill="#f7c68a" />
    <path d="M-2.5 -35V-32M0 -35.500V-31.500M2.5 -35V-32" stroke="#dc9348" />
    <g className="city-eyes" fill="#3c2a20" stroke="none"><circle cx="-4.6" cy="-27" r="1.7" /><circle cx="4.6" cy="-27" r="1.7" /></g>
    <path d="M-2 -23.500Q-1 -22 0 -23.500Q1 -22 2 -23.5" fill="none" strokeWidth="1.2" />
  </g>
);

/** Every course is a building and every lesson a window that lights up once it is finished. Decoration: the cards below hold the same facts. */
export function StudyCity({ courses, onHover, onPick }: {
  courses: BannerCourse[];
  onHover?: (course: BannerCourse | null) => void;
  onPick?: (course: BannerCourse) => void;
}) {
  const row = skyline(courses.map(plan));
  if (row.length === 0) return null;
  const width = row.reduce((sum, building) => sum + building.width, GAP * (row.length - 1)) + EDGE * 2;
  const height = Math.max(...row.map((building) => building.height)) + ROOF;
  const tallest = row.reduce((best, building) => (building.height > best.height ? building : best));
  let x = EDGE;

  return (
    <div className="city-view"><svg className="city" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      {row.map((building, index) => {
        const left = x;
        x += building.width + GAP;
        const { course, columns } = building;
        let order = 0;
        return (
          <g key={course.id} transform={`translate(${left} ${height - building.height})`}>
            <g className="city-building" style={{ '--i': index, '--subject': course.color } as CSSProperties}
              onPointerEnter={(event) => { if (event.pointerType === 'mouse') onHover?.(course); }} onPointerLeave={() => onHover?.(null)} onClick={() => onPick?.(course)}>
              {building === tallest ? <><rect className="city-trim" x="-3" y="-5" width={building.width + 6} height="6" rx="2" /><Cat x={building.width / 2} /></> : <Roof kind={index % 4} width={building.width} />}
              <rect className="city-wall" width={building.width} height={building.height + 2} rx="3" />
              <rect className="city-shade" x={building.width * 0.72} width={building.width * 0.28} height={building.height + 2} rx="3" />
              <path className="city-door" d={`M${building.width / 2 - 7} ${building.height + 2}v-15a7 7 0 0 1 14 0v15Z`} />
              {course.lessons.map((finished, at) => {
                // The first lesson is on the lowest floor, so a course fills up from the street.
                const wx = PAD + (at % columns) * CELL.width + 3.5;
                const wy = building.height - BASE - (Math.floor(at / columns) + 1) * CELL.height + 5;
                return finished ? (
                  <g key={at} className="city-light" style={{ '--n': Math.min(order++, 24) } as CSSProperties}>
                    <rect x={wx - 3} y={wy - 3} width="18" height="21" rx="6" fill="#ffc24d" fillOpacity=".28" />
                    <rect x={wx} y={wy} width="12" height="15" rx="2.5" fill="#ffd27a" />
                    <path d={`M${wx} ${wy + 7.5}h12M${wx + 6} ${wy}v15`} stroke="#c97b16" strokeOpacity=".5" />
                  </g>
                ) : <rect key={at} className="city-glass" x={wx} y={wy} width="12" height="15" rx="2.5" />;
              })}
            </g>
          </g>
        );
      })}
      {[10, width - 12].map((at, index) => (
        <g key={at} transform={`translate(${at} ${height})`}>
          <path className="city-trunk" d="M0 0V-20" />
          <g className="city-tree" style={{ '--i': index } as CSSProperties}><circle cy="-30" r="13" /><circle cx="-7" cy="-20" r="9" /><circle cx="7" cy="-20" r="9" /></g>
        </g>
      ))}
    </svg></div>
  );
}
