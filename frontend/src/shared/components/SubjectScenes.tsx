import { useId } from 'react';
import type { Paint } from './AcademicScenes';

const palettes = {
  globe: ['#a0ffea', '#25cedb', '#0573a5'],
  discrete: ['#d6c6ff', '#9981ff', '#5044de'],
  robot: ['#ffc8ff', '#c882fb', '#7931da'],
  testing: ['#90ffdd', '#13d4a5', '#008d86'],
  law: ['#fff4ab', '#ffbb49', '#de631c'],
  network: ['#a4faff', '#35cafa', '#3665eb'],
  media: ['#ffbddd', '#ff65aa', '#b22377'],
};

type Scene = keyof typeof palettes | { draw: typeof Testing; shades: string[] };

function Testing({ white, accent, ink, gold }: Paint) {
  return <>
    <g transform="rotate(-7 139 90)">
      <g className="scene-main">
        <rect x="68" y="31" width="144" height="124" rx="16" fill="#037675" />
        <rect x="68" y="26" width="144" height="124" rx="16" fill={white} />
        <path d="M68 52V42q0-16 16-16h112q16 0 16 16v10Z" fill={ink} />
        {['#ff818c','#ffce65','#5aecc0'].map((fill,i) => <circle key={fill} cx={82+i*11} cy="39" r="3.4" fill={fill} />)}
        {[0,1,2].map(i => <g key={i} transform={`translate(82 ${63+i*26})`}>
          <rect width="19" height="19" rx="6" fill={accent} />
          <path className="art-line" style={{ animationDelay: `${340+i*135}ms` }} pathLength="1" d="m5 9 3 4 7-8" stroke="white" strokeWidth="2.6" />
          <path d={`M30 6h${[64,44,30][i]}`} stroke="#466681" strokeWidth="5" />
          <path d="M30 14h25" stroke="#aec8db" strokeWidth="4" />
        </g>)}
      </g>
    </g>
    <g className="scene-right">
      <path d="m216 119 29 30" stroke="#132949" strokeWidth="17" />
      <path d="m219 120 26 26" stroke={gold} strokeWidth="16" />
      <path d="m221 117 24 24" stroke="#fff3b1" strokeWidth="3"/>
      <circle cx="192" cy="102" r="38" fill={ink} />
      <circle cx="192" cy="99" r="33" fill={accent} stroke="#ecfffe" strokeWidth="4"/>
      <path d="m177 99 10 10 20-22" stroke="#fff" strokeWidth="8"/>
      <path d="M169 91q4-12 17-15" stroke="white" strokeOpacity=".65" strokeWidth="4"/>
    </g>
    <g transform="translate(48 55) rotate(-13)">
      <g className="scene-left"><rect x="-19" y="-15" width="38" height="30" rx="9" fill={gold} />
        <path d="m-8-4-5 4 5 4m16-8 5 4-5 4M2-7-2 7" stroke="#863815" strokeWidth="2.6"/></g>
    </g>
  </>;
}

function Law({ white, accent, ink, gold }: Paint) {
  return <>
    <g className="scene-main">
      <path d="M82 136h135q-7 9 0 19H82a9.5 9.5 0 0 1 0-19" fill={white} />
      <path d="M217 135H82a11 11 0 0 0 0 22h135" stroke="#4b2539" strokeWidth="6" />
      <path d="M101 145h99" stroke="#d6ac91" strokeWidth="2" />
      <path d="M181 137v30l8-6 8 6v-30" fill="#ed5050" />
      <rect x="85" y="115" width="135" height="18" rx="6" fill={ink}/>
      <path d="M97 117v14m6-14v14m98-14v14m6-14v14M129 124h44" stroke="#ffcf73" strokeWidth="3"/>
      <path d="M143 110 147 33h6l4 77" fill={gold}/>
      <rect x="127" y="105" width="46" height="10" rx="5" fill={gold}/>
      <path d="M150 19v20" stroke={gold} strokeWidth="8"/>
    </g>
    <g className="scene-beam">
      <path d="M70 49q40 0 80-13 40 13 80 13" stroke="#994614" strokeWidth="10"/>
      <path d="M70 46q40 0 80-13 40 13 80 13" stroke={gold} strokeWidth="9"/>
      {[72,228].map(x => <g key={x} transform={`translate(${x} 46)`}>
        <path d="M-29 48 0 0l29 48M0 0v47" stroke="#ffedbb" strokeWidth="2.3"/>
        <circle r="6" fill={accent} />
        <path d="M-33 46C-29 80 29 80 33 46Z" fill={gold}/>
        <path d="M-33 46h66" stroke="#fff6cf" strokeWidth="5"/>
      </g>)}
    </g>
    <circle cx="150" cy="34" r="13" fill={accent} stroke="#fff0b4" strokeWidth="2"/>
    <path d="m150 26 6 8-6 8-6-8Z" fill="#9a361e"/>
  </>;
}

function Network({ white, accent, ink }: Paint) {
  return <>
    <path className="scene-wire" d="M52 68v51q0 9 9 9h178q9 0 9-9V68M150 141v14" stroke="#9ffaff" strokeWidth="3" pathLength="1" />
    <g className="scene-main">
      {[108,73,38].map((y,i) => <g key={y} transform={`translate(91 ${y})`}>
        <g className="scene-rack" style={{animationDelay:`${100+i*125}ms`}}>
          <path d="M0 3 18-14q3-3 10-3h62q7 0 10 3l18 17Z" fill={accent}/>
          <rect y="-1" width="118" height="34" rx="10" fill={white} />
          <rect x="6" y="4" width="106" height="24" rx="7" fill={ink}/>
          <circle cx="21" cy="16" r="5" fill="#55ffcd"/>
          <circle cx="36" cy="16" r="4" fill="#ffd86a"/>
          {[0,1,2,3,4].map(j => <path key={j} d={`M${72+j*7} 12v8`} stroke="#86c7ff" strokeWidth="3"/>)}
        </g>
      </g>)}
    </g>
    {[52,248].map((x,i) => <g key={x} transform={`translate(${x} ${i ? 62 : 80})`}>
      <g className={i ? 'scene-right' : 'scene-left'}>
        <rect x="-24" y="-17" width="48" height="35" rx="7" fill={white}/>
        <rect x="-20" y="-13" width="40" height="26" rx="4" fill={accent}/>
        <path d="M-26 18h52" stroke="white" strokeWidth="5"/>
        <path d="M-10 0q10-10 20 0M-5 5q5-5 10 0M0 9h.1" stroke="#113c85" strokeWidth="3"/>
      </g>
    </g>)}
    {[52,150,248].map(x => <circle key={x} cx={x} cy={x===150?155:120} r="5.5" fill="#44f6cb" stroke="white" strokeWidth="2"/>)}
  </>;
}

function Media({ white, accent, ink, gold }: Paint) {
  return <>
    <g transform="rotate(-7 146 96)">
      <g className="scene-main">
        <rect x="80" y="62" width="138" height="92" rx="14" fill={ink}/>
        <rect x="80" y="58" width="138" height="91" rx="14" fill={white}/>
        <rect x="87" y="78" width="124" height="64" rx="9" fill={accent}/>
        <path d="M80 58h138v17H80z" fill={ink}/>
        <g className="scene-clap" transform="rotate(-10 80 58)">
          <rect x="80" y="39" width="138" height="19" rx="4" fill={ink}/>
          {[0,1,2,3,4].map(i=><path key={i} d={`M${86+26*i} 41h13l8 15H${94+26*i}Z`} fill={white}/>)}
        </g>
        {[0,1,2,3,4].map(i=><path key={i} d={`M${94+26*i} 60h13l-8 13H${86+26*i}Z`} fill={white}/>)}
        <circle cx="149" cy="110" r="25" fill="#89174f" opacity=".42"/>
        <path d="M141 96q0-4 4-2l21 13q4 3 0 6l-21 13q-4 2-4-2Z" fill="white"/>
      </g>
    </g>
    <g className="scene-left">
      <path d="M54 94V58l26-7v36M54 66l26-7" stroke="#ffda72" strokeWidth="6"/>
      <ellipse cx="46" cy="94" rx="11" ry="9" fill={gold}/><ellipse cx="72" cy="87" rx="11" ry="9" fill={gold}/>
    </g>
    <g transform="translate(225 116) rotate(13)">
      <g className="scene-right">
        <rect x="-29" y="-25" width="58" height="50" rx="10" fill={white}/>
        <rect x="-24" y="-20" width="48" height="40" rx="6" fill="#77dbfa"/>
        <circle cx="11" cy="-9" r="6" fill={gold}/>
        <path d="M-24 10-9-8 5 9l8-8 11 11v3q0 5-6 5h-36q-6 0-6-5Z" fill="#5363cd"/>
      </g>
    </g>
  </>;
}

function Globe({ white, ink, accent, gold }: Paint) {
  return <>
    <g className="scene-main">
      <circle cx="150" cy="89" r="67" fill={ink}/>
      <circle cx="150" cy="86" r="65" fill={accent} stroke={white} strokeWidth="4"/>
      <g transform="rotate(18 150 86)" stroke="#ecffff" strokeWidth="2" opacity=".72">
        <ellipse cx="150" cy="86" rx="33" ry="64"/>
        <path d="M150 22v128M86 86h128M97 50q53 24 106 0M97 122q53-24 106 0"/>
      </g>
      <path d="M100 77q9-33 41-40" stroke="white" strokeWidth="6" opacity=".55"/>
    </g>
    <g transform="rotate(-20 150 89)">
      <path className="scene-wire" pathLength="1" d="M91 65C-75 107 276 157 269 89Q267 74 210 65" stroke="#ffec9a" strokeWidth="4"/>
    </g>
    <path className="scene-wire" pathLength="1" d="M58 63Q128-4 185 84Q232 72 241 123" stroke="white" strokeWidth="2.8" strokeDasharray="5 6"/>
    {[[58,63],[185,84],[241,123]].map(([x,y],i) =>
      <g key={x} transform={`translate(${x} ${y})`}>
        <g className="scene-star" style={{ animationDelay: `${220+i*225}ms` }}>
          <circle r="16" fill="#fff" opacity=".3"/>
          <circle r="10" fill={gold} stroke="white" strokeWidth="3"/>
        </g>
      </g>)}
    <g className="scene-packet">
      <path d="M203 42l43-20-13 42-10-14Z" fill={white}/>
      <path d="m223 50 23-28-18 34-9 6Z" fill="#81b9e7"/>
    </g>
  </>;
}

function Discrete({ white, ink, accent, gold }: Paint) {
  const vertices = [[150,22],[210,51],[210,119],[150,150],[90,119],[90,51],[150,82]];
  return <>
    <g className="scene-main">
      <path d="M90 51 150 22 210 51 150 82Z" fill={white} opacity=".8"/>
      <path d="M90 51 150 82V150L90 119Z" fill={accent}/>
      <path d="M210 51 150 82V150L210 119Z" fill={ink}/>
      <path d="M90 51 210 119M210 51 90 119" stroke="#b8e8ff" strokeWidth="2" strokeDasharray="4 5" opacity=".8"/>
      <path className="scene-wire" pathLength="1" d="M150 150 90 119V51L150 22 210 51V119L150 150V82L90 51M150 82 210 51" stroke="white" strokeWidth="4"/>
      {vertices.map(([x,y],i) =>
        <circle key={i} className="scene-star" style={{ animationDelay: `${170+i*85}ms` }}
          cx={x} cy={y} r={i===6?13:9} fill={i%2 ? accent : gold} stroke="white" strokeWidth="3"/>)}
    </g>
    <g transform="translate(49 90) rotate(-12)">
      <g className="scene-left">
        <rect x="-22" y="-23" width="44" height="46" rx="12" fill={white}/>
        <path d="M-3-11c-10 0 0 11-11 11 11 0 1 11 11 11M3-11c10 0 0 11 11 11C3 0 13 11 3 11" stroke="#4338ca" strokeWidth="3.4"/>
      </g>
    </g>
    <g transform="translate(249 73) rotate(12)">
      <g className="scene-right">
        <rect x="-22" y="-23" width="44" height="46" rx="12" fill={gold}/>
        <path d="M9-8v-4H-9L1 0-9 12H9V8" stroke="#673218" strokeWidth="4"/>
      </g>
    </g>
  </>;
}

function Robot({ white, ink, accent, gold }: Paint) {
  return <>
    <path className="scene-wire" d="M104 96H62L40 74M196 96H238L260 74M101 112H71L53 130M199 112H229L247 130" pathLength="1" stroke="#e3d6ff" strokeWidth="3"/>
    {[[40,74],[53,130],[260,74],[247,130]].map(([x,y],i) =>
      <circle key={x} className="scene-star" style={{ animationDelay: `${380+i*90}ms` }}
        cx={x} cy={y} r="7" fill={gold} stroke="white" strokeWidth="2"/>)}
    <g className="scene-main">
      <path d="M150 28v28" stroke="#e4eaff" strokeWidth="7"/>
      <circle cx="150" cy="25" r="10" fill={gold} stroke="#fff7c7" strokeWidth="3"/>
      <rect x="65" y="76" width="170" height="44" rx="15" fill={accent} stroke="#eedfff" strokeWidth="3"/>
      <rect x="78" y="49" width="144" height="101" rx="41" fill={accent}/>
      <rect x="78" y="43" width="144" height="100" rx="41" fill={white}/>
      <rect x="91" y="57" width="118" height="74" rx="31" fill={ink}/>
      <path d="M105 78q5-10 16-11" stroke="#7d91bd" strokeWidth="4"/>
      <g className="scene-eyes">
        {[125,175].map(x => <g key={x}>
          <rect x={x-7} y="79" width="14" height="24" rx="7" fill="#5eefe9"/>
          <circle cx={x-2} cy="85" r="3" fill="white"/>
        </g>)}
      </g>
      <path d="M140 109q10 12 20 0" stroke="#89ffed" strokeWidth="4"/>
      <path d="M108 106h6m72 0h6" stroke="#ff99be" strokeWidth="5"/>
    </g>
    <g transform="translate(221 45) rotate(10)">
      <g className="scene-right">
        <path d="M-12-16h26q9 0 9 9V7q0 9-9 9H-5l-11 9v-9q-7-1-7-9V-7q0-9 11-9" fill={gold}/>
        <path d="M0-11Q1-1 11 0 1 1 0 11-1 1-11 0-1-1 0-11" fill="white"/>
      </g>
    </g>
  </>;
}

const scenes = { globe: Globe, discrete: Discrete, robot: Robot, testing: Testing, law: Law, network: Network, media: Media };

export function SubjectScene({ scene }: { scene: Scene }) {
  const id = useId();
  const Drawing = typeof scene === 'string' ? scenes[scene] : scene.draw;
  const gradients = {
    white: ['#fff', '#f7fcff', '#c2def4'], ink: ['#374c77', '#20345b', '#101b39'],
    gold: ['#fff5ae','#ffcd56','#ec801b'], accent: typeof scene === 'string' ? palettes[scene] : scene.shades,
  };
  const paint = (key: keyof Paint) => `url(#${id}-${key})`;
  return <g stroke="none">
    <defs>
      {Object.entries(gradients).map(([key, colors]) => <linearGradient key={key} id={`${id}-${key}`} x2="35%" y2="100%">
        {colors.map((color,i) => <stop key={i} offset={i/2} stopColor={color}/>)}
      </linearGradient>)}
    </defs>
    <ellipse cx="150" cy="161" rx="83" ry="7" fill="#071633" opacity=".17"/>
    <g className="scene-object">
      <Drawing white={paint('white')} ink={paint('ink')} accent={paint('accent')} gold={paint('gold')} />
    </g>
    {[[39,36,6],[263,26,7],[264,99,4],[67,141,5],[232,158,4],[107,15,3]].map(([x,y,r],i) =>
      <g key={i} transform={`translate(${x} ${y}) scale(${r})`}>
        <path className="scene-star" style={{animationDelay:`${320+i*60}ms`}} fill={i%2?'#ffed9c':'white'} d="M0-1Q.12-.12 1 0 .12.12 0 1-.12.12-1 0-.12-.12 0-1"/>
      </g>)}
  </g>;
}
