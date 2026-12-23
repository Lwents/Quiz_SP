import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, CalendarPlus, Clock3, FileText, MapPin } from 'lucide-react';
import { formatDay, type ExamEvent } from '../api';
import { Countdown } from './Countdown';

export function EmptyTicket({ onAdd }: { onAdd?: () => void }) {
  return (
    <section aria-label="Chưa có môn sắp thi" className="ticket-in exam-summary">
      <CalendarDays className="mb-4 size-8" aria-hidden />
      <h2>Chưa có môn nào sắp thi</h2>
      <p className="mt-2 font-medium">Thêm ngày thi để xem đếm ngược và số câu nên ôn mỗi ngày.</p>
      {onAdd && <button type="button" onClick={onAdd} className="exam-action mt-5"><CalendarPlus size={17} /> Thêm ngày thi</button>}
    </section>
  );
}

export function ExamTicket({ event }: { event: ExamEvent }) {
  const room = event.room?.trim();
  return (
    <section aria-label="Môn đang chọn" className="ticket-in exam-summary">
      <h2>{event.subject_name}</h2>
      <div className="exam-meta">
        <time dateTime={event.exam_date}><CalendarDays />{formatDay(event.exam_date)}</time>
        {event.start_time && <span><Clock3 />{event.start_time}</span>}
        {room && <span><MapPin />{room.match(/^phòng\b/i) ? room : 'Phòng ' + room}</span>}
        {event.exam_form && <span><FileText />{event.exam_form}</span>}
      </div>
      <Countdown date={event.exam_date} time={event.start_time} variant="hero" />
      {(event.studied || event.per_day > 0 || event.subject_id) && (
        <footer>
          {(event.studied || event.per_day > 0) && <p>
            <BookOpen size={18} aria-hidden />
            {event.studied ? 'Bạn đã ôn xong môn này.' : <span>Ôn <strong>{event.per_day} câu mỗi ngày</strong> để kịp lịch thi</span>}
          </p>}
          {event.subject_id && <Link to={`/practice?subject=${event.subject_id}`} className="exam-action">Ôn ngay <ArrowRight size={17} /></Link>}
        </footer>
      )}
    </section>
  );
}
