import { useId, useState, useRef } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  Clock3,
  Database,
  Download,
  GraduationCap,
  LayoutGrid,
  Monitor,
  Radio,
  Search,
  Server,
  ShieldCheck,
  UserCheck,
  UsersRound,
  UserRoundPlus,
} from 'lucide-react'
import { SubjectArt, subjectLook } from '../../src/shared/components/SubjectArt'
import { OwlMascot } from '../../src/features/chatbot/OwlMascot'
import logo from '../../public/logo.svg?inline'
import { people, events, subjects, series, labels, menu, services, fmt, sum, dateAt } from './data'
import './dash.css'

const avatars = Object.values(
  import.meta.glob('../../src/features/accounts/avatars/*.svg', {
    eager: true,
    import: 'default',
    query: '?inline',
  }),
)
function Avatar({ n }) {
  return <img src={avatars[n - 1]} className="avatar" alt="" width="36" height="36" />
}
function Brand() {
  return (
    <div className="brand">
      <img alt="" width="34" height="34" src={logo} />
      <strong>Lwent</strong>
      <b>PRO</b>
    </div>
  )
}
function Cards({ go, days }) {
  const cards = [
    ['Tài khoản', 2840, UsersRound, 1],
    ['Đang hoạt động', 128, Radio, 3],
    ['Đề thi', 86, BookOpen, 2],
    ['Lượt nộp bài', sum(series[1].slice(-days)), GraduationCap, 3],
  ]
  return (
    <div className="numbers">
      {cards.map(([title, value, Icon, page], i) => (
        <button key={title} onClick={() => go(page)}>
          <span>
            <Icon size={19} />
            {title}
          </span>
          <strong>{fmt(value)}</strong>
          <svg viewBox="0 0 90 32" aria-hidden="true">
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={series[i % 2]
                .slice(i, i + 11)
                .map((x, j) => [j * 8 + 4, 30 - x / (i % 2 ? 6 : 1.8)].join(','))
                .join(' ')}
            />
          </svg>
        </button>
      ))}
    </div>
  )
}
function Range({ days, setDays }) {
  return (
    <select aria-label="Khoảng thống kê" value={days} onChange={(e) => setDays(Number(e.target.value))}>
      {[7, 14, 30].map((d) => (
        <option key={d} value={d}>
          {d} ngày qua
        </option>
      ))}
    </select>
  )
}
function Plot({ rows, bars = false, large = false, hours = false }) {
  const gradient = useId()
  const [focus, setFocus] = useState(null)
  const max = Math.ceil(Math.max(...rows) / 4) * 4
  const high = large ? 232 : 160
  const position = (i) => ((i + (bars ? 0.5 : 0)) * 640) / (rows.length - (bars ? 0 : 1))
  const points = rows.map((v, i) => [position(i), high - (v / max) * (high - 12)])
  const path = points.reduce((d, [x, y], i) => {
    if (!i) return 'M' + x + ' ' + y
    const [px, py] = points[i - 1],
      mid = (x + px) / 2
    return d + ' C' + mid + ' ' + py + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
  }, '')
  const at = Math.min(focus ?? rows.indexOf(Math.max(...rows)), rows.length - 1)
  const label = (i) => (hours ? i * 2 + 'h' : dateAt(i + 1 - rows.length))
  return (
    <div className="plot" style={{ '--chart-h': high + 'px' }}>
      <div className="ylabels">
        {[4, 3, 2, 1, 0].map((i) => (
          <span key={i}>{(max * i) / 4}</span>
        ))}
      </div>
      <div className="drawing">
        <svg
          key={rows.length}
          viewBox={'0 0 640 ' + high}
          preserveAspectRatio="none"
          role="img"
          aria-label={rows.map((x, i) => label(i) + ' · ' + x).join(', ')}
        >
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".35" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} stroke="var(--rule)" strokeDasharray="4 4" d={'M0 ' + (i * high) / 4 + 'H640'} />
          ))}
          {bars ? (
            points.map(([x, y], i) => (
              <rect
                key={i}
                x={x - 193 / rows.length}
                y={y}
                width={386 / rows.length}
                height={high - y}
                rx="5"
                fill="currentColor"
                opacity={i === at ? 1 : 0.62}
              />
            ))
          ) : (
            <>
              <path d={path + ' V' + high + 'H0Z'} fill={'url(#' + gradient + ')'} />
              <path
                d={path}
                stroke="currentColor"
                fill="none"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={'M' + points[at][0] + ' ' + points[at][1] + 'V' + high}
                stroke="currentColor"
                strokeDasharray="4 3"
                opacity=".55"
              />
              <circle
                cx={points[at][0]}
                cy={points[at][1]}
                r={6}
                stroke="var(--paper)"
                strokeWidth="3"
                fill="currentColor"
              />
            </>
          )}
        </svg>
        <output
          style={{
            left: Math.min(83, Math.max(17, points[at][0] / 6.4)) + '%',
            top: 'max(2px, calc(' + (points[at][1] * 100) / high + '% - 34px))',
          }}
        >
          {label(at)} · {rows[at]}
        </output>
        <input
          type="range"
          aria-label={hours ? 'Xem theo giờ' : 'Xem theo ngày'}
          aria-valuetext={label(at) + ' · ' + rows[at]}
          value={at}
          min="0"
          max={rows.length - 1}
          onChange={(e) => setFocus(+e.target.value)}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse')
              setFocus(
                Math.max(
                  0,
                  Math.round((e.nativeEvent.offsetX / e.currentTarget.clientWidth) * (rows.length - 1)),
                ),
              )
          }}
        />
        <div className="xlabels">
          {[0, 0.25, 0.5, 0.75, 1].map((x) => (
            <span key={x}>{label(Math.round(x * (rows.length - 1)))}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
function Trends({ days, bars, large, first = 1 }) {
  const [measure, setMeasure] = useState(first)
  const rows = series[measure].slice(-days)
  return (
    <section className={'tile trends' + (large ? ' large' : '')}>
      <div className="line">
        <div>
          <h2>Tổng {days} ngày qua</h2>
          <strong className="total">{fmt(sum(rows))}</strong>
        </div>
        <select value={measure} aria-label="Chỉ số biểu đồ" onChange={(e) => setMeasure(+e.target.value)}>
          {labels.map((title, i) => (
            <option key={title} value={i}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <Plot key={measure} rows={rows} bars={bars} large={large} />
    </section>
  )
}
function Breakdown({ go }) {
  return (
    <section className="tile breakdown">
      <h2>Quyền truy cập</h2>
      <button className="pie" onClick={() => go(1)} aria-label="Xem tài khoản">
        <strong>94%</strong>
        <span>Đã xác minh</span>
      </button>
      <div className="legend">
        {[
          ['Đã xác minh', 2670],
          ['Chờ xác minh', 124],
          ['Tạm khóa', 46],
        ].map(([name, x]) => (
          <div key={name}>
            <i />
            {name}
            <b>{fmt(x)}</b>
          </div>
        ))}
      </div>
    </section>
  )
}
function Feed({ go, full = false }) {
  return (
    <section className="tile feed">
      <div className="line">
        <h2>Hoạt động gần đây</h2>
        {!full && (
          <button className="icon" aria-label="Tất cả hoạt động" onClick={() => go(3)}>
            <ArrowUpRight />
          </button>
        )}
      </div>
      {events.slice(0, full ? 6 : 4).map(([action, tag], i) => (
        <div className="feedrow" key={i}>
          <Avatar n={people[i][4]} />
          <div>
            <b>{people[i][0]}</b>
            <small>{action}</small>
          </div>
          {full && <span className="tag">{tag}</span>}
          <time>{people[i][3]}</time>
        </div>
      ))}
    </section>
  )
}
function Health({ go }) {
  return (
    <section className="tile health">
      <div className="line">
        <h2>Sức khỏe hệ thống</h2>
        {go && (
          <button className="icon" aria-label="Mở hệ thống" onClick={() => go(4)}>
            <ArrowUpRight />
          </button>
        )}
      </div>
      {services.map(([name, value], i) => {
        const Icon = [Server, Database, ShieldCheck, Clock3][i]
        return (
          <div className="service" key={name}>
            <Icon size={17} />
            {name}
            <b>{value}</b>
            <CircleCheck size={16} />
          </div>
        )
      })}
    </section>
  )
}
function Ranks({ go }) {
  return (
    <section className="tile ranks">
      <div className="line">
        <h2>Lượt luyện tập theo môn</h2>
        <button className="icon" aria-label="Các môn học" onClick={() => go(2)}>
          <ArrowUpRight />
        </button>
      </div>
      {subjects.map(([name, code, value]) => (
        <div key={code} className="rank">
          <div className="line">
            <span>{name}</span>
            <b>{value}</b>
          </div>
          <div className="track">
            <i style={{ width: value / 4.5 + '%' }} />
          </div>
        </div>
      ))}
    </section>
  )
}
function Courses({ full = false }) {
  const [active, setActive] = useState(0)
  const [name, code, value, rate] = subjects[active]
  return (
    <>
      <div className={'course-grid' + (full ? ' full' : '')}>
        {subjects.slice(0, full ? 5 : 3).map(([n, c], i) => (
          <button
            key={n}
            aria-pressed={i === active}
            style={{ backgroundColor: subjectLook(n, c).color }}
            onClick={() => setActive(i)}
          >
            <SubjectArt name={n} code={c} />
            <b>{n}</b>
            <span>
              {c}
              {i === active ? <Check size={17} /> : <ChevronRight size={17} />}
            </span>
          </button>
        ))}
      </div>
      <section className="tile course-detail" key={code}>
        <div>
          <small>{code}</small>
          <h2>{name}</h2>
        </div>
        <div>
          <small>Lượt luyện tập</small>
          <strong>{value}</strong>
        </div>
        <div>
          <small>Tỷ lệ đạt</small>
          <strong>{rate}%</strong>
        </div>
        <div className="track">
          <i style={{ width: rate + '%' }} />
        </div>
      </section>
    </>
  )
}
function Accounts({ compact = false, go, initial = 0, onCount }) {
  const [filter, setFilter] = useState('')
  const [chosen, choose] = useState(initial)
  const [approved, approve] = useState([])
  function toggle() {
    const updated = approved.includes(active) ? approved.filter((x) => x !== active) : [...approved, active]
    approve(updated)
    onCount?.(124 - updated.length)
  }
  const mark = (i) => (approved.includes(i) ? 'Đã xác minh' : people[i][2])
  const shown = people
    .map((p, i) => i)
    .filter((i) => people[i][0].toLowerCase().includes(filter.trim().toLowerCase()))
  const active = shown.includes(chosen) ? chosen : shown[0]
  function select(i) {
    if (compact) go(1, i)
    else choose(i)
  }
  return (
    <section className={'tile accounts' + (compact ? ' compact' : '')}>
      <div className="line">
        <h2>{compact ? 'Tài khoản mới' : 'Danh sách tài khoản'}</h2>
        {compact ? (
          <button className="text-action" onClick={() => go(1)}>
            Xem tất cả <ArrowRight size={16} />
          </button>
        ) : (
          <label className="search">
            <Search size={16} />
            <input
              name="demo-search"
              type="search"
              aria-label="Tìm theo tên"
              autoComplete="off"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Tìm theo tên…"
            />
          </label>
        )}
      </div>
      <div className="directory">
        <div>
          {shown.slice(0, compact ? 4 : 6).map((i) => {
            const [name, role, , , avatar] = people[i]
            return (
              <button
                className="account"
                key={name}
                onClick={() => select(i)}
                aria-pressed={!compact && i === active}
              >
                <Avatar n={avatar} />
                <b>{name}</b>
                <small>{role}</small>
                <span className="tag" data-good={mark(i) === 'Đã xác minh'}>
                  {mark(i)}
                </span>
                <ChevronRight size={15} />
              </button>
            )
          })}
          {!shown.length && <p>Không tìm thấy tên này. Thử tên khác nhé.</p>}
        </div>
        {!compact && active != null && (
          <aside key={active} className="detail">
            <Avatar n={people[active][4]} />
            <h2>{people[active][0]}</h2>
            <p>{people[active][1]}</p>
            <div className="line">
              <span>Đăng ký</span>
              <b>{people[active][3]}</b>
            </div>
            <div className="line">
              <span>Trạng thái</span>
              <b role="status">{mark(active)}</b>
            </div>
            {people[active][2] === 'Chờ xác minh' && (
              <button className="cta" onClick={toggle}>
                <UserCheck size={17} />
                {approved.includes(active) ? 'Hoàn tác' : 'Xác minh thử'}
              </button>
            )}
          </aside>
        )}
      </div>
    </section>
  )
}
function Week() {
  const [day, setDay] = useState(2)
  const dates = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
  const rows = dates.map((_, i) =>
    Array.from({ length: 12 }, (_, j) =>
      Math.round((Math.sin(i * 3 + j) * 14 + 25) * (1 + j / 9) + (j > 7 ? 30 : 0)),
    ),
  )
  return (
    <div className="week">
      <div className="weekdays">
        {dates.map((d, i) => (
          <button key={d} aria-pressed={i === day} onClick={() => setDay(i)}>
            {d}
            <b>{14 + i}</b>
          </button>
        ))}
      </div>
      <div className="split">
        <section className="tile heat">
          <h2>Lượt truy cập theo giờ</h2>
          <div className="heatgrid">
            {rows.map((r, i) => (
              <button
                key={i}
                aria-pressed={day === i}
                aria-label={'Ngày ' + (14 + i)}
                onClick={() => setDay(i)}
              >
                {dates[i]}
                {r.map((v, j) => (
                  <i title={j * 2 + 'h · ' + v + ' lượt'} key={j} style={{ opacity: v / 110 + 0.06 }} />
                ))}
              </button>
            ))}
          </div>
          <div className="line">
            <small>00h</small>
            <small>06h</small>
            <small>12h</small>
            <small>18h</small>
            <small>22h</small>
          </div>
        </section>
        <section className="tile daysummary" key={day}>
          <h2>Ngày {14 + day}/12</h2>
          <strong>{sum(rows[day])}</strong>
          <p>lượt truy cập</p>
          <Plot rows={rows[day]} bars hours />
          <b>Cao điểm lúc {rows[day].indexOf(Math.max(...rows[day])) * 2}h</b>
        </section>
      </div>
    </div>
  )
}
function Orbits() {
  const stats = [
    ['Xác minh tài khoản', 94],
    ['Tỷ lệ nộp bài', 82],
    ['Tỷ lệ đạt', 76],
  ]
  return (
    <section className="tile orbits">
      <h2>Tiến độ toàn hệ thống</h2>
      <svg viewBox="0 0 240 240" role="img" aria-label="Ba vòng tiến độ">
        {stats.map(([name, n], i) => (
          <g transform="rotate(-90 120 120)" key={name} strokeWidth="15" fill="none">
            <circle cx="120" cy="120" r={108 - i * 22} stroke="var(--rule)" />
            <circle
              cx="120"
              cy="120"
              r={108 - i * 22}
              stroke={['var(--accent)', 'var(--alt)', 'var(--third)'][i]}
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={n + ' 100'}
            />
          </g>
        ))}
        <text x="120" y="120" textAnchor="middle" fill="var(--ink)" fontSize="26" fontWeight="800">
          2.840
        </text>
        <text x="120" y="140" textAnchor="middle" fill="var(--muted)" fontSize="11">
          tài khoản
        </text>
      </svg>
      <div className="legend">
        {stats.map(([name, value]) => (
          <div key={name}>
            <i />
            {name}
            <b>{value}%</b>
          </div>
        ))}
      </div>
    </section>
  )
}

function Overview({ id, go, days, setDays }) {
  const [pending, setPending] = useState(124)
  const range = <Range days={days} setDays={setDays} />
  const stats = <Cards go={go} days={days} />
  const trend = <Trends days={days} />
  const bars = <Trends days={days} bars first={0} />
  const donut = <Breakdown go={go} />
  const feed = <Feed go={go} />
  const ranks = <Ranks go={go} />
  const health = <Health go={go} />
  const title = (name, controls = range) => (
    <div className="line headline">
      <h1>{name}</h1>
      {controls}
    </div>
  )
  switch (id) {
    case 1:
      return (
        <>
          <div className="welcome">
            <div>
              <h1>Trung tâm quản trị</h1>
              <p>128 người đang học · 124 tài khoản chờ xác minh</p>
            </div>
            <button className="cta" onClick={() => go(1)}>
              Xem tài khoản <ArrowRight size={17} />
            </button>
            <OwlMascot className="mascot" />
          </div>
          {stats}
          <div className="split">
            {trend}
            {donut}
          </div>
          <div className="halves">
            {ranks}
            {feed}
          </div>
        </>
      )
    case 2:
      return (
        <>
          {title('Tổng quan hệ thống')}
          {stats}
          <div className="split">
            {bars}
            {feed}
          </div>
          <Accounts compact go={go} />
          {ranks}
        </>
      )
    case 3:
      return (
        <>
          {title(
            'Giám sát hệ thống',
            <span className="live">
              <i /> Dịch vụ ổn định
            </span>,
          )}
          <div className="monitor-strip">
            <div>
              <Monitor /> <strong>128</strong>đang trực tuyến
            </div>
            <div>
              <Server /> <strong>46 ms</strong>phản hồi
            </div>
            <div>
              <Database /> <strong>12 ms</strong>truy vấn
            </div>
            {range}
          </div>
          <div className="split">
            <Trends days={days} first={2} />
            {health}
          </div>
          <div className="halves">
            {feed}
            {donut}
          </div>
        </>
      )
    case 4:
      return (
        <>
          <div className="edition">
            <span>Học kỳ I · 2026</span>
            <CalendarDays size={16} />
            Thứ Tư, 23 tháng 12
          </div>
          {title('Sổ học vụ')}
          <div className="ledger">
            <div>
              <small>Tài khoản toàn trường</small>
              <strong>2.840</strong>
              <p>
                Trong kỳ có thêm <b>{sum(series[0].slice(-days))}</b> tài khoản mới.
              </p>
              <button className="text-action" onClick={() => go(1)}>
                Xem danh sách <ArrowRight size={16} />
              </button>
            </div>
            <Trends days={days} first={0} />
          </div>
          <div className="halves">
            {ranks}
            {feed}
          </div>
        </>
      )
    case 5:
      return (
        <>
          {title(
            'Môn học nổi bật',
            <button className="cta" onClick={() => go(2)}>
              Tất cả môn <ArrowRight size={16} />
            </button>,
          )}
          <Courses />
          <div className="halves">
            {ranks}
            {trend}
          </div>
        </>
      )
    case 6:
      return (
        <>
          {title(
            'Duyệt tài khoản',
            <span className="live">
              <UserRoundPlus size={18} />
              {pending} chờ xác minh
            </span>,
          )}
          <Accounts onCount={setPending} />
          <div className="halves">
            {feed}
            {donut}
          </div>
        </>
      )
    case 7:
      return (
        <>
          {title(
            'Nhịp học trong tuần',
            <span className="live">
              <CalendarDays size={17} />
              14 – 20/12/2026
            </span>,
          )}
          <Week />
          {feed}
        </>
      )
    case 8:
      return (
        <>
          <div className="line headline">
            <h1>Phân tích hoạt động</h1>
            {range}
          </div>
          <Trends days={days} large />
          <div className="split">
            {ranks}
            {donut}
          </div>
          {feed}
        </>
      )
    case 9:
      return (
        <>
          {title('Phiếu tổng kết')}
          {stats}
          <div className="split reverse">
            {donut}
            {bars}
          </div>
          <div className="halves">
            {feed}
            {ranks}
          </div>
        </>
      )
    case 10:
      return (
        <>
          {title('Tiến độ học tập', <span className="live">Học kỳ I · 2026</span>)}
          <div className="split reverse">
            <Orbits />
            <div className="stack">
              <div className="shortcuts">
                {menu.slice(1).map(([name, Icon], i) => (
                  <button key={name} onClick={() => go(i + 1)}>
                    <Icon />
                    {name}
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
              {ranks}
            </div>
          </div>
          <div className="halves">
            {feed}
            {health}
          </div>
        </>
      )
  }
}

export function Dashboard({ model, preview = false }) {
  const [page, setPage] = useState(0)
  const [initial, setInitial] = useState(0)
  const [days, setDays] = useState(model.id === 2 ? 14 : 7)
  const [backup, setBackup] = useState(false)
  const board = useRef(null)
  function go(next, index = 0) {
    const screen = board.current.closest('.screen')
    const target = screen?.scrollHeight > screen?.clientHeight ? screen : window
    target.scrollTo(0, 0)
    setInitial(index)
    setPage(next)
  }
  const { id, nav } = model
  return (
    <div ref={board} className={'board mode-' + id + ' ' + nav} data-preview={preview}>
      <div className="work">
        <header className="dashhead">
          <Brand />
          <nav aria-label={'Điều hướng ' + model.name}>
            {menu.map(([name, Icon], i) => (
              <button
                key={name}
                aria-label={name}
                title={name}
                aria-current={page === i ? 'page' : undefined}
                onClick={() => go(i)}
              >
                <Icon size={18} />
                <span>{name}</span>
              </button>
            ))}
          </nav>
          <div className="identity">
            <Avatar n={2} />
            <div>
              <b>Minh Anh</b>
              <small>Quản trị viên</small>
            </div>
          </div>
        </header>
        <div className="dashbody" key={page}>
          {page === 0 ? (
            <Overview {...{ id, go, days, setDays }} />
          ) : (
            <>
              <div className="line headline">
                <h1>{menu[page][0]}</h1>
                <button className="text-action" onClick={() => go(0)}>
                  <LayoutGrid size={16} /> Tổng quan
                </button>
              </div>
              {page === 1 && <Accounts initial={initial} />}
              {page === 2 && <Courses full />}
              {page === 3 && (
                <>
                  <div className="line">
                    <h2>Thống kê</h2>
                    <Range {...{ days, setDays }} />
                  </div>
                  <Trends days={days} />
                  <Feed full />
                </>
              )}
              {page === 4 && (
                <div className="halves">
                  <Health />
                  <section className="tile backup">
                    <ShieldCheck size={40} />
                    <h2>Sao lưu & khôi phục</h2>
                    <p>Tệp minh họa chỉ gồm số liệu của bản mẫu.</p>
                    <a
                      className="cta"
                      href={
                        'data:application/json;charset=utf-8,' +
                        encodeURIComponent(JSON.stringify({ demo: true, subjects, series }))
                      }
                      download="Lwent-du-lieu-mau.json"
                      onClick={() => setBackup(true)}
                    >
                      <Download size={17} /> Tải tệp mẫu
                    </a>
                    {backup && <small role="status">Đã tạo tệp mẫu.</small>}
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
