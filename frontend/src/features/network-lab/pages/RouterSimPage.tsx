import { useScreenStore } from '../../chatbot/screenStore';
import { desktopTouch } from '../desktopTouch';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MousePointer2, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { useAuthStore } from '../../../shared/stores/authStore';

type WasmHandle = {
  destroy: () => void;
  free: () => void;
  control: (action: string, value: string) => void;
};
type WasmModule = {
  default: (moduleOrPath?: string) => Promise<unknown>;
  start_lwrouterslim: (
    canvasId: string,
    userId: string,
    notify: (payload: string) => void,
  ) => Promise<WasmHandle>;
};

const CANVAS_ID = 'lwrouterslim-canvas';
const WASM_BUILD_REV = '5.1.2';

export const RouterSimPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const subjectId = searchParams.get('subject');
  const backPath = subjectId ? `/courses/${encodeURIComponent(subjectId)}` : '/courses';
  const userId = useAuthStore((state) => state.user?.id) ?? 'guest';

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(document.fullscreenElement));
  const [reloadNonce, setReloadNonce] = useState(0);

  const [small, setSmall] = useState(() => matchMedia('(max-width: 900px), (pointer:coarse)').matches);
  const [rightClick, setRightClick] = useState(false);
  const armed = useRef(false);
  const arm = (value: boolean) => {
    armed.current = value;
    setRightClick(value);
  };
  const root = useRef<HTMLDivElement>(null);
  const handleRef = useRef<WasmHandle | null>(null);

  const send = (action: string, value = '') => handleRef.current?.control(action, value);
  useEffect(() => {
    const query = matchMedia('(max-width: 900px), (pointer:coarse)');
    const change = () => setSmall(query.matches);
    const vp = window.visualViewport;
    const resize = () => {
      if (!vp || vp.scale !== 1) return;
      root.current?.style.setProperty('--net-height', vp.height + 'px');
      root.current?.style.setProperty('--net-top', vp.offsetTop + 'px');
    };
    query.addEventListener('change', change);
    vp?.addEventListener('resize', resize);
    vp?.addEventListener('scroll', resize);
    resize();
    return () => {
      query.removeEventListener('change', change);
      vp?.removeEventListener('resize', resize);
      vp?.removeEventListener('scroll', resize);
    };
  }, []);
  useEffect(() => {
    if (status !== 'ready') return;
    const canvas = document.getElementById(CANVAS_ID);
    if (!(canvas instanceof HTMLCanvasElement) || !small) return;
    send('desktop-fit', 'on');
    const detach = desktopTouch(canvas, armed, () => arm(false));
    return () => {
      detach();
      arm(false);
      send('desktop-fit', 'off');
    };
  }, [small, status, userId, reloadNonce]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setErrorText(null);

    const boot = async () => {
      try {
        const modUrl = `/lwrouterslim/pkg/lwrouterslim_web.js?v=${WASM_BUILD_REV}`;
        const mod = (await import(/* @vite-ignore */ modUrl)) as WasmModule;
        await mod.default(`/lwrouterslim/pkg/lwrouterslim_web_bg.wasm?v=${WASM_BUILD_REV}`);
        if (cancelled) return;
        const handle = await mod.start_lwrouterslim(CANVAS_ID, userId, (payload) => {
          if (cancelled) return;
          const data = JSON.parse(payload);
          if (data.diagram) useScreenStore.setState({ diagram: data.diagram });
        });
        if (cancelled) {
          handle.destroy();
          handle.free();
          return;
        }
        handleRef.current = handle;
        useScreenStore.setState({ network: (action, id) => handle.control(action, id ?? '') });
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.error('LwRouterSlim WASM boot error:', err);
        setErrorText(err instanceof Error ? err.message : String(err));
        setStatus('error');
      }
    };

    void boot();

    return () => {
      cancelled = true;
      useScreenStore.setState({ network: null, diagram: null });
      if (handleRef.current) {
        try {
          handleRef.current.destroy();
          handleRef.current.free();
        } catch {
          // Ignore teardown errors during unmount
        }
        handleRef.current = null;
      }
    };
  }, [reloadNonce, userId]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement
        .requestFullscreen?.()
        .then(async () => {
          if (small && document.fullscreenElement) {
            const orientation = screen.orientation as ScreenOrientation & {
              lock?: (v: string) => Promise<void>;
            };
            await orientation?.lock?.('landscape');
          }
        })
        .catch(() => {});
    }
  };

  const handleExit = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    navigate(backPath);
  };

  return (
    <div
      ref={root}
      className="flex h-dvh w-screen flex-col overflow-hidden bg-[#000066] text-slate-900 select-none"
      style={
        small
          ? {
              position: 'fixed',
              left: 0,
              top: 'var(--net-top,0px)',
              height: 'var(--net-height,100dvh)',
              paddingInline: 'max(env(safe-area-inset-left),env(safe-area-inset-right))',
            }
          : undefined
      }
    >
      <header className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-300 bg-[#ece9d8] px-2.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-slate-400 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-100"
          >
            <ArrowLeft className="size-3.5" />
            <span>Quay lại</span>
          </button>
          <span className="truncate font-bold text-[#003399]">
            LwRouterSlim 5.0 — RouterSim CCNA Network Visualizer
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {small && (
            <button
              type="button"
              aria-pressed={rightClick}
              onClick={() => arm(!rightClick)}
              title="Chạm rồi chọn vị trí, hoặc nhấn giữ trực tiếp trên sơ đồ"
              className="flex items-center gap-1 rounded border border-slate-400 bg-white px-2 py-1 font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white"
            >
              <MousePointer2 className="size-3.5" />
              {rightClick ? 'Chạm vị trí' : 'Chuột phải'}
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-400 bg-white px-2 py-1 font-semibold text-slate-800 hover:bg-slate-100"
          >
            {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}</span>
          </button>
        </div>
      </header>

      {/* Main full-bleed Rust egui/eframe WebGL canvas */}
      <div id="net-map" className="relative flex-1 min-h-0 w-full overflow-hidden bg-[#000066]">
        <canvas
          key={`${userId}-${reloadNonce}`}
          id={CANVAS_ID}
          className="block h-full w-full touch-none outline-none"
          style={{ WebkitTouchCallout: 'none' }}
          onContextMenu={(e) => e.preventDefault()}
        />

        {status === 'loading' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#000066]/95 text-white">
            <div className="size-10 rounded-full border-4 border-white/80 border-t-transparent animate-spin" />
            <p className="text-sm font-semibold">Đang khởi động LwRouterSlim 5.0 (Rust WebAssembly)...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#000066] p-6 text-center text-white">
            <p className="text-base font-bold text-rose-300">
              Không thể khởi chạy phòng thực hành LwRouterSlim 5.0
            </p>
            {errorText && (
              <pre className="max-w-xl overflow-auto rounded-lg bg-black/40 p-3 text-left text-xs text-rose-200">
                {errorText}
              </pre>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <RotateCcw className="size-3.5" /> Thử khởi động lại
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25"
              >
                <ArrowLeft className="size-3.5" /> Quay lại khóa học
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
