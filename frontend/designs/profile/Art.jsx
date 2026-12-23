import { useId, memo } from 'react'
import { SCENES } from '../../src/features/banners/catalog'
import { reseed } from '../../src/features/banners/draw'
import { toProgress, SAMPLE_COURSES } from '../../src/features/banners/progress'
import { SubjectArt } from '../../src/shared/components/SubjectArt'

const sample = toProgress(SAMPLE_COURSES)
export const View = memo(function View({ scene, crop = false }) {
  const token = useId().replace(/[^a-z0-9]/gi, '')
  const source = SCENES[scene]
  reseed(1234)
  const svg = source.draw(sample, { id: (key) => token + '-' + key })
  return (
    <div className="view" style={{ background: source.background }} aria-hidden="true">
      <svg
        viewBox={crop ? '530 0 686 320' : '0 0 1216 320'}
        preserveAspectRatio={crop ? 'xMidYMid slice' : 'xMaxYMax meet'}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  )
})
export const topics = ['Trí tuệ nhân tạo', 'Toán rời rạc', 'Quản trị mạng', 'Kiểm thử phần mềm']
export const Course = ({ i = 0 }) => <SubjectArt name={topics[i % 4]} className="subject-icon" />
export function Face({ i = 0 }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [base, ink] = [
    ['#b6d9ff', '#205bd9'],
    ['#ffcca5', '#be4d24'],
    ['#ddd0ff', '#7050be'],
    ['#96ead6', '#087969'],
    ['#ffcadd', '#d04371'],
    ['#ffdf89', '#a65a09'],
  ][i % 6]
  return (
    <svg viewBox="0 0 120 120" className="portrait" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="30%" y2="100%">
          <stop stopColor="#fff" stopOpacity=".64" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill={base} d="M0 0h120v120H0z" />
      <path fill={'url(#' + id + ')'} d="M0 0h120v120H0z" />
      <ellipse cx="60" cy="125" rx="41" ry="33" fill={ink} />
      <path fill="#fff" d="m43 98 17 19 17-19" />
      {i % 2 === 0 ? (
        <g>
          <rect x="14" y="57" width="92" height="21" rx="9" fill={ink} />
          <rect x="20" y="34" width="80" height="66" rx="26" fill="#fff" stroke={ink} strokeWidth="2" />
          <rect x="28" y="48" width="64" height="42" rx="16" fill="#122040" />
          <path
            d="M45 62v8m30-8v8m-20 7q5 6 10 0"
            stroke="#7fffe8"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M36 75h5m38 0h5" stroke="#fd9caa" strokeWidth="3" strokeLinecap="round" />
          {i === 0 ? (
            <g>
              <path fill="#213467" d="M34 25h52v14q-21 11-52 0z" />
              <path fill={ink} d="m60 9 44 14-44 15-44-15z" />
              <path d="m60 22 33 5v15" stroke="#ffbe2a" strokeWidth="3" fill="none" />
              <circle fill="#ffa800" cx="93" cy="43" r="4" />
            </g>
          ) : (
            <g>
              <path stroke={ink} strokeWidth="4" d="M60 36V23" />
              <circle cx="60" cy="19" r="7" fill={ink} />
            </g>
          )}
        </g>
      ) : (
        <g>
          <path fill="#25314a" d="M22 66q-9-52 38-52 46 0 38 52v31H22z" />
          <rect x="29" y="30" width="62" height="69" rx="29" fill="#ffcfaa" />
          <path fill="#25314a" d="M26 59Q20 18 60 18t34 40Q80 52 75 36 58 56 26 59" />
          <path d="M46 65v4m28-4v4" stroke="#292038" strokeWidth="5" strokeLinecap="round" />
          <path d="M53 80q7 7 14 0" stroke="#aa4041" strokeWidth="3" strokeLinecap="round" fill="none" />
          {i === 1 ? (
            <g fill="none" stroke="#25314a" strokeWidth="2.6">
              <circle cx="45" cy="67" r="12" />
              <circle cx="75" cy="67" r="12" />
              <path d="M57 66h6" />
            </g>
          ) : (
            <path d="M30 47Q15 11 62 10q33-1 36 31L80 30z" fill={ink} />
          )}
        </g>
      )}
    </svg>
  )
}
