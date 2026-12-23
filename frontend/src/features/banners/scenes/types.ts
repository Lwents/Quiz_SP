import type { SceneCanvas } from '../draw';
import type { Progress } from '../progress';

export interface Scene {
  background: string;
  ink: string;
  /** Behind the next exam. */
  chip: string;
  /** Where the text goes on wide screens; the picture leaves that part free. */
  layout?: 'left' | 'right' | 'top' | 'middle';
  /** Part of the sheet shown on phones: left edge, width and empty sky the text may cover. */
  phone?: (progress: Progress) => { from: number; span: number; sky?: number };
  /** Where the learner stands. */
  line: (progress: Progress) => string;
  /** Said once every lesson is finished. */
  finished: string;
  draw: (progress: Progress, canvas: SceneCanvas) => string;
}
