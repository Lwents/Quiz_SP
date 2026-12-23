import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  Radio,
  RefreshCw,
  UsersRound,
  UserRound,
} from 'lucide-react'
import { apiClient } from '../../../shared/api/client'
import { exportCsv } from '../../../shared/utils/csv'
import { dateTime } from '../../../shared/utils/format'
import { OwlMascot } from '../../chatbot/OwlMascot'
import { eventNames, formatCount, type Event } from '../adminTypes'
import { useAdminPresence } from '../useAdminPresence'
import { AdminTrend, Sparkline, type Point } from '../components/AdminTrend'
import { BarChart, ChartCard } from '../components/AdminCharts'
import '../overview.css'

type Overview = {
  period_days: number
  learning: {
    total_quizzes: number
    daily: { date: string; new_quizzes: number; submissions: number }[]
    subjects: { name: string; count: number }[]
  }
  recent_logins: (Event & { full_name: string | null })[]

  users: {
    total: number
    active: number
    inactive: number
    pending_verification: number
    no_access: number
    new_in_period: number
    by_role: { students: number; teachers: number; admins: number }
  }
  security: {
    failed_logins_in_period: number
    blocked_logins_in_period: number
    controls: string[]
  }
  user_chart: { date: string; new_users: number; total_users: number }[]
  login_chart: {
    date: string
    success: number
    failed: number
    blocked: number
  }[]
}
const count = (value?: number) => (value == null ? '—' : formatCount(value))
const sum = (rows: Point[]) => rows.reduce((total, p) => total + p.value, 0)
const tabs = {
  users: '?tab=users',
  active: '?tab=active',
  teachers: '?tab=teachers',
  reports: '?tab=reports',
  pending: '?tab=no-access',
  activity: '?tab=activity',
}
function Access({ users }: { users: Overview['users'] }) {
  const { active, total, pending_verification: pending, inactive } = users
  const percent = (n: number) => (total ? (100 * n) / total : 0)
  const segments = [
    { label: 'Có quyền truy cập', value: active, color: '#1757eb', to: tabs.users },
    { label: 'Chờ xác minh', value: pending, color: '#f9aa37', to: tabs.pending },
    { label: 'Bị khóa', value: inactive, color: '#98a9dd', to: tabs.pending },
  ]
  return (
    <section className="overview-panel overview-access">
      <h2>Quyền truy cập</h2>
      <Link
        to={tabs.users}
        className="overview-ring"
        style={{
          background: total
            ? 'conic-gradient(#1757eb ' +
              percent(active) +
              '%, #f9aa37 0 ' +
              percent(active + pending) +
              '%, #98a9dd 0)'
            : '#e9eef7',
        }}
      >
        <strong>
          {total ? percent(active).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%' : '—'}
        </strong>
        <span>Có quyền truy cập</span>
      </Link>
      <div>
        {segments.map((s) => (
          <Link key={s.label} to={s.to} className="overview-key">
            <i style={{ background: s.color }} />
            {s.label}
            <b>{formatCount(s.value)}</b>
          </Link>
        ))}
      </div>
    </section>
  )
}

function ActivityPanels({ data }: { data: Overview }) {
  const subjects = data.learning?.subjects ?? []
  const recent = data.recent_logins?.slice(0, 4) ?? []
  return (
    <div className="overview-columns">
      <section className="overview-panel">
        <Link to={tabs.reports + '&days=' + data.period_days} className="overview-row">
          <h2>Lượt nộp bài theo môn</h2>
          <ArrowUpRight size={19} />
        </Link>
        {subjects.length ? (
          <BarChart values={subjects.map((s) => ({ label: s.name, value: s.count }))} />
        ) : (
          <p className="mt-6 text-slate-500">Chưa có bài nộp theo môn trong kỳ.</p>
        )}
      </section>
      <section className="overview-panel">
        <Link to={tabs.activity} className="overview-row">
          <h2>Đăng nhập gần đây</h2>
          <ArrowUpRight size={19} />
        </Link>
        {recent.map((e) => (
          <div className="overview-event" key={e.id}>
            <span aria-hidden="true">
              {e.full_name?.trim().charAt(0).toUpperCase() || <UserRound size={17} />}
            </span>
            <div>
              <b>{e.full_name || e.email || 'Chưa xác định'}</b>
              <p>{eventNames[e.action] ?? e.action}</p>
            </div>
            <time dateTime={e.occurred_at}>{dateTime(e.occurred_at)}</time>
          </div>
        ))}
        {!recent.length && <p className="mt-6 text-slate-500">Chưa có hoạt động đăng nhập.</p>}
      </section>
    </div>
  )
}

export function AdminAnalyticsPage() {
  const [days, setDays] = useState(7)
  const [refresh, setRefresh] = useState(0)
  const [data, setData] = useState<Overview | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [measure, setMeasure] = useState(0)
  const { snapshot, connected } = useAdminPresence()
  function reload(nextDays = days) {
    setLoading(true)
    setFailed(false)
    setDays(nextDays)
    setRefresh((r) => r + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    apiClient
      .get<Overview>('/stats/admin/overview', { params: { days }, signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted) setData(r.data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [days, refresh])
  const period = data?.period_days ?? days
  const online = connected ? snapshot?.total : undefined
  const users = data?.users
  const learning = data?.learning
  const submissions = learning?.daily.map((row) => ({ date: row.date, value: row.submissions })) ?? []
  const registrations = data?.user_chart.map((row) => ({ date: row.date, value: row.new_users })) ?? []
  const quizzes = learning?.daily.map((row) => ({ date: row.date, value: row.new_quizzes })) ?? []
  const measures = [
    { name: 'Lượt nộp bài', rows: submissions },
    { name: 'Đăng ký mới', rows: registrations },
    { name: 'Đề thi mới', rows: quizzes },
    {
      name: 'Tổng tài khoản',
      rows: data?.user_chart.map((row) => ({ date: row.date, value: row.total_users })) ?? [],
      cumulative: true,
    },
    ...(['success', 'failed', 'blocked'] as const).map((key, i) => ({
      name: ['Đăng nhập thành công', 'Đăng nhập lỗi', 'Đăng nhập bị chặn'][i],
      rows: data?.login_chart.map((row) => ({ date: row.date, value: row[key] })) ?? [],
    })),
  ]
  const selected = measures[measure]
  const cards = [
    { name: 'Tài khoản', value: users?.total, icon: UsersRound, to: tabs.users, trend: registrations },
    { name: 'Đang hoạt động', value: online, icon: Radio, to: tabs.active },
    { name: 'Đề thi', value: learning?.total_quizzes, icon: BookOpen, to: tabs.teachers, trend: quizzes },
    {
      name: 'Lượt nộp bài',
      value: learning ? sum(submissions) : undefined,
      icon: GraduationCap,
      to: tabs.reports + '&days=' + period,
      trend: submissions,
    },
  ]
  return (
    <>
      <div className="overview-welcome">
        <div>
          <h1>Trung tâm quản trị</h1>
          <p>
            {online == null ? 'Đang kết nối…' : formatCount(online) + ' người trực tuyến'}
            {users && (
              <>
                <span className="overview-dot"> · </span>
                <Link to={tabs.pending}>
                  {formatCount(users.pending_verification)} tài khoản chờ xác minh
                </Link>
              </>
            )}
          </p>
        </div>
        <Link className="staff-primary" to={tabs.users}>
          Xem tài khoản <ArrowRight size={17} />
        </Link>
        <OwlMascot className="overview-owl" />
      </div>
      <div className="overview-stats">
        {cards.map((card) => (
          <Link to={card.to} key={card.name}>
            <span>
              <card.icon size={19} />
              {card.name}
            </span>
            <div>
              <strong>{count(card.value)}</strong>
              {card.trend?.length ? (
                <Sparkline
                  values={card.trend.map((p) => p.value)}
                  label={
                    (card.name === 'Tài khoản'
                      ? 'Đăng ký mới'
                      : card.name === 'Đề thi'
                        ? 'Đề thi mới'
                        : card.name) +
                    ' trong ' +
                    period +
                    ' ngày'
                  }
                />
              ) : (
                !card.trend && (
                  <span className="overview-live" data-connected={connected}>
                    <i />
                    {connected ? 'Trực tiếp' : 'Kết nối…'}
                  </span>
                )
              )}
            </div>
          </Link>
        ))}
      </div>
      {failed && (
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-800">
          Không cập nhật được số liệu. {data && 'Đang hiển thị dữ liệu lần trước. '}
          <button className="font-bold underline" onClick={() => reload()}>
            Thử lại
          </button>
        </p>
      )}
      {loading && !data && (
        <div data-page-loading role="status" className="overview-panel min-h-80 text-slate-500">
          Đang tải số liệu…
        </div>
      )}
      {data && (
        <>
          <div className="overview-columns overview-main">
            <section className="overview-panel overview-trend" aria-busy={loading}>
              <div className="overview-row">
                <div>
                  <h2>{selected.cumulative ? 'Tổng tài khoản' : 'Tổng ' + period + ' ngày qua'}</h2>
                  <strong>
                    {selected.rows.length
                      ? count(selected.cumulative ? selected.rows.at(-1)?.value : sum(selected.rows))
                      : '—'}
                  </strong>
                </div>
                <div className="overview-filters">
                  <select
                    aria-label="Chỉ số biểu đồ"
                    value={measure}
                    onChange={(e) => setMeasure(Number(e.target.value))}
                  >
                    {measures.map((m, i) => (
                      <option value={i} key={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Khoảng thống kê"
                    value={failed ? period : days}
                    onChange={(e) => reload(Number(e.target.value))}
                  >
                    {[7, 30, 90].map((d) => (
                      <option key={d} value={d}>
                        {d} ngày
                      </option>
                    ))}
                  </select>
                  <button
                    aria-label="Làm mới số liệu"
                    title="Làm mới số liệu"
                    disabled={loading}
                    onClick={() => reload()}
                  >
                    <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
                  </button>
                </div>
              </div>
              <AdminTrend key={period + '-' + measure} rows={selected.rows} label={selected.name} />
            </section>
            <Access users={data.users} />
          </div>
          <div className="overview-row overview-export">
            <p>
              Thống kê {period} ngày theo UTC · {count(data.users.new_in_period)} tài khoản mới
            </p>
            <button
              disabled={loading}
              onClick={() =>
                exportCsv('thong-ke-nguoi-dung.csv', [
                  ['Ngày (UTC)', 'Tài khoản mới', 'Tổng tài khoản'],
                  ...data.user_chart.map((d) => [d.date, d.new_users, d.total_users]),
                ])
              }
            >
              Xuất CSV
            </button>
          </div>
          <ActivityPanels data={data} />
          <div className="overview-columns">
            <ChartCard title="Phân bố vai trò">
              <BarChart
                values={[
                  { label: 'Sinh viên', value: data.users.by_role.students },
                  { label: 'Giáo viên', value: data.users.by_role.teachers },
                  { label: 'Quản trị viên', value: data.users.by_role.admins },
                ]}
              />
            </ChartCard>
            <ChartCard title="Kết quả đăng nhập trong kỳ">
              <BarChart
                color="bg-violet-500"
                values={[
                  { label: 'Thành công', value: data.login_chart.reduce((n, d) => n + d.success, 0) },
                  { label: 'Sai thông tin', value: data.security.failed_logins_in_period },
                  { label: 'Bị chặn', value: data.security.blocked_logins_in_period },
                ]}
              />
            </ChartCard>
          </div>
        </>
      )}
    </>
  )
}
