import { useState, type Ref } from 'react';
import { ChevronDown, CircleDashed, Clock3, FlipVertical2, Hourglass, Timer } from 'lucide-react';
import { useAuthStore } from '../../../shared/stores/authStore';
import './examClock.css';

const styles = [
  { id: 'hands', name: 'Kim 24 giờ', title: 'Đồng hồ kim 24 giờ', icon: Clock3 },
  { id: 'rings', name: 'Vòng tròn', title: 'Vòng tròn', icon: CircleDashed },
  { id: 'flip', name: 'Số lật', title: 'Đồng hồ số lật', icon: FlipVertical2 },
  { id: 'digital', name: 'Điện tử', title: 'Đồng hồ điện tử', icon: Timer },
  { id: 'sand', name: 'Đồng hồ cát', title: 'Đồng hồ cát', icon: Hourglass },
] as const;

type Style = typeof styles[number]['id'];
type Unit = { label: string; value: number };
const pad = (value: number) => String(value).padStart(2, '0');

function savedStyle(key: string): Style {
  try {
    const saved = localStorage.getItem(key);
    return styles.find(style => style.id === saved)?.id ?? 'hands';
  } catch {
    return 'hands';
  }
}

function Dial({ hours, minutes, seconds }: { hours: number; minutes: number; seconds: number }) {
  const minute = minutes + seconds / 60;
  return (
    <svg className="exam-dial" viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="59" fill="#122344" stroke="#fffcf1" strokeWidth="2" />
      <circle cx="60" cy="60" r="55" stroke="#516588" />
      {Array.from({ length: 60 }, (_, i) => (
        <path key={i} d={i % 5 ? 'M60 9v2' : 'M60 9v5'} transform={`rotate(${i * 6} 60 60)`}
          stroke={i % 5 ? '#899bbb' : '#ffe2a0'} strokeWidth={i % 5 ? 1 : 2} strokeLinecap="round" />
      ))}
      <g fill="#e1e9fe" fontSize="10" fontWeight="700" textAnchor="middle">
        <text x="60" y="26">00</text><text x="98" y="64">06</text>
        <text x="60" y="102">12</text><text x="22" y="64">18</text>
      </g>
      <g strokeLinecap="round">
        <path d="M60 60V36" stroke="white" strokeWidth="5" transform={`rotate(${(hours + minute / 60) * 15} 60 60)`} />
        <path d="M60 60V20" stroke="white" strokeWidth="3" transform={`rotate(${minute * 6} 60 60)`} />
        <path d="M60 70V13" stroke="#ffca3d" strokeWidth="1.8" transform={`rotate(${seconds * 6} 60 60)`} />
      </g>
      <circle cx="60" cy="60" r="4" fill="#ffca3d" stroke="#101f39" />
    </svg>
  );
}

// The glass empties once a minute. Scale the triangle by the square root to preserve area.
function SandGlass({ seconds }: { seconds: number }) {
  const remaining = seconds / 60;
  const top = 31 * Math.sqrt(remaining);
  return (
    <svg className="exam-dial" viewBox="0 0 120 120" fill="none">
      <ellipse cx="60" cy="111" rx="46" ry="5" fill="#bb6b22" opacity=".24" />
      <path d="M28 14H92C92 42 67 48 65 60C67 72 92 78 92 106H28C28 78 53 72 55 60C53 48 28 42 28 14Z"
        fill="#142641" stroke="#0f1930" strokeWidth="4" />
      <path d={`M60 57 l${-top * .78} ${-top} h${top * 1.56} Z`} fill="#ffe8a1" />
      <path d={`M36 99 L${60 - top * .78} ${68 + top} H${60 + top * .78} L84 99 Z`} fill="#ffd565" />
      <path d="M60 58v39" stroke="#ffda72" strokeWidth="2" strokeLinecap="round" strokeDasharray="1 5" className="exam-grains" />
      <path d="M35 21Q37 34 48 42M35 96Q37 85 48 77" stroke="white" opacity=".55" strokeWidth="3" strokeLinecap="round" />
      <path d="M21 12H99M21 107H99" stroke="#0f1930" strokeWidth="10" strokeLinecap="round" />
      <path d="M25 10H95M25 105H95" stroke="#435575" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Rings({ units }: { units: Unit[] }) {
  return units.map(({ label, value }, i) => {
    const fraction = i === 0 ? (value ? 1 : 0) : value / (i === 1 ? 24 : 60);
    return (
      <div className="exam-ring" data-long={value > 99} key={label}>
        <svg viewBox="0 0 84 84" fill="none" strokeWidth="5">
          <circle cx="42" cy="42" r="38" stroke="#0f193021" />
          <circle cx="42" cy="42" r="38" stroke="currentColor" pathLength="1" strokeDasharray={`${fraction} 1`}
            strokeLinecap="round" transform="rotate(-90 42 42)" />
        </svg>
        <strong>{pad(value)}</strong><small>{label}</small>
      </div>
    );
  });
}

const segments = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
const strokes = ['M4 2h12', 'M18 4v11', 'M18 19v11', 'M4 32h12', 'M2 19v11', 'M2 4v11', 'M4 17h12'];

function DigitalNumber({ value }: { value: number }) {
  const digits = pad(value);
  return (
    <svg viewBox={`0 0 ${digits.length * 24 - 4} 34`} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
      {[...digits].map((digit, i) => (
        <g key={i} transform={`translate(${24 * i} 0)`}>
          {strokes.map((path, j) => <path key={path} d={path} opacity={segments[Number(digit)].includes('abcdefg'[j]) ? 1 : .09} />)}
        </g>
      ))}
    </svg>
  );
}

function Face({ style, units }: { style: Style; units: Unit[] }) {
  const [days, hours, minutes, seconds] = units.map(unit => unit.value);
  if (style === 'hands' || style === 'sand') {
    return (
      <>
        {style === 'hands'
          ? <Dial hours={hours} minutes={minutes} seconds={seconds} />
          : <SandGlass seconds={seconds} />}
        <div className="exam-readout">
          <span>{days ? `Còn ${days} ngày` : 'Còn lại'}</span>
          <div className="exam-digits">
            {units.slice(1).map(({ label, value }) => (
              <div key={label}><strong>{pad(value)}</strong><small>{label}</small></div>
            ))}
          </div>
        </div>
      </>
    );
  }
  if (style === 'rings') return <Rings units={units} />;
  return units.map(({ label, value }) => (
    <div key={label}>
      {style === 'flip'
        ? <div className="exam-tile" data-long={value > 99}><strong key={value}>{pad(value)}</strong></div>
        : <DigitalNumber value={value} />}
      <small>{label}</small>
    </div>
  ));
}

export function ExamClock({ units, spoken, timerRef }: { units: Unit[]; spoken: string; timerRef: Ref<HTMLDivElement> }) {
  const storageKey = useAuthStore(state => 'exam-clock:' + state.user?.id);
  const [style, setStyle] = useState<Style>(() => savedStyle(storageKey));
  const choose = (next: Style) => {
    setStyle(next);
    try { localStorage.setItem(storageKey, next); } catch { /* Keep the selection for this view. */ }
  };
  const { icon: Icon, name } = styles.find(item => item.id === style)!;
  return (
    <div className="exam-clock">
      <label className="exam-clock-picker">
        <Icon size={17} aria-hidden /> <span>{name}</span> <ChevronDown size={15} aria-hidden />
        <select aria-label="Kiểu đồng hồ đếm ngược" value={style} onChange={event => choose(event.target.value as Style)}>
          {styles.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <div ref={timerRef} role="timer" aria-label={spoken}>
        <div aria-hidden="true" key={style} className={`exam-face exam-face-${style}`}>
          <Face style={style} units={units} />
        </div>
      </div>
    </div>
  );
}
