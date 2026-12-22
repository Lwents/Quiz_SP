import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatDay, type ExamEvent } from '../api';
import { Countdown } from './Countdown';

/** The exam picked on the board, as a ticket with a live countdown. */
export function ExamTicket({ event }: { event: ExamEvent }) {
  return (
    <section key={event.id} aria-label="Môn đang chọn" className="ticket-in drop-shadow-[0_18px_22px_#0f172a2e]">
      <div className="ticket ticket-exam flex flex-col rounded-[20px] bg-[#ffc93d] text-[#0f1930] sm:flex-row">
        <div className="min-w-0 flex-1 p-5 sm:p-7">
          <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-balance">{event.subject_name}</h2>
          <p className="mt-1.5 font-medium">{[formatDay(event.exam_date), event.start_time, event.exam_form].filter(Boolean).join(', ')}</p>
          <div className="mt-5"><Countdown date={event.exam_date} time={event.start_time} variant="hero" /></div>
          {(event.per_day > 0 || event.subject_id) && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p>{event.studied ? 'Bạn đã ôn xong môn này.' : event.per_day > 0 ? <>Ôn khoảng <strong>{event.per_day} câu mỗi ngày</strong> là kịp.</> : ''}</p>
              {event.subject_id && <Link to={`/practice?subject=${event.subject_id}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0f1930] px-5 font-bold text-white hover:bg-black">Ôn ngay <ArrowRight className="size-4" /></Link>}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 border-t-2 border-dashed border-[#0f1930]/35 px-5 py-4 sm:w-[180px] sm:flex-col sm:justify-center sm:border-l-2 sm:border-t-0 sm:text-center">
          <span className="font-semibold">Phòng</span>
          <span className="text-3xl font-extrabold leading-tight tracking-tight [overflow-wrap:anywhere]">{event.room || 'Chưa có'}</span>
        </div>
      </div>
    </section>
  );
}
