import './banners.css';
import { useEffect, useMemo, type CSSProperties, type KeyboardEvent } from 'react';
import { Check } from 'lucide-react';
import { toast } from '../../shared/stores/toastStore';
import { BANNERS, SCENES, USUAL_BANNER, type BannerId } from './catalog';
import { SAMPLE_COURSES, toProgress } from './progress';
import { SceneArt } from './SceneArt';
import { useBannerStore } from './store';
import { StudyCity } from './StudyCity';

const SAMPLE = toProgress(SAMPLE_COURSES);

function Thumb({ id }: { id: BannerId }) {
  if (id === 'city') return <span className="banner-thumb block"><span className="city-sky block" data-hour="day"><StudyCity courses={SAMPLE_COURSES} /></span></span>;
  return <span className="banner-thumb block" style={{ '--background': SCENES[id].background } as CSSProperties}><SceneArt scene={SCENES[id]} progress={SAMPLE} /></span>;
}

/** Lets a learner choose the banner of the course page. A click saves at once. */
export function BannerPicker() {
  const { banner, load, choose } = useBannerStore();
  const thumbs = useMemo(() => BANNERS.map(({ id }) => <Thumb key={id} id={id} />), []);

  useEffect(() => { void load(); }, [load]);

  const pick = async (id: BannerId) => {
    if (id === banner) return;
    try { await choose(id); } catch { toast.error('Chưa lưu được khung chào. Bạn thử lại nhé.'); }
  };
  // One stop for Tab, arrows move between the choices, as in any group of radio buttons.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')];
    const next = buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement) + step + buttons.length) % buttons.length];
    next.focus();
    next.click();
  };

  return (
      <section>
        <h2 className="text-xl font-extrabold tracking-tight text-slate-900" id="banner-choices">Chọn khung chào</h2>
        <p className="mt-1 text-slate-600">Chọn một mẫu để lưu ngay. Khung chào chỉ hiển thị ở trang Khóa học.</p>
        <div role="radiogroup" aria-labelledby="banner-choices" onKeyDown={onKeyDown} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BANNERS.map(({ id, name: title, about }, index) => (
            <button key={id} type="button" role="radio" aria-checked={banner === id} tabIndex={banner === id || (!banner && index === 0) ? 0 : -1} onClick={() => void pick(id)} className="banner-choice">
              {thumbs[index]}
              <span className="mt-3 flex items-center gap-2 px-3">
                <span className="font-bold text-slate-900">{title}</span>
                {id === USUAL_BANNER && <span className="text-sm text-slate-500">Mặc định</span>}
                {banner === id && <span className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-[#16645a]"><Check className="size-4" />Đang dùng</span>}
              </span>
              <span className="mt-1 block px-3 text-sm text-slate-600">{about}</span>
            </button>
          ))}
        </div>
      </section>
  );
}
