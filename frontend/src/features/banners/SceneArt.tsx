import './banners.css';
import { memo, useId, useMemo, type CSSProperties } from 'react';
import { reseed } from './draw';
import type { Progress } from './progress';
import type { Scene } from './scenes/types';

/** The picture of a banner. Decoration: the text beside it and the course cards hold the same facts. */
export const SceneArt = memo(function SceneArt({ scene, progress }: { scene: Scene; progress: Progress }) {
  // Several banners can be on one page, so names inside the drawing must differ.
  const prefix = useId().replace(/[^\w-]/g, '');
  const drawing = useMemo(() => {
    reseed(1234);
    return scene.draw(progress, { id: (name) => `${prefix}-${name}` });
  }, [scene, progress, prefix]);
  const { from, span, sky = 0 } = scene.phone?.(progress) ?? { from: 540, span: 676 };
  return (
    <div className="scene" style={{ '--from': from, '--span': span, '--sky': sky } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 1216 320" focusable="false" dangerouslySetInnerHTML={{ __html: drawing }} />
    </div>
  );
});
