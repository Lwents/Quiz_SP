import { balloons, bridge, constellations, lanterns, planets, train, treasure } from './scenes/journeys';
import { aurora, blossom, garden, mountain, ocean, terraces } from './scenes/nature';
import { bigNumber, blocks, bookshelf, desk, piano, puzzle, rings } from './scenes/things';
import type { Scene } from './scenes/types';

/** The banners a learner can choose from. The server keeps the same ids: preferences/router.py and preferences.rs. */
export const BANNERS = [
  { id: 'garden', name: 'Khu vườn', about: 'Mỗi môn là một cây, càng học cây càng cao rồi nở hoa.' },
  { id: 'stars', name: 'Chòm sao', about: 'Mỗi môn là một chòm sao, càng học càng nhiều sao được thắp.' },
  { id: 'mountain', name: 'Leo núi', about: 'Chú mèo leo từ chân núi lên đỉnh theo số bài bạn học.' },
  { id: 'treasure', name: 'Bản đồ kho báu', about: 'Con thuyền ghé từng hòn đảo môn học để tới kho báu.' },
  { id: 'bookshelf', name: 'Kệ sách', about: 'Mỗi bài học là một cuốn sách, học xong thì xếp lên kệ.' },
  { id: 'train', name: 'Chuyến tàu', about: 'Mỗi môn là một ga, tàu chạy tới đâu là bạn học tới đó.' },
  { id: 'planets', name: 'Hệ mặt trời', about: 'Mỗi môn là một hành tinh, bay hết quỹ đạo là học xong.' },
  { id: 'ocean', name: 'Đáy biển', about: 'Học xong một bài là thả thêm một chú cá.' },
  { id: 'lanterns', name: 'Đêm hoa đăng', about: 'Mỗi bài học là một chiếc đèn trời thả lên phố cổ.' },
  { id: 'piano', name: 'Phím đàn', about: 'Học xong một bài là bật sáng một phím.' },
  { id: 'blossom', name: 'Cây hoa đào', about: 'Mỗi bài học là một bông hoa nở trên cành.' },
  { id: 'balloons', name: 'Khinh khí cầu', about: 'Mỗi môn là một khí cầu, càng học càng bay cao.' },
  { id: 'puzzle', name: 'Mảnh ghép', about: 'Mỗi bài học lật mở một ô của bức tranh.' },
  { id: 'number', name: 'Con số lớn', about: 'Phần trăm học xong dâng lên như nước trong cốc.' },
  { id: 'blocks', name: 'Khối xếp hình', about: 'Mỗi bài học là một viên gạch, xếp dần thành tòa tháp.' },
  { id: 'rings', name: 'Vòng tròn', about: 'Mỗi vòng là một môn, khép kín là học xong.' },
  { id: 'terraces', name: 'Ruộng bậc thang', about: 'Học tới đâu, thửa ruộng chín vàng tới đó.' },
  { id: 'bridge', name: 'Xây cầu', about: 'Mỗi bài học là một nhịp cầu nối tới ngôi trường.' },
  { id: 'desk', name: 'Góc học của mèo', about: 'Chồng vở trên bàn cao dần, học xong môn nào có huy chương môn đó.' },
  { id: 'aurora', name: 'Cực quang', about: 'Mỗi môn là một dải sáng, càng học bầu trời càng rực rỡ.' },
  { id: 'city', name: 'Thành phố', about: 'Mỗi môn là một tòa nhà, học xong một bài là một ô cửa sáng đèn.' },
] as const;

export type BannerId = (typeof BANNERS)[number]['id'];
export const USUAL_BANNER: BannerId = 'garden';

/** The city is not here: it is drawn by StudyCity, under the sky of the current hour. */
export const SCENES: Record<Exclude<BannerId, 'city'>, Scene> = {
  garden, stars: constellations, mountain, treasure, bookshelf, train, planets, ocean, lanterns, piano, blossom,
  balloons, puzzle, number: bigNumber, blocks, rings, terraces, bridge, desk, aurora,
};
