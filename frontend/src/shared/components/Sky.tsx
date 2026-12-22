import { useEffect, useId, useRef } from 'react';
import { createSpring, type Spring } from '../motion/spring';

// The day from morning to sunset: sky top, sky bottom, sun, far hill, middle hill, near hill.
const DAY: { at: number; colors: string[] }[] = [
  { at: 0, colors: ['#bfe3ff', '#fdf3dc', '#fff6d6', '#a9cfc4', '#7fb3a4', '#4f8d82'] },
  { at: 0.45, colors: ['#8fd0ff', '#e4f5ff', '#ffffff', '#93c9a9', '#5fa886', '#357a65'] },
  { at: 0.75, colors: ['#ffb68a', '#ffe3b0', '#fff0c0', '#c78a7c', '#9a5f66', '#643f56'] },
  { at: 1, colors: ['#3b3566', '#f08a6c', '#ffb27a', '#6b4a78', '#463561', '#2a2147'] },
];
const channels = (hex: string) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
const mix = (from: string, to: string, share: number) => {
  const goal = channels(to);
  return `rgb(${channels(from).map((value, index) => Math.round(value + (goal[index] - value) * share)).join(',')})`;
};

/** Sky and hills whose sun travels from morning (0) to sunset (1). Decoration only. */
export function Sky({ progress, className = '' }: { progress: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring>(null);
  const glow = useId();

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const sun = element.querySelector('g')!;
    const painted = element.querySelectorAll<SVGElement>('[data-paint]');
    let shown = 0;
    let reach = { x: 600, y: 540 };
    const draw = (value: number) => {
      shown = value;
      const time = Math.min(1, Math.max(0, value));
      const next = DAY.findIndex((stop, index) => index > 0 && time <= stop.at);
      const [from, to] = [DAY[next - 1], DAY[next]];
      const share = (time - from.at) / (to.at - from.at);
      const paint = from.colors.map((color, index) => mix(color, to.colors[index], share));
      element.style.background = `linear-gradient(${paint[0]}, ${paint[1]} 78%)`;
      painted.forEach((shape, index) => shape.setAttribute('fill', paint[index + 2]));
      const angle = Math.PI * (1 - time);
      sun.setAttribute('transform', `translate(${720 + Math.cos(angle) * reach.x},${700 - Math.sin(angle) * reach.y})`);
    };
    const motion = createSpring(draw, { stiffness: 26, damping: 11 });
    spring.current = motion;
    // The picture is cropped to fill its box. The sun's path shrinks so that it never leaves the visible part.
    const observer = new ResizeObserver(() => {
      const ratio = element.clientWidth / Math.max(1, element.clientHeight);
      const wide = Math.min(1440, 900 * ratio);
      const tall = Math.min(900, 1440 / ratio);
      reach = { x: Math.min(600, wide / 2 - 70), y: Math.min(540, tall - 300) };
      draw(shown);
    });
    observer.observe(element);
    return () => { observer.disconnect(); motion.stop(); };
  }, []);

  useEffect(() => { spring.current?.to(progress); }, [progress]);

  return (
    <div ref={box} aria-hidden="true" className={`overflow-hidden ${className}`}>
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <defs><radialGradient id={glow}><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient></defs>
        <g><circle r="210" fill={`url(#${glow})`} /><circle r="56" data-paint /></g>
        <path data-paint d="M0 700Q240 590 470 680T930 650T1440 690V900H0z" />
        <path data-paint d="M0 770Q300 690 620 760T1160 740T1440 780V900H0z" />
        <path data-paint d="M0 840Q360 770 760 826T1440 820V900H0z" />
      </svg>
    </div>
  );
}
