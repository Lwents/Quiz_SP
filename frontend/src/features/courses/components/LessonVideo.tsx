import React, { useEffect, useRef, useState } from 'react';

const SPEEDS = [1, 1.25, 1.5, 2];
/** Lighter copies sit next to the original: video.mp4 -> video-480p.mp4. */
const LIGHTER = ['480p', '360p'];
const variantUrl = (src: string, quality: string) => src.replace(/(\.\w+)$/, `-${quality}$1`);

const chip = (active: boolean) =>
  `rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`;

/** Lesson video with speed buttons, and a quality choice when lighter copies exist. */
export const LessonVideo: React.FC<{ src: string }> = ({ src }) => {
  const video = useRef<HTMLVideoElement>(null);
  const resume = useRef<{ time: number; playing: boolean } | null>(null);
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState('720p');
  const [lighter, setLighter] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    setQuality('720p');
    setLighter([]);
    Promise.all(LIGHTER.map((q) => fetch(variantUrl(src, q), { method: 'HEAD' })
      .then((res) => (res.ok && res.headers.get('content-type')?.startsWith('video/') ? q : null))
      .catch(() => null)))
      .then((found) => { if (alive) setLighter(found.filter((q): q is string => q !== null)); });
    return () => { alive = false; };
  }, [src]);

  useEffect(() => { if (video.current) video.current.playbackRate = speed; }, [speed]);

  const choose = (next: string) => {
    const el = video.current;
    if (!el || next === quality) return;
    // Keep the place if the previous switch had not finished loading yet.
    resume.current ??= { time: el.currentTime, playing: !el.paused };
    setQuality(next);
  };

  const restore = () => {
    const el = video.current;
    if (!el) return;
    el.playbackRate = speed;
    const at = resume.current;
    resume.current = null;
    if (!at) return;
    el.currentTime = at.time;
    if (at.playing) void el.play().catch(() => undefined);
  };

  return (
    <div className="space-y-2">
      <div className="aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-sm">
        <video ref={video} src={quality === '720p' ? src : variantUrl(src, quality)} controls preload="metadata" playsInline
          onLoadedMetadata={restore} className="h-full w-full" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" role="group" aria-label="Tốc độ phát">
          <span className="mr-1 text-xs font-medium text-slate-500">Tốc độ</span>
          {SPEEDS.map((value) => (
            <button key={value} type="button" aria-pressed={speed === value} className={chip(speed === value)} onClick={() => setSpeed(value)}>{value}x</button>
          ))}
        </div>
        {lighter.length > 0 && (
          <div className="flex items-center gap-1.5" role="group" aria-label="Chất lượng">
            <span className="mr-1 text-xs font-medium text-slate-500">Chất lượng</span>
            {['720p', ...lighter].map((value) => (
              <button key={value} type="button" aria-pressed={quality === value} className={chip(quality === value)} onClick={() => choose(value)}>{value}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
