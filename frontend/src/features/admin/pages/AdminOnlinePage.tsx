import { dateTime } from "../../../shared/utils/format";
import { useAdminPresence } from "../useAdminPresence";

export function AdminOnlinePage() {
  const { snapshot, connected } = useAdminPresence();
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Đang hoạt động</h2>
        <span
          role="status"
          className={`rounded-full px-3 py-1 text-xs font-bold ${connected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
        >
          {connected ? "● Trực tiếp" : "Đang kết nối lại…"}
        </span>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-3xl font-black text-slate-900">
          {snapshot?.total ?? "—"}{" "}
          <span className="text-base font-medium">người đang online</span>
        </p>
        <p className="mt-2 text-sm text-slate-500">
          Người dùng đang mở web ở tab hiển thị. Cập nhật trực tiếp; kết nối mất
          đột ngột sẽ được loại sau tối đa 45 giây.
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Cập nhật: {dateTime(snapshot?.updated_at)}
        </p>
        <div className="mt-5 space-y-3">
          {snapshot?.users.map((user) => (
            <article
              key={user.id}
              className="flex items-center gap-3 rounded-xl border p-4"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900">{user.full_name}</h3>
                <p className="break-all text-sm text-slate-500">{user.email}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Tín hiệu gần nhất: {dateTime(user.last_seen_at)}
                </p>
              </div>
            </article>
          ))}
          {connected && snapshot?.total === 0 && (
            <p className="text-sm text-slate-500">
              Hiện chưa có người dùng online.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
