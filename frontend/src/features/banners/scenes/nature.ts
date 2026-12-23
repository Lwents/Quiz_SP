import { along, at, between, cat, catFace, circle, cloud, drawn, move, moving, oval, path, polyline, rect, row, stars, stroke, times, twoRows } from '../draw';
import type { Scene } from './types';

/** Every course is a plant that grows with its lessons and then blooms. */
export const garden: Scene = {
  background: 'linear-gradient(100deg,#f4fbe6,#d5f0cd 60%,#bfe8d6)', ink: '#173d2a', chip: '#ffffffb8',
  phone: () => ({ from: 512, span: 704 }),
  line: ({ done, total }) => `Bạn đã tưới vườn ${done} trên ${total} lần. Học thêm một bài, cây cao thêm một chút.`,
  finished: 'Cả khu vườn đã nở hoa.',
  draw: ({ courses }) => {
    const ground = 286;
    const places = row(courses.length, 610, 1150, 110);
    return circle(1110, 64, 34, '#ffd45c') + circle(1110, 64, 52, '#ffd45c', 'opacity=".25"') + cloud(700, 30, 0.9, 0.9, 1)
      + path('M470 320C600 262 760 268 900 262S1130 250 1216 262V320Z', '#8fd19a') + path('M430 320C620 282 800 290 1000 284S1180 278 1216 284V320Z', '#5cae74')
      + courses.map((course, index) => {
        const [x, height] = [places.x(index), 34 + course.share * 138];
        const top = ground - height;
        const stem = path(`M${x} ${ground}C${x - 8} ${ground - height * 0.4} ${x + 8} ${ground - height * 0.7} ${x} ${top}`, 'none', stroke('#2f8a4e', 5));
        const leaves = times(Math.max(1, Math.round(height / 34)), (leaf) => {
          const side = leaf % 2 ? 1 : -1;
          return path(`M${x} ${ground - 14 - leaf * 30}q${16 * side} -20 ${34 * side} -10q${-10 * side} 18 ${-34 * side} 10Z`, '#3fa562');
        });
        const petals = times(8, (petal) => oval(x, top - 13 - course.share * 5, 5 + course.share * 3, 9 + course.share * 6, course.color, `transform="rotate(${petal * 45} ${x} ${top})"`));
        const flower = course.done ? petals + circle(x, top, 8 + course.share * 3, '#ffe27a') : oval(x, top, 7, 10, '#7cc48a');
        return moving('grow', moving('sway', stem + leaves + flower, index), index);
      }).join('')
      + cat(548, 300, 1.15)
      + times(3, (index) => moving('float', at(660 + index * 190, 96 + (index % 2) * 40,
        path('M0 0C-14-16-20 4 0 4C20 4 14-16 0 0Z', ['#ff9fb8', '#fff', '#ffb95e'][index]) + path('M0-3V8', 'none', stroke('#5b4636', 2))), index * 2));
  },
};

/** The cat climbs with every lesson; each flag is one course further. */
export const mountain: Scene = {
  background: 'linear-gradient(170deg,#24386f,#6a5a9e 48%,#f3a37f)', ink: '#fff', chip: '#0f1c4659',
  line: ({ percent, total, done }) => `Bạn đã đi được ${percent}% đường lên đỉnh. Còn ${total - done} bài nữa là cắm cờ.`,
  finished: 'Bạn đã lên tới đỉnh núi.',
  draw: ({ courses, share }) => {
    const trail: [number, number][] = [[575, 312], [860, 276], [690, 238], [930, 204], [790, 168], [950, 134], [858, 104], [932, 54]];
    const { point, passed } = along(trail, share);
    return circle(1080, 92, 38, '#ffe3b0') + path('M380 320L640 150L760 230L900 120L1216 300V320Z', '#7a6aa8', 'opacity=".55"')
      + path('M480 320L936 40L1216 236V320Z', '#2c3670') + path('M936 40L1216 236V320H1010L960 200L990 120Z', '#1f2858') + path('M936 40L858 88L890 96L912 82L938 104L962 84L1000 86Z', '#fff')
      + path(polyline(trail), 'none', stroke('#fff', 3, 'opacity=".4" stroke-dasharray="2 9"')) + (share ? path(polyline(passed), 'none', stroke('#ffcf5a', 4.5, drawn)) : '')
      + courses.map((course, index) => {
        const where = (index + 1) / (courses.length + 1);
        const [x, y] = along(trail, where).point;
        return at(x, y, path('M0 0V-22', 'none', stroke('#fff', 2)) + path('M0-22L16-17L0-11Z', share >= where ? course.color : '#ffffff66'));
      }).join('')
      + at(934, 46, path('M0 0V-34', 'none', stroke('#fff', 3)) + moving('sway', path('M0-34H28L20-26L28-18H0Z', '#ff5d5d'))) + cat(point[0], point[1] + 2, 0.95);
  },
};

/** Every finished lesson is one more fish. */
export const ocean: Scene = {
  background: 'linear-gradient(#0f7fb0,#0b5a94 52%,#0a2f66)', ink: '#fff', chip: '#04204a66',
  line: ({ done }) => `Đại dương của bạn có ${done} chú cá. Mỗi bài học xong thả thêm một chú.`,
  finished: 'Đại dương đã đông đủ cá.',
  draw: ({ courses }) => {
    const shoals = twoRows(courses.length, 610, 940, 165, 70, 200);
    const spread = Math.min(1, shoals.gap / 160);
    return times(5, (index) => path(`M${520 + index * 150}-300L${470 + index * 150} 320H${560 + index * 150}L${570 + index * 150}-300Z`, '#fff', `opacity=".07" ${move('twinkle', index)}`))
      + courses.map((course, index) => {
        const [left, top] = shoals.place(index);
        return moving('drift', times(Math.min(60, course.done), (fish) => {
          const [x, y] = [left + between(-62, 92) * spread, top + between(-38, 52)];
          const body = path('M-11 0Q0-9 11 0Q0 9-11 0Z', course.color) + path('M-9 0L-18-7V7Z', course.color) + circle(6, -1.5, 1.5, '#fff');
          return moving('pop', at(Math.round(x), Math.round(y), body, +between(0.75, 1.15).toFixed(2)), index * 4 + fish);
        }), index);
      }).join('')
      + times(9, (index) => circle(560 + index * 76, 300, 3 + (index % 3) * 2, 'none', `${stroke('#cdeeff', 1.6)} ${move('bubble', index)}`))
      + path('M440 320Q640 280 860 300T1216 286V320Z', '#d9b878')
      + times(11, (index) => at(520 + index * 66, 306, moving('sway', path(`M0 0C-14-20 12-36 0-${54 + (index % 3) * 16}`, 'none', stroke(['#2fae86', '#e8637a', '#53c59b'][index % 3], 7)), index)))
      + at(1110, 150, moving('float', rect(-62, -30, 124, 62, '#ffcf3f', 31) + rect(-14, -52, 34, 26, '#ffcf3f', 6) + path('M8-52V-68H24', 'none', stroke('#e0a51f', 6))
        + circle(-18, 0, 23, '#bfe9ff', stroke('#e0a51f', 5)) + catFace(-18, 3, 1.05) + circle(34, 0, 10, '#bfe9ff', stroke('#e0a51f', 4))));
  },
};

/** Every branch is a course and every blossom a finished lesson. */
export const blossom: Scene = {
  background: 'linear-gradient(100deg,#fff6f4,#ffe1e6 55%,#ffcdd8)', ink: '#6b1d37', chip: '#ffffffb8',
  line: ({ done, total }) => `${done} bông đã nở trên ${total} nụ. Học xong một bài là thêm một bông hoa.`,
  finished: 'Cây đào đã nở kín hoa.',
  draw: ({ courses }) => {
    // Always a full crown; with few courses some branches stay bare.
    const crown = Math.max(5, courses.length);
    const branches = Array.from({ length: crown }, (_, index) => {
      const turn = (index + 0.5) / crown;
      return { x: -262 + 524 * turn, y: -(86 + 130 * Math.sin(Math.PI * turn)), from: 200 - (index % 3) * 18 };
    });
    let turn = 0;
    return circle(1090, 84, 46, '#ff9d8a', 'opacity=".5"') + path('M480 320Q800 270 1216 296V320Z', '#e8a9b4')
      + moving('grow', path('M866 306Q872 230 860 170Q876 120 880 100Q894 130 896 176Q890 240 908 306Z', '#6d4238')
        + branches.map(({ x, y, from }, index) => path(`M878 ${from}Q${878 + x * 0.4} ${190 + y * 0.35} ${878 + x} ${284 + y}`, 'none', stroke('#6d4238', 11 - (index % 3) * 2))).join(''))
      + courses.map((course, index) => {
        const { x: endX, y: endY, from } = branches[Math.floor(((index + 0.5) * crown) / courses.length)];
        const spread = course.total > 20 ? 34 : 15;
        return times(course.total, (lesson) => {
          const far = course.total < 4 ? 0.7 + lesson * 0.12 : 0.4 + (0.6 * lesson) / (course.total - 1);
          const near = 1 - far;
          const x = +(near * near * 878 + 2 * near * far * (878 + endX * 0.4) + far * far * (878 + endX) + between(-spread, spread)).toFixed(1);
          const y = +(near * near * from + 2 * near * far * (190 + endY * 0.35) + far * far * (284 + endY) + between(-spread, spread * 0.8)).toFixed(1);
          turn++;
          if (lesson >= course.done) return circle(x, y, 3.2, '#c98b7d');
          const petals = times(5, (petal) => oval(x, y - 6.4, 5, 6.8, ['#ff7d9c', '#ff9db4', '#ffb8c8'][index % 3], `transform="rotate(${petal * 72} ${x} ${y})"`));
          return moving('pop', petals + circle(x, y, 2.8, '#ffe27a'), Math.min(turn, 90));
        });
      }).join('')
      + times(7, (index) => moving('fall', oval(640 + index * 82, 60, 6, 3.6, '#ff8fab'), index)) + cat(960, 306, 1.2);
  },
};

/** The rice ripens from the lowest terrace up. */
export const terraces: Scene = {
  background: 'linear-gradient(#ffe2b3,#ffd092 60%,#ffb877)', ink: '#40280c', chip: '#fff6e3bf',
  line: ({ done, total }) => `${done} trên ${total} bài đã vào mùa. Học tới đâu, lúa chín vàng tới đó.`,
  finished: 'Cả sườn đồi đã chín vàng.',
  draw: ({ share }) => {
    const fields = 11;
    return circle(930, 74, 40, '#fff4cf') + circle(930, 74, 64, '#fff4cf', 'opacity=".35"') + path('M500 320L700 90L800 150L980 60L1216 150V320Z', '#e09a6c', 'opacity=".5"')
      + times(fields, (index) => {
        const y = 128 + index * 19;
        const ripe = (fields - index) / fields <= share + 0.001;
        const edge = `M${560 - index * 62} 330C${640 - index * 50} ${y + 30} ${760 + Math.sin(index) * 60} ${y + 34} ${880 + Math.cos(index * 1.3) * 40} ${y + 8}S1120 ${y - 34} 1230 ${y - 20}`;
        return moving('rise', path(`${edge}V330Z`, (ripe ? ['#f2b632', '#e9a41f', '#f7c653'] : ['#5a9e54', '#4a8c4d', '#69ad5e'])[index % 3])
          + path(edge, 'none', stroke(ripe ? '#fff0b8' : '#b9dca0', 2.6)), (fields - index) * 1.5);
      })
      + at(1110, 150, path('M-26 0V-22H26V0Z', '#7a4a28') + path('M-36-20L0-46L36-20Z', '#a8662f') + rect(-6, -15, 12, 15, '#ffd36b')) + cat(1040, 184, 1.1);
  },
};

/** Every course is a band of light; more finished lessons make it brighter. */
export const aurora: Scene = {
  background: 'linear-gradient(#06142b,#0b2b45 60%,#123c55)', ink: '#fff', chip: '#ffffff1f', layout: 'middle',
  line: ({ done, total }) => `Bạn đã học ${done} trên ${total} bài. Mỗi bài làm bầu trời sáng thêm một chút.`,
  finished: 'Cả bầu trời đã rực sáng.',
  draw: ({ courses }, { id }) => {
    const blur = (name: string, size: number) => `<filter id="${id(name)}" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="${size}"/></filter>`;
    const bands = row(courses.length, 36, 201, 33);
    return `<defs>${blur('glow', 15)}${blur('edge', 3)}</defs>` + stars(120, { bottom: 240, text: [300, 920, 50, 280] })
      + courses.map((course, index) => {
        const y = bands.x(index);
        const band = `M-90 ${y + 40}C150 ${y - 70 + index * 9} 330 ${y + 90 - index * 8} 610 ${y + 8}S1020 ${y - 60 + index * 12} 1310 ${y + 30}`;
        return moving('wander', path(band, 'none', stroke(course.color, 44, `opacity="${(0.1 + course.share * 0.62).toFixed(2)}" filter="url(#${id('glow')})"`))
          + (course.done ? path(band, 'none', stroke(course.color, 3, `opacity="${(course.share * 0.75).toFixed(2)}" filter="url(#${id('edge')})"`)) : ''), index);
      }).join('')
      + path('M0 262Q200 214 420 250T820 236T1216 252V320H0Z', '#1d5068') + path('M0 286Q300 254 640 282T1216 276V320H0Z', '#e8f4fb')
      + times(22, (index) => {
        const [x, height] = [(index < 11 ? 10 + index * 24 : 930 + (index - 11) * 26) + between(0, 10), between(40, 86)];
        return path(`M${x} ${288 - height}l${height * 0.22} ${height * 0.45}h-${height * 0.1}l${height * 0.2} ${height * 0.5}h-${height * 0.64}l${height * 0.2}-${height * 0.5}h-${height * 0.1}Z`, '#0a2637');
      })
      + cat(864, 292, 1.25);
  },
};
