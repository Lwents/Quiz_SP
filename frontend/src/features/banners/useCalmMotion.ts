import { useEffect, useRef } from 'react';
import { watchVisibility } from '../../shared/motion/watchVisibility';

/** A phone or an old computer with few processors or little memory. */
const weak = () => (navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

/**
 * Keeps only a few of the endless animations inside an element running; the rest hold their pose.
 * Every moving part costs the processor a repaint on each frame, so a sky of a hundred twinkling stars
 * keeps a weak machine busy all the time. Entrance animations are left alone. Nothing runs off screen.
 */
export function useCalmMotion<T extends HTMLElement>(most: number, onWeak: number, redrawn: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box?.getAnimations) return;
    const loops = box.getAnimations({ subtree: true }).filter((animation) => animation.effect?.getTiming().iterations === Infinity);
    // One kind after the other, so every kind of movement stays; the cat comes first.
    const kinds = new Map<string, Animation[]>();
    for (const animation of loops) {
      const kind = (animation as CSSAnimation).animationName;
      const group = kinds.get(kind);
      if (group) group.push(animation);
      else kinds.set(kind, [animation]);
    }
    const queues = [...kinds].sort(([a], [b]) => Number(/tail|eyes/.test(b)) - Number(/tail|eyes/.test(a)))
      // The golden ratio picks members far apart from each other.
      .map(([, members]) => members.map((animation, index) => ({ animation, rank: (index * 0.618) % 1 })).sort((a, b) => a.rank - b.rank));
    const ordered: Animation[] = [];
    for (let turn = 0; ordered.length < loops.length; turn++) for (const queue of queues) if (queue[turn]) ordered.push(queue[turn].animation);

    const moving = ordered.slice(0, weak() ? onWeak : most);
    ordered.slice(moving.length).forEach((animation) => animation.pause());
    if (!moving.length) return;
    return watchVisibility(box, visible => {
      for (const animation of moving) {
        if (!visible) animation.pause();
        else if (animation.playState === 'paused') animation.play();
      }
    });
  }, [most, onWeak, redrawn]);
  return ref;
}
