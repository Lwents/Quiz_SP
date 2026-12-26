import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Maximize2, X } from 'lucide-react';
import { resolveMediaUrl } from '../../shared/api/urls';
import { ImageViewer } from '../../shared/components/QuestionContent';
import { firstLink, LinkedText } from '../../shared/components/LinkedText';

export interface PopupItem {
  id: string;
  title: string;
  message: string;
  image_url?: string | null;
  link_url?: string | null;
  link_label?: string | null;
}

/** The announcement shown in the middle of the screen. Header/close and footer stay pinned inside 100dvh. */
export const PopupCard: React.FC<{
  item: PopupItem;
  position?: string;
  onClose: (hideForever: boolean) => void;
  onLink: (hideForever: boolean, url: string) => void;
}> = ({ item, position, onClose, onLink }) => {
  const [hideForever, setHideForever] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const image = item.image_url ? resolveMediaUrl(item.image_url) : '';
  // A banner usually carries its own "register now" button, so tapping it follows the address in the text.
  const imageLink = firstLink(item.message);
  const picture = image && <img src={image} alt="" className="max-h-[36dvh] w-full bg-slate-100 object-contain" />;
  // Without a link in the text, tapping the picture opens it full size so a table or a list can be read.
  const zoomable = image && !imageLink && (
    <button type="button" onClick={() => setZoomed(true)} aria-label="Phóng to ảnh" className="group relative block w-full cursor-zoom-in">
      {picture}
      <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-1 text-[11px] text-white"><Maximize2 className="size-3.5" />Bấm để phóng to</span>
    </button>
  );

  useEffect(() => {
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, []);

  const modal = (
    <div
      className="animate-in fade-in fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onKeyDown={(e) => { if (e.key === 'Escape' && !zoomed) onClose(hideForever); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-title"
        className="animate-in fade-in zoom-in-95 relative flex max-h-[min(86dvh,calc(100dvh-1.5rem))] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 pb-3.5 pt-4 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-blue-600">Thông báo mới{position ? ` · ${position}` : ''}</p>
            <h2 id="popup-title" className="mt-1 text-lg font-bold leading-snug text-slate-900 sm:text-xl">{item.title}</h2>
          </div>
          <button
            ref={closeButton}
            type="button"
            onClick={() => onClose(hideForever)}
            aria-label="Đóng thông báo"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {image && imageLink
            ? <a href={imageLink} target="_blank" rel="noopener noreferrer" aria-label="Mở đường link trong thông báo" className="block">{picture}</a>
            : zoomable || picture}
          <p className="whitespace-pre-wrap break-words px-5 py-4 text-sm leading-relaxed text-slate-700 sm:px-6"><LinkedText text={item.message} /></p>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3.5 sm:px-6 sm:py-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="size-4 rounded border-slate-300" checked={hideForever} onChange={(e) => setHideForever(e.target.checked)} />
            Không hiển thị lại
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onClose(hideForever)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Đóng
            </button>
            {item.link_url && (
              <button
                type="button"
                onClick={() => onLink(hideForever, item.link_url!)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                {item.link_label || 'Xem ngay'} <ArrowRight className="size-4" />
              </button>
            )}
          </div>
        </footer>
      </section>
      {zoomed && <ImageViewer src={image} alt={item.title} onClose={() => setZoomed(false)} />}
    </div>
  );

  return createPortal(modal, document.body);
};
