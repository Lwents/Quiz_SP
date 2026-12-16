import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, Settings, Volume2, VolumeX } from 'lucide-react';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
/** Lighter copies sit next to the original: video.mp4 -> video-720p.mp4. */
const LIGHTER = ['720p', '480p', '360p'];
const ORIGINAL = 'original';
const HIDE_AFTER_MS = 2500;
const variantUrl = (src: string, quality: string) => src.replace(/(\.\w+)$/, `-${quality}$1`);

const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const rest = `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${rest}` : rest;
};

const iconButton = 'flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/20';
const menuRow = 'flex w-full cursor-pointer items-center justify-between gap-6 px-3 py-1.5 text-left text-sm text-white hover:bg-white/15';

/** Lesson video with its own control bar: speed and quality live in the gear menu, as on YouTube. */
export const LessonVideo: React.FC<{ src: string }> = ({ src }) => {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [full, setFull] = useState(false);
  const [active, setActive] = useState(true);
  const [menu, setMenu] = useState<null | 'root' | 'speed' | 'quality'>(null);
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState(ORIGINAL);
  const [originalHeight, setOriginalHeight] = useState(0);
  const [lighter, setLighter] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    Promise.all(LIGHTER.map((q) => fetch(variantUrl(src, q), { method: 'HEAD' })
      .then((res) => (res.ok && res.headers.get('content-type')?.startsWith('video/') ? q : null))
      .catch(() => null)))
      .then((found) => { if (alive) setLighter(found.filter((q): q is string => q !== null)); });
    return () => { alive = false; };
  }, [src]);

  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed]);

  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      window.clearTimeout(hideTimer.current);
    };
  }, []);

  /** Shows the bar now and lets it fade again after a short while. */
  const wake = () => {
    setActive(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setActive(false), HIDE_AFTER_MS);
  };
  const shown = active || !playing || menu !== null;

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
    wake();
  };

  const seek = (to: number) => {
    const el = video.current;
    if (!el || !el.duration) return;
    el.currentTime = Math.min(Math.max(to, 0), el.duration);
    setTime(el.currentTime);
    wake();
  };

  const toggleFull = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (box.current?.requestFullscreen) {
      void box.current.requestFullscreen().catch(() => undefined);
    } else {
      // iPhone only lets the video element itself go full screen.
      (video.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void })?.webkitEnterFullscreen?.();
    }
  };

  const chooseQuality = (next: string) => {
    const el = video.current;
    setMenu(null);
    if (!el || next === quality) return;
    // Keep the place if the previous switch had not finished loading yet.
    resume.current ??= { time: el.currentTime, playing: !el.paused };
    setQuality(next);
  };

  const loaded = () => {
    const el = video.current;
    if (!el) return;
    el.playbackRate = speed;
    setDuration(el.duration);
    if (quality === ORIGINAL) setOriginalHeight(el.videoHeight);
    const at = resume.current;
    resume.current = null;
    if (!at) return;
    el.currentTime = at.time;
    if (at.playing) void el.play().catch(() => undefined);
  };

  const onKey = (event: React.KeyboardEvent) => {
    const onControl = (event.target as HTMLElement).closest('button, input');
    const key = event.key.toLowerCase();
    if (key === 'escape') setMenu(null);
    else if (key === 'f') toggleFull();
    else if (onControl) return;
    else if (key === ' ' || key === 'k') toggle();
    else if (key === 'arrowleft') seek((video.current?.currentTime ?? 0) - 5);
    else if (key === 'arrowright') seek((video.current?.currentTime ?? 0) + 5);
    else return;
    event.preventDefault();
  };

  const tapVideo = (event: React.PointerEvent) => {
    if (menu) { setMenu(null); return; }
    // On a phone the first tap only brings the bar back.
    if (event.pointerType === 'touch' && !shown) { wake(); return; }
    toggle();
  };

  const qualityLabel = (value: string) => (value === ORIGINAL ? `${originalHeight}p` : value);
  const qualities = originalHeight ? [ORIGINAL, ...lighter.filter((q) => parseInt(q, 10) < originalHeight)] : [];
  const speedLabel = (value: number) => (value === 1 ? 'Bình thường' : `${value}x`);
  const silent = muted || volume === 0;
  const played = duration ? (time / duration) * 100 : 0;

  return (
    <div ref={box} tabIndex={0} role="region" aria-label="Trình phát video" onKeyDown={onKey}
      onPointerMove={wake} onPointerLeave={() => playing && setActive(false)}
      className={`relative select-none overflow-hidden bg-black outline-none ${full ? 'h-full w-full' : 'aspect-video rounded-2xl border border-slate-200 shadow-sm'} ${shown ? '' : 'cursor-none'}`}>
      <video ref={video} src={quality === ORIGINAL ? src : variantUrl(src, quality)} preload="metadata" playsInline
        className="h-full w-full"
        onPointerUp={tapVideo} onDoubleClick={toggleFull}
        onLoadedMetadata={loaded}
        onPlay={() => { setPlaying(true); wake(); }} onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => { if (!resume.current) setTime(e.currentTarget.currentTime); }}
        onWaiting={() => setWaiting(true)} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }} />

      {waiting && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="size-12 animate-spin rounded-full border-4 border-white/30 border-t-white" /></div>}
      {!playing && !waiting && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-black/60 text-white"><Play className="ml-1 size-7 fill-current" /></span>
        </div>
      )}

      {menu && (
        <div role="menu" className="absolute bottom-2 right-2 z-10 max-h-[calc(100%-1rem)] min-w-52 sm:bottom-14 sm:max-h-[calc(100%-4rem)] overflow-y-auto rounded-xl bg-black/90 py-1 shadow-xl">
          {menu === 'root' ? (
            <>
              <button type="button" role="menuitem" className={menuRow} onClick={() => setMenu('speed')}>
                <span>Tốc độ phát</span>
                <span className="flex items-center gap-1 text-white/70">{speedLabel(speed)}<ChevronRight className="size-4" /></span>
              </button>
              {qualities.length > 1 && (
                <button type="button" role="menuitem" className={menuRow} onClick={() => setMenu('quality')}>
                  <span>Chất lượng</span>
                  <span className="flex items-center gap-1 text-white/70">{qualityLabel(quality)}<ChevronRight className="size-4" /></span>
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="flex w-full cursor-pointer items-center gap-2 border-b border-white/15 px-2 py-1.5 text-sm font-semibold text-white hover:bg-white/15" onClick={() => setMenu('root')}>
                <ChevronLeft className="size-4" />{menu === 'speed' ? 'Tốc độ phát' : 'Chất lượng'}
              </button>
              {menu === 'speed'
                ? <div className="grid grid-cols-2 sm:grid-cols-1">{SPEEDS.map((value) => (
                  <button key={value} type="button" role="menuitemradio" aria-checked={speed === value} className={menuRow} onClick={() => { setSpeed(value); setMenu(null); }}>
                    <span>{speedLabel(value)}</span>{speed === value && <Check className="size-4" />}
                  </button>
                ))}</div>
                : qualities.map((value) => (
                  <button key={value} type="button" role="menuitemradio" aria-checked={quality === value} className={menuRow} onClick={() => chooseQuality(value)}>
                    <span>{qualityLabel(value)}</span>{quality === value && <Check className="size-4" />}
                  </button>
                ))}
            </>
          )}
        </div>
      )}

      <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1 pt-6 transition-opacity ${shown ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        <input type="range" min={0} max={duration || 0} step="any" value={Math.min(time, duration || 0)} aria-label="Tua video"
          aria-valuetext={`${clock(time)} / ${clock(duration)}`}
          onChange={(e) => seek(Number(e.target.value))}
          style={{ background: `linear-gradient(to right, #ef4444 ${played}%, rgba(255,255,255,.35) ${played}%)` }}
          className="mx-1 block h-1 w-[calc(100%-0.5rem)] cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-red-500 [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-red-500" />
        <div className="mt-1 flex items-center gap-1">
          <button type="button" className={iconButton} onClick={toggle} aria-label={playing ? 'Tạm dừng' : 'Phát'}>
            {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
          </button>
          <button type="button" className={iconButton} aria-label={silent ? 'Bật tiếng' : 'Tắt tiếng'}
            onClick={() => { const el = video.current; if (!el) return; el.muted = !silent; if (silent && el.volume === 0) el.volume = 1; }}>
            {silent ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
          <input type="range" min={0} max={1} step={0.05} value={silent ? 0 : volume} aria-label="Âm lượng"
            onChange={(e) => { const el = video.current; if (!el) return; el.volume = Number(e.target.value); el.muted = Number(e.target.value) === 0; }}
            className="hidden w-20 cursor-pointer accent-white sm:block" />
          <span className="ml-1 whitespace-nowrap text-xs tabular-nums text-white">{clock(time)} / {clock(duration)}</span>
          <span className="flex-1" />
          <button type="button" className={iconButton} aria-label="Cài đặt" aria-haspopup="menu" aria-expanded={menu !== null}
            onClick={() => { setMenu(menu ? null : 'root'); wake(); }}>
            <Settings className={`size-5 transition-transform ${menu ? 'rotate-45' : ''}`} />
          </button>
          <button type="button" className={iconButton} onClick={toggleFull} aria-label={full ? 'Thoát toàn màn hình' : 'Toàn màn hình'}>
            {full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
