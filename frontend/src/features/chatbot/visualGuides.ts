export interface VisualGuide {
  id: string;
  image: string;
  title: string;
  defaultCaption: string;
  lessonPath: string;
  timeLabel: string;
}

const COMP303_SUBJECT_ID = '38c519e1-2fe3-442b-a611-e022ca1f5fbf';
const LESSON_T6 = '7579968b-e94a-4e2d-8a8b-c7c328177975';
const LESSON_T7 = '618d806a-d067-4e1b-8d1d-622f7511b48e';
const LESSON_T9_P1 = 'c9e92f3f-9dee-4b03-aa49-64a1d1d5a766';
const LESSON_T9_P2 = 'd11c5b83-332d-4ace-b39f-d5706da891a2';
const LESSON_T13 = '2133403c-b35c-4cf4-bc4b-1255dc3a287b';

const lessonAt = (lessonId: string, seconds: number) =>
  `/courses/${COMP303_SUBJECT_ID}/lessons/${lessonId}?t=${seconds}`;

/** Verified catalog of annotated Windows Server / VirtualBox screenshots hosted on R2. */
export const VISUAL_GUIDES: Record<string, VisualGuide> = {
  'vb-internal-network': {
    id: 'vb-internal-network',
    image: '/kho/bai-hoc/huong-dan/vb-internal-network.webp',
    title: 'Đổi card mạng VirtualBox sang Internal Network',
    defaultCaption: 'Vào Settings → Network → Adapter 1 trên cả Server và WinXP, đổi Attached to thành Internal Network.',
    lessonPath: lessonAt(LESSON_T13, 90),
    timeLabel: '01:30',
  },
  'ipv4-static-dns': {
    id: 'ipv4-static-dns',
    image: '/kho/bai-hoc/huong-dan/ipv4-static-dns.webp',
    title: 'Đặt IP tĩnh & sửa Preferred DNS bị đổi thành 127.0.0.1',
    defaultCaption: 'Mở IPv4 Properties đặt IP tĩnh Server, Gateway .254 và sửa Preferred DNS về đúng IP của Server (không để 127.0.0.1).',
    lessonPath: lessonAt(LESSON_T13, 1042),
    timeLabel: '17:22',
  },
  'dhcp-scope-options': {
    id: 'dhcp-scope-options',
    image: '/kho/bai-hoc/huong-dan/dhcp-scope-options.webp',
    title: 'Thêm 003 Router (Gateway) & 006 DNS Servers trong DHCP',
    defaultCaption: 'Mở rộng Scope → chuột phải Scope Options → Configure Options → tích 003 Router (Gateway) và 006 DNS Servers (IP Server) → Add → OK.',
    lessonPath: lessonAt(LESSON_T6, 396),
    timeLabel: '06:36',
  },
  'dhcp-authorize': {
    id: 'dhcp-authorize',
    image: '/kho/bai-hoc/huong-dan/dhcp-authorize.webp',
    title: 'Cấp quyền (Authorize) & khởi động lại DHCP sau khi lên Domain',
    defaultCaption: 'Chuột phải tên máy chủ trong DHCP Manager → chọn Authorize (và All Tasks → Restart) đến khi mục IPv4 hiện dấu tích xanh.',
    lessonPath: lessonAt(LESSON_T13, 1062),
    timeLabel: '17:42',
  },
  'xp-ipconfig-check': {
    id: 'xp-ipconfig-check',
    image: '/kho/bai-hoc/huong-dan/xp-ipconfig-check.webp',
    title: 'Kiểm tra cấp IP & DNS trên WinXP (ipconfig /release → /renew)',
    defaultCaption: 'Mở CMD trên WinXP gõ ipconfig /release, tiếp theo ipconfig /renew rồi ipconfig /all để kiểm tra IP, Gateway và DNS Server.',
    lessonPath: lessonAt(LESSON_T13, 585),
    timeLabel: '09:45',
  },
  'dcpromo-domain': {
    id: 'dcpromo-domain',
    image: '/kho/bai-hoc/huong-dan/dcpromo-domain.webp',
    title: 'Chạy dcpromo nâng cấp máy chủ lên Domain Controller',
    defaultCaption: 'Mở Start → Run gõ dcpromo, chọn tạo forest mới và nhập đúng FQDN tên miền theo yêu cầu bài học.',
    lessonPath: lessonAt(LESSON_T13, 670),
    timeLabel: '11:10',
  },
  'xp-logon-domain': {
    id: 'xp-logon-domain',
    image: '/kho/bai-hoc/huong-dan/xp-logon-domain.webp',
    title: 'Chọn đúng tên Domain khi đăng nhập trên WinXP',
    defaultCaption: 'Tại màn hình đăng nhập WinXP, bấm nút Options >> rồi chọn mục Log on to là tên Domain (không để tên máy cục bộ).',
    lessonPath: lessonAt(LESSON_T6, 1308),
    timeLabel: '21:48',
  },
  'share-permissions': {
    id: 'share-permissions',
    image: '/kho/bai-hoc/huong-dan/share-permissions.webp',
    title: 'Chia sẻ thư mục bằng Advanced Sharing & phân quyền Permissions',
    defaultCaption: 'Tích Share this folder → bấm Permissions → Remove nhóm Everyone → Add đúng tài khoản/nhóm và tích quyền Full Control hoặc Read.',
    lessonPath: lessonAt(LESSON_T7, 400),
    timeLabel: '06:40',
  },
  'gpo-password-lockout': {
    id: 'gpo-password-lockout',
    image: '/kho/bai-hoc/huong-dan/gpo-password-lockout.webp',
    title: 'Chỉnh Password Policy & Account Lockout trong Default Domain Policy',
    defaultCaption: 'Mở Default Domain Policy → Computer Configuration → Security Settings → Account Policies, nhớ tích Define this policy setting.',
    lessonPath: lessonAt(LESSON_T9_P1, 65),
    timeLabel: '01:05',
  },
  'gpo-wallpaper': {
    id: 'gpo-wallpaper',
    image: '/kho/bai-hoc/huong-dan/gpo-wallpaper.webp',
    title: 'Đổi hình nền máy trạm bằng GPO (Active Desktop & Desktop Wallpaper)',
    defaultCaption: 'Vào User Configuration → Administrative Templates → Desktop → Desktop: bật Enable Active Desktop và nhập đường dẫn UNC ảnh trong Desktop Wallpaper.',
    lessonPath: lessonAt(LESSON_T9_P1, 220),
    timeLabel: '03:40',
  },
  'gpo-software-msi': {
    id: 'gpo-software-msi',
    image: '/kho/bai-hoc/huong-dan/gpo-software-msi.webp',
    title: 'Cài phần mềm .msi tự động qua GPO (Software Installation)',
    defaultCaption: 'Mở User Configuration → Software Installation → New → Package bằng đường dẫn UNC (\\\\IP\\pm\\...), chọn Assigned và tích Install this application at logon.',
    lessonPath: lessonAt(LESSON_T9_P2, 572),
    timeLabel: '09:32',
  },
  'folder-show-extensions': {
    id: 'folder-show-extensions',
    image: '/kho/bai-hoc/huong-dan/folder-show-extensions.webp',
    title: 'Bỏ tích Hide extensions for known file types để tạo đúng index.html',
    defaultCaption: 'Mở Tools → Folder Options → tab View → bỏ tích Hide extensions for known file types → OK để tránh bị đổi nhầm thành index.html.txt.',
    lessonPath: lessonAt(LESSON_T13, 1238),
    timeLabel: '20:38',
  },
  'iis-add-website': {
    id: 'iis-add-website',
    image: '/kho/bai-hoc/huong-dan/iis-add-website.webp',
    title: 'Tạo Website mới trong IIS Manager (Add Web Site)',
    defaultCaption: 'Chuột phải Sites → Add Web Site: nhập Site name, trỏ Physical path vào C:\\inetpub\\wwwroot\\..., chọn IP và nhập Host name (www.qtm.vn / www.ktmt.com).',
    lessonPath: lessonAt(LESSON_T13, 1380),
    timeLabel: '23:00',
  },
  'iis-default-document': {
    id: 'iis-default-document',
    image: '/kho/bai-hoc/huong-dan/iis-default-document.webp',
    title: 'Đưa index.html lên dòng đầu tiên trong Default Document của IIS',
    defaultCaption: 'Chọn website trong IIS → nháy đúp Default Document → chọn index.html rồi bấm Move Up ở cột Actions bên phải để đưa lên đầu.',
    lessonPath: lessonAt(LESSON_T13, 1415),
    timeLabel: '23:35',
  },
  'dns-zone-cname': {
    id: 'dns-zone-cname',
    image: '/kho/bai-hoc/huong-dan/dns-zone-cname.webp',
    title: 'Tạo Forward Lookup Zone & Alias (CNAME) www trong DNS Manager',
    defaultCaption: 'Tạo Primary zone cho tên miền web, chuột phải zone → New Alias (CNAME): nhập Alias www, bấm Browse chọn bản ghi Host (A) của Server rồi Restart DNS.',
    lessonPath: lessonAt(LESSON_T13, 1548),
    timeLabel: '25:48',
  },
  'err-dns-delegation': {
    id: 'err-dns-delegation',
    image: '/kho/bai-hoc/huong-dan/err-dns-delegation.webp',
    title: 'Xử lý cảnh báo vàng DNS Delegation khi chạy dcpromo',
    defaultCaption: 'Cảnh báo "A delegation for this DNS server cannot be created" là hoàn toàn bình thường trong mạng nội bộ độc lập — chỉ cần bấm Yes để tiếp tục cài đặt.',
    lessonPath: lessonAt(LESSON_T6, 682),
    timeLabel: '11:22',
  },
  'err-xp-wait-domain': {
    id: 'err-xp-wait-domain',
    image: '/kho/bai-hoc/huong-dan/err-xp-wait-domain.webp',
    title: 'Khắc phục WinXP treo "Please wait while the domain list is created"',
    defaultCaption: 'Nếu WinXP treo lâu khi tạo danh sách miền hoặc không join được Domain: kiểm tra Internal Network, DNS Server trên Server (không để 127.0.0.1), DHCP đã Authorize và Option 006 DNS.',
    lessonPath: lessonAt(LESSON_T6, 1255),
    timeLabel: '20:55',
  },
  'err-gpo-suggested-lockout': {
    id: 'err-gpo-suggested-lockout',
    image: '/kho/bai-hoc/huong-dan/err-gpo-suggested-lockout.webp',
    title: 'Hộp thoại Suggested Value Changes khi đặt khóa tài khoản GPO',
    defaultCaption: 'Khi đặt Account lockout threshold = 2, bấm OK chấp nhận Suggested Value Changes (30 minutes) trước, sau đó mới mở lại 2 mục còn lại để sửa về 2 minutes theo đề.',
    lessonPath: lessonAt(LESSON_T9_P1, 65),
    timeLabel: '01:05',
  },
  'err-gpo-link': {
    id: 'err-gpo-link',
    image: '/kho/bai-hoc/huong-dan/err-gpo-link.webp',
    title: 'Sửa lỗi GPO không ăn trên máy trạm (Link GPO & gpupdate /force)',
    defaultCaption: 'Kiểm tra GPO vừa tạo đã được Link vào đúng Domain hoặc OU chứa tài khoản chưa, sau đó mở Start → Run gõ gpupdate /force rồi đăng nhập lại máy trạm WinXP.',
    lessonPath: lessonAt(LESSON_T9_P1, 250),
    timeLabel: '04:10',
  },
  'err-password-expired': {
    id: 'err-password-expired',
    image: '/kho/bai-hoc/huong-dan/err-password-expired.webp',
    title: 'Đổi mật khẩu hết hạn khi đăng nhập Domain (123456a@ → 1234567a@)',
    defaultCaption: 'Ô đầu nhập mật khẩu cũ 123456a@, 2 ô dưới nhập mật khẩu mới đủ độ phức tạp (VD 1234567a@ gồm chữ, số và ký tự đặc biệt @).',
    lessonPath: lessonAt(LESSON_T13, 990),
    timeLabel: '16:30',
  },
  'err-dns-restart': {
    id: 'err-dns-restart',
    image: '/kho/bai-hoc/huong-dan/err-dns-restart.webp',
    title: 'Khởi động lại DNS Server khi vào www.qtm.vn / www.ktmt.com không được',
    defaultCaption: 'Chuột phải vào tên máy chủ ở đầu cây DNS Manager → All Tasks → Restart để nạp lại zone & CNAME mới, đồng thời kiểm tra lại index.html và DNS trên WinXP.',
    lessonPath: lessonAt(LESSON_T13, 1605),
    timeLabel: '26:45',
  },
};

export function getVisualGuide(id: string): VisualGuide | null {
  const key = id.trim().toLowerCase();
  return VISUAL_GUIDES[key] ?? null;
}
