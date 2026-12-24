import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Check, Clock3, Inbox, Maximize2, RefreshCw, X } from 'lucide-react';
import { LinkedText } from '../components/LinkedText';
import { ImageViewer } from '../components/QuestionContent';
import { resolveMediaUrl } from '../api/urls';
import { apiClient } from '../api/client';
import { prefersReducedMotion } from '../motion/morph';
import './notificationInbox.css';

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

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const decodedImages = new Set<string>();

/** Pre-decode notification banner images while the inbox is closed so opening never stalls or jumps height. */
function preloadNoticeImages(list: Message[]) {
  for (const item of list) {
    if (!item.image_url) continue;
    const url = resolveMediaUrl(item.image_url);
    if (!url || decodedImages.has(url)) continue;
    decodedImages.add(url);
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    void img.decode?.().catch(() => undefined);
  }
}

function triggerOffset(panel: HTMLElement, trigger: HTMLElement | null) {
  if (!trigger) return { x: 0, y: -32 };
  const to = trigger.getBoundingClientRect();
  const from = panel.getBoundingClientRect();
  return {
    x: to.left + to.width / 2 - from.left - from.width / 2,
    y: to.top + to.height / 2 - from.top - from.height / 2,
  };
}

function NoticeImage({ src, title }: { src: string; title: string }) {
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (!src || failed) return null;
  return (
    <>
      <button ref={button} className="notice-image" type="button" aria-label={'Phóng to ảnh ' + title}
        onClick={() => setZoom(true)}>
        <img src={src} alt="" decoding="async" onError={() => setFailed(true)} />
        <span><Maximize2 size={15} /></span>
      </button>
      {zoom && <ImageViewer src={src} alt={title} onClose={() => {
        setZoom(false);
        requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
      }} />}
    </>
  );
}

function Notice({ message, onRead, close }: { message: Message; onRead: () => void; close: () => void }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const created = new Date(message.created_at);
  const markRead = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await apiClient.post('/notifications/' + message.id + '/read');
      onRead();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <article className="notice" data-unread={!message.read}>
      <div className="notice-meta">
        {!message.read && <span className="notice-new">Mới</span>}
        {!Number.isNaN(created.getTime()) && (
          <time dateTime={message.created_at} title={created.toLocaleString('vi-VN')}>
            <Clock3 size={14} />{timeFormat.format(created)} · {dateFormat.format(created)}
          </time>
        )}
      </div>
      <h3>{message.title}</h3>
      {message.image_url && <NoticeImage key={message.image_url} src={resolveMediaUrl(message.image_url)} title={message.title} />}
      {message.message && <p><LinkedText text={message.message} /></p>}
      {(message.link_url || !message.read) && (
        <div className="notice-actions">
          {message.link_url && (
            <Link className="notice-link" to={message.link_url} onClick={close}>
              {message.link_label || 'Xem ngay'} <ArrowRight size={16} />
            </Link>
          )}
          {!message.read && <button type="button" disabled={saving} onClick={markRead}>
            <Check size={16} />{saving ? 'Đang lưu…' : 'Đánh dấu đã đọc'}
          </button>}
        </div>
      )}
      {failed && <p role="alert">Chưa đánh dấu được. Bạn thử lại nhé.</p>}
    </article>
  );
}

export function NotificationInbox() {
  const bell = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelAnim = useRef<Animation | null>(null);
  const lastOffset = useRef<{ x: number; y: number }>({ x: 0, y: -32 });
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [onlyUnread, setOnlyUnread] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      apiClient.get<Message[]>('/notifications')
        .then(({ data }) => {
          if (!active) return;
          setMessages(data);
          setFailed(false);
          preloadNoticeImages(data);
        })
        .catch(() => { if (active) setFailed(true); });
    };
    load();
    document.addEventListener('visibilitychange', load);
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', load);
      clearInterval(timer);
    };
  }, [reload]);

  const unread = messages?.filter(m => !m.read) ?? [];
  const shown = onlyUnread ? unread : messages;

  const open = () => {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    if (onlyUnread) setOnlyUnread(false);
    panel.showModal();
    if (prefersReducedMotion()) return;

    // Measure once at full 1:1 size, then animate purely on the GPU compositor with WAAPI.
    const { x, y } = triggerOffset(panel, bell.current);
    lastOffset.current = { x, y };
    panelAnim.current?.cancel();
    const anim = panel.animate(
      [
        { opacity: 0, transform: `translate3d(${x}px, ${y}px, 0) scale(0.035)` },
        { opacity: 1, offset: 0.36, transform: `translate3d(${x * 0.22}px, ${y * 0.22}px, 0) scale(0.76)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.22, 0.8, 0.26, 1)', fill: 'none' },
    );
    panelAnim.current = anim;
    anim.finished.then(() => {
      if (panelAnim.current === anim) panelAnim.current = null;
    }).catch(() => undefined);

    listRef.current?.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 7px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 220, delay: 75, easing: 'ease-out', fill: 'backwards' },
    );
  };

  const close = async () => {
    const panel = dialog.current;
    if (!panel?.open || panel.hasAttribute('data-closing')) return;
    if (prefersReducedMotion()) {
      panel.close();
      return;
    }

    // If dismissed while still opening, reverse smoothly from the current interpolated frame.
    const running = panelAnim.current;
    const currentTransform = running ? getComputedStyle(panel).transform : 'translate3d(0, 0, 0) scale(1)';
    const currentOpacity = running ? Number(getComputedStyle(panel).opacity) || 1 : 1;
    if (!running) {
      lastOffset.current = triggerOffset(panel, bell.current);
    }
    running?.cancel();
    panelAnim.current = null;

    panel.setAttribute('data-closing', '');
    const { x, y } = lastOffset.current;
    const anim = panel.animate(
      [
        { opacity: currentOpacity, transform: currentTransform === 'none' ? 'translate3d(0, 0, 0) scale(1)' : currentTransform },
        { opacity: currentOpacity, offset: 0.65, transform: `translate3d(${x * 0.82}px, ${y * 0.82}px, 0) scale(0.18)` },
        { opacity: 0, transform: `translate3d(${x}px, ${y}px, 0) scale(0.035)` },
      ],
      { duration: 320, easing: 'cubic-bezier(0.38, 0, 0.28, 1)', fill: 'forwards' },
    );
    panelAnim.current = anim;
    await anim.finished.catch(() => undefined);
    anim.cancel();
    if (panelAnim.current === anim) panelAnim.current = null;
    panel.close();
    panel.removeAttribute('data-closing');
  };

  return (
    <>
      <button type="button" aria-label={`Thông báo, ${unread.length} chưa đọc`} aria-haspopup="dialog"
        ref={bell} className="inbox-trigger" onClick={open}>
        <Bell size={20} />
        {unread.length > 0 && <span>{unread.length > 99 ? '99+' : unread.length}</span>}
      </button>
      <dialog className="inbox-dialog" ref={dialog} aria-labelledby="inbox-title"
        onWheel={(event) => { if (event.target === event.currentTarget) event.preventDefault(); }}
        onCancel={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          void close();
        }}
        onClick={(event) => { if (event.target === event.currentTarget) void close(); }}>
        <div className="inbox-body">
          <header>
            <div className="inbox-title">
              <span><Bell size={21} /></span>
              <h2 id="inbox-title">Thông báo</h2>
              <button type="button" aria-label="Đóng thông báo" onClick={close}><X size={20} /></button>
            </div>
            {messages && messages.length > 1 && (
              <div className="inbox-filters">
                <button type="button" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>Tất cả</button>
                <button type="button" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>
                  Chưa đọc <span>{unread.length}</span>
                </button>
              </div>
            )}
          </header>
          <div ref={listRef} className="inbox-list" key={String(onlyUnread)}>
            {failed && <div className="inbox-error" role="alert">
              Chưa tải được thông báo.
              <button type="button" onClick={() => { setFailed(false); setReload(n => n + 1); }}><RefreshCw size={15} /> Thử lại</button>
            </div>}
            {!messages && !failed && <div className="inbox-empty" role="status">Đang tải thông báo…</div>}
            {shown?.length === 0 && !failed && <div className="inbox-empty" role="status">
              <Inbox size={30} />{onlyUnread ? 'Bạn đã đọc hết thông báo.' : 'Chưa có thông báo.'}
            </div>}
            {shown?.map(m => (
              <Notice key={m.id} message={m} close={close}
                onRead={() => setMessages(prev => prev?.map(n => n.id === m.id ? { ...n, read: true } : n) ?? null)} />
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
