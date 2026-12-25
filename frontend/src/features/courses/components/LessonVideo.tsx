import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Maximize,
  Minimize,
  Pause,
  Pencil,
  Play,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatClock, renderHintInline, type VideoHint, type VideoHintBox } from './videoHints';
import { VideoBoxOverlay, VideoHintEditorPanel } from './VideoHintEditorOverlay';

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

interface LessonVideoProps {
  src: string;
  hints?: VideoHint[];
  initialTime?: number;
  viewCount?: number;
  onAskAI?: (hint: VideoHint) => void;
  canEditHints?: boolean;
  defaultEditMode?: boolean;
  onSaveHints?: (nextHints: VideoHint[]) => Promise<void>;
}

/** Lesson video with its own control bar, speed/quality gear menu, and interactive in-video explanation hints. */
export const LessonVideo: React.FC<LessonVideoProps> = ({
  src,
  hints = [],
  initialTime,
  viewCount,
  onAskAI,
  canEditHints = false,
  defaultEditMode = false,
  onSaveHints,
}) => {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const pausedForHint = useRef(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [nativeFull, setNativeFull] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const full = nativeFull || pseudoFull;
  const [active, setActive] = useState(true);
  const [menu, setMenu] = useState<null | 'root' | 'speed' | 'quality' | 'hints'>(null);
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState(ORIGINAL);
  const [originalHeight, setOriginalHeight] = useState(0);
  const [lighter, setLighter] = useState<string[]>([]);
  const [hintsOn, setHintsOn] = useState(true);
  const [openHintId, setOpenHintId] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [editMode, setEditMode] = useState(false);
  const [draftHints, setDraftHints] = useState<VideoHint[]>([]);
  const [selectedEditId, setSelectedEditId] = useState<string | null>(null);
  const [editDirty, setEditDirty] = useState(false);
  const [savingHints, setSavingHints] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const autoEnteredRef = useRef(false);

  useEffect(() => {
    let alive = true;
    Promise.all(LIGHTER.map((q) => fetch(variantUrl(src, q), { method: 'HEAD' })
      .then((res) => (res.ok && res.headers.get('content-type')?.startsWith('video/') ? q : null))
      .catch(() => null)))
      .then((found) => { if (alive) setLighter(found.filter((q): q is string => q !== null)); });
    return () => { alive = false; };
  }, [src]);

  useEffect(() => {
    setOpenHintId(null);
    setDismissedIds(new Set());
    pausedForHint.current = false;
    setEditMode(false);
    setDraftHints([]);
    setSelectedEditId(null);
    setEditDirty(false);
    setEditError(null);
    autoEnteredRef.current = false;
  }, [src]);

  useEffect(() => {
    if (!defaultEditMode || !canEditHints || !onSaveHints || autoEnteredRef.current) return;
    autoEnteredRef.current = true;
    const copy = hints.map((h) => ({ ...h, box: h.box ? { ...h.box } : undefined }));
    setDraftHints(copy);
    setSelectedEditId(copy[0]?.id ?? null);
    setEditDirty(false);
    setEditError(null);
    setEditMode(true);
    if (copy[0]) {
      resume.current = { time: copy[0].start, playing: false };
    }
  }, [defaultEditMode, canEditHints, onSaveHints, hints]);

  useEffect(() => {
    if (initialTime === undefined || !Number.isFinite(initialTime) || initialTime < 0) return;
    const el = video.current;
    if (el && el.duration) {
      el.currentTime = Math.min(Math.max(initialTime, 0), el.duration);
      setTime(el.currentTime);
    } else {
      resume.current = { time: initialTime, playing: false };
    }
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [initialTime, src]);

  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed]);

  useEffect(() => {
    const getFsEl = () =>
      document.fullscreenElement
      ?? (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement
      ?? null;
    const changed = () => {
      const isNative = getFsEl() === box.current;
      setNativeFull(isNative);
      if (isNative) setPseudoFull(false);
      wake();
    };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('webkitfullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('webkitfullscreenchange', changed);
      window.clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!pseudoFull) return;
    document.documentElement.dataset.videoFullscreen = '1';
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      delete document.documentElement.dataset.videoFullscreen;
      document.body.style.overflow = prevOverflow;
    };
  }, [pseudoFull]);

  /** Shows the bar now and lets it fade again after a short while. */
  const wake = () => {
    setActive(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setActive(false), HIDE_AFTER_MS);
  };
  const shown = active || !playing || menu !== null || openHintId !== null || editMode;

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) {
      pausedForHint.current = false;
      setOpenHintId(null);
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
    wake();
  };

  const seek = (to: number) => {
    const el = video.current;
    if (!el || !el.duration) return;
    el.currentTime = Math.min(Math.max(to, 0), el.duration);
    setTime(el.currentTime);
    wake();
  };

  const openHint = (hint: VideoHint, jump = false) => {
    const el = video.current;
    setMenu(null);
    if (!hintsOn) {
      if (jump) seek(hint.start);
      return;
    }
    setDismissedIds((prev) => {
      if (!prev.has(hint.id)) return prev;
      const next = new Set(prev);
      next.delete(hint.id);
      return next;
    });
    if (jump && el) {
      if (el.duration) {
        el.currentTime = Math.min(Math.max(hint.start, 0), el.duration);
        setTime(el.currentTime);
      } else {
        resume.current = { time: hint.start, playing: false };
      }
    }
    if (el && !el.paused) {
      pausedForHint.current = true;
      el.pause();
    }
    setOpenHintId(hint.id);
    wake();
  };

  const toggleHintsEnabled = () => {
    setHintsOn((prev) => {
      const next = !prev;
      if (next) {
        setDismissedIds(new Set());
      } else {
        setOpenHintId(null);
        pausedForHint.current = false;
      }
      return next;
    });
  };

  const closeHint = (resumePlay = true) => {
    const shouldResume = resumePlay && pausedForHint.current;
    pausedForHint.current = false;
    setOpenHintId(null);
    if (shouldResume && video.current) {
      void video.current.play().catch(() => undefined);
    }
    wake();
  };

  const toggleFull = () => {
    wake();
    if (pseudoFull) {
      setPseudoFull(false);
      return;
    }
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const fsEl = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    if (fsEl) {
      if (document.exitFullscreen) void document.exitFullscreen().catch(() => setPseudoFull(false));
      else void doc.webkitExitFullscreen?.();
      return;
    }
    const target = box.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    // Use container fullscreen when supported (keeps custom controls, hints & red boxes visible);
    // on iPhone Safari or in-app browsers where container fullscreen is unsupported/rejected,
    // use CSS cinema fullscreen instead of video.webkitEnterFullscreen() which strips all overlays.
    if (target?.requestFullscreen) {
      void target.requestFullscreen().catch(() => setPseudoFull(true));
    } else if (target?.webkitRequestFullscreen) {
      try {
        const res = target.webkitRequestFullscreen();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          void (res as Promise<void>).catch(() => setPseudoFull(true));
        }
      } catch {
        setPseudoFull(true);
      }
    } else {
      setPseudoFull(true);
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
    setTime(at.time);
    if (at.playing) void el.play().catch(() => undefined);
  };

  const onKey = (event: React.KeyboardEvent) => {
    const onControl = (event.target as HTMLElement).closest('button, input, textarea');
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      if (openHintId) closeHint(true);
      else if (menu) setMenu(null);
      else if (pseudoFull) setPseudoFull(false);
    }
    else if (key === 'f') toggleFull();
    else if (onControl) return;
    else if (key === ' ' || key === 'k') toggle();
    else if (key === 'arrowleft') seek((video.current?.currentTime ?? 0) - 5);
    else if (key === 'arrowright') seek((video.current?.currentTime ?? 0) + 5);
    else return;
    event.preventDefault();
  };

  const enterEditMode = () => {
    const copy = hints.map((h) => ({ ...h, box: h.box ? { ...h.box } : undefined }));
    const initial = copy.find((h) => h.id === openHintId)
      ?? copy.find((h) => time >= h.start && time <= h.end)
      ?? copy[0]
      ?? null;
    video.current?.pause();
    pausedForHint.current = false;
    setOpenHintId(null);
    setMenu(null);
    setDraftHints(copy);
    setSelectedEditId(initial?.id ?? null);
    setEditDirty(false);
    setEditError(null);
    setEditMode(true);
    if (initial && video.current?.duration) {
      seek(initial.start);
    }
  };

  const cancelEditMode = () => {
    setEditMode(false);
    setEditDirty(false);
    setEditError(null);
  };

  const handleSelectEditHint = (hint: VideoHint) => {
    setSelectedEditId(hint.id);
    setEditError(null);
    video.current?.pause();
    seek(hint.start);
  };

  const handleAddEditHint = () => {
    video.current?.pause();
    const start = Math.max(0, Math.floor(time));
    const end = duration > 0 ? Math.min(Math.ceil(duration), Math.max(start + 5, start + 15)) : start + 15;
    const created: VideoHint = {
      id: `vh-new-${Date.now()}`,
      start,
      end,
      timeLabel: formatClock(start),
      title: '',
      detail: '',
      box: { x: 55, y: 20, w: 35, h: 42 },
    };
    setDraftHints((prev) => [...prev, created].sort((a, b) => a.start - b.start));
    setSelectedEditId(created.id);
    setEditDirty(true);
    setEditError(null);
  };

  const handleUpdateEditHint = (id: string, patch: Partial<VideoHint>) => {
    setDraftHints((prev) =>
      prev
        .map((h) => (h.id === id ? { ...h, ...patch } : h))
        .sort((a, b) => a.start - b.start),
    );
    setEditDirty(true);
    setEditError(null);
  };

  const handleUpdateSelectedBox = (nextBox: VideoHintBox) => {
    if (!selectedEditId) return;
    handleUpdateEditHint(selectedEditId, { box: nextBox });
  };

  const handleDeleteEditHint = (id: string) => {
    setDraftHints((prev) => {
      const next = prev.filter((h) => h.id !== id);
      if (selectedEditId === id) {
        setSelectedEditId(next[0]?.id ?? null);
      }
      return next;
    });
    setEditDirty(true);
    setEditError(null);
  };

  const handleSaveEditHints = async () => {
    if (!onSaveHints) return;
    const incomplete = draftHints.find((h) => !h.title.trim() || !h.detail.trim());
    if (incomplete) {
      setSelectedEditId(incomplete.id);
      setEditError('Vui lòng nhập đủ Tiêu đề và Nội dung giải thích cho mốc đang chọn (hoặc xóa mốc trống) trước khi lưu.');
      return;
    }
    setSavingHints(true);
    setEditError(null);
    try {
      await onSaveHints(draftHints);
      setEditDirty(false);
      setEditMode(false);
    } finally {
      setSavingHints(false);
    }
  };

  const tapVideo = (event: React.PointerEvent) => {
    if (menu) { setMenu(null); return; }
    // Keep the opened hint card visible when clicking outside; only close via its X / "Tiếp tục xem" button or toggle switch.
    if (openHintId) { wake(); return; }
    // On a phone the first tap only brings the bar back.
    if (event.pointerType === 'touch' && !shown) { wake(); return; }
    toggle();
  };

  const activeHints = editMode ? draftHints : hints;
  const selectedEditHint = useMemo(
    () => (editMode && selectedEditId ? draftHints.find((h) => h.id === selectedEditId) ?? null : null),
    [editMode, selectedEditId, draftHints],
  );

  const currentHint = useMemo(() => {
    for (let i = activeHints.length - 1; i >= 0; i -= 1) {
      if (time >= activeHints[i].start && time <= activeHints[i].end) return activeHints[i];
    }
    return null;
  }, [activeHints, time]);

  const expandedHint = useMemo(
    () => (!editMode && openHintId ? hints.find((h) => h.id === openHintId) ?? null : null),
    [editMode, hints, openHintId],
  );
  const expandedIndex = expandedHint ? hints.findIndex((h) => h.id === expandedHint.id) : -1;
  const spotlightHint = expandedHint ?? (hintsOn && currentHint && !dismissedIds.has(currentHint.id) ? currentHint : null);
  const activeBox = spotlightHint?.box;
  // Place the explanation card on the opposite side of the red highlight box so it never covers what's being explained.
  const cardOnLeft = Boolean(activeBox && activeBox.x + activeBox.w / 2 > 48);

  const qualityLabel = (value: string) => (value === ORIGINAL ? `${originalHeight}p` : value);
  const qualities = originalHeight ? [ORIGINAL, ...lighter.filter((q) => parseInt(q, 10) < originalHeight)] : [];
  const speedLabel = (value: number) => (value === 1 ? 'Bình thường' : `${value}x`);
  const silent = muted || volume === 0;
  const played = duration ? (time / duration) * 100 : 0;

  return (
    <div className="space-y-3">
      <div ref={box} tabIndex={0} role="region" aria-label="Trình phát video" onKeyDown={onKey}
        onPointerMove={wake} onPointerLeave={() => playing && !openHintId && setActive(false)}
        className={`select-none overflow-hidden bg-black outline-none ${
          pseudoFull
            ? 'fixed inset-0 z-[120] flex h-[100dvh] w-[100dvw] items-center justify-center'
            : nativeFull
              ? 'relative flex h-full w-full items-center justify-center'
              : 'relative aspect-video rounded-2xl border border-slate-200 shadow-sm'
        } ${shown ? '' : 'cursor-none'}`}>
        <div className={full ? 'relative aspect-video max-h-full max-w-full w-full' : 'relative h-full w-full'}>
        <video ref={video} src={quality === ORIGINAL ? src : variantUrl(src, quality)} preload="metadata" playsInline
          className="h-full w-full"
          onPointerUp={tapVideo} onDoubleClick={toggleFull}
          onLoadedMetadata={loaded}
          onPlay={() => { setPlaying(true); wake(); }} onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => { if (!resume.current) setTime(e.currentTarget.currentTime); }}
          onWaiting={() => setWaiting(true)} onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
          onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }} />

        {waiting && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="size-12 animate-spin rounded-full border-4 border-white/30 border-t-white" /></div>}
        {!playing && !waiting && !expandedHint && !editMode && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-black/60 text-white"><Play className="ml-1 size-7 fill-current" /></span>
          </div>
        )}

        {/* Interactive red box drawing / moving / resizing overlay in Teacher/Admin edit mode */}
        {editMode && selectedEditHint && (
          <VideoBoxOverlay
            box={selectedEditHint.box}
            tag={selectedEditHint.tag}
            onChange={handleUpdateSelectedBox}
          />
        )}

        {/* Red spotlight highlight frame directly over the explained area on the video */}
        {!editMode && spotlightHint && activeBox && (
          <button
            type="button"
            aria-label={`Vùng đang giải thích: ${spotlightHint.title}`}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (!expandedHint) openHint(spotlightHint, false);
            }}
            style={{
              left: `${activeBox.x}%`,
              top: `${activeBox.y}%`,
              width: `${activeBox.w}%`,
              height: `${activeBox.h}%`,
              boxShadow: expandedHint
                ? '0 0 0 9999px rgba(2, 6, 23, 0.48), 0 0 0 3px rgba(239, 68, 68, 0.35), 0 0 22px rgba(239, 68, 68, 0.7)'
                : '0 0 0 3px rgba(239, 68, 68, 0.28), 0 0 16px rgba(239, 68, 68, 0.6)',
            }}
            className={`absolute z-15 cursor-pointer rounded-lg border-[2.5px] border-red-500 transition-all duration-300 ${expandedHint ? '' : 'animate-pulse hover:bg-red-500/10'}`}
          >
            <span
              className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-md sm:px-2.5 sm:text-[11px] ${
                activeBox.y < 14 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
              }`}
            >
              {spotlightHint.tag ? `Chú ý · ${spotlightHint.tag}` : 'Chú ý chỗ này'}
            </span>
          </button>
        )}
        </div>

        {/* Always-accessible exit button in fullscreen mode (top-right, safe-area aware) */}
        {full && shown && !expandedHint && (
          <button
            type="button"
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); toggleFull(); }}
            aria-label="Thoát toàn màn hình"
            style={{ top: 'max(0.75rem, env(safe-area-inset-top))', right: 'max(0.75rem, env(safe-area-inset-right))' }}
            className="absolute z-45 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-md hover:bg-black/85"
          >
            <Minimize className="size-3.5" />
            <span>Thu nhỏ</span>
          </button>
        )}

        {/* Floating non-intrusive hint pill when playback enters a key timestamp */}
        {!editMode && hintsOn && currentHint && !expandedHint && !dismissedIds.has(currentHint.id) && (
          <div
            onPointerUp={(e) => e.stopPropagation()}
            style={full ? {
              top: cardOnLeft ? 'max(0.75rem, env(safe-area-inset-top))' : 'calc(max(0.75rem, env(safe-area-inset-top)) + 2.5rem)',
            } : undefined}
            className={`absolute top-2 z-30 flex max-w-[min(24rem,calc(100%-1rem))] items-center gap-1 rounded-full border border-amber-300/45 bg-slate-950/88 py-1 pl-2.5 pr-1 text-white shadow-xl backdrop-blur-md sm:top-3 sm:max-w-[min(24rem,calc(100%-1.5rem))] sm:py-1.5 sm:pl-3 sm:pr-1.5 ${cardOnLeft ? 'left-2 sm:left-3' : 'right-2 sm:right-3'}`}
          >
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); openHint(currentHint, false); }}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-amber-300 sm:size-6">
                <Lightbulb className="size-3 sm:size-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-bold text-white sm:text-xs">{currentHint.title}</span>
                <span className="hidden text-[11px] text-amber-200/90 sm:block">Bấm xem giải thích · {currentHint.timeLabel}</span>
              </span>
              <ChevronRight className="size-3.5 shrink-0 text-amber-300 sm:size-4" />
            </button>
            <button
              type="button"
              aria-label="Ẩn gợi ý này"
              onClick={(e) => {
                e.stopPropagation();
                setDismissedIds((prev) => new Set(prev).add(currentHint.id));
              }}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/60 hover:bg-white/15 hover:text-white sm:size-7"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Expanded explanation card inside the video on desktop / fullscreen (on mobile portrait it renders below the video so it is never squished) */}
        {expandedHint && (
          <div
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`${full ? 'flex' : 'hidden sm:flex'} absolute top-3 z-50 max-h-[calc(100%-5rem)] w-[min(25rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl border border-amber-300/35 bg-slate-950/92 text-white shadow-2xl backdrop-blur-md ${cardOnLeft ? 'left-3' : 'right-3'}`}
          >
            <div className="flex items-start gap-2.5 border-b border-white/10 px-4 py-3">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                <Lightbulb className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 tabular-nums text-amber-200">{expandedHint.timeLabel}</span>
                  {expandedHint.tag && <span className="rounded-full bg-white/12 px-2 py-0.5 text-slate-200">{expandedHint.tag}</span>}
                </div>
                <h3 className="text-sm font-bold leading-snug text-white">{expandedHint.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Đóng giải thích"
                onClick={() => closeHint(true)}
                className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-3 text-[13px] leading-relaxed text-slate-200">
              {renderHintInline(expandedHint.detail)}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.03] px-3 py-2.5">
              <div className="flex items-center gap-1">
                {hints.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={expandedIndex <= 0}
                      onClick={() => expandedIndex > 0 && openHint(hints[expandedIndex - 1], true)}
                      aria-label="Gợi ý trước"
                      className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <span className="px-1 text-[11px] font-semibold tabular-nums text-white/70">{expandedIndex + 1}/{hints.length}</span>
                    <button
                      type="button"
                      disabled={expandedIndex < 0 || expandedIndex >= hints.length - 1}
                      onClick={() => expandedIndex < hints.length - 1 && openHint(hints[expandedIndex + 1], true)}
                      aria-label="Gợi ý tiếp theo"
                      className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                {onAskAI && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = expandedHint;
                      closeHint(false);
                      if (pseudoFull) setPseudoFull(false);
                      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
                      onAskAI(target);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-400/40 bg-blue-500/20 px-2.5 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/30"
                  >
                    Hỏi Claude thêm
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => closeHint(true)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  Tiếp tục xem
                </button>
              </div>
            </div>
          </div>
        )}

        {menu && (
          <div
            role="menu"
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={full ? {
              bottom: 'calc(3.75rem + env(safe-area-inset-bottom))',
              right: 'max(0.75rem, env(safe-area-inset-right))',
            } : undefined}
            className={`${menu === 'hints' && !full ? 'hidden sm:block' : 'block'} absolute bottom-12 right-2 z-50 max-h-[calc(100%-3.5rem)] min-w-52 max-w-[min(22rem,calc(100%-1rem))] sm:bottom-14 sm:min-w-56 sm:max-h-[calc(100%-4.25rem)] overflow-y-auto overscroll-contain rounded-xl bg-black/92 py-1 shadow-xl backdrop-blur-md`}
          >
            {menu === 'hints' ? (
              <div>
                <div className="flex items-center justify-between gap-3 border-b border-white/15 px-3 py-2.5 text-xs font-bold text-white">
                  <span className="flex items-center gap-1.5 text-amber-300"><Lightbulb className="size-3.5" /> Gợi ý ({hints.length})</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hintsOn}
                    aria-label="Bật hoặc tắt gợi ý trong video"
                    onClick={toggleHintsEnabled}
                    className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-white/90"
                  >
                    <span>{hintsOn ? 'Bật' : 'Tắt'}</span>
                    <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${hintsOn ? 'bg-amber-400' : 'bg-white/25'}`}>
                      <span className={`inline-block size-3.5 rounded-full bg-white shadow-sm transition-transform ${hintsOn ? 'translate-x-4.5' : 'translate-x-1'}`} />
                    </span>
                  </button>
                </div>
                <div className="divide-y divide-white/10">
                  {hints.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => openHint(h, true)}
                      className={`flex w-full cursor-pointer items-start gap-2.5 px-3 py-2 text-left text-xs hover:bg-white/15 ${currentHint?.id === h.id ? 'bg-amber-400/15 text-amber-200' : 'text-white'}`}
                    >
                      <span className="mt-0.5 shrink-0 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-amber-300">{h.timeLabel}</span>
                      <span className="line-clamp-2 leading-snug">{h.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : menu === 'root' ? (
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

        <div
          onPointerUp={(e) => e.stopPropagation()}
          style={full ? {
            paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
          } : undefined}
          className={`absolute inset-x-0 bottom-0 z-40 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 pb-1 pt-7 transition-opacity ${shown ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          <div className="relative mx-1 flex items-center">
            <input type="range" min={0} max={duration || 0} step="any" value={Math.min(time, duration || 0)} aria-label="Tua video"
              aria-valuetext={`${clock(time)} / ${clock(duration)}`}
              onChange={(e) => seek(Number(e.target.value))}
              style={{ background: `linear-gradient(to right, #ef4444 ${played}%, rgba(255,255,255,.35) ${played}%)` }}
              className="block h-1.5 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:size-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-red-500 [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-red-500" />
            {/* Amber hint pins right on the video timeline (hidden when hints are switched off) */}
            {(editMode || hintsOn) && duration > 0 && activeHints.map((h) => {
              const pct = Math.min(99, Math.max(1, (h.start / duration) * 100));
              const isHere = editMode
                ? selectedEditId === h.id
                : currentHint?.id === h.id || expandedHint?.id === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  title={`${h.timeLabel} · ${h.title}`}
                  aria-label={`Gợi ý tại ${h.timeLabel}: ${h.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (editMode) handleSelectEditHint(h);
                    else openHint(h, true);
                  }}
                  style={{ left: `${pct}%` }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full border border-slate-950 transition-transform hover:scale-150 ${isHere ? 'size-3.5 bg-amber-300 shadow-[0_0_8px_#fcd34d]' : 'size-2.5 bg-amber-400'}`}
                />
              );
            })}
          </div>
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
            {hints.length > 0 && (
              <button
                type="button"
                className={`${iconButton} relative ${hintsOn ? 'text-amber-300' : 'text-white/60'}`}
                aria-label="Mốc gợi ý trong video"
                aria-expanded={menu === 'hints'}
                onClick={() => { setMenu(menu === 'hints' ? null : 'hints'); wake(); }}
              >
                <Lightbulb className="size-5" />
                <span className="absolute -right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold leading-4 text-slate-950">
                  {hints.length}
                </span>
              </button>
            )}
            <button type="button" className={iconButton} aria-label="Cài đặt" aria-haspopup="menu" aria-expanded={menu === 'root' || menu === 'speed' || menu === 'quality'}
              onClick={() => { setMenu(menu && menu !== 'hints' ? null : 'root'); wake(); }}>
              <Settings className={`size-5 transition-transform ${menu && menu !== 'hints' ? 'rotate-45' : ''}`} />
            </button>
            <button type="button" className={iconButton} onClick={toggleFull} aria-label={full ? 'Thoát toàn màn hình' : 'Toàn màn hình'}>
              {full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile-friendly expanded explanation card directly below the video (keeps red spotlight unobstructed on small screens) */}
      {!editMode && !full && expandedHint && (
        <section
          aria-label="Giải thích mốc video"
          className="sm:hidden overflow-hidden rounded-2xl border border-amber-300/60 bg-slate-950 text-white shadow-lg"
        >
          <div className="flex items-start gap-2.5 border-b border-white/10 px-3.5 py-3">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Lightbulb className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="rounded-full bg-amber-400/20 px-2 py-0.5 tabular-nums text-amber-200">{expandedHint.timeLabel}</span>
                {expandedHint.tag && <span className="rounded-full bg-white/12 px-2 py-0.5 text-slate-200">{expandedHint.tag}</span>}
              </div>
              <h3 className="text-sm font-bold leading-snug text-white">{expandedHint.title}</h3>
            </div>
            <button
              type="button"
              aria-label="Đóng giải thích"
              onClick={() => closeHint(true)}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="px-3.5 py-3 text-[13px] leading-relaxed text-slate-200">
            {renderHintInline(expandedHint.detail)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="flex items-center gap-1">
              {hints.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={expandedIndex <= 0}
                    onClick={() => expandedIndex > 0 && openHint(hints[expandedIndex - 1], true)}
                    aria-label="Gợi ý trước"
                    className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <span className="px-1.5 text-xs font-semibold tabular-nums text-white/75">{expandedIndex + 1}/{hints.length}</span>
                  <button
                    type="button"
                    disabled={expandedIndex < 0 || expandedIndex >= hints.length - 1}
                    onClick={() => expandedIndex < hints.length - 1 && openHint(hints[expandedIndex + 1], true)}
                    aria-label="Gợi ý tiếp theo"
                    className="flex size-8 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20 disabled:opacity-35"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              {onAskAI && (
                <button
                  type="button"
                  onClick={() => {
                    const target = expandedHint;
                    closeHint(false);
                    onAskAI(target);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-400/40 bg-blue-500/20 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/30"
                >
                  Hỏi Claude thêm
                </button>
              )}
              <button
                type="button"
                onClick={() => closeHint(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
              >
                Tiếp tục xem
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Mobile-friendly hints drawer directly below the video when tapping the Lightbulb icon */}
      {!editMode && !full && menu === 'hints' && hints.length > 0 && (
        <section
          aria-label="Danh sách mốc gợi ý"
          className="sm:hidden overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-lg"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/15 px-3.5 py-2.5 text-xs font-bold text-white">
            <span className="flex items-center gap-1.5 text-amber-300"><Lightbulb className="size-4" /> Gợi ý video ({hints.length})</span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={hintsOn}
                aria-label="Bật hoặc tắt gợi ý trong video"
                onClick={toggleHintsEnabled}
                className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-white/90"
              >
                <span>{hintsOn ? 'Bật' : 'Tắt'}</span>
                <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${hintsOn ? 'bg-amber-400' : 'bg-white/25'}`}>
                  <span className={`inline-block size-3.5 rounded-full bg-white shadow-sm transition-transform ${hintsOn ? 'translate-x-4.5' : 'translate-x-1'}`} />
                </span>
              </button>
              <button
                type="button"
                aria-label="Đóng danh sách gợi ý"
                onClick={() => setMenu(null)}
                className="flex size-7 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div className="max-h-72 divide-y divide-white/10 overflow-y-auto overscroll-contain">
            {hints.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => openHint(h, true)}
                className={`flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left text-xs hover:bg-white/15 ${currentHint?.id === h.id || expandedHint?.id === h.id ? 'bg-amber-400/15 text-amber-200' : 'text-white'}`}
              >
                <span className="mt-0.5 shrink-0 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-amber-300">{h.timeLabel}</span>
                <span className="leading-snug">{h.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Subtle video view count bar directly below the player */}
      {typeof viewCount === 'number' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 tabular-nums text-slate-700">
            <Eye className="size-3.5 text-slate-500" />
            <span>{viewCount.toLocaleString('vi-VN')} lượt xem</span>
          </span>
        </div>
      )}

      {/* Teacher-only hint list & interactive editor panel below the video */}
      {editMode ? (
        <div className="space-y-2">
          {editError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {editError}
            </div>
          )}
          <VideoHintEditorPanel
            hints={draftHints}
            selectedId={selectedEditId}
            currentTime={time}
            duration={duration}
            dirty={editDirty}
            saving={savingHints}
            onSelect={handleSelectEditHint}
            onAddAtCurrentTime={handleAddEditHint}
            onUpdate={handleUpdateEditHint}
            onDelete={handleDeleteEditHint}
            onSeek={seek}
            onSave={() => void handleSaveEditHints()}
            onCancel={cancelEditMode}
          />
        </div>
      ) : canEditHints && (
        <section aria-label="Giải thích theo mốc video" className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3.5">
          <div className={`flex flex-wrap items-center justify-between gap-2 ${hints.length > 0 ? 'mb-2.5' : ''}`}>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <span className="flex size-6 items-center justify-center rounded-lg bg-amber-400/25 text-amber-700">
                <Lightbulb className="size-3.5" />
              </span>
              <span>Giải thích theo mốc video ({hints.length} mốc)</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canEditHints && onSaveHints && (
                <button
                  type="button"
                  onClick={enterEditMode}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-indigo-300 bg-indigo-600 px-3 py-1 text-xs font-bold text-white shadow-2xs hover:bg-indigo-700"
                >
                  <Pencil className="size-3" />
                  <span>Sửa gợi ý & khung đỏ</span>
                </button>
              )}
              {hints.length > 0 && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={hintsOn}
                  onClick={toggleHintsEnabled}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-amber-300/80 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:border-amber-400"
                >
                  <span>Hiện gợi ý trên video</span>
                  <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${hintsOn ? 'bg-amber-500' : 'bg-slate-300'}`}>
                    <span className={`inline-block size-3.5 rounded-full bg-white shadow-sm transition-transform ${hintsOn ? 'translate-x-4.5' : 'translate-x-1'}`} />
                  </span>
                </button>
              )}
            </div>
          </div>
          {hints.length > 0 && (
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto pr-1">
              {hints.map((h) => {
                const isActive = expandedHint?.id === h.id || currentHint?.id === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => openHint(h, true)}
                    className={`inline-flex max-w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs font-semibold transition-all ${
                      isActive
                        ? 'border-amber-400 bg-amber-400/25 text-amber-950 shadow-2xs'
                        : 'border-amber-200/90 bg-white text-slate-700 hover:border-amber-400 hover:bg-amber-50'
                    }`}
                  >
                    <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-900">
                      {h.timeLabel}
                    </span>
                    <span className="truncate">{h.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
