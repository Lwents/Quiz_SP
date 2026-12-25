export type Paint = { white: string; accent: string; ink: string; gold: string };

function Book({ ink, white }: Paint) {
  return <g>
    <path d="M62 105q50-9 88 10 38-19 88-10v45q-48-6-80 9h-16q-32-15-80-9Z" fill={ink}/>
    <path d="M68 99q48-5 82 16 34-21 82-16v46q-44-6-82 10-38-16-82-10Z" fill="#9abadd"/>
    {[1,-1].map(d => <g key={d} transform={`translate(150 0) scale(${d} 1)`}>
      <path d="M0 115Q35 89 77 91v48q-40-3-77 16" fill={white}/>
      <path d="M8 125q26-15 58-16M8 135q22-12 47-13" stroke="#91b7d6" strokeWidth="3"/>
    </g>)}
    <path d="M150 116v37" stroke="#95b3cd" strokeWidth="3"/>
    <path d="M94 138v24l8-6 8 5v-22Z" fill="#fa5862"/>
  </g>;
}

export function Community({ white, accent, gold, ink }: Paint) {
  return <>
    <g className="scene-main">
      <circle cx="150" cy="83" r="62" fill={accent} stroke={white} strokeWidth="4"/>
      <g stroke="white" strokeOpacity=".6" strokeWidth="2.5">
        <ellipse cx="150" cy="83" rx="33" ry="60"/>
        <path d="M90 83h120M102 48q48 24 96 0M150 22v51"/>
      </g>
      <path d="M99 62q9-22 29-28" stroke="white" strokeWidth="6" opacity=".65"/>
    </g>
    <path className="scene-wire" pathLength="1" d="M85 64Q34 73 56 99T238 97Q265 71 215 64" stroke="#ffe299" strokeWidth="4"/>
    {[92,208,150].map((x,i) => <g key={x} transform={`translate(${x} ${i===2?96:98}) scale(${i===2?1.2:.88})`}>
      <g className={['scene-left','scene-right','scene-main'][i]}>
        <path d="M-34 40a34 30 0 0 1 68 0q0 10-10 10h-48q-10 0-10-10" fill={ink}/>
        <path d="M-34 35a34 30 0 0 1 68 0q0 10-10 10h-48q-10 0-10-10" fill={[white,gold,ink][i]}/>
        <circle r="21" fill={[gold,white,gold][i]} stroke="#fff6db" strokeWidth="3"/>
        <path d="M-12-6q3-7 10-7" stroke="white" strokeWidth="4" opacity=".7"/>
        {i===2 && <path d="M0 37C-22 23-7 17 0 24 7 17 22 23 0 37" fill="#ff7984"/>}
      </g>
    </g>)}
  </>;
}

export function Education(p: Paint) {
  return <>
    <circle className="scene-right" cx="198" cy="51" r="25" fill={p.gold}/>
    <g className="scene-main"><Book {...p}/></g>
    <g className="scene-left">
      <path d="M150 120Q143 68 174 49" stroke="#154b60" strokeWidth="8"/>
      <path d="M150 120Q143 68 174 49" stroke="#83f6c3" strokeWidth="5"/>
      <path d="M148 93Q89 105 81 49Q143 38 148 93" fill={p.accent} stroke="#ceffef" strokeWidth="3"/>
      <path d="M157 74Q146 24 209 19Q212 69 157 74" fill={p.accent} stroke="#ceffef" strokeWidth="3"/>
      <path d="M146 92 100 62M158 72l35-38" stroke="#e0fff6" strokeWidth="3.5"/>
    </g>
  </>;
}

export function Pedagogy({ white, ink, gold, accent }: Paint) {
  return <>
    <g className="scene-main">
      <path d="M93 56v35q57 41 114 0V56" fill={ink}/>
      <path d="M98 82q52 34 104 0" stroke={accent} strokeWidth="6"/>
      <path d="M49 55 149 19 251 55 149 91Z" fill={ink} stroke="#bdddff" strokeWidth="3"/>
      <path d="M58 55 149 23 242 55 149 80Z" fill={accent}/>
      <path d="m150 53 78 13v39" stroke="#ffe997" strokeWidth="4"/>
      <ellipse cx="150" cy="53" rx="11" ry="6" fill={gold}/>
    </g>
    <g className="scene-right">
      <path d="M220 115q0-23 8-23t8 23Z" fill={gold}/><circle cx="228" cy="93" r="6" fill={gold}/>
    </g>
    <g transform="translate(0 -4) rotate(-9 143 132)">
      <g className="scene-left">
        <rect x="71" y="113" width="140" height="37" rx="18" fill={white}/>
        <ellipse cx="84" cy="132" rx="11" ry="17" fill="#88addb" stroke="white" strokeWidth="3"/>
        <ellipse cx="85" cy="132" rx="5" ry="10" fill={ink}/>
        <path d="M134 113h18v38h-18Z" fill="#ec4559"/>
        <path d="m137 135-14 26 12-4 6 8 4-26 9 24 6-10 11 3-20-24" fill="#ff5568"/>
        <circle cx="144" cy="135" r="12" fill={gold} stroke="#fff3ba" strokeWidth="2"/>
      </g>
    </g>
  </>;
}

export function Economy({ gold, accent, white, ink }: Paint) {
  return <>
    <g className="scene-main">
      <rect x="68" y="143" width="170" height="12" rx="6" fill={ink}/>
      {[49,73,105].map((h,i) => <g key={h} transform={`translate(${87+i*48} ${143-h})`}>
        <rect width="34" height={h} rx="6" fill={i===1?white:accent}/>
        <path d={`M6 6v${h-13}`} stroke="white" strokeWidth="3" opacity=".45"/>
      </g>)}
    </g>
    <g className="scene-right" stroke="#ffed99" strokeWidth="7">
      <path className="scene-wire" pathLength="1" d="M63 78 116 40 146 54 206 17"/>
      <path d="m181 16 26 1-9 23"/>
    </g>
    <g className="scene-left">
      <circle cx="86" cy="118" r="40" fill="#b44c16"/>
      <circle cx="86" cy="113" r="40" fill={gold} stroke="#fff5b5" strokeWidth="3"/>
      <circle cx="86" cy="113" r="30" stroke="#d17820" strokeWidth="3"/>
      <path d="M95 94v37m-19-31h26" stroke="#ac4c16" strokeWidth="5"/>
      <circle cx="85" cy="119" r="10" stroke="#ac4c16" strokeWidth="5"/>
    </g>
  </>;
}

export function Teaching({ ink, gold, white, accent }: Paint) {
  return <>
    <g className="scene-main">
      <path d="m102 124-14 33m109-33 14 33" stroke="#743c26" strokeWidth="12"/>
      <rect x="55" y="26" width="190" height="111" rx="13" fill={gold}/>
      <rect x="63" y="34" width="174" height="95" rx="7" fill={ink}/>
      <path d="M53 134h194" stroke="#ffe2a4" strokeWidth="9"/>
      <rect x="169" y="119" width="36" height="10" rx="3" fill={accent}/>
      <path d="M84 56h54M84 71h40M84 86h48" stroke="white" strokeWidth="5"/>
      <path d="M163 99 188 51 216 99Z" stroke="#73efde" strokeWidth="4"/>
      <path d="M163 98h11v-9" stroke="#73efde" strokeWidth="2"/>
    </g>
    <g transform="translate(115 122) rotate(-29)">
      <g className="scene-left">
        <rect x="-63" y="-10" width="106" height="21" rx="5" fill={gold}/>
        <rect x="-67" y="-10" width="18" height="21" rx="5" fill="#ff7788"/>
        <rect x="-51" y="-10" width="7" height="21" fill={white}/>
        <path d="M42-10 67 0 42 11Z" fill="#ffe7c8"/><path d="M57-4 67 0 57 4Z" fill={ink}/>
      </g>
    </g>
  </>;
}

export function Civilization({ white, gold, ink, accent }: Paint) {
  return <>
    <circle className="scene-right" cx="199" cy="61" r="43" fill={gold}/>
    <g className="scene-left">
      <path d="M30 132 83 54l58 78Z" fill={gold}/><path d="M83 54 70 132h71Z" fill="#bf622c"/>
    </g>
    <g className="scene-main">
      <rect x="78" y="60" width="149" height="82" fill={ink}/>
      {[90,127,164,201].map(x=><g key={x}>
        <rect x={x} y="70" width="15" height="65" fill={white}/>
        <path d={`M${x+9} 78v47`} stroke="#9ab5d1" strokeWidth="3"/>
        <path d={`M${x-4} 73h23m-23 59h23`} stroke={white} strokeWidth="8"/>
      </g>)}
      <path d="M68 65 153 24 238 65Z" fill={accent} stroke={white} strokeWidth="7"/>
      <circle cx="153" cy="49" r="9" fill={gold}/>
      <rect x="74" y="136" width="158" height="10" rx="3" fill={white}/>
      <rect x="64" y="145" width="178" height="11" rx="4" fill={white}/>
    </g>
  </>;
}

export function History({ white, gold, ink, accent }: Paint) {
  return <>
    <g className="scene-main">
      <rect x="80" y="26" width="8" height="117" rx="4" fill={gold}/>
      <circle cx="84" cy="26" r="7" fill={gold}/>
      <path d="M88 37c51-40 95 28 149-6l-14 41 14 39c-53 34-97-35-149 5Z" fill={accent}/>
      <path d="M90 39c49-37 95 29 143-3" stroke="#ff9a87" strokeWidth="3"/>
      <path d="m155 46 7 21 23 1-19 13 7 22-18-14-19 14 7-22-18-13 23-1Z" fill={gold}/>
    </g>
    <g className="scene-left">
      <path d="M53 121h109l29 32H75Z" fill={ink}/>
      <path d="M58 121h101l23 26H78Z" fill={white}/>
      <path d="M82 130h57m-51 8h40" stroke="#7894b3" strokeWidth="3"/>
      <path d="M53 121l22 32" stroke={gold} strokeWidth="14"/>
    </g>
    <g className="scene-right">
      <circle cx="208" cy="127" r="30" fill={gold} stroke="#ffedad" strokeWidth="3"/>
      <circle cx="208" cy="127" r="22" fill={ink}/>
      <path d="M208 111v16l10 6" stroke="#fff" strokeWidth="4"/>
    </g>
  </>;
}

export function Philosophy({ white, ink, accent, gold }: Paint) {
  return <>
    <g className="scene-main">
      <circle cx="150" cy="86" r="68" fill={ink}/>
      <circle cx="150" cy="82" r="65" fill={accent} stroke={white} strokeWidth="4"/>
      <path d="M150 17a32.5 32.5 0 0 1 0 65 32.5 32.5 0 0 0 0 65 65 65 0 0 1 0-130" fill={white}/>
      <circle cx="150" cy="50" r="12" fill={ink}/>
      <circle cx="150" cy="114" r="12" fill={gold}/>
    </g>
    <g transform="rotate(-18 150 86)">
      <path className="scene-wire" pathLength="1" d="M89 62C-53 76 43 130 188 115S283 51 211 60" stroke="#ffe08c" strokeWidth="4"/>
      <circle className="scene-left" cx="51" cy="103" r="10" fill={gold} stroke="white" strokeWidth="2"/>
      <circle className="scene-right" cx="241" cy="63" r="8" fill={white}/>
    </g>
  </>;
}

export function Lotus(p: Paint) {
  return <>
    <g className="scene-main"><Book {...p}/></g>
    <g className="scene-left">
      <path d="M150 108Q106 68 150 17Q194 68 150 108" fill={p.accent} stroke="#ffe4ec" strokeWidth="3"/>
      {[1,-1].map(d=><g key={d} transform={`translate(150 0) scale(${d} 1)`}>
        <path d="M0 107Q0 60 51 39Q62 93 0 107" fill={p.accent} stroke="#ffe1ef" strokeWidth="3"/>
        <path d="M0 107Q22 72 80 70Q63 114 0 107" fill={p.accent} stroke="#ffdfed" strokeWidth="3"/>
      </g>)}
    </g>
    <g className="scene-right">
      <path d="M124 96q26-37 52 0-26 26-52 0" fill={p.gold}/>
      <path d="M94 106q56-3 56 6 0-9 56-6-56 34-112 0" fill="#28ceb0" stroke="#a3ffdf" strokeWidth="2"/>
    </g>
  </>;
}

export function LessonPlan({ white, ink, accent, gold }: Paint) {
  return <>
    <g className="scene-main">
      <rect x="63" y="33" width="174" height="112" rx="13" fill={ink} stroke={white} strokeWidth="4"/>
      <rect x="74" y="45" width="152" height="86" rx="6" fill={accent}/>
      <path d="M46 139h208q-2 17-21 17H67q-19 0-21-17" fill={white}/>
      <path d="M129 141h42" stroke="#7b9fc9" strokeWidth="5"/>
      <path className="scene-wire" pathLength="1" d="m111 72-18 16 18 16m41-32 18 16-18 16m-14-42-13 52" stroke="white" strokeWidth="7"/>
    </g>
    <g transform="rotate(8 216 102)">
      <g className="scene-right">
        <rect x="180" y="72" width="76" height="73" rx="11" fill={white}/>
        <path d="M180 95V83q0-11 11-11h54q11 0 11 11v12" fill={gold}/>
        <path d="M196 65v14m43-14v14" stroke={ink} strokeWidth="6"/>
        {[0,1,2,3,4].map(i=><rect key={i} x={191+i%3*22} y={103+Math.floor(i/3)*18} width="11" height="11" rx="3" fill="#739bcc"/>)}
        <path d="m231 126 6 6 11-14" stroke="#008578" strokeWidth="5"/>
      </g>
    </g>
  </>;
}

export function Assessment({ white, gold, accent, ink }: Paint) {
  return <>
    <g transform="rotate(-8 136 90)">
      <g className="scene-main">
        <rect x="72" y="23" width="129" height="134" rx="14" fill={ink}/>
        <rect x="80" y="31" width="113" height="118" rx="9" fill={white}/>
        <rect x="110" y="17" width="53" height="23" rx="8" fill={gold}/>
        {[22,37,50].map((h,i)=><rect key={h} x={99+i*26} y={102-h} height={h} width="17" rx="4" fill={accent}/>)}
        <path d="M96 117h62m-62 14h39" stroke="#7793b5" strokeWidth="5"/>
      </g>
    </g>
    <g className="scene-right">
      <path d="m188 105-12 56 21-11 13 12 8-48 14 43 8-14 18 4-26-57" fill="#ff626a"/>
      <circle cx="210" cy="90" r="40" fill={gold} stroke="#fff4bf" strokeWidth="4"/>
      <circle cx="210" cy="90" r="29" fill="#c5681e"/>
      <path d="m210 67 6 15 17 1-13 11 4 16-14-9-15 9 5-16-13-11 17-1Z" fill={gold}/>
    </g>
  </>;
}
