import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Cable,
  Check,
  ChevronDown,
  Ellipsis,
  Focus,
  Minus,
  Plus,
  Send,
  Terminal,
  Undo2,
  X,
} from 'lucide-react';
import './touch.css';

type Device = {
  id: string;
  label: string;
  host: boolean;
  cli: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};
type Session = { name: string; prompt: string; output: string; busy: boolean; secret: boolean };
export type NetworkView = {
  name: string;
  devices: Device[];
  selected: string | null;
  ports: { name: string; used: boolean }[] | null;
  host: { values: string[]; error: string | null } | null;
  terminal: Session | null;
  wire: string | null;
  serial: string[] | null;
  remove: string | null;
  status: string;
};
type SendAction = (action: string, value?: string) => void;
type TouchProps = { view: NetworkView; send: SendAction; classic: () => void };
type Panel = 'devices' | 'menu' | 'ports' | 'add' | 'device' | 'delete' | null;
type Point = { x: number; y: number };
const HOLD_MS = 480;
const DRAG_PX = 8;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function TerminalPanel({ session, send }: { session: Session; send: SendAction }) {
  const [text, setText] = useState('');
  const history = useRef<string[]>([]);
  const index = useRef(0);
  const output = useRef<HTMLPreElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = output.current;
    if (!el) return;
    const scroll = () => {
      el.scrollTop = el.scrollHeight;
    };
    scroll();
    const resize = new ResizeObserver(scroll);
    resize.observe(el);
    return () => resize.disconnect();
  }, [session.output]);
  const recall = (step: number) => {
    if (session.secret) return;
    index.current = Math.min(history.current.length, Math.max(0, index.current + step));
    setText(history.current[index.current] ?? '');
    input.current?.focus();
  };
  return (
    <div className="net-terminal" role="dialog" aria-label="Console">
      <div className="net-row">
        <Terminal size={18} />
        <strong>{session.name}</strong>
        <button aria-label="Đóng console" onClick={() => send('close')}>
          <X />
        </button>
      </div>
      <pre ref={output}>{session.output}</pre>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (session.busy) {
            send('stop');
            return;
          }
          if (text.trim() && !session.secret) {
            history.current.push(text);
            history.current = history.current.slice(-60);
          }
          index.current = history.current.length;
          send('line', text);
          setText('');
          input.current?.focus();
        }}
      >
        <div className="net-row">
          <button type="button" onClick={() => recall(-1)} aria-label="Lệnh trước">
            <ArrowUp />
          </button>
          <button type="button" onClick={() => recall(1)} aria-label="Lệnh sau">
            <ArrowDown />
          </button>
          {['?', '/', '-', '.'].map((key) => (
            <button
              type="button"
              key={key}
              onClick={() => {
                setText(text + key);
                input.current?.focus();
              }}
            >
              {key}
            </button>
          ))}
        </div>
        <div className="net-row">
          <code>{session.prompt}</code>
          <input
            ref={input}
            aria-label="Nhập lệnh"
            type={session.secret ? 'password' : 'text'}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            enterKeyHint="send"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                recall(e.key === 'ArrowUp' ? -1 : 1);
              }
            }}
          />
          <button aria-label={session.busy ? 'Dừng' : 'Gửi lệnh'} className="primary">
            {session.busy ? 'Dừng' : <Send />}
          </button>
        </div>
      </form>
    </div>
  );
}

function HostPanel({ host, send }: { host: NonNullable<NetworkView['host']>; send: SendAction }) {
  const [values, set] = useState(host.values);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send('apply', JSON.stringify(values));
      }}
    >
      {['Tên máy', 'Địa chỉ IP', 'Subnet mask', 'Gateway'].map((label, i) => (
        <label key={label}>
          {label}
          <input
            inputMode={i ? 'decimal' : 'text'}
            value={values[i]}
            autoComplete="off"
            onChange={(e) => set(values.map((v, j) => (i === j ? e.target.value : v)))}
          />
        </label>
      ))}
      {host.error && <p role="alert">{host.error}</p>}
      <div className="net-row">
        <button type="button" onClick={() => send('dhcp', JSON.stringify(values))}>
          Dùng DHCP
        </button>
        <button className="primary">
          <Check />
          Lưu
        </button>
      </div>
    </form>
  );
}

export function TouchNetwork({ view, send, classic }: TouchProps) {
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState('');
  const previous = useRef(view.status);
  useEffect(() => {
    if (view.status === previous.current) return;
    previous.current = view.status;
    if (!view.status || view.status.startsWith('Selected ')) {
      const timer = window.setTimeout(() => setNotice(''), 0);
      return () => clearTimeout(timer);
    }
    const show = window.setTimeout(() => setNotice(view.status), 0);
    const hide = window.setTimeout(() => setNotice(''), 3200);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [view.status]);
  const selected = view.devices.find((d) => d.id === view.selected);
  const pointers = useRef(new Map<number, Point>());
  const hold = useRef<number | undefined>(undefined);
  const gesture = useRef<{ start: Point; id: string; drag: boolean; held: boolean } | null>(null);
  const lastTap = useRef({ time: 0, id: '' });
  useEffect(() => () => clearTimeout(hold.current), []);
  const sheet = view.host
    ? 'Cấu hình máy'
    : view.serial
      ? 'Chọn đầu DCE'
      : view.remove
        ? 'Ngắt kết nối'
        : panel &&
          {
            menu: 'Công cụ',
            devices: 'Thiết bị',
            device: selected?.label ?? 'Thiết bị',
            add: 'Thêm thiết bị',
            ports: 'Chọn cổng',
            delete: 'Xóa thiết bị',
          }[panel];
  const close = () => {
    if (view.host || view.serial || view.remove) send('cancel');
    setPanel(null);
  };
  const doAction = (action: string, value?: string) => {
    setPanel(null);
    send(action, value);
  };
  const choose = (id: string) => {
    send('select', id);
    setPanel(view.wire ? 'ports' : 'device');
  };
  const end = (e: React.PointerEvent, abort = false) => {
    clearTimeout(hold.current);
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    gesture.current = null;
    if (!g || abort || g.drag || g.held) return;
    send('select', g.id);
    if (g.id && view.wire) setPanel('ports');
    else if (g.id && lastTap.current.id === g.id && performance.now() - lastTap.current.time < 330) {
      if (view.devices.find((d) => d.id === g.id)?.cli) send('console');
    }
    lastTap.current = { id: g.id, time: performance.now() };
  };
  return (
    <>
      {createPortal(
        <>
          <div
            className="net-surface"
            aria-label="Sơ đồ mạng"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              clearTimeout(hold.current);
              const start = { x: e.clientX, y: e.clientY };
              pointers.current.set(e.pointerId, start);
              if (pointers.current.size > 1) {
                gesture.current = null;
                return;
              }
              const rect = el.getBoundingClientRect();
              const id =
                view.devices
                  .map((d) => {
                    const dx = Math.abs(rect.left + d.x * rect.width - start.x);
                    const dy = Math.abs(rect.top + d.y * rect.height - start.y);
                    return {
                      id: d.id,
                      hit:
                        dx <= Math.max(22, (d.w * rect.width) / 2) &&
                        dy <= Math.max(22, (d.h * rect.height) / 2 + 12),
                      dist: dx * dx + dy * dy,
                    };
                  })
                  .filter((d) => d.hit)
                  .sort((a, b) => a.dist - b.dist)[0]?.id ?? '';
              const g = { start, id, drag: false, held: false };
              gesture.current = g;
              const menu = () => {
                g.held = true;
                if (id) choose(id);
                else setPanel('menu');
              };
              if (e.button === 2) menu();
              else hold.current = window.setTimeout(menu, HOLD_MS);
            }}
            onPointerMove={(e) => {
              const points = pointers.current;
              const prev = points.get(e.pointerId);
              if (!prev) return;
              const next = { x: e.clientX, y: e.clientY };
              const r = e.currentTarget.getBoundingClientRect();
              const [a, b] = points.values();
              points.set(e.pointerId, next);
              if (points.size === 2) {
                const [c, d] = points.values();
                if (distance(a, b) > 4)
                  send(
                    'pinch',
                    JSON.stringify([
                      ((a.x + b.x) / 2 - r.left) / r.width,
                      ((a.y + b.y) / 2 - r.top) / r.height,
                      distance(c, d) / distance(a, b),
                    ]),
                  );
                return;
              }
              const g = gesture.current;
              if (!g || g.held) return;
              if (!g.drag) {
                if (distance(g.start, next) < DRAG_PX) return;
                clearTimeout(hold.current);
                g.drag = true;
                if (g.id) {
                  send('select', g.id);
                  send('drag');
                }
              }
              const base = g.id ? g.start : prev;
              send(
                g.id ? 'move' : 'pan',
                JSON.stringify([(next.x - base.x) / r.width, (next.y - base.y) / r.height, 1]),
              );
            }}
            onPointerUp={(e) => end(e)}
            onPointerCancel={(e) => end(e, true)}
            onLostPointerCapture={(e) => {
              if (pointers.current.has(e.pointerId)) end(e, true);
            }}
          />
          {notice && !view.wire && (
            <div role="status" className="net-notice">
              {notice}
            </div>
          )}
          <div className="net-zoom">
            <button aria-label="Phóng to" onClick={() => send('zoom', '+')}>
              <Plus />
            </button>
            <button aria-label="Thu nhỏ" onClick={() => send('zoom', '-')}>
              <Minus />
            </button>
            <button aria-label="Vừa màn hình" onClick={() => send('fit')}>
              <Focus />
            </button>
          </div>
        </>,
        document.getElementById('net-map')!,
      )}
      <div className="net-dock">
        <div className="net-note">
          {view.wire ? (
            <button onClick={() => send('cancel')}>
              {view.wire} · Chọn đầu còn lại <X />
            </button>
          ) : selected ? (
            'Giữ thiết bị để mở menu · Chạm đúp để nhập lệnh'
          ) : (
            'Kéo để di chuyển · Giữ để mở menu · Chụm để thu nhỏ'
          )}
        </div>
        <div className="net-row">
          <button onClick={() => setPanel('devices')}>
            {selected?.label || 'Thiết bị'}
            <ChevronDown />
          </button>
          {selected ? (
            <>
              <button aria-label="Nối dây" onClick={() => setPanel('ports')}>
                <Cable />
              </button>
              {selected.cli && (
                <button className="primary" onClick={() => send('console')}>
                  <Terminal />
                  CLI
                </button>
              )}
            </>
          ) : (
            <button className="primary" onClick={() => setPanel('add')}>
              <Plus />
              Thêm
            </button>
          )}
          <button aria-label="Hoàn tác" onClick={() => send('undo')}>
            <Undo2 />
          </button>
          <button aria-label="Menu" onClick={() => setPanel(selected ? 'device' : 'menu')}>
            <Ellipsis />
          </button>
        </div>
      </div>
      {sheet && (
        <div
          className="net-mask"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section
            role="dialog"
            aria-label={sheet}
            className="net-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="net-row">
              <strong>{sheet}</strong>
              <button aria-label="Đóng" onClick={close}>
                <X />
              </button>
            </div>
            {view.host ? (
              <HostPanel host={view.host} send={send} />
            ) : view.serial ? (
              view.serial.map((label, i) => (
                <button key={i} onClick={() => doAction('serial', i ? 'dst' : 'src')}>
                  {label}
                </button>
              ))
            ) : view.remove ? (
              <button onClick={() => doAction('remove')}>Ngắt dây tại {view.remove}</button>
            ) : (
              <>
                {panel === 'devices' && (
                  <div className="net-grid">
                    {view.devices.map((d) => (
                      <button key={d.id} onClick={() => choose(d.id)}>
                        {d.label}
                      </button>
                    ))}
                    <button onClick={() => setPanel('add')}>
                      <Plus />
                      Thêm
                    </button>
                  </div>
                )}
                {panel === 'ports' && (
                  <div className="net-grid">
                    {!view.ports?.length && <p>Thiết bị này không có cổng khả dụng.</p>}
                    {view.ports?.map((p) => (
                      <button key={p.name} onClick={() => doAction('port', p.name)}>
                        {p.name}
                        {p.used ? ' · Đã nối' : ''}
                      </button>
                    ))}
                  </div>
                )}
                {panel === 'add' && (
                  <div className="net-grid">
                    {['host', '2600', '1900', '2950', '3550'].map((id, i) => (
                      <button key={id} onClick={() => doAction('add', id)}>
                        {['Host', 'Router 2600', 'Switch 1900', 'Switch 2950', 'Switch 3550'][i]}
                      </button>
                    ))}
                  </div>
                )}
                {panel === 'delete' && (
                  <button onClick={() => doAction('delete')}>Xóa {selected?.label} và dây nối</button>
                )}
                {panel === 'device' && (
                  <div className="net-grid">
                    {selected?.cli && (
                      <button onClick={() => doAction('console')}>
                        <Terminal />
                        Console
                      </button>
                    )}
                    <button onClick={() => setPanel('ports')}>
                      <Cable />
                      Cổng mạng
                    </button>
                    {selected?.host && <button onClick={() => doAction('host')}>Cấu hình IP</button>}
                    <button onClick={() => setPanel('delete')}>Xóa thiết bị</button>
                    <button onClick={() => setPanel('menu')}>Công cụ khác</button>
                  </div>
                )}
                {panel === 'menu' && (
                  <div className="net-grid">
                    <button onClick={() => setPanel('add')}>Thêm thiết bị</button>
                    <button onClick={() => setPanel('devices')}>Thiết bị ({view.devices.length})</button>
                    <button onClick={() => doAction('open')}>Mở .rsm</button>
                    <button onClick={() => doAction('save')}>Lưu .rsm</button>
                    <button onClick={() => doAction('undo')}>Hoàn tác</button>
                    <button onClick={classic}>Giao diện gốc</button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {view.terminal && <TerminalPanel key={view.terminal.name} session={view.terminal} send={send} />}
    </>
  );
}
