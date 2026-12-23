import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Heart,
  Monitor,
  Smartphone,
} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import logo from '../../public/logo.svg?inline'
import { Profile } from './Profile'
import { designs, groups, num } from './models'
import './gallery.css'

function useSaved(key, initial) {
  const [value, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* private browsing */
    }
  }, [key, value])
  return [value, set]
}

const Stage = memo(function Stage({ model, thumb = false, phone = false }) {
  const ref = useRef(null)
  const [width, resize] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  const base = phone ? Math.max(320, Math.min(width, 390)) : 1120
  return (
    <div ref={ref} className={'stage' + (thumb ? ' thumb' : '') + (phone ? ' mobile' : '')}>
      <div
        style={{ width: base, zoom: width ? Math.min(1, width / base) : 1 }}
        inert={thumb}
        aria-hidden={thumb || undefined}
      >
        <Profile key={model.id} model={model} small={phone} />
      </div>
    </div>
  )
})

function App() {
  const [route, setRoute] = useState(location.hash.slice(1))
  const [liked, like] = useSaved('lwent.preview.hearts', [])
  const [chosen, choose] = useSaved('lwent.preview.pick', 0)
  const [filter, show] = useState(0)
  const [phone, toggle] = useState(() => matchMedia('(max-width:700px)').matches)
  const [pair, pairUp] = useState([liked[0] || 1, liked[1] || (liked[0] === 4 ? 10 : 4)])
  const model = designs[Number(route) - 1]
  const compare = route === 'compare'
  const grid = !compare && !model
  const items = designs.filter(
    (m) => filter === 0 || (filter === 5 ? liked.includes(m.id) : filter === m.group),
  )
  const scroll = useRef(0)
  const last = useRef(null)
  const heading = useRef(null)
  useEffect(() => {
    const change = () => setRoute(location.hash.slice(1))
    const keys = (e) => {
      if (e.target.closest('input,select,textarea') || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'Escape' && !grid) location.hash = ''
      if (model && ['ArrowRight', 'ArrowLeft'].includes(e.key))
        location.hash = num(1 + ((model.id + (e.key === 'ArrowRight' ? 0 : 18)) % 20))
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('hashchange', change)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('hashchange', change)
    }
  }, [model, grid])
  useLayoutEffect(() => {
    document.title =
      (grid ? '20 mẫu hồ sơ' : compare ? 'So sánh hồ sơ' : num(model.id) + ' · ' + model.name) +
      ' | Lwent Pro'
    if (grid) {
      document.querySelector('[data-model="' + last.current + '"]')?.focus({ preventScroll: true })
      window.scrollTo(0, scroll.current)
    } else {
      heading.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    }
  }, [route])
  function remember(id) {
    scroll.current = window.scrollY
    last.current = id
  }
  function startCompare() {
    if (grid) remember(null)
    const first = model?.id || liked[0] || pair[0]
    pairUp([first, liked.find((n) => n !== first) || pair.find((n) => n !== first)])
    location.hash = 'compare'
  }
  const heart = (id) => (
    <button
      className="heart"
      aria-label={'Yêu thích mẫu ' + num(id)}
      aria-pressed={liked.includes(id)}
      onClick={() => like(liked.includes(id) ? liked.filter((n) => n !== id) : [...liked, id])}
    >
      <Heart />
    </button>
  )
  const pick = (id) => (
    <button
      className="control pick"
      aria-pressed={chosen === id}
      onClick={() => choose(chosen === id ? 0 : id)}
    >
      {chosen === id && <Check />}
      {chosen === id ? 'Đã chọn ' : 'Chọn mẫu '}
      {num(id)}
    </button>
  )
  const device = (
    <div className="device">
      {[
        [false, Monitor, 'Máy tính'],
        [true, Smartphone, 'Điện thoại'],
      ].map(([v, Icon, t]) => (
        <button key={t} aria-pressed={phone === v} onClick={() => toggle(v)}>
          <Icon />
          {t}
        </button>
      ))}
    </div>
  )
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main').focus()
        }}
      >
        Đến nội dung
      </a>
      <header className="mast">
        <div className="wrap">
          <a className="logo" href="#">
            <img src={logo} alt="" /> Lwent <b>PRO</b>
          </a>
          <span className="label">Xem trước hồ sơ</span>
          <div className="quick">
            {chosen > 0 && (
              <a href={'#' + num(chosen)} className="control selection">
                <Check />
                Đã chọn {num(chosen)}
              </a>
            )}
            {grid && (
              <button
                className="control"
                aria-pressed={filter === 5}
                onClick={() => show(filter === 5 ? 0 : 5)}
              >
                <Heart />
                <span>Yêu thích</span> {liked.length}
              </button>
            )}
            {!compare && (
              <button className="control" onClick={startCompare}>
                <Columns2 />
                So sánh
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main" tabIndex="-1" className="wrap" key={route}>
        {grid ? (
          <>
            <div className="intro">
              <h1>20 mẫu hồ sơ</h1>
              <p>Mở từng mẫu để dùng thử. Nhấn tim để lưu những mẫu bạn thích trên thiết bị này.</p>
            </div>
            <nav className="filters" aria-label="Nhóm thiết kế">
              {[...groups, 'Yêu thích'].map((g, i) => (
                <button key={g} aria-pressed={filter === i} onClick={() => show(i)}>
                  {g}
                </button>
              ))}
              <span role="status">{items.length} mẫu</span>
            </nav>
            <div className="grid">
              {items.map((m) => (
                <article
                  key={m.id}
                  className={'card' + (chosen === m.id ? ' selected' : '')}
                  style={{ '--color': m.color }}
                >
                  <div className="frame">
                    <Stage thumb model={m} />
                    <a
                      className="open"
                      href={'#' + num(m.id)}
                      data-model={m.id}
                      onClick={() => remember(m.id)}
                      aria-label={'Xem mẫu ' + num(m.id) + ' ' + m.name}
                    >
                      <span>
                        Mở mẫu <ArrowUpRight />
                      </span>
                    </a>
                  </div>
                  <div className="caption">
                    <div>
                      <h2>
                        <a href={'#' + num(m.id)} onClick={() => remember(m.id)}>
                          <b>{num(m.id)}</b>
                          {m.name}
                          {chosen === m.id && <Check aria-label="Đã chọn" />}
                        </a>
                      </h2>
                      <p>{m.about}</p>
                    </div>
                    {heart(m.id)}
                  </div>
                </article>
              ))}
            </div>
            {!items.length && (
              <div className="empty">
                <Heart />
                <p>Bạn chưa đánh dấu mẫu nào.</p>
                <button className="control" onClick={() => show(0)}>
                  Xem tất cả mẫu
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="bar">
              <a className="control" href="#">
                <ArrowLeft />
                Danh sách
              </a>
              <h1 ref={heading} tabIndex="-1">
                {compare ? 'So sánh hai mẫu' : num(model.id) + ' · ' + model.name}
              </h1>
              {device}
              {model && (
                <div className="actions">
                  {heart(model.id)}
                  {pick(model.id)}
                  <a
                    className="control"
                    aria-label="Mẫu trước"
                    href={'#' + num(model.id === 1 ? 20 : model.id - 1)}
                  >
                    <ChevronLeft />
                  </a>
                  <a className="control" aria-label="Mẫu sau" href={'#' + num((model.id % 20) + 1)}>
                    <ChevronRight />
                  </a>
                </div>
              )}
            </div>
            <p className="hint" role="status">
              {chosen
                ? 'Bạn đã chọn mẫu ' +
                  num(chosen) +
                  ' trên thiết bị này. Gửi số mẫu trong cuộc trò chuyện để áp dụng.'
                : 'Đây là dữ liệu minh họa. Bạn có thể thử các thao tác mà không ảnh hưởng đến hồ sơ thật.'}
            </p>
            {compare ? (
              <div className="split">
                {pair.map((id, i) => (
                  <section key={i}>
                    <div className="side">
                      <select
                        aria-label={'Mẫu thứ ' + (i + 1)}
                        value={id}
                        onChange={(e) =>
                          pairUp(pair.map((old, j) => (i === j ? Number(e.target.value) : old)))
                        }
                      >
                        {designs.map((m) => (
                          <option key={m.id} value={m.id} disabled={pair[1 - i] === m.id}>
                            {num(m.id)} · {m.name}
                            {liked.includes(m.id) ? ' ♥' : ''}
                          </option>
                        ))}
                      </select>
                      {heart(id)}
                      {pick(id)}
                    </div>
                    <Stage model={designs[id - 1]} phone={phone} />
                    <a className="full" href={'#' + num(id)}>
                      Mở mẫu {num(id)} <ArrowUpRight />
                    </a>
                  </section>
                ))}
              </div>
            ) : (
              <Stage model={model} phone={phone} />
            )}
          </>
        )}
      </main>
      <footer className="wrap">
        Lwent Pro · Bản xem trước độc lập · Mọi thông tin trong hồ sơ đều là dữ liệu mẫu.
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
