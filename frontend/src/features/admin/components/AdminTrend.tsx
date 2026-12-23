import { useId, useState } from 'react'
import { formatCount } from '../adminTypes'

export type Point = { date: string; value: number }
const shortDate = (date: string) => date.slice(5).split('-').reverse().join('/')

export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const min = Math.min(...values)
  const range = Math.max(...values) - min
  const points = values.map((v, i) =>
    [3 + (84 * i) / Math.max(1, values.length - 1), !range ? 16 : 28 - (24 * (v - min)) / range].join(','),
  )
  return (
    <svg viewBox="0 0 90 32" role="img" aria-label={label}>
      <title>{label}</title>
      <polyline
        points={points.join(' ')}
        stroke="currentColor"
        strokeWidth="2.7"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  )
}

export function AdminTrend({ rows, label }: { rows: Point[]; label: string }) {
  const gradient = useId()
  const [focus, setFocus] = useState<number | null>(null)
  if (!rows.length) return <p role="status">Chưa có số liệu.</p>
  const peak = Math.max(...rows.map((d) => d.value))
  const step = Math.max(1, Math.ceil(peak / 4))
  const points = rows.map(({ value }, index) => ({
    x: (index * 640) / Math.max(1, rows.length - 1),
    y: 176 - (value / (step * 4)) * 162,
  }))
  const path = points.reduce((d, { x, y }, i) => {
    if (!i) return 'M' + x + ' ' + y
    const prev = points[i - 1]
    const mid = (x + prev.x) / 2
    return d + ' C' + mid + ' ' + prev.y + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
  }, '')
  const active = Math.min(focus ?? rows.findIndex((d) => d.value === peak), rows.length - 1)
  const { x, y } = points[active]
  const text = shortDate(rows[active].date) + ' · ' + formatCount(rows[active].value)
  return (
    <>
      <div className="overview-plot">
        <div className="overview-y">
          {[4, 3, 2, 1, 0].map((i) => (
            <span key={i}>{formatCount(i * step)}</span>
          ))}
        </div>
        <div className="overview-graph">
          <svg viewBox="0 0 640 176" preserveAspectRatio="none" role="img" aria-label={label}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#1754eb" stopOpacity=".32" />
                <stop offset="1" stopColor="#1754eb" stopOpacity=".01" />
              </linearGradient>
            </defs>
            {[0, 44, 88, 132, 176].map((h) => (
              <path key={h} stroke="#dbe5f6" strokeDasharray="4 4" d={'M0 ' + h + 'H640'} />
            ))}
            <path d={path + ' V176 H0Z'} fill={'url(#' + gradient + ')'} />
            <path
              d={path}
              stroke="#1856ed"
              className="admin-line"
              pathLength="1"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
            <path d={'M' + x + ' ' + y + ' V176'} stroke="#1856ed" opacity=".55" strokeDasharray="4 3" />
          </svg>
          <i style={{ left: x / 6.4 + '%', top: y / 1.76 + '%' }} />
          <output
            aria-live="off"
            style={{
              left: 'clamp(48px, ' + x / 6.4 + '%, 100% - 48px)',
              top: 'calc(' + y / 1.76 + '% - 38px)',
            }}
          >
            {text}
          </output>
          <input
            type="range"
            min="0"
            max={rows.length - 1}
            value={active}
            aria-label={'Xem từng ngày · ' + label}
            aria-valuetext={text}
            onChange={(event) => setFocus(Number(event.target.value))}
            onPointerMove={(event) => {
              if (event.pointerType === 'mouse') {
                const { left, width } = event.currentTarget.getBoundingClientRect()
                setFocus(Math.max(0, Math.round(((event.clientX - left) / width) * (rows.length - 1))))
              }
            }}
          />
          <div className="overview-x">
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <span key={f}>{shortDate(rows[Math.round(f * (rows.length - 1))].date)}</span>
            ))}
          </div>
        </div>
      </div>
      <details>
        <summary>Xem số liệu từng ngày</summary>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {rows.map((r) => (
            <span key={r.date}>
              {shortDate(r.date)} · <b>{formatCount(r.value)}</b>
            </span>
          ))}
        </div>
      </details>
    </>
  )
}
