import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../../shared/motion/morph';
import type { ExamEvent } from '../api';

const LETTERS = 'AĂBCDĐEGHIKLMNOƠPQRSTUƯVXY0123456789:/';
const HEAD = 30;
const GAP = 12;
const MAX_ROWS = 6;
const FONT = '"Plus Jakarta Sans Variable", "Segoe UI", sans-serif';
/** Time one letter takes to turn over; the last one lands more slowly. */
const FLIP_MS = 78;
const LAST_FLIP_MS = 170;

type Cell = { x: number; y: number; letter: string; queue: string[]; start: number; delay: number };
type Column = { title: string; size: number; text: (event: ExamEvent) => string };

const left = (days: number) => (days < 0 ? '' : days === 0 ? 'HÔM NAY' : `${days} NGÀY`);
/** What the board says while no exam is ahead. */
const NOTHING_AHEAD = { id: '', exam_date: '------------', subject_name: 'Chưa có lịch thi', days_left: -1 } as ExamEvent;
/** Whole words only: a name that is cut in the middle of a word is hard to read. */
const fit = (name: string, size: number) => {
  const text = name.normalize('NFC').toUpperCase();
  return text.length <= size ? text : text.slice(0, size + 1).replace(/\s+\S*$/, '').slice(0, size);
};
const columns = (narrow: boolean): Column[] => {
  const day: Column = { title: 'Ngày', size: 5, text: (event) => `${event.exam_date.slice(8, 10)}/${event.exam_date.slice(5, 7)}` };
  const subject = (size: number): Column => ({ title: 'Môn thi', size, text: (event) => fit(event.subject_name, size) });
  const days: Column = { title: 'Còn', size: 7, text: (event) => left(event.days_left) };
  // On a phone the letters would get too small; the ticket below tells the rest.
  if (narrow) return [day, subject(13)];
  return [day, { title: 'Giờ', size: 5, text: (event) => event.start_time ?? '' }, subject(25), { title: 'Phòng', size: 6, text: (event) => fit(event.room ?? '', 6) }, days];
};

/** Departure board of the coming exams. Letters are drawn on a canvas, so a full board turns over smoothly. */
export function FlapBoard({ events, selected, onSelect }: { events: ExamEvent[]; selected?: string; onSelect: (event: ExamEvent) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rows = events.length ? events.slice(0, MAX_ROWS) : [NOTHING_AHEAD];
  // Only a change of what is written turns the letters again.
  const content = JSON.stringify(rows.map((event) => [event.id, event.exam_date, event.start_time, event.subject_name, event.room, event.days_left]));
  const latest = useRef(rows);
  latest.current = rows;
  const active = Math.max(0, rows.findIndex((event) => event.id === selected));
  const highlight = useRef(active);
  const redraw = useRef(() => {});

  useEffect(() => { highlight.current = active; redraw.current(); }, [active]);

  useEffect(() => {
    const box = frame.current;
    const pen = canvas.current?.getContext('2d');
    if (!box || !canvas.current || !pen) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    let cells: Cell[][] = [];
    let titles: { text: string; x: number }[] = [];
    let size = 24;
    let request = 0;
    let faces = new Map<string, HTMLCanvasElement>();
    const tall = () => Math.round(size * 1.5);

    // Every letter is painted once; turning only puts two halves together.
    const face = (letter: string, bright: boolean) => {
      const key = letter + bright;
      const known = faces.get(key);
      if (known) return known;
      const tile = document.createElement('canvas');
      tile.width = (size - 2) * scale;
      tile.height = tall() * scale;
      const ink = tile.getContext('2d')!;
      ink.scale(scale, scale);
      const shade = ink.createLinearGradient(0, 0, 0, tall());
      for (const [at, color] of [[0, '#24324f'], [0.5, '#1f2b45'], [0.51, '#1a253d'], [1, '#1e2a43']] as const) shade.addColorStop(at, color);
      ink.fillStyle = shade;
      ink.beginPath();
      ink.roundRect(0, 0, size - 2, tall(), 3);
      ink.fill();
      ink.fillStyle = bright ? '#ffffff' : '#ffc93d';
      ink.font = `700 ${size * 0.92}px ${FONT}`;
      ink.textAlign = 'center';
      ink.fillText(letter, (size - 2) / 2, tall() * 0.5 + size * 0.34, size - 3);
      faces.set(key, tile);
      return tile;
    };

    const paint = (now: number) => {
      request = 0;
      let turning = false;
      const width = size - 2;
      const half = tall() / 2;
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, box.clientWidth, box.clientHeight);
      pen.fillStyle = '#a9b8d4';
      pen.font = `600 14px ${FONT}`;
      titles.forEach((title) => pen.fillText(title.text, title.x, 14));
      cells.forEach((row, index) => row.forEach((cell) => {
        const bright = index === highlight.current;
        let to = cell.letter;
        let part = 0;
        if (cell.queue.length) {
          turning = true;
          cell.start ||= now + cell.delay;
          if (now >= cell.start) {
            part = (now - cell.start) / (cell.queue.length === 1 ? LAST_FLIP_MS : FLIP_MS);
            if (part >= 1) { cell.letter = cell.queue.shift()!; cell.start = now; part = 0; }
            to = cell.queue[0] ?? cell.letter;
          }
        }
        const under = face(cell.letter, bright);
        const over = face(to, bright);
        const cut = under.height / 2;
        pen.drawImage(over, 0, 0, under.width, cut, cell.x, cell.y, width, half);
        pen.drawImage(under, 0, cut, under.width, cut, cell.x, cell.y + half, width, half);
        if (part > 0) {
          const lean = Math.cos(part * Math.PI);
          if (lean > 0) pen.drawImage(under, 0, 0, under.width, cut, cell.x, cell.y + half * (1 - lean), width, half * lean);
          else pen.drawImage(over, 0, cut, under.width, cut, cell.x, cell.y + half, width, -half * lean);
        }
        pen.fillStyle = '#0b132699';
        pen.fillRect(cell.x, cell.y + half - 0.5, width, 1);
      }));
      if (turning) run();
    };
    const run = () => { if (!request) request = requestAnimationFrame(paint); };
    redraw.current = run;

    let laidOut = 0;
    const layout = () => {
      const width = box.clientWidth;
      if (!width || width === laidOut) return;
      const turn = laidOut === 0 && !prefersReducedMotion();
      laidOut = width;
      const parts = columns(width < 720);
      const letters = parts.reduce((sum, part) => sum + part.size, 0);
      size = Math.min(28, Math.floor(((width - GAP * (parts.length - 1)) / letters) * 10) / 10);
      const space = (width - letters * size) / (parts.length - 1);
      const line = tall() + 8;
      box.style.minHeight = '0';
      box.style.height = `${HEAD + latest.current.length * line - 8}px`;
      box.style.setProperty('--line', `${line}px`);
      canvas.current!.width = width * scale;
      canvas.current!.height = box.clientHeight * scale;
      faces = new Map();
      let x = 0;
      const starts = parts.map((part) => { const from = x; x += part.size * size + space; return from; });
      titles = parts.map((part, index) => ({ text: part.title, x: starts[index] }));
      cells = latest.current.map((event, row) => parts.flatMap((part, column) => [...part.text(event).padEnd(part.size)].map((letter, index) => ({
        x: starts[column] + index * size, y: HEAD + row * line, start: 0, delay: row * 85 + (column * 4 + index) * 17,
        letter: turn ? ' ' : letter,
        queue: turn && letter !== ' ' ? [...Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]), letter] : [],
      }))));
      // Resizing clears a canvas, so it is painted again before the browser shows it.
      if (turn) run(); else paint(performance.now());
    };
    const observer = new ResizeObserver(layout);
    // The letters are pictures, so the font has to be there before they are painted.
    let alive = true;
    void document.fonts.load(`700 20px ${FONT}`, 'ĐẠI 09').catch(() => undefined).then(() => { if (alive) observer.observe(box); });
    return () => { alive = false; observer.disconnect(); cancelAnimationFrame(request); };
  }, [content]);

  return (
    <div className="rounded-[28px] bg-[#0f1930] p-4 shadow-[0_30px_50px_-34px_#0f172a] sm:p-7">
      <div ref={frame} className="relative" style={{ minHeight: HEAD + rows.length * 40 }}>
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
        <ul>
          {events.length === 0 ? <li className="sr-only">Chưa có lịch thi sắp tới</li> : rows.map((event, index) => (
            <li key={event.id}>
              <button type="button" aria-pressed={index === active} onClick={() => onSelect(event)} className="absolute -inset-x-2 cursor-pointer rounded-lg"
                style={{ top: `calc(${HEAD - 4}px + ${index} * var(--line, 44px))`, height: 'var(--line, 44px)' }}>
                <span className="sr-only">{event.subject_name}, {event.exam_date}, {event.start_time}, {event.room}, {event.days_left === 0 ? 'hôm nay' : `còn ${event.days_left} ngày`}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
