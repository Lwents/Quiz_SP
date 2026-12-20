import { LinkedText } from "../components/LinkedText";
import { useEffect, useState } from "react";
import { Bell, Maximize2, X } from "lucide-react";
import { ImageViewer } from "../components/QuestionContent";
import { resolveMediaUrl } from "../api/urls";
import { apiClient } from "../api/client";
type Message = {
  id: string;
  title: string;
  message: string;
  created_at: string;
  read: boolean;
  image_url?: string | null;
  link_url?: string | null;
  link_label?: string | null;
};
export function NotificationInbox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null);
  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      apiClient
        .get<Message[]>("/notifications")
        .then((r) => {
          if (active) {
            setMessages(r.data);
            setFailed(false);
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    };
    load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const unread = messages.filter((m) => !m.read).length;
  return (
    <>
      <button
        type="button"
        aria-label={`Thông báo, ${unread} chưa đọc`}
        className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100"
        onClick={() => setOpen(true)}
      >
        <Bell size={20} />
        {!!unread && (
          <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30"
          onClick={() => setOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Thông báo"
            className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="mb-4 flex justify-between">
              <h2 className="text-xl font-bold">Thông báo</h2>
              <button
                aria-label="Đóng thông báo"
                onClick={() => setOpen(false)}
              >
                <X />
              </button>
            </header>
            {failed && (
              <p className="text-sm text-rose-600">Chưa tải được thông báo.</p>
            )}
            {!messages.length && !failed && (
              <p className="text-sm text-slate-500">Chưa có thông báo.</p>
            )}
            {messages.map((m) => (
              <article
                key={m.id}
                className={`mb-3 rounded-xl border p-4 ${m.read ? "bg-white" : "border-blue-200 bg-blue-50"}`}
              >
                <h3 className="font-bold">{m.title}</h3>
                {m.image_url && (
                  <button
                    type="button"
                    aria-label="Phóng to ảnh"
                    onClick={() => setZoom({ src: resolveMediaUrl(m.image_url!), alt: m.title })}
                    className="group relative mt-2 block w-full cursor-zoom-in overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                  >
                    <img src={resolveMediaUrl(m.image_url)} alt="" loading="lazy" className="max-h-72 w-full object-contain" />
                    <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-1 text-[11px] text-white">
                      <Maximize2 size={14} />Bấm để phóng to
                    </span>
                  </button>
                )}
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">
                  <LinkedText text={m.message} />
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {new Date(m.created_at).toLocaleString("vi-VN")}
                </p>
                {m.link_url && (
                  <a
                    href={m.link_url}
                    className="mt-2 inline-block rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    {m.link_label || "Xem ngay"}
                  </a>
                )}
                {!m.read && (
                  <button
                    className="mt-2 text-xs font-bold text-blue-600"
                    onClick={async () => {
                      try {
                        await apiClient.post(`/notifications/${m.id}/read`);
                        setMessages((prev) =>
                          prev.map((n) =>
                            n.id === m.id ? { ...n, read: true } : n,
                          ),
                        );
                      } catch {
                        setFailed(true);
                      }
                    }}
                  >
                    Đánh dấu đã đọc
                  </button>
                )}
              </article>
            ))}
          </section>
        </div>
      )}
      {zoom && <ImageViewer src={zoom.src} alt={zoom.alt} onClose={() => setZoom(null)} />}
    </>
  );
}
