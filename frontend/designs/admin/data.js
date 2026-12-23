import { LayoutDashboard, UsersRound, GraduationCap, Activity, Settings2 } from 'lucide-react'

export const models = [
  ['Lwent đồng bộ', 'Thanh nổi và thẻ màu nhẹ như trang sinh viên.', 'top'],
  ['Bàn quản trị', 'Menu dọc, bảng tài khoản và thống kê đặt cạnh nhau.', 'side'],
  ['Ca trực đêm', 'Theo dõi phiên đăng nhập và sức khỏe dịch vụ trên nền tối.', 'rail'],
  ['Sổ học vụ', 'Bố cục bản tin, tiêu đề serif và các cột số liệu.', 'top'],
  ['Thư viện môn học', 'Đi từ hình minh họa từng môn đến kết quả luyện tập.', 'top'],
  ['Duyệt tài khoản', 'Danh sách và hồ sơ bên cạnh để xét từng trường hợp.', 'rail'],
  ['Nhịp tuần', 'Lịch hoạt động theo ngày và bản đồ giờ cao điểm.', 'top'],
  ['Dòng dữ liệu', 'Biểu đồ toàn chiều rộng với bộ chọn chỉ số.', 'top'],
  ['Phiếu tổng kết', 'Khối màu nổi, số lớn và đường viền đậm.', 'top'],
  ['Vòng tiến độ', 'Ba vòng chỉ số và lối tắt đến tác vụ thường dùng.', 'side'],
].map(([name, about, nav], index) => ({ id: index + 1, name, about, nav }))

export const menu = [
  ['Tổng quan', LayoutDashboard],
  ['Tài khoản', UsersRound],
  ['Môn học', GraduationCap],
  ['Hoạt động', Activity],
  ['Hệ thống', Settings2],
]
export const people = [
  ['Nguyễn Minh Anh', 'Sinh viên', 'Chờ xác minh', '09:42', 2],
  ['Phạm Quang Huy', 'Giáo viên', 'Đã xác minh', '09:35', 1],
  ['Trần Thu Hà', 'Sinh viên', 'Chờ xác minh', '09:18', 4],
  ['Lê Hoàng Nam', 'Sinh viên', 'Đã xác minh', '09:03', 3],
  ['Vũ Mai Linh', 'Giáo viên', 'Đã xác minh', '08:54', 5],
  ['Đỗ Đức Long', 'Sinh viên', 'Chờ xác minh', '08:21', 6],
]
export const subjects = [
  ['Trí tuệ nhân tạo', 'AI-K74', 428, 91],
  ['Kiểm thử phần mềm', 'COMP362', 362, 84],
  ['Mạng máy tính nâng cao', 'COMP356', 295, 76],
  ['Truyền thông đa phương tiện', 'COMP228', 241, 81],
  ['Pháp luật và đạo đức', 'COMP353', 166, 88],
]
export const events = [
  ['Gửi yêu cầu xác minh', 'Tài khoản'],
  ['Cập nhật đề kiểm tra', 'Môn học'],
  ['Đăng ký tài khoản', 'Tài khoản'],
  ['Nộp bài luyện tập', 'Bài thi'],
  ['Thêm bài giảng', 'Môn học'],
  ['Đăng ký tài khoản', 'Tài khoản'],
]
export const services = [
  ['Máy chủ Rust', '46 ms'],
  ['PostgreSQL', '12 ms'],
  ['Gửi email', 'Sẵn sàng'],
  ['Sao lưu gần nhất', '06:00'],
]
export const series = [
  [
    15, 19, 13, 26, 21, 32, 37, 30, 24, 18, 22, 34, 27, 38, 42, 36, 21, 19, 33, 40, 31, 45, 38, 26, 32, 49,
    42, 57, 39, 54,
  ],
  [
    60, 47, 66, 85, 79, 115, 74, 105, 83, 68, 112, 95, 64, 121, 158, 123, 100, 85, 130, 115, 146, 168, 145,
    128, 194, 161, 218, 176, 152, 202,
  ],
  [3, 2, 1, 2, 3, 0, 3, 2, 6, 5, 1, 3, 2, 6, 3, 4, 1, 2, 5, 2, 1, 4, 2, 1, 3, 6, 2, 4, 1, 2],
]
export const labels = ['Đăng ký mới', 'Lượt nộp bài', 'Đăng nhập lỗi']
export const num = (n) => String(n).padStart(2, '0')
export const fmt = (n) => n.toLocaleString('vi-VN')
export const dateAt = (i) =>
  new Date(2026, 11, 23 + i).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
export const sum = (data) => data.reduce((a, b) => a + b, 0)
