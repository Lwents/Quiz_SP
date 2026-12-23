import { useState } from 'react'
import {
  UserRound,
  ChartNoAxesColumn,
  Image,
  ChevronRight,
  Camera,
  KeyRound,
  BookOpen,
  GraduationCap,
  Check,
  ShieldCheck,
  Medal,
  Flame,
  Star,
  Palette,
  Pencil,
  LockKeyhole,
  CalendarDays,
  Upload,
} from 'lucide-react'
import { Face, Course, topics, View } from './Art'
import { SCENES } from '../../src/features/banners/catalog'
import './profile.css'

const swatches = ['garden', 'mountain', 'ocean', 'stars', 'lanterns', 'balloons']
const titles = ['Khu vườn', 'Đỉnh núi', 'Đại dương', 'Chòm sao', 'Hoa đăng', 'Khinh khí cầu']
const sections = [
  ['Hồ sơ', UserRound],
  ['Tiến độ', ChartNoAxesColumn],
  ['Khung chào', Image],
  ['Bảo mật', ShieldCheck],
]
const inks = ['#7626a6', '#4746bd', '#1e61c8', '#067768']
const email = 'minhanh@example.com'
const score = [74, 78, 68, 85, 82, 98, 84, 92, 85, 96, 90, 100]
function Panel({ title, icon: Icon, children, cls = '' }) {
  return (
    <section className={'box ' + cls}>
      <h3>
        {Icon && <Icon />}
        {title}
      </h3>
      {children}
    </section>
  )
}

export function Profile({ model, small = false }) {
  const { id, color } = model
  const [page, go] = useState(-1)
  const [face, pick] = useState([4, 6, 8, 12, 14, 17, 20].includes(id) ? 1 : 0)
  const [scene, setScene] = useState(model.scene)
  const [name, setName] = useState('Nguyễn Minh Anh')
  const [message, notify] = useState('')
  const tab = (n) => {
    notify('')
    go(n)
  }
  const avatar = (
    <div className="portrait-holder">
      <Face i={face} />
      <button type="button" aria-label="Đổi ảnh đại diện" onClick={() => tab(4)}>
        <Camera />
      </button>
    </div>
  )
  const identity = (
    <div className="who">
      {avatar}
      <div className="who-text">
        <h2>{name || 'Minh Anh'}</h2>
        <p>Sinh viên · Khoa CNTT</p>
        <span>{email}</span>
      </div>
    </div>
  )
  const menu = (
    <div className="sections">
      {sections.map(([text, Icon], i) => (
        <button
          key={text}
          onClick={() => tab(i === 0 ? -1 : i)}
          aria-pressed={i === (page < 0 || page === 4 ? 0 : page)}
        >
          <Icon />
          {text}
        </button>
      ))}
    </div>
  )
  const save = (
    <button className="primary" onClick={() => notify('Đã lưu thử trong bản xem trước')}>
      <Check /> Lưu thay đổi
    </button>
  )
  const form = (
    <Panel title="Thông tin tài khoản" icon={UserRound} cls="form">
      <div className="fields">
        <label>
          Họ và tên hiển thị
          <input
            autoComplete="off"
            name="display"
            maxLength="36"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Email đăng nhập
          <input type="email" name="email" autoComplete="off" readOnly value={email} />
        </label>
      </div>
      <div className="end">{save}</div>
    </Panel>
  )
  const info = (
    <Panel title="Thông tin cá nhân" cls="rows">
      {[
        ['Họ và tên', name],
        ['Email', email],
        ['Khoa', 'Công nghệ thông tin'],
        ['Trường', 'ĐH Sư phạm Hà Nội'],
      ].map(([a, b]) => (
        <div key={a}>
          <span>{a}</span>
          <b>{b}</b>
        </div>
      ))}
      <button className="textbtn" onClick={() => tab(0)}>
        <Pencil /> Chỉnh sửa hồ sơ
      </button>
    </Panel>
  )
  const faces = (
    <Panel title="Ảnh đại diện" icon={Palette} cls="faces">
      <div className="picker">
        {Array.from({ length: 6 }, (_, i) => (
          <button key={i} onClick={() => pick(i)} aria-label={'Ảnh ' + (i + 1)} aria-pressed={face === i}>
            <Face i={i} />
          </button>
        ))}
      </div>
      <button className="sub" onClick={() => notify('Tải ảnh sẽ được bật khi áp dụng thiết kế.')}>
        <Upload /> Tải ảnh lên
      </button>
    </Panel>
  )
  const security = (
    <button className="box security" onClick={() => tab(3)}>
      <span className="sym">
        <LockKeyhole />
      </span>
      <span>
        <b>Mật khẩu và bảo mật</b>
        <small>Đổi mật khẩu đăng nhập</small>
      </span>
      <ChevronRight />
    </button>
  )
  const secure = (
    <Panel title="Mật khẩu và bảo mật" icon={KeyRound} cls="form">
      <div className="fields">
        {['Mật khẩu hiện tại', 'Mật khẩu mới', 'Xác nhận mật khẩu'].map((label) => (
          <label key={label}>
            {label}
            <span className="fake">••••••••</span>
          </label>
        ))}
      </div>
      <p>Chỉ minh họa, không nhập mật khẩu thật.</p>
    </Panel>
  )
  const facts = (
    <div className="facts">
      {[
        [BookOpen, '7', 'Môn học'],
        [GraduationCap, '48', 'Bài đã học'],
        [Star, '86%', 'Điểm trung bình'],
      ].map(([Icon, n, t]) => (
        <div key={t}>
          <Icon />
          <b>{n}</b>
          <span>{t}</span>
        </div>
      ))}
    </div>
  )
  const courses = (
    <Panel title="Môn đang học" cls="courses">
      {topics.slice(0, 3).map((t, i) => (
        <div key={t} style={{ '--tone': inks[i] }}>
          <Course i={i} />
          <span>
            {t}
            <i>
              <b style={{ width: [62, 85, 46][i] + '%' }} />
            </i>
          </span>
          <strong>{[62, 85, 46][i]}%</strong>
        </div>
      ))}
    </Panel>
  )
  const chart = (
    <Panel title="Điểm 12 lần luyện tập gần nhất" cls="chart">
      <div>
        {score.map((n, i) => (
          <i key={i} style={{ height: n + '%', opacity: 0.4 + n * 0.006 }} />
        ))}
      </div>
      <small>Trung bình 86% · Cao nhất 100%</small>
    </Panel>
  )
  const awards = (
    <Panel title="Huy hiệu học tập" cls="awards">
      <div>
        {[
          [Medal, 'Chăm chỉ'],
          [Star, 'Điểm 10'],
          [Flame, '7 ngày'],
        ].map(([Icon, label], i) => (
          <div key={label}>
            <span
              style={{
                background: ['#fff0ba', '#e8e0ff', '#ffe1cb'][i],
                color: ['#985800', '#562ca6', '#b84410'][i],
              }}
            >
              <Icon />
            </span>
            {label}
          </div>
        ))}
      </div>
    </Panel>
  )
  const ring = (
    <div className="ring">
      <div>
        <strong>75%</strong>
        <span>6 / 8 bài</span>
      </div>
    </div>
  )
  const daily = (
    <Panel title="Mục tiêu tuần" cls="daily">
      {ring}
      <p>Còn 2 bài để đạt mục tiêu.</p>
    </Panel>
  )
  const journal = (
    <Panel title="Hoạt động gần đây" cls="journal">
      {[
        'Hoàn thành bài Gradient Descent',
        'Luyện tập Toán rời rạc',
        'Hoàn thành bài Mạng không dây',
        'Luyện tập Kiểm thử phần mềm',
      ].map((t, i) => (
        <div key={i}>
          <Course i={i} />
          <span>
            <b>{t}</b>
            <small>{['Hôm nay', 'Hôm qua', 'Thứ tư', 'Thứ ba'][i]}</small>
          </span>
          <strong>{['18 phút', '9/10', '16 phút', '8/10'][i]}</strong>
        </div>
      ))}
    </Panel>
  )
  const options = (
    <Panel title="Chọn khung chào" icon={Image} cls="covers">
      <div>
        {swatches.map((v, i) => (
          <button key={v} aria-pressed={v === scene} onClick={() => setScene(v)}>
            <span>
              <View scene={v} crop />
            </span>
            {titles[i]}
          </button>
        ))}
      </div>
    </Panel>
  )
  const banner = (
    <div className="art" style={{ color: SCENES[scene].ink }}>
      <View scene={scene} />
      {identity}
    </div>
  )
  const post = (
    <div className="photo">
      <View scene={scene} crop />
    </div>
  )
  const mono = (
    <div className="box mono">
      {identity}
      {menu}
    </div>
  )
  const chip = (
    <div className="idline">
      <GraduationCap /> ĐH Sư phạm Hà Nội
    </div>
  )
  const general = (
    <div className="stack">
      {form}
      {security}
    </div>
  )
  const steps = (
    <div className="box steps">
      {[
        ['Thông tin cá nhân', UserRound, 0],
        ['Ảnh đại diện', Camera, 4],
        ['Khung chào', Image, 2],
        ['Tiến độ học tập', ChartNoAxesColumn, 1],
        ['Đổi mật khẩu', KeyRound, 3],
      ].map(([t, Icon, n]) => (
        <button onClick={() => tab(n)} key={t}>
          <Icon />
          {t}
          <ChevronRight />
        </button>
      ))}
    </div>
  )
  const edit = (
    <button className="primary" onClick={() => tab(0)}>
      <Pencil /> Chỉnh sửa hồ sơ
    </button>
  )
  const date = (
    <div className="idline">
      <CalendarDays /> Học kỳ 1 · 2026–2027
    </div>
  )
  const student = (
    <div className="pass">
      {chip}
      {identity}
      <div className="barcode" />
      <b>SV · 2026 0318</b>
    </div>
  )
  const actions = (
    <div className="tools">
      {edit}
      <button className="sub" onClick={() => tab(3)}>
        <KeyRound /> Bảo mật
      </button>
    </div>
  )
  const layouts = {
    1: (
      <>
        {banner}
        {menu}
        <div className="cols left">
          {faces}
          {general}
        </div>
      </>
    ),
    2: (
      <div className="cols left">
        {mono}
        <div className="stack">
          <h2>Cài đặt hồ sơ</h2>
          {form}
          {faces}
          {security}
        </div>
      </div>
    ),
    3: (
      <>
        <div className="line">
          {identity}
          {menu}
        </div>
        <div className="cols right">
          <div className="stack">
            {facts}
            {courses}
          </div>
          <div className="stack">
            {daily}
            {actions}
          </div>
        </div>
      </>
    ),
    4: (
      <>
        <div className="line">
          <h2>Hồ sơ sinh viên</h2>
          {menu}
        </div>
        <div className="cols left">
          {student}
          <div className="stack">
            {info}
            {security}
          </div>
        </div>
      </>
    ),
    5: (
      <div className="narrow">
        <h2>Hồ sơ của tôi</h2>
        {menu}
        <div className="line">
          {identity}
          <button className="sub" onClick={() => tab(4)}>
            Đổi ảnh
          </button>
        </div>
        {general}
      </div>
    ),
    6: (
      <>
        <div className="line">
          <h2>Chọn diện mạo</h2>
          {menu}
        </div>
        <div className="cols equal">
          <div className="mirror">{identity}</div>
          <div className="stack">
            {faces}
            {form}
          </div>
        </div>
      </>
    ),
    7: (
      <>
        <div className="line">
          {identity}
          {actions}
        </div>
        <div className="cols left">
          <div className="stack">
            {menu}
            {facts}
          </div>
          <div className="stack">
            {chart}
            {journal}
          </div>
        </div>
      </>
    ),
    8: (
      <div className="notebook">
        <div className="cols left">
          <div className="stack">
            <div className="polaroid">{identity}</div>
            {menu}
          </div>
          <div className="stack">
            <h2>Sổ tay sinh viên</h2>
            {date}
            {info}
            {security}
          </div>
        </div>
      </div>
    ),
    9: (
      <div className="cols equal">
        <div className="stack">
          {banner}
          {facts}
        </div>
        <div className="stack">
          <h2>Quản lý tài khoản</h2>
          {steps}
        </div>
      </div>
    ),
    10: (
      <>
        <div className="cover">
          <View scene={scene} />
        </div>
        <div className="line overlap">
          {identity}
          {edit}
        </div>
        {menu}
        <div className="cols equal">
          {faces}
          {form}
        </div>
      </>
    ),
    11: (
      <>
        <div className="biggoal">
          {banner}
          <div className="goal">
            <small>Mục tiêu tuần</small>
            <h2>
              6 <span>/ 8 bài</span>
            </h2>
            <div className="ticks">
              {Array.from({ length: 8 }, (_, i) => (
                <i key={i}>{i < 6 && <Check />}</i>
              ))}
            </div>
          </div>
        </div>
        {menu}
        <div className="cols right">
          {courses}
          {awards}
        </div>
      </>
    ),
    12: (
      <>
        <div className="line">
          <h2>Hộ chiếu học tập</h2>
          {menu}
        </div>
        <div className="passport cols equal">
          <div className="stack">
            {identity}
            {info}
          </div>
          <div className="stack">
            {post}
            {awards}
            {facts}
          </div>
        </div>
      </>
    ),
    13: (
      <div className="work">
        {menu}
        <div className="stack">
          <h2>Thông tin của tôi</h2>
          {general}
        </div>
        <div className="stack">
          {identity}
          {faces}
        </div>
      </div>
    ),
    14: (
      <>
        <div className="line">
          <h2>Khung chào của tôi</h2>
          {menu}
        </div>
        <div className="cols right">
          {banner}
          {options}
        </div>
        <div className="line">
          {chip}
          {save}
        </div>
      </>
    ),
    15: (
      <div className="cols left">
        <div className="stack">
          {identity}
          {facts}
          {menu}
        </div>
        <div className="stack">
          <div className="line">
            <h2>Nhật ký học tập</h2>
            {date}
          </div>
          {journal}
          {chart}
        </div>
      </div>
    ),
    16: (
      <>
        <div className="club">
          {identity}
          <Course i={0} />
          <Course i={1} />
          {edit}
        </div>
        {menu}
        <div className="cols equal">
          {awards}
          {faces}
        </div>
        {facts}
      </>
    ),
    17: (
      <>
        <div className="line">
          {identity}
          {menu}
        </div>
        <div className="cols equal">
          {form}
          {secure}
        </div>
        {faces}
      </>
    ),
    18: (
      <>
        <div className="starlight">
          <View scene={scene} />
          {identity}
          {actions}
        </div>
        {menu}
        <div className="cols right">
          {form}
          {faces}
        </div>
      </>
    ),
    19: (
      <>
        <div className="line">
          {identity}
          {menu}
        </div>
        <div className="cols left">
          <div className="stack">
            {awards}
            {daily}
          </div>
          <div className="stack">
            {facts}
            {chart}
            {actions}
          </div>
        </div>
      </>
    ),
    20: (
      <div className="library">
        <div className="line">
          <h2>Thư viện của tôi</h2>
          {menu}
        </div>
        <div className="cols right">
          <div className="stack">
            {banner}
            {courses}
          </div>
          <div className="stack">
            {info}
            {security}
          </div>
        </div>
      </div>
    ),
  }
  const detail = [
    general,
    <>
      {facts}
      <div className="cols right">
        {courses}
        {daily}
      </div>
      {journal}
    </>,
    <>
      {banner}
      {options}
    </>,
    secure,
    <>
      {identity}
      {faces}
    </>,
  ]
  return (
    <div className={'profile d' + id + (small ? ' phone' : '')} style={{ '--accent': color }}>
      {page < 0 ? (
        layouts[id]
      ) : (
        <div className="detail">
          <div className="line">
            <button className="textbtn" onClick={() => tab(-1)}>
              ← Tổng quan
            </button>
            {menu}
          </div>
          {detail[page]}
        </div>
      )}
      {message && (
        <button className="notice" role="status" onClick={() => notify('')}>
          {message} ×
        </button>
      )}
    </div>
  )
}
