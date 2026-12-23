import { at, between, cat, catFace, circle, drawn, label, move, moving, oval, path, rect, row, stars, stroke, times } from '../draw';
import type { Progress } from '../progress';
import type { Scene } from './types';

/** Every lesson is a book; finished ones stand on the shelf. */
export const bookshelf: Scene = {
  background: 'linear-gradient(100deg,#173f35,#1f5a4a 60%,#2b6e5a)', ink: '#fff', chip: '#ffffff1f',
  line: ({ done, total }) => `Bạn đã xếp ${done} trên ${total} cuốn sách. Kệ đầy là học xong tất cả các môn.`,
  finished: 'Kệ sách đã đầy.',
  draw: ({ lessons }, { id }) => {
    const half = Math.ceil(lessons.length / 2);
    const thick = Math.min(1.7, 45 / Math.max(1, half));
    return `<defs><radialGradient id="${id('lamp')}"><stop stop-color="#ffe9a8" stop-opacity=".3"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs>`
      + circle(900, 90, 340, `url(#${id('lamp')})`)
      + [lessons.slice(0, half), lessons.slice(half)].map((books, shelf) => {
        const board = shelf ? 290 : 172;
        let x = 586;
        return books.map((book, index) => {
          const [height, width] = [between(62, 92), between(9.8, 14.4) * thick];
          const left = x;
          x += width;
          if (!book.done) return rect(left, board - height, width * 0.9, height, '#ffffff12', 2, stroke('#ffffff38', 1));
          const bands = width > 7 ? rect(left + 2, board - height + 9, width - 5, 3, '#ffffff99') + rect(left + 2, board - 16, width - 5, 3, '#0003') : '';
          return moving('rise', rect(left, board - height, width * 0.9, height, book.color, 2) + bands, Math.min(24, (index + shelf * 20) / 2));
        }).join('') + rect(566, board, 626, 11, '#b9793f', 3) + rect(566, board + 8, 626, 5, '#8a5427', 2);
      }).join('')
      + cat(1168, 172, 1.25);
  },
};

const catOnKeys = ({ share }: Progress) => Math.max(560, Math.min(1180, share * 1216));
/** A keyboard with one key for every lesson. */
export const piano: Scene = {
  background: 'linear-gradient(100deg,#fff3e6,#ffdcd2 60%,#ffc9d6)', ink: '#5a1836', chip: '#ffffffb0', layout: 'top',
  phone: (progress) => ({ from: Math.min(616, catOnKeys(progress) - 300), span: 600, sky: 50 }),
  line: ({ done, total }) => `Bạn đã chơi được ${done} trên ${total} phím. Học đủ các bài là trọn một bản nhạc.`,
  finished: 'Bản nhạc đã trọn vẹn.',
  draw: (progress) => {
    const { lessons, courses, share } = progress;
    // A short course list would make giant keys, so then several keys light up for one lesson.
    const keys = Array.from({ length: Math.max(36, lessons.length) }, (_, key) => lessons[Math.floor((key * lessons.length) / Math.max(36, lessons.length))]);
    const width = 1216 / keys.length;
    const note = (index: number) => courses[index % Math.max(1, courses.length)]?.color ?? '#ee5d8c';
    return times(5, (index) => path(`M600 ${120 + index * 15}Q760 ${96 + index * 15} 900 ${122 + index * 15}T1216 ${112 + index * 15}`, 'none', stroke('#c95a78', 1.5, 'opacity=".35"')))
      + times(Math.round(4 + share * 5), (index) => at(700 + index * 30, 140 + Math.sin(index) * 34 + (index % 3) * 8,
        moving('float', `<ellipse rx="8" ry="6" transform="rotate(-18)" fill="${note(index)}"/>` + path('M7-2V-32Q18-28 17-15', 'none', stroke(note(index), 3.2)), index)))
      + rect(0, 226, 1216, 94, '#5a1836')
      + keys.map((lesson, index) => moving('grow', rect(index * width + width * 0.05, 234, width * 0.9, 86, lesson.done ? lesson.color : '#fffaf3', Math.min(3, width / 4)), Math.min(12, index / 12))).join('')
      + times(keys.length, (index) => ([1, 2, 4, 5, 6].includes(index % 7) ? rect(index * width - width * 0.3, 234, width * 0.6, 50, '#2c0d1c', Math.min(2, width / 6)) : ''))
      + cat(catOnKeys(progress), 233, 1.3);
  },
};

/** Tiles over a picture; every finished lesson turns one away. */
export const puzzle: Scene = {
  background: 'linear-gradient(100deg,#2a1b52,#3a2670)', ink: '#fff', chip: '#ffffff1f',
  phone: () => ({ from: 622, span: 594 }),
  line: ({ done, total }) => `Bạn đã lật ${done} trên ${total} ô. Lật hết sẽ thấy trọn bức tranh.`,
  finished: 'Bức tranh đã hiện ra trọn vẹn.',
  draw: ({ total, done, finished }, { id }) => {
    const [left, width, height] = [622, 594, 320];
    const rows = Math.max(1, Math.round(Math.sqrt((Math.max(1, total) * height) / width)));
    const columns = Math.ceil(Math.max(1, total) / rows);
    const [tileWidth, tileHeight] = [width / columns, height / rows];
    const order = Array.from({ length: rows * columns }, (_, tile) => ({ tile, rank: between(0, 1) })).sort((a, b) => a.rank - b.rank);
    const ray = (turn: number) => `${919 + Math.cos(turn) * 520} ${170 + Math.sin(turn) * 520}`;
    return `<defs><clipPath id="${id('frame')}"><rect x="${left}" width="${width}" height="${height}"/></clipPath></defs>${rect(left, -200, width, 201, '#33225f')}`
      + `<g clip-path="url(#${id('frame')})">${rect(left, 0, width, height, '#ffb84d')}${moving('spin', times(14, (index) => path(`M919 170L${ray(index * 0.449)}L${ray(index * 0.449 + 0.22)}Z`, '#ff9738')))}${cat(919, 322, 7.2)}</g>`
      + (finished ? '' : order.map(({ tile }, index) => {
        if (index < done) return '';
        const [x, y] = [left + (tile % columns) * tileWidth, Math.floor(tile / columns) * tileHeight];
        return rect(x - 0.3, y - 0.3, tileWidth + 0.6, tileHeight + 0.6, '#33225f')
          + rect(x + 1, y + 1, tileWidth - 2, tileHeight - 2, ['#46307f', '#50388f', '#3f2a75'][(tile * 7) % 3], Math.min(6, tileHeight / 6), move('pop', Math.min(40, index / 3)));
      }).join(''));
  },
};

/** The share of finished lessons, filled like a glass. */
export const bigNumber: Scene = {
  background: 'linear-gradient(100deg,#a92c17,#c2391f)', ink: '#fff', chip: '#00000026', layout: 'right',
  phone: () => ({ from: 14, span: 716 }),
  line: ({ done, total }) => `Bạn đã học xong ${done} trên ${total} bài. Nước đầy tới miệng số là về đích.`,
  finished: 'Nước đã đầy tới miệng.',
  draw: ({ share, percent, finished }, { id }) => {
    const digits = (fill: string) => `<text x="46" y="276" font-size="${finished ? 238 : 288}" font-weight="800" letter-spacing="-18" fill="${fill}">${percent}%</text>`;
    const wave = path(`M-10 ${282 - share * 232}${times(9, () => 'q50-22 100 0t100 0')}V340H-10Z`, '#ffe9c9', 'class="s-wave"');
    return `<defs><clipPath id="${id('digits')}">${digits('#000')}</clipPath></defs>${digits('#ffffff24')}<g clip-path="url(#${id('digits')})">${share ? moving('rise', wave) : ''}</g>`
      + times(6, (index) => circle(100 + index * 90, 250, 4, '#ffb79a', move('bubble', index)));
  },
};

/** Every course is a tower and every lesson a brick. */
export const blocks: Scene = {
  background: 'linear-gradient(100deg,#f5f2ff,#e2dcff 60%,#cfe3ff)', ink: '#2b1f63', chip: '#ffffffb8',
  line: ({ done, total }) => `Bạn đã xếp ${done} trên ${total} viên gạch. Khối mờ là bài đang chờ bạn.`,
  finished: 'Các tòa tháp đã xây xong.',
  draw: ({ courses }) => {
    const size = 21;
    const half = size / 2;
    const cube = (x: number, y: number, color: string, laid: boolean, turn: number) => {
      const top = `M${x} ${y - half}L${x + size} ${y}L${x} ${y + half}L${x - size} ${y}Z`;
      if (!laid) return path(`${top}M${x - size} ${y}V${y + size}L${x} ${y + half + size}L${x + size} ${y + size}V${y}`, '#ffffff30', stroke('#8d82c9', 1, 'opacity=".5"'));
      const right = `M${x + size} ${y}L${x} ${y + half}V${y + half + size}L${x + size} ${y + size}Z`;
      return moving('rise', path(top, color) + path(top, '#fff', 'opacity=".42"') + path(`M${x - size} ${y}L${x} ${y + half}V${y + half + size}L${x - size} ${y + size}Z`, color)
        + path(right, color) + path(right, '#1a1040', 'opacity=".28"'), turn);
    };
    // Wide enough that no tower is higher than seven layers.
    const sides = courses.map((course) => Math.ceil(Math.sqrt(course.total / 7)));
    const full = sides.reduce((sum, side) => sum + side * size * 2 + 24, -24);
    const scale = Math.min(1, 556 / Math.max(1, full));
    let x = 0;
    const towers = courses.map((course, index) => {
      const side = sides[index];
      const middle = x + side * size;
      x += side * size * 2 + 24;
      return times(course.total, (lesson) => {
        const place = lesson % (side * side);
        const [back, across] = [Math.floor(place / side), place % side];
        return cube(middle + (across - back) * size, (back + across - side + 1) * half - Math.floor(lesson / (side * side)) * size, course.color, lesson < course.done, Math.min(40, index * 2 + lesson / 3));
      });
    }).join('');
    return oval(880, 286, 330, 26, '#2b1f63', 'opacity=".1"') + at(866 - (full * scale) / 2, 268, towers, scale) + cat(1180, 296, 1.2);
  },
};

/** One ring for every course, closed once the course is finished. */
export const rings: Scene = {
  background: '#ffffff', ink: '#0f172a', chip: '#eef2f9',
  phone: () => ({ from: 780, span: 520 }),
  line: ({ done, total, courses }) => `Bạn đã học ${done} trên ${total} bài. Khép kín đủ ${courses.length} vòng là xong tất cả.`,
  finished: 'Mọi vòng tròn đã khép kín.',
  draw: ({ courses }) => {
    const gap = Math.min(21, 105 / Math.max(1, courses.length - 1));
    const lines = row(courses.length, 40, 280, 42);
    return courses.map((course, index) => {
      const radius = 146 - index * gap;
      const around = 2 * Math.PI * radius;
      const y = lines.x(index);
      const turned = `<g transform="rotate(-90 1040 162)">${circle(1040, 162, radius, 'none', `stroke="${course.color}" stroke-width="${gap * 0.67}" stroke-linecap="round" stroke-dasharray="${course.share * around} ${around}" class="s-ring"`)}</g>`;
      return circle(1040, 162, radius, 'none', stroke('#e6ebf4', gap * 0.67)) + (course.done ? turned : '')
        + `<g class="s-wide" font-size="${Math.min(16, lines.gap * 0.95)}" fill="#0f172a">${circle(576, y - 5, Math.min(7, lines.gap / 3), course.color)}<text x="594" y="${y}" font-weight="600">${label(course.name, 25)}</text><text x="866" y="${y}" text-anchor="end" font-weight="800">${course.done}/${course.total}</text></g>`;
    }).join('') + catFace(1040, 166, 0.8);
  },
};

/** The cat's desk: a pile of notebooks and a medal for every course. */
export const desk: Scene = {
  background: 'linear-gradient(100deg,#ffe6a6,#ffd06b 60%,#f9b84a)', ink: '#4a2a0a', chip: '#fff6dfc4',
  line: ({ done, total }) => `Bạn đã viết đầy ${done} trên ${total} trang vở. Mỗi chồng vở là một môn.`,
  finished: 'Môn nào cũng đã có huy chương.',
  draw: ({ courses }) => {
    const medals = row(courses.length, 880, 1180, 52);
    // The piles stand left of the lamp first, then right of the cat.
    const width = Math.min(52, 385 / Math.max(1, courses.length));
    const left = Math.floor(230 / width);
    const pile = (index: number) => (index < left ? 586 + width * (index + 0.5) : 1050 + width * (index - left + 0.5));
    return at(640, 34, rect(0, 0, 190, 146, '#fff', 10) + rect(9, 9, 172, 128, '#1c2b5e', 5) + stars(14, { left: 14, right: 176, bottom: 80, text: [0, 0, 0, 0] }) + circle(142, 42, 15, '#fff1cf')
      + path('M9 137V104Q60 78 104 104T181 96V137Z', '#31508f') + rect(92, 9, 6, 128, '#fff') + rect(9, 70, 172, 6, '#fff') + path('M-10 146H200V157H-10Z', '#e8d3a6'))
      + courses.map((course, index) => {
        const won = course.share === 1;
        return at(medals.x(index), 66 + (index % 2) * 20, moving('sway', path('M-8-24L0 0L8-24', 'none', stroke(won ? '#d2402f' : '#c99a4a', 5)) + circle(0, 8, 14, won ? '#ffcf3f' : '#e8c98a', stroke(won ? '#c98a12' : '#cfa862', 3))
          + (won ? path('M-6 8L-1 13L7 3', 'none', stroke('#8a5a08', 3, drawn)) : ''), index));
      }).join('')
      + rect(560, 262, 656, 14, '#8a4f24', 4) + rect(590, 276, 16, 50, '#6f3d1a') + rect(1160, 276, 16, 50, '#6f3d1a')
      + cat(985, 262, 2.7) + rect(925, 226, 120, 37, '#d7dde8', 5) + circle(985, 244, 6, '#fff') + rect(914, 258, 142, 6, '#aab4c6', 3)
      + courses.map((course, index) => times(course.done ? Math.max(1, Math.round(course.share * 9)) : 0, (book) => {
        const [x, y] = [pile(index) - width * 0.42 + (book % 2) * 3, 254 - book * 10];
        return moving('rise', rect(x, y, width * 0.84, 8.6, course.color, 2) + rect(x + 3, y + 3, width * 0.7, 2.4, '#fff'), index * 2 + book);
      })).join('')
      + at(850, 262, path('M-22 0H22L16-7H-16Z', '#2f6f73') + path('M0-6L-18-50L16-78', 'none', stroke('#2f6f73', 6)) + path('M4-88L34-72L18-50Z', '#2f6f73') + path('M22-60L60 0H-10Z', '#fff6c9', 'opacity=".6" class="s-twinkle"'));
  },
};
