import { useEffect, useState, useRef, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutGrid,
  Columns2,
  Smartphone,
  Monitor,
  Check,
  Copy,
  X,
} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import { models, num } from './data'
import { Dashboard } from './Dashboard'
import logo from '../../public/logo.svg?inline'
import './gallery.css'

const parse = () => {
  const ids = [
    ...new Set(
      location.hash
        .slice(1)
        .split('+')
        .map(Number)
        .filter((n) => models[n - 1]),
    ),
  ]
  return ids.slice(0, 2)
}
const link = (ids) => '#' + ids.join('+')
const storage = 'lwent:admin-demos:v1'
function favorites() {
  try {
    return JSON.parse(localStorage.getItem(storage) || '[]').filter((n) => models[n - 1])
  } catch {
    return []
  }
}

function Thumbnail({ model }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const fit = new ResizeObserver(([entry]) => {
      ref.current?.style.setProperty('--scale', entry.contentRect.width / 1280)
    })
    fit.observe(ref.current)
    return () => fit.disconnect()
  }, [])
  return (
    <div className="thumbnail" inert aria-hidden="true" ref={ref}>
      <div>
        <Dashboard model={model} preview />
      </div>
    </div>
  )
}

function Gallery() {
  const [ids, setIds] = useState(parse)
  const [liked, setLiked] = useState(favorites)
  const [onlyLiked, setOnlyLiked] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [compare, setCompare] = useState([])
  const [copied, setCopied] = useState('')
  const galleryY = useRef(0)
  const current = ids[0]
  const pair = ids.length === 2
  const next = (delta) => ((current - 1 + delta + models.length) % models.length) + 1
  useEffect(() => {
    function change() {
      if (document.querySelector('.gallery')) galleryY.current = window.scrollY
      setIds(parse())
      setCopied('')
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useLayoutEffect(() => {
    window.scrollTo(0, current ? 0 : galleryY.current)
  }, [current])
  useEffect(() => {
    document.title = current
      ? ids.map((n) => num(n) + ' · ' + models[n - 1].name).join(' / ')
      : '10 mẫu quản trị · Lwent Pro'
    function key(e) {
      if (
        !current ||
        e.defaultPrevented ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
      )
        return
      if (e.key === 'Escape') location.hash = ''
      if (!pair && e.key === 'ArrowLeft') location.hash = link([next(-1)])
      if (!pair && e.key === 'ArrowRight') location.hash = link([next(1)])
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [ids])
  function like(id) {
    const list = liked.includes(id) ? liked.filter((n) => n !== id) : [...liked, id]
    setLiked(list)
    try {
      localStorage.setItem(storage, JSON.stringify(list))
    } catch {
      /* Private mode */
    }
  }
  function heart(id) {
    const active = liked.includes(id)
    return (
      <button
        type="button"
        className="heart"
        aria-label={'Yêu thích mẫu ' + num(id)}
        aria-pressed={active}
        title="Yêu thích"
        onClick={() => like(id)}
      >
        <Heart size={18} fill={active ? 'currentColor' : 'none'} />
      </button>
    )
  }
  const choose = (id) => {
    if (compare.includes(id)) setCompare([])
    else if (compare.length) {
      location.hash = link([compare[0], id])
      setCompare([])
    } else setCompare([id])
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied('Đã chép liên kết')
    } catch {
      setCopied('Chọn mẫu ' + ids.map(num).join(' và '))
    }
    setTimeout(() => setCopied(''), 2300)
  }
  return (
    <>
      <header className="gallerybar">
        {!current ? (
          <>
            <a href="#" className="gallerybrand">
              <img src={logo} width="35" height="35" alt="" />
              Lwent <b>PRO</b>
            </a>
            <span className="barlabel">Bản xem trước · Dữ liệu minh họa</span>
            <button
              className="likefilter"
              aria-pressed={onlyLiked}
              onClick={() => setOnlyLiked(!onlyLiked)}
            >
              <Heart size={17} /> Đã thích ({liked.length})
            </button>
          </>
        ) : (
          <>
            <a className="all-link" href="#" aria-label="Tất cả mẫu">
              <LayoutGrid size={18} />
              <span>Tất cả mẫu</span>
            </a>
            {!pair ? (
              <div className="pager">
                <a href={link([next(-1)])} aria-label="Mẫu trước">
                  <ChevronLeft size={20} />
                </a>
                <select
                  aria-label="Chọn mẫu"
                  value={current}
                  onChange={(e) => (location.hash = e.target.value)}
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {num(m.id)} · {m.name}
                    </option>
                  ))}
                </select>
                <a href={link([next(1)])} aria-label="Mẫu sau">
                  <ChevronRight size={20} />
                </a>
              </div>
            ) : (
              <b>So sánh {ids.map(num).join(' / ')}</b>
            )}
            <div className="viewtools">
              <span className="barlabel">Dữ liệu minh họa</span>
              <button
                aria-label="Xem trên máy tính"
                className="device"
                aria-pressed={!mobile}
                onClick={() => setMobile(false)}
              >
                <Monitor size={18} />
              </button>
              <button
                aria-label="Xem trên điện thoại"
                className="device"
                aria-pressed={mobile}
                onClick={() => setMobile(true)}
              >
                <Smartphone size={18} />
              </button>
              {!pair && heart(current)}
              <button
                onClick={copy}
                className="copylink"
                title="Sao chép liên kết"
                aria-label="Sao chép liên kết"
              >
                <Copy size={17} />
              </button>
            </div>
          </>
        )}
      </header>
      {copied && (
        <div className="toast" role="status">
          {copied}
        </div>
      )}
      {!current ? (
        <main className="gallery">
          <div className="intro">
            <div>
              <h1>{onlyLiked ? 'Mẫu yêu thích' : '10 mẫu trang quản trị'}</h1>
              <p>Chọn một mẫu để dùng thử hoặc nhấn “So sánh” trên hai mẫu để xem cạnh nhau.</p>
            </div>
            {onlyLiked && <button onClick={() => setOnlyLiked(false)}>Xem tất cả</button>}
          </div>
          {onlyLiked && !liked.length && <p>Nhấn hình trái tim để lưu mẫu bạn thích trên máy này.</p>}
          <div className="cards">
            {models
              .filter((m) => !onlyLiked || liked.includes(m.id))
              .map((m) => (
                <article className="sample" key={m.id} data-selected={compare.includes(m.id)}>
                  <Thumbnail model={m} />
                  <div className="caption">
                    <div>
                      <a href={link([m.id])}>
                        <span>{num(m.id)}</span>
                        {m.name}
                      </a>
                      <p>{m.about}</p>
                    </div>
                    <div className="select-tools">
                      {heart(m.id)}
                      <button
                        className="compare"
                        aria-pressed={compare.includes(m.id)}
                        onClick={() => choose(m.id)}
                      >
                        {compare.includes(m.id) ? <Check size={17} /> : <Columns2 size={17} />} So sánh
                      </button>
                    </div>
                  </div>
                </article>
              ))}
          </div>
          {compare.length > 0 && (
            <div className="pick" role="status">
              Đã chọn {num(compare[0])} · Chọn thêm một mẫu{' '}
              <button aria-label="Hủy so sánh" onClick={() => setCompare([])}>
                <X size={16} />
              </button>
            </div>
          )}
        </main>
      ) : (
        <main className={'viewer' + (pair ? ' pair' : '') + (mobile ? ' phone' : '')}>
          {ids.map((id) => (
            <section className="demo" key={id}>
              {pair && (
                <div className="compare-title">
                  <a href={link([id])}>
                    {num(id)} · {models[id - 1].name}
                  </a>
                  {heart(id)}
                </div>
              )}
              <div className="screen">
                <Dashboard model={models[id - 1]} />
              </div>
            </section>
          ))}
        </main>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<Gallery />)
