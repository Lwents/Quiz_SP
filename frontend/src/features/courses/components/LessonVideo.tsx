import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Maximize,
  Minimize,
  Pause,
  Pencil,
  Play,
  RotateCw,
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

const iconButton = 'flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/20 active:bg-white/25';
const menuRow = 'flex w-full cursor-pointer items-center justify-between gap-6 px-3 py-1.5 text-left text-sm text-white hover:bg-white/15';

const lockLandscapeOrientation = async (): Promise<boolean> => {
  const ori = (screen as Screen & { orientation?: { lock?: (mode: string) => Promise<void> } }).orientation;
  if (!ori?.lock) return false;
  try {
    await ori.lock('landscape');
    return true;
  } catch {
    return false;
  }
};

const unlockScreenOrientation = () => {
  try {
    (screen as Screen & { orientation?: { unlock?: () => void } }).orientation?.unlock?.();
  } catch {
    // Some browsers throw when unlock is called outside fullscreen.
  }
};

interface LessonVideoProps {
  src: string;
  hints?: VideoHint[];
  initialTime?: number;
  onAskAI?: (hint: VideoHint) => void;
  canEditHints?: boolean;
  defaultEditMode?: boolean;
  onSaveHints?: (nextHints: VideoHint[]) => Promise<void>;
}

/** Lesson video with its own control bar, speed/quality gear menu, mobile landscape rotation, and interactive hints. */
export const LessonVideo: React.FC<LessonVideoProps> = ({
  src,
  hints = [],
  initialTime,
  onAskAI,
  canEditHints = false,
  defaultEditMode = false,
  onSaveHints,
}) => {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressThumbRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);
  const scrubTargetRef = useRef(0);
  const lastSecRef = useRef(-1);
  const userPickedQualityRef = useRef(false);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const pausedForHint = useRef(false);
  const hideTimer = useRef<number | undefined>(undefined);

  const [isTouchDevice] = useState(
    () => typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768),
  );
  const [viewportPortrait, setViewportPortrait] = useState(
    () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth,
  );
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [nativeFull, setNativeFull] = useState(false);
  const [pseudoFull, setPseudoFull] = useState(false);
  const [rotated, setRotated] = useState(false);
  const full = nativeFull || pseudoFull;
  const effectiveRotated = pseudoFull && rotated && viewportPortrait;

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

  const paintProgress = useCallback((currentSec: number, dur: number) => {
    const ratio = dur > 0 ? Math.min(1, Math.max(0, currentSec / dur)) : 0;
    if (progressFillRef.current) {
      progressFillRef.current.style.transform = `scaleX(${ratio})`;
    }
    if (progressThumbRef.current) {
      progressThumbRef.current.style.left = `${ratio * 100}%`;
    }
  }, []);

  useEffect(() => {
    paintProgress(scrubTime ?? time, duration);
  }, [scrubTime, time, duration, paintProgress]);

  useEffect(() => {
    const updateOrientation = () => setViewportPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  // Discover lighter variants and automatically pick 720p (or 480p on slow networks) on mobile before playback begins.
  useEffect(() => {
    let alive = true;
    userPickedQualityRef.current = false;
    setQuality(ORIGINAL);
    setOriginalHeight(0);
    Promise.all(LIGHTER.map((q) => fetch(variantUrl(src, q), { method: 'HEAD' })
      .then((res) => (res.ok && res.headers.get('content-type')?.startsWith('video/') ? q : null))
      .catch(() => null)))
      .then((found) => {
        if (!alive) return;
        const valid = found.filter((q): q is string => q !== null);
        setLighter(valid);
        if (!userPickedQualityRef.current && isTouchDevice && valid.length > 0) {
          const el = video.current;
          // Only switch automatically while the user has not started watching yet so playback never flickers.
          if (!el || (el.paused && el.currentTime < 0.5)) {
            const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
            const slowNet = Boolean(conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g' || conn?.effectiveType === '3g');
            const preferred = (slowNet && valid.includes('480p'))
              ? '480p'
              : valid.includes('720p')
                ? '720p'
                : valid.includes('480p')
                  ? '480p'
                  : null;
            if (preferred) setQuality(preferred);
          }
        }
      });
    return () => { alive = false; };
  }, [src, isTouchDevice]);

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
    lastSecRef.current = -1;
    setTime(0);
    setScrubTime(null);
    paintProgress(0, 0);
  }, [src, paintProgress]);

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
      const clamped = Math.min(Math.max(initialTime, 0), el.duration);
      el.currentTime = clamped;
      lastSecRef.current = Math.floor(clamped);
      setTime(clamped);
      paintProgress(clamped, el.duration);
    } else {
      resume.current = { time: initialTime, playing: false };
    }
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [initialTime, src, paintProgress]);

  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed]);

  /** Shows the bar now and lets it fade again after a short while. */
  const wake = useCallback(() => {
    setActive(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setActive(false), HIDE_AFTER_MS);
  }, []);

  useEffect(() => {
    const getFsEl = () =>
      document.fullscreenElement
      ?? (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement
      ?? null;
    const changed = () => {
      const isNative = getFsEl() === box.current;
      setNativeFull(isNative);
      if (isNative) {
        setPseudoFull(false);
      } else {
        unlockScreenOrientation();
      }
      wake();
    };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('webkitfullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('webkitfullscreenchange', changed);
      window.clearTimeout(hideTimer.current);
      unlockScreenOrientation();
    };
  }, [wake]);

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

  const shown = active || !playing || menu !== null || openHintId !== null || editMode || scrubTime !== null;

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
    const clamped = Math.min(Math.max(to, 0), el.duration);
    el.currentTime = clamped;
    lastSecRef.current = Math.floor(clamped);
    setTime(clamped);
    paintProgress(clamped, el.duration);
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
        const clamped = Math.min(Math.max(hint.start, 0), el.duration);
        el.currentTime = clamped;
        lastSecRef.current = Math.floor(clamped);
        setTime(clamped);
        paintProgress(clamped, el.duration);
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
        const el = video.current;
        if (el) {
          lastSecRef.current = Math.floor(el.currentTime);
          setTime(el.currentTime);
          setPlaying(!el.paused);
          setVolume(el.volume);
          setMuted(el.muted);
          paintProgress(el.currentTime, el.duration || duration);
        }
        wake();
      } else {
        setOpenHintId(null);
        setMenu(null);
        pausedForHint.current = false;
        exitAllFullscreen();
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

  const exitAllFullscreen = () => {
    unlockScreenOrientation();
    setRotated(false);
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
    }
  };

  const enterCinemaFullscreen = (rotateLandscape: boolean) => {
    setPseudoFull(true);
    setRotated(rotateLandscape);
  };

  const toggleFull = () => {
    wake();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const fsEl = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    if (pseudoFull || fsEl) {
      exitAllFullscreen();
      return;
    }

    const isCurrentlyPortrait = window.innerHeight > window.innerWidth;
    const target = box.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;

    // On mobile browsers: try native container fullscreen + landscape orientation lock;
    // on iPhone Safari (or portrait-locked mobile browsers where orientation.lock is rejected),
    // automatically use rotated CSS cinema fullscreen so the video fills the screen horizontally
    // while keeping custom controls, hints, and red highlight boxes visible.
    if (target?.requestFullscreen) {
      void target.requestFullscreen()
        .then(async () => {
          if (isTouchDevice || isCurrentlyPortrait) {
            const locked = await lockLandscapeOrientation();
            if (!locked && window.innerHeight > window.innerWidth && isTouchDevice) {
              try { await document.exitFullscreen(); } catch { /* ignore */ }
              enterCinemaFullscreen(true);
            }
          }
        })
        .catch(() => {
          enterCinemaFullscreen(isCurrentlyPortrait);
        });
    } else if (target?.webkitRequestFullscreen) {
      try {
        const res = target.webkitRequestFullscreen();
        if (res && typeof (res as Promise<void>).then === 'function') {
          void (res as Promise<void>)
            .then(async () => {
              if (isTouchDevice || isCurrentlyPortrait) {
                const locked = await lockLandscapeOrientation();
                if (!locked && window.innerHeight > window.innerWidth && isTouchDevice) {
                  exitAllFullscreen();
                  enterCinemaFullscreen(true);
                }
              }
            })
            .catch(() => enterCinemaFullscreen(isCurrentlyPortrait));
        }
      } catch {
        enterCinemaFullscreen(isCurrentlyPortrait);
      }
    } else {
      enterCinemaFullscreen(isCurrentlyPortrait);
    }
  };

  const toggleRotate = () => {
    wake();
    if (!full) {
      enterCinemaFullscreen(viewportPortrait);
      return;
    }
    if (nativeFull) {
      if (viewportPortrait) {
        void document.exitFullscreen?.().catch(() => undefined).finally(() => {
          enterCinemaFullscreen(true);
        });
      } else {
        unlockScreenOrientation();
        void document.exitFullscreen?.().catch(() => undefined).finally(() => {
          enterCinemaFullscreen(false);
        });
      }
      return;
    }
    setRotated((prev) => !prev);
  };

  const chooseQuality = (next: string) => {
    const el = video.current;
    setMenu(null);
    if (!el || next === quality) return;
    userPickedQualityRef.current = true;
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
    if (!at) {
      paintProgress(el.currentTime, el.duration);
      return;
    }
    el.currentTime = at.time;
    lastSecRef.current = Math.floor(at.time);
    setTime(at.time);
    paintProgress(at.time, el.duration);
    if (at.playing) void el.play().catch(() => undefined);
  };

  const onKey = (event: React.KeyboardEvent) => {
    const onControl = (event.target as HTMLElement).closest('button, input, textarea');
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      if (openHintId) closeHint(true);
      else if (menu) setMenu(null);
      else if (pseudoFull) exitAllFullscreen();
    }
    else if (key === 'f') toggleFull();
    else if (onControl) return;
    else if (key === ' ' || key === 'k') toggle();
    else if (key === 'arrowleft') seek((video.current?.currentTime ?? 0) - 5);
    else if (key === 'arrowright') seek((video.current?.currentTime ?? 0) + 5);
    else return;
    event.preventDefault();
  };

  const ratioFromPointer = (clientX: number, clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return 0;
    // In 90deg-clockwise rotated landscape mode, the scrub track runs vertically on the physical screen.
    const raw = effectiveRotated
      ? (clientY - rect.top) / rect.height
      : (clientX - rect.left) / rect.width;
    return Math.min(1, Math.max(0, raw));
  };

  const onTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!duration) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubbingRef.current = true;
    const nextSec = ratioFromPointer(e.clientX, e.clientY) * duration;
    scrubTargetRef.current = nextSec;
    paintProgress(nextSec, duration);
    setScrubTime(Math.floor(nextSec));
    wake();
  };

  const onTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current || !duration) return;
    e.stopPropagation();
    const nextSec = ratioFromPointer(e.clientX, e.clientY) * duration;
    scrubTargetRef.current = nextSec;
    // Update the fill bar directly in DOM without forcing a decode seek on every finger move.
    paintProgress(nextSec, duration);
    const whole = Math.floor(nextSec);
    setScrubTime((prev) => (prev === whole ? prev : whole));
  };

  const finishScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    e.stopPropagation();
    scrubbingRef.current = false;
    const finalSec = scrubTargetRef.current;
    setScrubTime(null);
    seek(finalSec);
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
    const start = Math.max(0, Math.floor(video.current?.currentTime ?? time));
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

  const qualityLabel = (value: string) => (value === ORIGINAL ? (originalHeight ? `${originalHeight}p` : '1080p (Gốc)') : value);
  const qualities = lighter.length > 0
    ? [ORIGINAL, ...lighter.filter((q) => !originalHeight || parseInt(q, 10) < originalHeight)]
    : [];
  const speedLabel = (value: number) => (value === 1 ? 'Bình thường' : `${value}x`);
  const silent = muted || volume === 0;
  const shownTime = scrubTime ?? time;
  const useNativePlayer = !editMode && hints.length > 0 && !hintsOn;

  // Compute exact 16:9 inner stage dimensions in fullscreen so red boxes always align with the video pixels.
  const stageStyle: React.CSSProperties | undefined = full
    ? effectiveRotated
      ? {
          width: 'min(100dvh, calc(100dvw * 16 / 9))',
          height: 'min(100dvw, calc(100dvh * 9 / 16))',
        }
      : {
          width: 'min(100dvw, calc(100dvh * 16 / 9))',
          height: 'min(100dvh, calc(100dvw * 9 / 16))',
        }
    : undefined;

  // Map physical phone safe-area insets to the rotated coordinate system when rotated 90deg clockwise.
  const safeTop = effectiveRotated ? 'max(0.65rem, env(safe-area-inset-right))' : 'max(0.75rem, env(safe-area-inset-top))';
  const safeRight = effectiveRotated ? 'max(0.75rem, env(safe-area-inset-bottom))' : 'max(0.75rem, env(safe-area-inset-right))';
  const safeLeft = effectiveRotated ? 'max(0.75rem, env(safe-area-inset-top))' : 'max(0.75rem, env(safe-area-inset-left))';
  const safeBottom = effectiveRotated ? 'max(0.5rem, env(safe-area-inset-left))' : 'max(0.5rem, env(safe-area-inset-bottom))';

  const boxStyle: React.CSSProperties | undefined = effectiveRotated
    ? {
        position: 'fixed',
        top: '50%',
        left: '50%',
        width: '100dvh',
        height: '100dvw',
        transform: 'translate(-50%, -50%) rotate(90deg)',
        transformOrigin: 'center center',
      }
    : undefined;

  return (
    <div className="space-y-3">
      {/* Solid black backdrop behind rotated cinema fullscreen so the page never peeks through notches */}
      {!useNativePlayer && pseudoFull && <div aria-hidden="true" className="fixed inset-0 z-[119] touch-none bg-black" />}

      <div
        ref={box}
        tabIndex={useNativePlayer ? undefined : 0}
        role="region"
        aria-label="Trình phát video"
        onKeyDown={useNativePlayer ? undefined : onKey}
        onPointerMove={useNativePlayer ? undefined : (e) => { if (e.pointerType === 'mouse') wake(); }}
        onPointerLeave={useNativePlayer ? undefined : (e) => { if (e.pointerType === 'mouse' && playing && !openHintId) setActive(false); }}
        style={useNativePlayer ? undefined : boxStyle}
        className={`select-none overflow-hidden bg-black outline-none ${
          !useNativePlayer && pseudoFull
            ? effectiveRotated
              ? 'z-[120] flex overscroll-none items-center justify-center'
              : 'fixed inset-0 z-[120] flex h-[100dvh] w-[100dvw] overscroll-none items-center justify-center'
            : !useNativePlayer && nativeFull
              ? 'relative flex h-full w-full items-center justify-center'
              : 'relative aspect-video rounded-2xl border border-slate-200 shadow-sm'
        } ${useNativePlayer || shown ? '' : 'cursor-none'}`}
      >
        <div
          style={useNativePlayer ? undefined : stageStyle}
          className={!useNativePlayer && full ? 'relative shrink-0' : 'relative h-full w-full'}
        >
          <video
            ref={video}
            src={quality === ORIGINAL ? src : variantUrl(src, quality)}
            controls={useNativePlayer}
            preload="metadata"
            playsInline
            className="h-full w-full"
            onPointerUp={useNativePlayer ? undefined : tapVideo}
            onDoubleClick={useNativePlayer ? undefined : toggleFull}
            onLoadedMetadata={loaded}
            onPlay={() => { setPlaying(true); if (!useNativePlayer) wake(); }}
            onPause={() => setPlaying(false)}
            onTimeUpdate={useNativePlayer ? undefined : (e) => {
              if (resume.current || scrubbingRef.current) return;
              const cur = e.currentTarget.currentTime;
              paintProgress(cur, e.currentTarget.duration || duration);
              const sec = Math.floor(cur);
              if (sec !== lastSecRef.current) {
                lastSecRef.current = sec;
                setTime(sec);
              }
            }}
            onWaiting={useNativePlayer ? undefined : () => setWaiting(true)}
            onPlaying={useNativePlayer ? undefined : () => setWaiting(false)}
            onCanPlay={useNativePlayer ? undefined : () => setWaiting(false)}
            onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
          />

          {!useNativePlayer && waiting && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="size-12 animate-spin rounded-full border-4 border-white/30 border-t-white" />
            </div>
          )}
          {!useNativePlayer && !playing && !waiting && !expandedHint && !editMode && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-black/65 text-white">
                <Play className="ml-1 size-7 fill-current" />
              </span>
            </div>
          )}

          {/* Lightweight dim scrim only when paused on an expanded hint (avoids expensive 9999px box-shadow on mobile GPUs) */}
          {!useNativePlayer && !editMode && expandedHint && activeBox && (
            <div className="pointer-events-none absolute inset-0 z-10 bg-slate-950/45" />
          )}

          {/* Interactive red box drawing / moving / resizing overlay in Teacher/Admin edit mode */}
          {!useNativePlayer && editMode && selectedEditHint && (
            <VideoBoxOverlay
              box={selectedEditHint.box}
              tag={selectedEditHint.tag}
              onChange={handleUpdateSelectedBox}
            />
          )}

          {/* Crisp GPU-cheap red spotlight frame directly over the explained area on the video */}
          {!useNativePlayer && !editMode && spotlightHint && activeBox && (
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
              }}
              className={`absolute z-15 cursor-pointer rounded-lg border-[2.5px] border-red-500 ring-2 ring-red-500/35 ${
                expandedHint ? 'bg-transparent' : 'hover:bg-red-500/10'
              }`}
            >
              <span
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm sm:px-2.5 sm:text-[11px] ${
                  activeBox.y < 14 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                }`}
              >
                {spotlightHint.tag ? `Chú ý · ${spotlightHint.tag}` : 'Chú ý chỗ này'}
              </span>
            </button>
          )}
        </div>

        {/* Always-accessible fullscreen top-right actions (Rotate + Exit, safe-area aware, zero backdrop-blur) */}
        {!useNativePlayer && full && shown && !expandedHint && (
          <div
            onPointerUp={(e) => e.stopPropagation()}
            style={{ top: safeTop, right: safeRight }}
            className="absolute z-45 flex items-center gap-2"
          >
            {(isTouchDevice || pseudoFull) && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); toggleRotate(); }}
                aria-label={effectiveRotated ? 'Xoay dọc lại' : 'Xoay ngang màn hình'}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-black/80 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-black/95"
              >
                <RotateCw className="size-3.5" />
                <span>{effectiveRotated ? 'Xoay dọc' : 'Xoay ngang'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); exitAllFullscreen(); }}
              aria-label="Thoát toàn màn hình"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-black/80 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-black/95"
            >
              <Minimize className="size-3.5" />
              <span>Thu nhỏ</span>
            </button>
          </div>
        )}

        {/* Floating non-intrusive hint pill when playback enters a key timestamp (no backdrop-blur over video) */}
        {!useNativePlayer && !editMode && hintsOn && currentHint && !expandedHint && !dismissedIds.has(currentHint.id) && (
          <div
            onPointerUp={(e) => e.stopPropagation()}
            style={full ? {
              top: cardOnLeft ? safeTop : `calc(${safeTop} + 2.5rem)`,
              left: cardOnLeft ? safeLeft : undefined,
              right: cardOnLeft ? undefined : safeRight,
            } : undefined}
            className={`absolute top-2 z-30 flex max-w-[min(24rem,calc(100%-1rem))] items-center gap-1 rounded-full border border-amber-300/45 bg-slate-950/92 py-1 pl-2.5 pr-1 text-white shadow-lg sm:top-3 sm:max-w-[min(24rem,calc(100%-1.5rem))] sm:py-1.5 sm:pl-3 sm:pr-1.5 ${
              full ? '' : cardOnLeft ? 'left-2 sm:left-3' : 'right-2 sm:right-3'
            }`}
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
        {!useNativePlayer && expandedHint && (
          <div
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={full ? {
              top: safeTop,
              left: cardOnLeft ? safeLeft : undefined,
              right: cardOnLeft ? undefined : safeRight,
            } : undefined}
            className={`${full ? 'flex' : 'hidden sm:flex'} absolute top-3 z-50 max-h-[calc(100%-4.75rem)] w-[min(23rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl border border-amber-300/35 bg-slate-950/95 text-white shadow-2xl ${
              full ? '' : cardOnLeft ? 'left-3' : 'right-3'
            }`}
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

            <div className="overflow-y-auto overscroll-contain px-4 py-3 text-[13px] leading-relaxed text-slate-200">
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
                      exitAllFullscreen();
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

        {!useNativePlayer && menu && (
          <div
            role="menu"
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={full ? {
              bottom: `calc(3.75rem + ${safeBottom})`,
              right: safeRight,
            } : undefined}
            className={`${menu === 'hints' && !full ? 'hidden sm:block' : 'block'} absolute bottom-12 right-2 z-50 max-h-[calc(100%-4rem)] min-w-52 max-w-[min(22rem,calc(100%-1rem))] sm:bottom-14 sm:min-w-56 sm:max-h-[calc(100%-4.25rem)] overflow-y-auto overscroll-contain rounded-xl bg-slate-950/95 py-1 shadow-xl ring-1 ring-white/10`}
          >
            {menu === 'hints' ? (
              <div>
                <div className="border-b border-white/15 px-3 py-2.5 text-xs text-white">
                  <div className="flex items-center justify-between gap-3 font-bold">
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
                  <p className="mt-1 text-[10px] font-normal text-white/60">Tắt gợi ý để dùng trình phát mặc định của máy</p>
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

        {!useNativePlayer && (
        <div
          onPointerUp={(e) => e.stopPropagation()}
          style={full ? {
            paddingBottom: safeBottom,
            paddingLeft: safeLeft,
            paddingRight: safeRight,
          } : undefined}
          className={`absolute inset-x-0 bottom-0 z-40 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 pb-1 pt-6 transition-opacity ${shown ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          {/* Custom zero-lag pointer scrub bar: works in both normal and 90deg-rotated fullscreen, commits seek once on release */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Tua video"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(shownTime)}
            aria-valuetext={`${clock(shownTime)} / ${clock(duration)}`}
            onPointerDown={onTrackPointerDown}
            onPointerMove={onTrackPointerMove}
            onPointerUp={finishScrub}
            onPointerCancel={finishScrub}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') { e.preventDefault(); seek((video.current?.currentTime ?? 0) - 5); }
              else if (e.key === 'ArrowRight') { e.preventDefault(); seek((video.current?.currentTime ?? 0) + 5); }
            }}
            className="relative mx-1 flex h-6 touch-none cursor-pointer items-center"
          >
            <div className="relative h-1.5 w-full rounded-full bg-white/30">
              <div
                ref={progressFillRef}
                style={{ transform: 'scaleX(0)' }}
                className="h-full w-full origin-left rounded-full bg-red-500 will-change-transform"
              />
            </div>
            <div
              ref={progressThumbRef}
              style={{ left: '0%' }}
              className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow"
            />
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
                  onPointerDown={(e) => e.stopPropagation()}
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
          <div className="flex items-center gap-1">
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
            <span className="ml-1 whitespace-nowrap text-xs tabular-nums text-white">{clock(shownTime)} / {clock(duration)}</span>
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
        )}
      </div>

      {/* Compact bar shown only when hints are switched OFF so the user can pick quality or re-enable hints */}
      {useNativePlayer && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span className="font-medium text-slate-600">
            Đang xem bằng trình phát mặc định của máy
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {qualities.length > 1 && (
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <span>Chất lượng:</span>
                <select
                  aria-label="Chất lượng video"
                  value={quality}
                  onChange={(e) => chooseQuality(e.target.value)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-800"
                >
                  {qualities.map((q) => (
                    <option key={q} value={q}>{qualityLabel(q)}</option>
                  ))}
                </select>
              </label>
            )}
            {!canEditHints && (
              <button
                type="button"
                role="switch"
                aria-checked={false}
                onClick={toggleHintsEnabled}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-amber-300/80 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs hover:border-amber-400"
              >
                <Lightbulb className="size-3.5 text-amber-500" />
                <span>Bật lại gợi ý</span>
                <span className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-slate-300 transition-colors">
                  <span className="inline-block size-3.5 translate-x-1 rounded-full bg-white shadow-sm" />
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile-friendly expanded explanation card directly below the video (keeps red spotlight unobstructed on small screens) */}
      {!useNativePlayer && !editMode && !full && expandedHint && (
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
      {!useNativePlayer && !editMode && !full && menu === 'hints' && hints.length > 0 && (
        <section
          aria-label="Danh sách mốc gợi ý"
          className="sm:hidden overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-lg"
        >
          <div className="border-b border-white/15 px-3.5 py-2.5 text-xs text-white">
            <div className="flex items-center justify-between gap-3 font-bold">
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
            <p className="mt-1 text-[11px] font-normal text-white/60">Tắt gợi ý để dùng trình phát mặc định của máy</p>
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
