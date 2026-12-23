/**
 * Small helpers the scenes are drawn with. Every scene is SVG text on a 1216 × 320 sheet; text from the
 * database goes through `label`. Classes starting with `s-` move, see banners.css. An animated element must
 * not carry its own `transform` attribute: `at` puts that on a group around it.
 */
export interface SceneCanvas { id: (name: string) => string }

type Point = [number, number];

let seed = 7;
/** The same picture comes out every time it is drawn. */
export const reseed = (value: number) => { seed = value; };
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const between = (from: number, to: number) => from + random() * (to - from);

export const times = (count: number, draw: (index: number) => string) => Array.from({ length: Math.max(0, count) }, (_, index) => draw(index)).join('');
export const at = (x: number, y: number, content: string, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`;
/** An animated group; `turn` staggers it against its neighbours. */
export const moving = (kind: string, content: string, turn = 0) => `<g class="s-${kind}" style="--i:${turn}">${content}</g>`;
export const move = (kind: string, turn = 0) => `class="s-${kind}" style="--i:${turn}"`;
export const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
export const rect = (x: number, y: number, width: number, height: number, fill: string, radius = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${extra}/>`;
export const path = (d: string, fill = 'none', extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const stroke = (color: string, width: number, extra = '') => `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`;
/** A line that draws itself from start to end. */
export const drawn = 'pathLength="1" class="s-draw"';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** A name cut to fit and made safe to put into the SVG text. */
export const label = (text: string, longest: number) =>
  (text.length > longest ? `${text.slice(0, Math.max(1, longest - 1)).trimEnd()}…` : text).replace(/[&<>"']/g, (char) => ENTITIES[char]);

/** Places for `count` things in a row, centred, never further apart than `widest`. */
export function row(count: number, from: number, to: number, widest: number) {
  const gap = Math.min(widest, (to - from) / Math.max(1, count - 1));
  const first = (from + to - gap * (count - 1)) / 2;
  return { gap, x: (index: number) => first + index * gap };
}

/** Like `row`, on two lines once there are more than three. */
export function twoRows(count: number, from: number, to: number, widest: number, upper: number, lower: number) {
  const columns = count > 3 ? Math.ceil(count / 2) : count;
  const line = row(columns, from, to, widest);
  return {
    gap: line.gap,
    place: (index: number): Point => [line.x(index % columns), count <= 3 ? (upper + lower) / 2 : index < columns ? upper : lower],
  };
}

/** The point after `share` of the way along the corners, and the corners passed until there. */
export function along(corners: Point[], share: number): { point: Point; passed: Point[] } {
  const lengths = corners.slice(1).map((corner, index) => Math.hypot(corner[0] - corners[index][0], corner[1] - corners[index][1]));
  let left = share * lengths.reduce((sum, length) => sum + length, 0);
  const passed: Point[] = [corners[0]];
  for (let index = 0; index < lengths.length; index++) {
    const [from, to] = [corners[index], corners[index + 1]];
    if (left <= lengths[index]) {
      const part = left / lengths[index];
      const point: Point = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
      return { point, passed: [...passed, point] };
    }
    left -= lengths[index];
    passed.push(to);
  }
  return { point: corners[corners.length - 1], passed };
}
export const polyline = (points: Point[]) => `M${points.map((point) => point.map((value) => value.toFixed(1)).join(' ')).join('L')}`;

export const fade = (id: string, top: string, bottom: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;

const HEAD = '<path d="M-11.5-29L-11-41L-4-36H4L11-41L11.5-29C11.5-21 6-17.5 0-17.5S-11.5-21-11.5-29Z" fill="#f7c68a"/>'
  + '<path d="M-2.5-35V-32M0-35.5V-31.5M2.5-35V-32" stroke="#dc9348"/>'
  + '<g class="s-eyes" fill="#3c2a20" stroke="none"><circle cx="-4.6" cy="-27" r="1.7"/><circle cx="4.6" cy="-27" r="1.7"/></g>'
  + '<path d="M-2-23.5Q-1-22 0-23.5Q1-22 2-23.5" fill="none" stroke-width="1.2"/>';
/** The house cat sitting on (x, y). */
export const cat = (x: number, y: number, scale = 1) => at(x, y,
  '<g stroke="#6b4a37" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">'
  + '<path class="s-tail" d="M11-3C22-2 21 11 16 17" fill="none" stroke-width="6.4"/><path class="s-tail" d="M11-3C22-2 21 11 16 17" fill="none" stroke="#f3b56c" stroke-width="4"/>'
  + `<path d="M-11 0C-13-14-7-21 0-21S13-14 11 0Z" fill="#f7c68a"/><path d="M-5 0C-6-9-3-13 0-13S6-9 5 0Z" fill="#fff4e3" stroke="none"/>${HEAD}</g>`, scale);
export const catFace = (x: number, y: number, scale: number) => at(x, y, `<g transform="translate(0 29)" stroke="#6b4a37" stroke-width="1.2" stroke-linejoin="round">${HEAD}</g>`, scale);

export const cloud = (x: number, y: number, scale: number, opacity: number, turn: number) =>
  at(x, y, `<g class="s-drift" style="--i:${turn}" opacity="${opacity}">${path('M14 40a14 14 0 0 1 2-28a24 24 0 0 1 45-5a18 18 0 0 1 32 12a11 11 0 0 1-2 21Z', '#fff')}</g>`, scale);

/** Stars all over the sky, except on `text`: left, right, top, bottom. */
export const stars = (count: number, { left = 0, right = 1216, bottom = 230, text = [30, 520, 70, 290] } = {}) => times(count, (index) => {
  const [x, y, r] = [between(left, right), between(8, bottom), between(0.8, 2)];
  if (x > text[0] && x < text[1] && y > text[2] && y < text[3]) return '';
  return circle(Math.round(x), Math.round(y), +r.toFixed(1), '#fff', move('twinkle', index));
});
