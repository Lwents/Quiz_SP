import { prefersReducedMotion } from './morph';

/**
 * A value that moves like a spring. It keeps its speed when the goal changes half-way, so quick taps
 * and an interrupted drag stay smooth. `draw` gets every value and writes it straight to the page.
 */
export function createSpring(draw: (value: number) => void, { stiffness = 170, damping = 22, from = 0 } = {}) {
  let value = from;
  let speed = 0;
  let goal = from;
  let frame = 0;
  let last = 0;

  const step = (time: number) => {
    const dt = Math.min(0.032, (time - last) / 1000 || 0.016) / 4;
    last = time;
    for (let i = 0; i < 4; i += 1) {
      speed += (-stiffness * (value - goal) - damping * speed) * dt;
      value += speed * dt;
    }
    const resting = Math.abs(speed) < 0.002 && Math.abs(value - goal) < 0.001;
    if (resting) { value = goal; speed = 0; }
    frame = resting ? 0 : requestAnimationFrame(step);
    draw(value);
  };

  return {
    to(next: number, push?: number) {
      goal = next;
      if (push !== undefined) speed = push;
      if (prefersReducedMotion()) { value = next; speed = 0; draw(value); return; }
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    },
    set(next: number) { cancelAnimationFrame(frame); frame = 0; value = next; goal = next; speed = 0; draw(value); },
    stop() { cancelAnimationFrame(frame); frame = 0; },
  };
}
export type Spring = ReturnType<typeof createSpring>;
