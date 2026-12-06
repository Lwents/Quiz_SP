import type { ExamEvent } from './api';

const pad = (n: number) => String(n).padStart(2, '0');
const escapeText = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** An .ics file the student can open in Google Calendar, Apple Calendar or Outlook; each exam gets a 1-day alarm. */
export function buildIcs(events: ExamEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lwent Pro//Lich thi//VI', 'CALSCALE:GREGORIAN'];
  for (const event of events) {
    const [y, m, d] = event.exam_date.split('-').map(Number);
    const day = `${y}${pad(m)}${pad(d)}`;
    lines.push('BEGIN:VEVENT', `UID:${event.id}@lwent.cloud`, `DTSTAMP:${stamp}`);
    if (event.start_time) {
      const [h, min] = event.start_time.split(':').map(Number);
      const end = new Date(y, m - 1, d, h + 2, min);
      lines.push(`DTSTART:${day}T${pad(h)}${pad(min)}00`,
        `DTEND:${end.getFullYear()}${pad(end.getMonth() + 1)}${pad(end.getDate())}T${pad(end.getHours())}${pad(end.getMinutes())}00`);
    } else {
      const next = new Date(y, m - 1, d + 1);
      lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`);
    }
    lines.push(`SUMMARY:${escapeText(`Thi ${event.subject_name}`)}`);
    const details = [event.exam_form && `Hình thức: ${event.exam_form}`, event.note].filter(Boolean).join('\n');
    if (details) lines.push(`DESCRIPTION:${escapeText(details)}`);
    if (event.room) lines.push(`LOCATION:${escapeText(event.room)}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(`Ngày mai thi ${event.subject_name}`)}`, 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcs(events: ExamEvent[]): void {
  const blob = new Blob([buildIcs(events)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lich-thi.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
