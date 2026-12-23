import { along, at, between, cat, catFace, circle, cloud, drawn, fade, label, move, moving, oval, path, polyline, rect, row, stars, stroke, times, twoRows } from '../draw';
import type { Progress } from '../progress';
import type { Scene } from './types';

/** Every course is a constellation; finished lessons light its stars and join them. */
export const constellations: Scene = {
  background: 'linear-gradient(105deg,#080d26,#1a1d56 55%,#3b2f7d)', ink: '#fff', chip: '#ffffff1f',
  line: ({ done, total }) => `Bạn đã học ${done} trên ${total} bài. Càng học, các chòm sao càng sáng rõ.`,
  finished: 'Mọi chòm sao đều đã sáng.',
  draw: ({ courses }) => {
    const sky = twoRows(courses.length, 620, 1050, 215, 78, 218);
    return stars(90) + path('M560 320Q880 60 1216 -20V60Q920 130 700 320Z', '#8f7bff', 'opacity=".1"')
      + courses.map((course, index) => {
        const [left, middle] = sky.place(index);
        const count = Math.min(9, Math.max(4, course.total));
        // The first finished lesson already lights a star; the last one only comes with the whole course.
        const lit = course.share === 1 ? count : Math.min(count - 1, Math.ceil(count * course.share));
        const points = Array.from({ length: count }, (_, star): [number, number] => [left - 20 + (star * sky.gap * 0.8) / count, middle + Math.sin(star * 1.9 + index) * 38]);
        return path(polyline(points), 'none', stroke('#fff', 1.2, 'opacity=".18" stroke-dasharray="3 6"')) + (lit > 1 ? path(polyline(points.slice(0, lit)), 'none', stroke(course.color, 2.4, drawn)) : '')
          + points.map(([x, y], star) => (star < lit ? moving('pop', circle(x, y, 11, course.color, 'opacity=".3"') + circle(x, y, 4.6, '#fff'), index * 6 + star * 3) : circle(x, y, 2.6, '#aeb4e8'))).join('');
      }).join('');
  },
};

/** A ship passing one island per course on its way to the treasure. */
export const treasure: Scene = {
  background: 'radial-gradient(circle at 75% 50%,#fbeccb,#eed4a0)', ink: '#4b2e14', chip: '#4b2e141a',
  line: ({ done, total }) => `Thuyền đã đi qua ${done} trên ${total} hải lý. Kho báu ở cuối hành trình.`,
  finished: 'Bạn đã tìm thấy kho báu.',
  draw: ({ courses, share }) => {
    const heights = [196, 236, 130, 176, 82, 150];
    const route = Array.from({ length: courses.length + 2 }, (_, index): [number, number] =>
      [560 + (590 * index) / (courses.length + 1), index === 0 ? 268 : index > courses.length ? 232 : heights[(index - 1) % heights.length]]);
    const { point, passed } = along(route, share);
    const size = Math.min(1, 7 / (courses.length + 1));
    const pen = (width: number) => stroke('#4b2e14', width);
    return times(9, (index) => path(`M${560 + between(0, 600)} ${30 + index * 31}q9-8 18 0t18 0`, 'none', stroke('#b98d52', 2, 'opacity=".5"')))
      + courses.map((course, index) => {
        const [x, y] = route[index + 1];
        const ground = path('M-26 7Q-20-16 0-12T26 7Z', course.done ? course.color : '#cfb27c', pen(2));
        const palm = path('M5-9q-3-14 3-26', 'none', pen(3)) + path('M8-35q-14-9-20 5q12-5 20-5q-9 5-9 15q9-6 9-15q14-9 20 5q-12-5-20-5q9 5 9 15q-9-6-9-15Z', course.done ? '#3f9d62' : '#a99a6a', pen(1.6));
        return moving('pop', at(x + (index % 2 ? -34 : 34) * size, y + (index % 2 ? 30 : -26), oval(0, 8, 38, 11, '#f3dca4', pen(2)) + ground + palm, size), index * 5);
      }).join('')
      + path(polyline(route), 'none', stroke('#8a5a2b', 3, 'stroke-dasharray="3 10"')) + (share ? path(polyline(passed), 'none', stroke('#c2371f', 4, drawn)) : '')
      + at(1150, 244, path('M-13-13L13 13M13-13L-13 13', 'none', stroke('#c2371f', 7)))
      + at(1130, 60, moving('spin', circle(0, 0, 34, 'none', stroke('#8a5a2b', 2)) + path('M0-30L7 0L0 30L-7 0Z', '#c2371f') + path('M-30 0L0-6L30 0L0 6Z', '#8a5a2b')))
      + at(point[0], point[1] - 4, moving('sway', path('M-26 0H26L16 14H-16Z', '#7a4320', pen(2)) + path('M0 0V-44', 'none', pen(3)) + path('M3-42Q34-24 3-6Z', '#fff', pen(2)) + path('M-3-36Q-22-22-3-8Z', '#ffe9c4', pen(2))));
  },
};

const engineAt = ({ share }: Progress) => 150 + share * 950;
/** The train runs as far as the lessons go; the stations are the courses, the most finished first. */
export const train: Scene = {
  background: 'linear-gradient(#cfe8ff,#eaf6ff 60%,#fff3df)', ink: '#14315c', chip: '#ffffffc4', layout: 'top',
  phone: (progress) => ({ from: Math.max(0, Math.min(716, engineAt(progress) - 290)), span: 500, sky: 130 }),
  line: ({ percent, done, total }) => `Đoàn tàu đã chạy được ${percent}% hành trình, qua ${done} trên ${total} bài.`,
  finished: 'Đoàn tàu đã về tới ga cuối.',
  draw: (progress) => {
    const engine = engineAt(progress);
    const stations = [...progress.courses].sort((a, b) => b.share - a.share);
    const places = row(stations.length, 190, 1100, 180);
    return cloud(620, 40, 0.8, 0.95, 1) + cloud(780, 96, 0.6, 0.8, 3) + path('M0 236Q180 160 380 226T760 206T1216 190V320H0Z', '#b9dfb6') + path('M0 256Q260 210 520 250T1216 226V320H0Z', '#8cc795')
      + rect(0, 262, 1216, 58, '#5f9f74') + times(41, (index) => rect(index * 30, 276, 16, 6, '#7a5a42', 1)) + rect(0, 272, 1216, 3.5, '#4a4f63') + rect(0, 283, 1216, 3.5, '#4a4f63')
      + stations.map((course, index) => {
        const x = places.x(index);
        const passed = engine >= x;
        const name = label(course.name, Math.floor((places.gap - 34) / 8.6));
        const width = Math.min(course.name.length, Math.floor((places.gap - 34) / 8.6)) * 8.6 + 22;
        return rect(x - 2, 214, 4, 54, '#4a4f63') + moving('pop', rect(x - width / 2, 192, width, 26, passed ? course.color : '#fff', 13, stroke(course.color, 2.5))
          + `<text x="${x}" y="210" text-anchor="middle" font-size="13.5" font-weight="700" fill="${passed ? '#10203f' : '#334155'}">${name}</text>`, index * 5);
      }).join('')
      + times(4, (index) => circle(engine + 44 - index * 22, 222 - index * 13, 7 + index * 4, '#fff', move('twinkle', index)))
      + at(engine - 150, 238, moving('rise', times(3, (wagon) => rect(wagon * 50, 4, 45, 32, ['#ffb545', '#29a9e0', '#17b897'][wagon], 7) + times(3, (pane) => rect(wagon * 50 + 6 + pane * 12, 11, 8, 10, '#fff', 2)))
        + path('M150 4H176V-10H200V36H150Z', '#e8503f') + path('M176 12H214Q222 24 214 36H176Z', '#c93d2e') + rect(196, -8, 11, 22, '#2c3350', 2) + rect(155, 10, 15, 13, '#fff', 2)
        + times(9, (wheel) => circle(12 + wheel * 24, 38, 6.5, '#2c3350'))));
  },
};

/** Every course is a planet; a finished course has flown its whole orbit. */
export const planets: Scene = {
  background: 'radial-gradient(circle at 76% 118%,#6a2f7d,#22124a 46%,#0c0a24)', ink: '#fff', chip: '#ffffff1f',
  line: ({ done, total }) => `${done} trên ${total} bài đã xong. Mỗi bài đẩy hành tinh đi xa hơn trên quỹ đạo.`,
  finished: 'Mọi hành tinh đã bay hết quỹ đạo.',
  draw: ({ courses }) => {
    const [x, y] = [890, 338];
    const gap = Math.min(37, 185 / Math.max(1, courses.length - 1));
    // With only a few courses the orbits move outwards, clear of the sun.
    const first = 96 + (185 - gap * Math.max(0, courses.length - 1)) / 2;
    const on = (radius: number, turn: number) => [x + Math.cos(turn) * radius, y - Math.sin(turn) * radius];
    return stars(80) + circle(x, y, 96, '#ffb545', 'opacity=".18"') + circle(x, y, 74, '#ffb545', 'opacity=".35"') + circle(x, y, 56, '#ffd36b')
      + courses.map((course, index) => {
        const radius = first + index * gap;
        const flown = 0.14 + course.share * 0.8;
        const [startX, startY] = on(radius, Math.PI * 1.06);
        const [planetX, planetY] = on(radius, Math.PI * (1.06 - flown));
        const size = (11 + (index % 3) * 3) * Math.min(1, gap / 30);
        return circle(x, y, radius, 'none', stroke('#fff', 1.4, 'opacity=".2"'))
          + (course.done ? path(`M${startX} ${startY}A${radius} ${radius} 0 0 1 ${planetX} ${planetY}`, 'none', stroke(course.color, 3.4, drawn)) : '')
          + moving('pop', moving('float', circle(planetX, planetY, size, course.color) + circle(planetX - 3, planetY - 4, size / 3.4, '#fff', 'opacity=".5"')
            + (index % 3 === 1 ? oval(planetX, planetY, size * 1.8, 6, 'none', `${stroke('#ffe2b0', 2.6)} transform="rotate(-18 ${planetX} ${planetY})"`) : ''), index), index * 7);
      }).join('');
  },
};

/** Every finished lesson is a sky lantern over the old town. */
export const lanterns: Scene = {
  background: 'linear-gradient(#1b0f3b,#4a1f5c 56%,#a5413f)', ink: '#fff', chip: '#1b0f3b80',
  line: ({ done, total }) => `Bạn đã thả ${done} chiếc đèn lên trời đêm. Thả đủ ${total} chiếc, cả phố sẽ rực sáng.`,
  finished: 'Đèn đã sáng khắp bầu trời.',
  draw: ({ done }, { id }) => {
    const small = Math.min(1, Math.sqrt(90 / Math.max(1, done)));
    return `<defs>${fade(id('light'), '#ffe28a', '#ff8a3c')}</defs>` + stars(40) + circle(1130, 62, 26, '#fff1cf')
      + times(Math.min(200, done), (index) => {
        const size = between(0.45, 1.05) * small;
        const lantern = circle(0, 2, 24, '#ffb347', 'opacity=".2"') + path('M-10-14Q0-20 10-14L8 12H-8Z', `url(#${id('light')})`) + path('M-7 12H7', 'none', stroke('#fff3c4', 2.4));
        return moving('rise', moving('float', at(Math.round(between(530, 1190)), Math.round(between(22, 208)), lantern, +size.toFixed(2)), index % 9), Math.min(index / 3, 30));
      })
      + times(9, (index) => {
        const [x, height] = [430 + index * 90, 40 + (index % 3) * 14];
        return rect(x + 6, 270 - height, 76, height + 4, ['#5a2130', '#4a1c3a', '#6b2a2c'][index % 3])
          + path(`M${x - 4} ${272 - height}Q${x + 14} ${264 - height} ${x + 22} ${250 - height}H${x + 66}Q${x + 74} ${264 - height} ${x + 92} ${272 - height}Z`, '#2b1024')
          + times(3, (pane) => rect(x + 16 + pane * 21, 284 - height, 12, 17, '#ffc861', 2, move('twinkle', index + pane)));
      })
      + rect(0, 270, 1216, 50, '#1a0f33') + times(26, (index) => rect(between(420, 1190), between(277, 312), between(18, 54), 2.2, '#ffb05c', 1, `opacity=".6" ${move('twinkle', index)}`));
  },
};

/** Every course is a balloon that climbs with its lessons. */
export const balloons: Scene = {
  background: 'linear-gradient(100deg,#0a5f7a,#0f8aa3 45%,#8fe0dc)', ink: '#fff', chip: '#063f5273',
  line: ({ done, total }) => `Bạn đã học ${done} trên ${total} bài. Môn nào học nhiều thì khí cầu bay cao hơn.`,
  finished: 'Mọi khí cầu đã bay cao nhất.',
  draw: ({ courses }) => {
    const places = row(courses.length, 600, 1160, 112);
    const size = Math.min(1, places.gap / 90);
    return cloud(560, 40, 0.8, 0.5, 1) + cloud(1030, 24, 1, 0.6, 2) + cloud(760, 196, 0.9, 0.45, 3)
      + path('M400 320Q560 250 740 292T1216 262V320Z', '#2d9a86') + path('M400 320Q700 276 900 304T1216 292V320Z', '#1c7a70')
      + courses.map((course, index) => moving('rise', moving('float', at(places.x(index), 212 - course.share * 142,
        path('M-34 0A34 36 0 1 1 34 0Q28 24 9 42H-9Q-28 24-34 0Z', course.color) + path('M-13-33Q-22 4-6 42H6Q22 4 13-33Q0-39-13-33Z', '#fff', 'opacity=".55"')
        + path('M-8 42L-6 54M8 42L6 54', 'none', stroke('#5b4636', 1.8)) + rect(-9, 54, 18, 14, '#9a5f34', 3) + (index === Math.min(4, courses.length - 1) ? catFace(0, 50, 0.5) : ''), size), index), index * 3)).join('');
  },
};

/** Every finished lesson is one more plank towards the school. */
export const bridge: Scene = {
  background: 'linear-gradient(100deg,#143f4a,#23707a 50%,#f0d9a6)', ink: '#fff', chip: '#0a2a3373',
  line: ({ done, total }) => `Cây cầu đã xong ${done} trên ${total} nhịp. Nối tới bờ bên kia là về đích.`,
  finished: 'Cây cầu đã nối tới trường.',
  draw: ({ share, total, done }) => {
    const [from, length, deck] = [560, 500, 226];
    // Beyond this many the planks would be thinner than a pixel.
    const planks = Math.min(160, Math.max(1, total));
    const laid = total === planks ? done : Math.floor(share * planks);
    const width = length / planks;
    return circle(1010, 86, 36, '#fff3cf', 'opacity=".9"') + cloud(700, 24, 0.8, 0.4, 2) + path('M620 320L760 190L900 260L1040 170L1216 250V320Z', '#4f8f8f', 'opacity=".5"')
      + rect(480, 284, 740, 40, '#1a5a68') + times(12, (index) => path(`M${540 + index * 56} ${298 + (index % 3) * 7}q9-6 18 0t18 0`, 'none', stroke('#7fc3c4', 2, 'opacity=".6"')))
      + path('M430 320L460 230H562V320Z', '#2f4a3d') + path('M430 238Q500 222 562 232V240H430Z', '#5da06a') + path('M1056 320V230H1216V320Z', '#2f4a3d') + path('M1056 240V230Q1130 222 1216 232V240Z', '#5da06a')
      + [680, 940].map((x) => rect(x - 6, 88, 12, 212, '#e8604c', 3)).join('') + path('M560 226Q630 186 680 96Q810 300 940 96Q990 186 1060 226', 'none', stroke('#e8604c', 4))
      + times(17, (index) => {
        const x = 700 + index * 13.8;
        const part = (x - 680) / 260;
        const y = 96 * (1 - part) ** 2 + 2 * (1 - part) * part * 300 + 96 * part * part;
        return y < deck - 4 ? path(`M${x} ${y}V${deck}`, 'none', stroke('#ffd0b8', 1.4)) : '';
      })
      + times(planks, (index) => rect(from + index * width, deck, width * 0.86, 11, index < laid ? '#ffd27a' : '#ffffff22', 1, index < laid ? move('pop', Math.min(index, 90)) : ''))
      + at(1140, 232, rect(-44, -46, 88, 46, '#fff4e0') + path('M-54-44L0-78L54-44Z', '#c94f3d') + times(4, (index) => rect(-36 + index * 21, -34, 10, 16, '#7cc0d8', 1)) + rect(-7, -18, 14, 18, '#7a4a28', 2)
        + path('M0-78V-98', 'none', stroke('#7a4a28', 2.4)) + path('M0-98H20L14-92L20-86H0Z', '#ffcf3f'))
      + cat(Math.max(540, from + laid * width - 10), deck + 1, 1.1);
  },
};
