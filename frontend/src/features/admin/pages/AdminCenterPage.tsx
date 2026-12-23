import { PageHead } from "../../banners/PageHead";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { consumeAdminTurn } from "../../../shared/motion/pageMotion";
import { prefersReducedMotion } from "../../../shared/motion/morph";
import {
  Activity,
  Bell,
  ChartNoAxesCombined,
  Database,
  Flag,
  GraduationCap,
  HeartPulse,
  History,
  Settings2,
  ToggleRight,
  ShieldCheck,
  Users,
  Monitor,
  RefreshCw,
} from "lucide-react";
import { apiClient } from "../../../shared/api/client";
import { toast } from "../../../shared/stores/toastStore";
import { AdminAnalyticsPage } from "./AdminAnalyticsPage";
import { AdminAccounts } from "./AdminAccounts";
import { AdminReports } from "./AdminReports";
import { AdminOnlinePage } from "./AdminOnlinePage";
import { AdminIntegrationsPage } from "./AdminIntegrationsPage";
import { FeatureSwitches } from "../components/FeatureSwitches";
import { StaffingPanel } from "../../teaching/components/StaffingPanel";
import { BackupSettingsPage } from "./BackupSettingsPage";
import { AdminIssueReports } from "../../issue-reports/AdminIssueReports";
import { dateTime } from "../../../shared/utils/format";
import { exportCsv } from "../../../shared/utils/csv";
import { eventNames } from "../adminTypes";
import type { Event, Session, Policy, Notice } from "../adminTypes";
import { PopupFields, EMPTY_POPUP } from "../../announcements/PopupFields";

const tabs = [
  { id: "overview", name: "Tổng quan & biểu đồ", icon: ChartNoAxesCombined },
  { id: "users", name: "Quản lý tài khoản", icon: Users },
  { id: "teachers", name: "Môn học & giáo viên", icon: GraduationCap },
  { id: "features", name: "Bật tắt chức năng", icon: ToggleRight },
  { id: "active", name: "Đang hoạt động", icon: Activity },
  { id: "sessions", name: "Phiên đăng nhập", icon: Monitor },
  { id: "activity", name: "Nhật ký hoạt động", icon: History },
  { id: "security", name: "Bảo mật & cấu hình", icon: ShieldCheck },
  { id: "health", name: "Sức khỏe hệ thống", icon: HeartPulse },
  { id: "reports", name: "Báo cáo luyện tập", icon: ChartNoAxesCombined },
  { id: "notices", name: "Thông báo", icon: Bell },
  { id: "issues", name: "Báo lỗi người dùng", icon: Flag },
  { id: "backup", name: "Sao lưu & khôi phục", icon: Database },
];
export const adminButton =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50";
export const adminInput =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const panel = "rounded-2xl border border-slate-200 bg-white p-5";
function errorMessage(error: unknown) {
  const detail = (error as { response?: { data?: { detail?: unknown } } })
    ?.response?.data?.detail;
  return typeof detail === "string"
    ? detail
    : "Không thể hoàn thành thao tác. Hãy thử lại.";
}

export function AdminCenterPage() {
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const requestedTab = params.get("tab");
  const legacyConfiguration = requestedTab === "ai" || requestedTab === "email";
  const configurationSections = [
    { id: "policy", name: "Bảo mật" }, { id: "ai", name: "AI" }, { id: "email", name: "Email SMTP" },
  ];
  const configurationSection = legacyConfiguration ? requestedTab! : configurationSections.some((s) => s.id === params.get("section")) ? params.get("section")! : "policy";
  // "no-access" is a sub-page of Quản lý tài khoản: reachable by link, not listed in the menu.
  const tab = legacyConfiguration ? "security" : tabs.some((t) => t.id === requestedTab) || requestedTab === "no-access"
    ? requestedTab!
    : "overview";
  const activeNav = tab === "no-access" ? "users" : tab;
  const contentRef = useRef<HTMLDivElement>(null);
  const contentAnimRef = useRef<Animation | null>(null);
  const lastTabRef = useRef<string | null>(null);
  const [mountedConfigSections, setMountedConfigSections] = useState<Record<string, boolean>>(() => ({
    [configurationSection]: true,
  }));

  useEffect(() => {
    setMountedConfigSections((prev) => (prev[configurationSection] ? prev : { ...prev, [configurationSection]: true }));
  }, [configurationSection]);

  useLayoutEffect(() => {
    if (lastTabRef.current === null) {
      lastTabRef.current = tab;
      return;
    }
    if (lastTabRef.current === tab) return;
    lastTabRef.current = tab;
    const turn = consumeAdminTurn(search);
    if (turn && window.scrollY !== turn.scrollY) {
      window.scrollTo(0, turn.scrollY);
    }
    if (prefersReducedMotion() || !contentRef.current) return;
    const dir = turn?.dir ?? 1;
    contentAnimRef.current?.cancel();
    contentAnimRef.current = contentRef.current.animate(
      [
        { opacity: 0.12, transform: `translate3d(${dir * 48}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 300, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' },
    );
  }, [tab, search]);

  useEffect(() => {
    if (legacyConfiguration) setParams({ tab: "security", section: requestedTab! }, { replace: true });
  }, [legacyConfiguration, requestedTab, setParams]);
  const tools = (
    <aside>
      {tab === "overview" && <h2>Công cụ quản trị</h2>}
      <select className="admin-select" aria-label="Chọn công cụ quản trị"
        value={tab} onChange={e => setParams({ tab: e.target.value })}>
        {tab === 'no-access' && <option value="no-access">Chưa có quyền truy cập</option>}
        {tabs.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <nav aria-label="Công cụ quản trị" className="admin-tools">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setParams({ tab: t.id })}
            aria-current={activeNav === t.id ? "page" : undefined}
          >
            <t.icon size={17} />
            {t.name}
          </button>
        ))}
      </nav>
    </aside>
  );
  return (
    <div className={tab === "overview" ? "admin-home" : "mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"}>
      {tab !== "overview" && <PageHead title="Trung tâm quản trị" about="Quản lý tài khoản, môn học và hoạt động của hệ thống." />}
      <div className="admin-layout">
        {tab !== "overview" && tools}
        <div ref={contentRef} className="admin-content">
          {tab === "overview" ? (
            <AdminAnalyticsPage />
          ) : tab === "users" ? (
            <AdminAccounts key="with" access="with" />
          ) : tab === "no-access" ? (
            <AdminAccounts key="without" access="without" />
          ) : tab === "reports" ? (
            <AdminReports />
          ) : tab === "active" ? (
            <AdminOnlinePage />
          ) : tab === "teachers" ? (
            <StaffingPanel />
          ) : tab === "features" ? (
            <FeatureSwitches />
          ) : tab === "backup" ? (
            <BackupSettingsPage embedded />
          ) : tab === "issues" ? (
            <AdminIssueReports />
          ) : tab === "security" ? (
            <div className="space-y-5">
              <div role="tablist" aria-label="Các phần cấu hình" className="relative grid grid-cols-3 rounded-xl border border-slate-200 bg-slate-100 p-1">
                <span aria-hidden="true" className="absolute bottom-1 left-1 top-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-white shadow-sm transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateX(${configurationSections.findIndex((s) => s.id === configurationSection) * 100}%)` }} />
                {configurationSections.map((section) => <button key={section.id} id={`settings-tab-${section.id}`} role="tab" aria-selected={configurationSection === section.id} aria-controls={`settings-panel-${section.id}`}
                  onClick={() => setParams({ tab: "security", section: section.id })}
                  onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                    event.preventDefault();
                    const index = configurationSections.findIndex((s) => s.id === section.id);
                    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + (event.key === 'ArrowRight' ? 1 : 2)) % 3;
                    setParams({ tab: 'security', section: configurationSections[next].id });
                    document.getElementById(`settings-tab-${configurationSections[next].id}`)?.focus();
                  }} tabIndex={configurationSection === section.id ? 0 : -1}
                  className={`relative min-w-0 rounded-lg px-2 py-3 text-sm font-semibold transition-colors ${configurationSection === section.id ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'}`}>{section.name}</button>)}
              </div>
              {configurationSections.map((section) => <section key={section.id} id={`settings-panel-${section.id}`} role="tabpanel" aria-labelledby={`settings-tab-${section.id}`} hidden={configurationSection !== section.id} className={configurationSection === section.id ? 'settings-panel-enter' : ''}>
                {mountedConfigSections[section.id] && (section.id === 'policy' ? <Operations tab="security" /> : <AdminIntegrationsPage kind={section.id as 'ai' | 'email'} />)}
              </section>)}
            </div>
          ) : (
            <Operations key={tab} tab={tab} />
          )}
        </div>
        {tab === "overview" && tools}
      </div>
    </div>
  );
}

function Operations({ tab }: { tab: string }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [logs, setLogs] = useState<Event[]>([]);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [health, setHealth] = useState<Record<
    string,
    number | string | null
  > | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("");
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState({
    title: "",
    message: "",
    audience: "ALL",
    ...EMPTY_POPUP,
  });
  const [editing, setEditing] = useState<string | null>(null);
  const [showAgain, setShowAgain] = useState(false);
  const resetNotice = () => {
    setNotice({ title: "", message: "", audience: "ALL", ...EMPTY_POPUP });
    setEditing(null);
    setShowAgain(false);
  };
  const startEdit = (n: Notice) => {
    setEditing(n.id);
    setShowAgain(false);
    setNotice({
      title: n.title,
      message: n.message,
      audience: n.audience,
      popup: Boolean(n.popup),
      image_url: n.image_url ?? "",
      link_url: n.link_url ?? "",
      link_label: n.link_label ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === "sessions")
        setSessions(
          (
            await apiClient.get<Session[]>("/admin/sessions", {
              params: { active_only: false },
            })
          ).data,
        );
      if (tab === "activity")
        setLogs(
          (
            await apiClient.get<Event[]>("/admin/activity", {
              params: { action, offset },
            })
          ).data,
        );
      if (tab === "security")
        setPolicy((await apiClient.get<Policy>("/admin/policy")).data);
      if (tab === "health")
        setHealth((await apiClient.get("/admin/health")).data);
      if (tab === "notices")
        setNotices(
          (await apiClient.get<Notice[]>("/admin/announcements")).data,
        );
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [tab, action, offset]);
  useEffect(() => {
    void load();
  }, [load, tab]);
  const mutate = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      await load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-slate-900">
          {tab === "security" ? "Chính sách bảo mật" : tabs.find((t) => t.id === tab)?.name}
        </h2>
        <button className={adminButton} disabled={loading} onClick={load}>
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>
      {loading && <p className="text-sm text-slate-500">Đang tải dữ liệu…</p>}
      {tab === "sessions" && (
        <section className={panel}>
          <p className="mb-4 text-sm text-slate-500">
            Phiên được theo dõi từ khi bật chức năng này. Phiên cũ cần đăng nhập
            lại để xuất hiện; đặt lại mật khẩu sẽ thu hồi cả token cũ.
          </p>
          <div className="space-y-3">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row"
              >
                <div>
                  <p className="font-bold">{s.full_name}</p>
                  <p className="text-sm text-slate-600">{s.email}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Bắt đầu: {dateTime(s.created_at)} · Gần nhất:{" "}
                    {dateTime(s.last_seen_at)} · Hết hạn:{" "}
                    {dateTime(s.expires_at)}
                  </p>
                </div>
                <button
                  disabled={busy}
                  className={`${adminButton} self-start text-rose-600`}
                  onClick={() => {
                    if (window.confirm(`Thu hồi phiên của ${s.email}?`))
                      void mutate(
                        () => apiClient.delete(`/admin/sessions/${s.id}`),
                        "Đã thu hồi phiên",
                      );
                  }}
                >
                  Thu hồi phiên
                </button>
              </div>
            ))}
            {!loading && !sessions.length && (
              <p className="text-sm text-slate-500">Không có phiên phù hợp.</p>
            )}
          </div>
        </section>
      )}
      {tab === "activity" && (
        <section className={panel}>
          <div className="mb-4 flex flex-wrap gap-2">
            <select
              aria-label="Loại hoạt động"
              className={`${adminInput} max-w-xs`}
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setOffset(0);
              }}
            >
              <option value="">Tất cả hoạt động</option>
              {Object.entries(eventNames).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <button
              className={adminButton}
              onClick={() =>
                exportCsv("nhat-ky.csv", [
                  ["Thời gian", "Tài khoản", "Hoạt động"],
                  ...logs.map((l) => [
                    dateTime(l.occurred_at),
                    l.email || "",
                    eventNames[l.action] || l.action,
                  ]),
                ])
              }
            >
              Xuất trang CSV
            </button>
          </div>
          <div className="divide-y">
            {logs.map((l) => (
              <div
                key={l.id}
                className="flex flex-col justify-between gap-1 py-3 text-sm sm:flex-row"
              >
                <span>
                  <strong>{eventNames[l.action] || l.action}</strong>
                  <br />
                  <span className="text-slate-500">
                    {l.email || "Không xác định"}
                  </span>
                </span>
                <time className="text-xs text-slate-500">
                  {dateTime(l.occurred_at)}
                </time>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <button
              disabled={!offset || loading}
              className={adminButton}
              onClick={() => setOffset(offset - 100)}
            >
              Trước
            </button>
            <button
              disabled={logs.length < 100 || loading}
              className={adminButton}
              onClick={() => setOffset(offset + 100)}
            >
              Tiếp
            </button>
          </div>
        </section>
      )}
      {tab === "security" && policy && (
        <form
          className={`${panel} space-y-5`}
          onSubmit={(e) => {
            e.preventDefault();
            if (window.confirm("Áp dụng chính sách bảo mật này cho hệ thống?"))
              void mutate(
                () => apiClient.put("/admin/policy", policy),
                "Đã lưu chính sách",
              );
          }}
        >
          <div className="flex items-center gap-2 font-bold">
            <Settings2 size={20} />
            Chính sách đang được thực thi trên backend
          </div>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={policy.registration_enabled}
              onChange={(e) =>
                setPolicy({ ...policy, registration_enabled: e.target.checked })
              }
            />
            Cho phép người dùng tự đăng ký
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["session_hours", "Thời lượng phiên mới (giờ)", 1, 168],
                [
                  "idle_minutes",
                  "Hết phiên khi không hoạt động (phút)",
                  5,
                  1440,
                ],
                [
                  "failed_attempts",
                  "Số lần nhập sai trước khi tạm khóa",
                  3,
                  30,
                ],
                ["failure_window_minutes", "Khoảng đếm nhập sai (phút)", 1, 60],
                ["lockout_minutes", "Thời gian tạm khóa (phút)", 1, 120],
              ] as const
            ).map(([key, label, min, max]) => (
              <label key={key} className="text-sm font-medium text-slate-700">
                {label}
                <input
                  className={`${adminInput} mt-1`}
                  required
                  type="number"
                  min={min}
                  max={max}
                  value={policy[key]}
                  onChange={(e) =>
                    setPolicy({ ...policy, [key]: Number(e.target.value) })
                  }
                />
              </label>
            ))}
          </div>
          <p className="text-xs leading-5 text-slate-500">
            Thời lượng phiên áp dụng cho lần đăng nhập mới; giới hạn không hoạt
            động được kiểm tra ở mỗi yêu cầu. Đổi mật khẩu vô hiệu hóa token cũ.
            Khóa tạm thời tự hết hạn theo cấu hình.
          </p>
          <button disabled={busy} className={`${adminButton} text-blue-700`}>
            {busy ? "Đang lưu…" : "Lưu cấu hình"}
          </button>
        </form>
      )}
      {tab === "health" && health && (
        <section className={panel}>
          <p className="mb-5 text-sm text-slate-500">{health.scope}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["Cơ sở dữ liệu", `${health.database_ms} ms`],
              [
                "Thời gian backend chạy",
                `${Math.floor(Number(health.uptime_seconds) / 60)} phút`,
              ],
              [
                "CPU load trung bình 1 phút",
                `${Number(health.cpu_load_1m).toFixed(2)} / ${health.cpu_count} CPU`,
              ],
              [
                "RAM khả dụng / tổng",
                `${health.memory_available ? (Number(health.memory_available) / 2 ** 30).toFixed(2) : "—"} / ${health.memory_total ? (Number(health.memory_total) / 2 ** 30).toFixed(2) : "—"} GB`,
              ],
              [
                "Ổ đĩa đã dùng / tổng",
                `${(Number(health.disk_used) / 2 ** 30).toFixed(1)} / ${(Number(health.disk_total) / 2 ** 30).toFixed(1)} GB`,
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === "notices" && (
        <>
          <form
            className={`${panel} space-y-3`}
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                async () => {
                  if (editing)
                    await apiClient.put(`/admin/announcements/${editing}`, { ...notice, show_again: showAgain });
                  else await apiClient.post("/admin/announcements", notice);
                  resetNotice();
                },
                editing ? "Đã lưu thay đổi" : "Đã đăng thông báo",
              );
            }}
          >
            <p className="text-sm text-slate-500">
              Thông báo xuất hiện ở hộp thư trong ứng dụng của đúng nhóm nhận.
            </p>
            <input
              aria-label="Tiêu đề thông báo"
              className={adminInput}
              required
              maxLength={160}
              placeholder="Tiêu đề"
              value={notice.title}
              onChange={(e) => setNotice({ ...notice, title: e.target.value })}
            />
            <textarea
              aria-label="Nội dung thông báo"
              className={adminInput}
              required
              maxLength={4000}
              rows={4}
              placeholder="Nội dung"
              value={notice.message}
              onChange={(e) =>
                setNotice({ ...notice, message: e.target.value })
              }
            />
            <select
              aria-label="Nhóm nhận"
              className={adminInput}
              value={notice.audience}
              onChange={(e) =>
                setNotice({ ...notice, audience: e.target.value })
              }
            >
              <option value="ALL">Tất cả người dùng</option>
              <option value="STUDENT">Sinh viên</option>
              <option value="TEACHER">Giáo viên</option>
              <option value="ADMIN">Quản trị viên</option>
            </select>
            <PopupFields
              value={notice}
              title={notice.title}
              message={notice.message}
              onChange={(popup) => setNotice({ ...notice, ...popup })}
            />
            {editing && notice.popup && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="size-4 rounded border-slate-300" checked={showAgain} onChange={(e) => setShowAgain(e.target.checked)} />
                Hiện lại cho cả những người đã tắt thông báo này
              </label>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button className={adminButton} disabled={busy}>
                {editing ? "Lưu thay đổi" : "Đăng thông báo"}
              </button>
              {editing && (
                <button type="button" className="text-sm font-semibold text-slate-600 hover:underline" onClick={resetNotice}>
                  Hủy sửa
                </button>
              )}
              {editing && <span className="text-sm text-amber-700">Đang sửa một thông báo đã đăng</span>}
            </div>
          </form>
          <section className={`${panel} space-y-4`}>
            {notices.map((n) => (
              <article key={n.id} className="rounded-xl border p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-bold">{n.title}</h3>
                  <div className="flex shrink-0 items-center gap-4">
                  <button
                    type="button"
                    disabled={busy}
                    className="text-xs font-semibold text-blue-600"
                    onClick={() => startEdit(n)}
                  >
                    Sửa
                  </button>
                  <button
                    disabled={busy}
                    className="text-xs font-semibold text-rose-600"
                    onClick={() => {
                      if (window.confirm("Gỡ thông báo này?"))
                        void mutate(
                          () =>
                            apiClient.delete(`/admin/announcements/${n.id}`),
                          "Đã gỡ thông báo",
                        );
                      if (editing === n.id) resetNotice();
                    }}
                  >
                    Gỡ
                  </button>
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                  {n.message}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {n.popup && <span className="mr-2 rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-700">Hiện nổi</span>}
                  {n.audience === "ALL"
                    ? "Tất cả"
                    : n.audience === "ADMIN"
                      ? "Admin"
                      : n.audience === "TEACHER"
                        ? "Giáo viên"
                        : "Sinh viên"}{" "}
                  · {dateTime(n.created_at)}
                </p>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
